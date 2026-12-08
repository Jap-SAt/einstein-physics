"""A phone on a slow network: MathJax (2 MB) and three.js (+8 helpers) arrive late, or not at all.
Requests are held back at a gate the test opens, so every in-between state can be looked at.
Run: python tests/e2e/test_slow_network.py"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import run_tests, CHROME, ARGS, PAGE
from playwright.async_api import async_playwright

PHONE = (390, 844)
# TeX on screen: a delimiter in a text node that is laid out and not inside a waiting bar (.tx) or a drawn formula
TEX_STATE = r"""() => {
  const v = document.getElementById('view'), w = document.createTreeWalker(v, NodeFilter.SHOW_TEXT);
  let n, raw = 0, held = 0;
  while ((n = w.nextNode())) {
    if (!/\\[(\[]/.test(n.data)) continue;
    const p = n.parentElement; if (p.closest('mjx-container')) continue;
    if (p.closest('.tx')) { held++; continue; }
    const r = document.createRange(); r.selectNodeContents(n); if (r.getClientRects().length) raw++;
  }
  const tx = [...v.querySelectorAll('.tx')];
  return { raw, held, tx: tx.length, mjx: v.querySelectorAll('mjx-container').length,
    unpainted: tx.every(s => getComputedStyle(s).webkitTextFillColor === 'rgba(0, 0, 0, 0)' && s.getAttribute('aria-hidden') === 'true'),
    sized: tx.every(s => s.getBoundingClientRect().width > 4 || !s.getClientRects().length) };
}"""


class Slow:
    """a page whose requests matching a gate wait until the test opens it; `refuse` ones fail"""
    def __init__(self):
        self.gates, self.refuse, self.urls, self.errors = {}, [], [], []

    async def start(self, hash, hold=(), refuse=(), viewport=PHONE):
        self.gates = {k: asyncio.Event() for k in hold}
        self.refuse = list(refuse)
        self.pw = await async_playwright().start()
        self.browser = await self.pw.chromium.launch(executable_path=CHROME, args=ARGS)
        ctx = await self.browser.new_context(viewport={'width': viewport[0], 'height': viewport[1]})
        self.page = page = await ctx.new_page()
        page.on('pageerror', lambda e: self.errors.append(str(e)))
        page.on('request', lambda r: self.urls.append(r.url))

        async def route(r):
            u = r.request.url
            if not u.startswith('file://') or any(k in u for k in self.refuse):
                return await r.abort()
            for k, ev in self.gates.items():
                if k in u:
                    await ev.wait()
            await r.continue_()
        await page.route('**/*', route)
        await page.goto(PAGE + '#' + hash, wait_until='domcontentloaded')   # the load event waits for the held scripts
        await page.wait_for_timeout(500)
        return self

    def open(self, key):
        self.gates[key].set()

    def asked(self, part):
        return [u for u in self.urls if part in u]

    async def close(self):
        await self.browser.close()
        await self.pw.stop()


async def until(page, js, ms=8000):
    await page.wait_for_function(js, timeout=ms)


async def test_formulas_wait_as_bars_never_as_tex():
    s = await Slow().start('mech?s=s2', hold=('tex-svg.js',))
    try:
        p = s.page
        st = await p.evaluate(TEX_STATE)
        assert st['raw'] == 0 and st['tx'] > 40 and st['mjx'] == 0 and st['unpainted'] and st['sized'], st
        # a display formula keeps a line of its own the height of the formula to come
        d = await p.evaluate("""() => { const b = document.querySelector('#lec .tx-d'); const r = b.getBoundingClientRect();
          return { h: r.height, w: r.width, block: getComputedStyle(b).display }; }""")
        assert d['block'] == 'block' and d['h'] >= 20 and d['w'] > 30, d
        h0 = await p.evaluate("document.getElementById('lec').getBoundingClientRect().height")
        s.open('tex-svg.js')
        await until(p, "!document.querySelector('#view .tx') && document.querySelectorAll('#view mjx-container').length > 40", 30000)
        st = await p.evaluate(TEX_STATE)
        assert st['raw'] == 0 and st['held'] == 0 and st['tx'] == 0, st
        # the waiting spans are gone again: formulas sit where the page's own rules expect them
        r = await p.evaluate("""() => ({ eq: document.querySelectorAll('#lec .eq > mjx-container').length,
          eqAll: document.querySelectorAll('#lec .eq mjx-container[display="true"]').length,
          h: document.getElementById('lec').getBoundingClientRect().height })""")
        assert r['eq'] > 0 and r['eq'] == r['eqAll'], r
        assert abs(r['h'] - h0) / r['h'] < 0.12, (h0, r['h'])   # the bars kept roughly the room the formulas need
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_exercise_formulas_wait_too():
    s = await Slow().start('mech-quiz?i=mech-1-02', hold=('tex-svg.js',))
    try:
        p = s.page
        st = await p.evaluate(TEX_STATE)
        assert st['raw'] == 0 and st['tx'] > 0 and st['unpainted'], st
        s.open('tex-svg.js')
        await until(p, "!document.querySelector('#view .tx') && document.querySelector('#view mjx-container')", 30000)
        assert (await p.evaluate(TEX_STATE))['raw'] == 0
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_without_mathjax_the_tex_is_let_out():
    s = await Slow().start('mech?s=s2', refuse=('tex-svg.js',))
    try:
        p = s.page
        await p.wait_for_timeout(400)
        st = await p.evaluate(TEX_STATE)
        assert st['tx'] == 0 and st['raw'] > 0, st   # code is better than nothing
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_3d_code_comes_only_where_drawn():
    s = await Slow().start('mech?s=s2')
    try:
        p = s.page
        await p.wait_for_timeout(600)
        assert not s.asked('vendor/three') and await p.evaluate("typeof THREE === 'undefined'")
        await p.evaluate("location.hash = '#mech-quiz'")
        await p.wait_for_timeout(500)
        assert not s.asked('vendor/three')
        # on the way to a simulation (a pointer over the tab), the 3D code starts coming
        await p.hover('nav.tabs a[href="#mech-sim"]')
        await until(p, "typeof THREE !== 'undefined' && !!THREE.OrbitControls && !!THREE.UnrealBloomPass")
        assert len(set(u.split('vendor/three/')[1] for u in s.asked('vendor/three'))) == 8, s.asked('vendor/three')
        await p.click('nav.tabs a[href="#mech-sim"]')
        await until(p, "!!document.querySelector('#stage canvas') && !!document.querySelector('#panel .ctl')")
        assert not await p.evaluate("!!document.querySelector('.sim-wait')")
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_sim_shows_its_task_while_the_3d_code_comes():
    s = await Slow().start('mech-sim?p=angle&from=s2&t=0', hold=('three.min.js',))
    try:
        p = s.page
        r = await p.evaluate("""() => { const w = document.querySelector('#stage .sim-wait'), t = document.querySelector('#stage .sim-tools');
          return { wait: w && w.getAttribute('role') === 'status' && /[ก-๙]/.test(w.textContent), canvas: !!document.querySelector('#stage canvas'),
                   tools: getComputedStyle(t).visibility, task: !!document.querySelector('#panel .mission .mission-t'),
                   back: (document.querySelector('#panel .mission-back') || {}).hash || null }; }""")
        assert r == {'wait': True, 'canvas': False, 'tools': 'hidden', 'task': True, 'back': '#mech?s=s2&t=0'}, r
        s.open('three.min.js')
        await until(p, "!!document.querySelector('#stage canvas') && !!document.querySelector('#panel .ctl')")
        r = await p.evaluate("""() => ({ wait: !!document.querySelector('.sim-wait'), tools: getComputedStyle(document.querySelector('#stage .sim-tools')).visibility,
          first: document.querySelector('#panel').firstElementChild.className, missions: document.querySelectorAll('#panel .mission').length })""")
        assert r == {'wait': False, 'tools': 'visible', 'first': 'mission', 'missions': 1}, r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_sim_left_while_waiting_starts_nothing():
    s = await Slow().start('waves-sim', hold=('three.min.js',))
    try:
        p = s.page
        await p.evaluate("location.hash = '#waves'")
        await p.wait_for_timeout(300)
        s.open('three.min.js')
        await until(p, "typeof THREE !== 'undefined' && !!THREE.UnrealBloomPass")
        await p.wait_for_timeout(300)
        assert await p.evaluate("!document.querySelector('canvas') && !!document.querySelector('#lec')")
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_home_atom_still_then_live():
    s = await Slow().start('home', hold=('three.min.js',), viewport=(1280, 800))
    try:
        p = s.page
        r = await p.evaluate("""() => { const b = document.getElementById('heroAtom'), v = b.querySelector('.atom-poster').getBoundingClientRect();
          return { canvas: !!b.querySelector('canvas'), w: Math.round(v.width), bw: b.clientWidth, dots: b.querySelectorAll('.atom-poster circle').length }; }""")
        assert not r['canvas'] and r['w'] == r['bw'] and r['dots'] == 15, r
        s.open('three.min.js')
        await until(p, "!!document.querySelector('#heroAtom canvas') && !document.querySelector('#heroAtom .atom-poster')")
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_home_atom_clicked_before_the_code_opens_the_film_once_here():
    s = await Slow().start('home', hold=('three.min.js',), viewport=(1280, 800))
    try:
        p = s.page
        await p.click('#heroAtom')
        r = await p.evaluate("""() => { const b = document.getElementById('heroAtom');
          return { busy: b.getAttribute('aria-busy'), tip: b.querySelector('.atom-tip').textContent, open: Cosmos.isOpen() }; }""")
        assert r['busy'] == 'true' and 'กำลังโหลด' in r['tip'] and r['open'] is False, r
        s.open('three.min.js')
        await until(p, "Cosmos.isOpen() && document.querySelectorAll('.cc canvas').length > 0")
        await p.wait_for_timeout(300)
        assert await p.evaluate("!document.querySelector('#heroAtom canvas')")   # one WebGL loop at a time: the small atom never started
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_3d_code_that_cannot_come():
    s = await Slow().start('mech-sim', refuse=('three.min.js',))
    try:
        p = s.page
        await until(p, "!document.querySelector('.sim-wait') && !!document.querySelector('#stage .nogl')")
        t = await p.evaluate("document.querySelector('#stage .nogl').textContent")
        assert 'การเชื่อมต่อ' in t and 'WebGL' not in t, t
        assert await p.evaluate("!!document.querySelector('#panel .mission')")
        await p.evaluate("location.hash = '#home'")
        await p.wait_for_timeout(400)
        assert await p.evaluate("!!document.querySelector('#heroAtom .atom-poster') && !document.querySelector('#heroAtom canvas')")
        await p.click('#heroAtom')
        await until(p, "!!document.querySelector('.cc-error')")
        t = await p.evaluate("document.querySelector('.cc-error').textContent")
        assert 'การเชื่อมต่อ' in t, t
        assert not s.errors, s.errors
    finally:
        await s.close()


if __name__ == '__main__':
    run_tests(globals())
