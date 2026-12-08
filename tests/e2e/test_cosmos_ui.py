"""Browser tests for CosmosUI (Task 5). Run: python3 tests/e2e/test_cosmos_ui.py [test_name ...]"""
from harness import open_page, run_tests, Session, CHROME, ARGS, PAGE
from playwright.async_api import async_playwright

SETUP = """() => {
  window.__calls = [];
  const rec = name => (...a) => __calls.push([name, ...a]);
  window.__ui = CosmosUI.create({ onScrub: rec('scrub'), onScrubEnd: rec('scrubEnd'), onPlayToggle: rec('play'), onSpeed: rec('speed'),
    onToggleGrid: rec('grid'), onToggleLabels: rec('labels'), onToggleSound: rec('sound'), onPrevEra: rec('prev'), onNextEra: rec('next'), onClose: rec('close') });
  document.body.appendChild(__ui.root);
  window.__state = (o) => Object.assign({ t: 1e-9, u: 0.3, tempK: 3.1e14, tempApprox: false, scale: 1.2e-15, playing: true, speed: 1,
    muted: false, soundSuspended: false, eraIndex: 2 }, o || {});
  __ui.showEra(CosmosPhysics.ERAS[2]); __ui.update(__state());
}"""


async def setup(s):
    await s.page.evaluate(SETUP)


async def test_dom_and_a11y():
    s = await open_page()
    try:
        await setup(s)
        r = await s.page.evaluate("""() => ({
          role: __ui.root.getAttribute('role'), modal: __ui.root.getAttribute('aria-modal'),
          range: !!__ui.root.querySelector('input[type=range]'),
          ticks: __ui.root.querySelectorAll('.cc-tick').length,
          hud: [...__ui.root.querySelectorAll('[data-hud]:not([data-hud=note])')].map(e => e.classList.contains('mono')),
          live: !!__ui.root.querySelector('[aria-live]'),
          stage: __ui.root.contains(__ui.stage)
        })""")
        assert r['role'] == 'dialog' and r['modal'] == 'true', r
        assert r['range'] and r['ticks'] == 8 and r['live'] and r['stage'], r
        assert len(r['hud']) >= 4 and all(r['hud']), r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_handlers_fire():
    s = await open_page()
    try:
        await setup(s)
        calls = await s.page.evaluate("""() => {
          const r = __ui.root.querySelector('input[type=range]'); r.value = '0.5'; r.dispatchEvent(new Event('input', { bubbles: true }));
          r.dispatchEvent(new Event('change', { bubbles: true }));
          __ui.root.querySelector('[data-speed="5"]').click();
          __ui.root.querySelector('[data-act=grid]').click();
          __ui.root.querySelector('[data-act=close]').click();
          document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
          return __calls; }""")
        names = [c[0] for c in calls]
        assert ['scrub', 0.5] in calls, calls
        assert 'scrubEnd' in names and ['speed', 5] in calls and ['grid', True] in calls and 'close' in names, calls
        assert 'play' not in names, calls
    finally:
        await s.close()


async def test_update_writes_only_on_change():
    s = await open_page()
    try:
        await setup(s)
        n = await s.page.evaluate("""() => new Promise(res => {
          let n = 0; const mo = new MutationObserver(m => { n += m.length; });
          mo.observe(__ui.root, { subtree: true, childList: true, characterData: true, attributes: true });
          __ui.update(__state()); __ui.update(__state());
          setTimeout(() => { mo.disconnect(); res(n); }, 50); })""")
        assert n == 0, n
        changed = await s.page.evaluate("""() => new Promise(res => {
          let n = 0; const mo = new MutationObserver(m => { n += m.length; });
          mo.observe(__ui.root, { subtree: true, childList: true, characterData: true, attributes: true });
          __ui.update(__state({ t: 2e-9 }));
          setTimeout(() => { mo.disconnect(); res(n); }, 50); })""")
        assert changed > 0
    finally:
        await s.close()


async def test_approx_prefix():
    s = await open_page()
    try:
        await setup(s)
        txt = await s.page.evaluate("() => { __ui.update(__state({ tempApprox: true, tempK: 1.5e26 })); return __ui.root.querySelector('[data-hud=temp]').textContent; }")
        assert txt.startswith('≈'), txt
        txt2 = await s.page.evaluate("() => { __ui.update(__state({ tempApprox: false })); return __ui.root.querySelector('[data-hud=temp]').textContent; }")
        assert not txt2.startswith('≈'), txt2
    finally:
        await s.close()


async def test_mobile_dock():
    s = await open_page(viewport=(390, 844))
    try:
        await setup(s)
        r = await s.page.evaluate("""() => {
          const dock = __ui.root.querySelector('.cc-dock'), rows = new Set();
          for (const el of dock.querySelectorAll(':scope > *')) rows.add(Math.round(el.getBoundingClientRect().top));
          return { rows: rows.size, sw: dock.scrollWidth, cw: dock.clientWidth, rootSw: __ui.root.scrollWidth, vw: innerWidth };
        }""")
        assert r['rows'] >= 2, r
        assert r['sw'] <= r['cw'] and r['rootSw'] <= r['vw'], r
    finally:
        await s.close()


async def test_model_dependent_flag():
    s = await open_page()
    try:
        await setup(s)
        on = await s.page.evaluate("""() => { __ui.update(__state({ modelDependent: true, scale: 6.8e-52 }));
          const n = __ui.root.querySelector('[data-hud=note]');
          return { a: __ui.root.querySelector('[data-hud=scale]').textContent, note: !!n && n.offsetParent !== null && /แบบจำลอง/.test(n.textContent) }; }""")
        assert on['a'].startswith('≈') and on['note'], on
        off = await s.page.evaluate("""() => { __ui.update(__state({ modelDependent: false }));
          const n = __ui.root.querySelector('[data-hud=note]'); return { a: __ui.root.querySelector('[data-hud=scale]').textContent, note: n.offsetParent !== null }; }""")
        assert not off['a'].startswith('≈') and not off['note'], off
    finally:
        await s.close()


async def test_era_change_fades_without_fact_glitch():
    s = await open_page()
    try:
        await setup(s)
        await s.page.wait_for_timeout(3600)                      # first era settled, expert box on
        r = await s.page.evaluate("""() => new Promise(res => {
          const E = CosmosPhysics.ERAS, title = __ui.root.querySelector('.cc-cap-title'), ex = __ui.root.querySelector('.cc-expert'),
            exText = __ui.root.querySelector('.cc-expert-v'), t0 = performance.now(), out = [];
          __ui.showEra(E[3]);
          const tick = () => { const t = performance.now() - t0;
            out.push({ t, title: +getComputedStyle(title).opacity, ex: +getComputedStyle(ex).opacity, txt: exText.textContent === E[3].fact });
            if (t < 3600) requestAnimationFrame(tick); else res(out); };
          tick(); })""")
        assert any(x['t'] < 600 and x['title'] < 0.9 for x in r), 'title never faded'
        bad = [x for x in r if x['t'] < 1900 and x['txt'] and x['ex'] > 0.05]
        assert not bad, bad[:3]
        last = r[-1]
        assert last['txt'] and last['ex'] > 0.5 and last['title'] > 0.95, last
    finally:
        await s.close()


async def open_touch(w, h):
    """the film on a phone or tablet: a finger for a pointer (pointer: coarse)"""
    pw = await async_playwright().start()
    browser = await pw.chromium.launch(executable_path=CHROME, args=ARGS)
    ctx = await browser.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True)
    page = await ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    await page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('file://') else r.abort())
    await page.goto(PAGE + '#home')
    await page.wait_for_timeout(400)
    await page.evaluate("Cosmos.open()")
    await page.wait_for_function("() => (document.querySelector('.cc-cap-title') || {}).textContent", timeout=20000)
    await page.wait_for_timeout(1500)
    return Session(pw, browser, page, errors)

# the film's controls a finger can press but that are smaller than 44 px; the caption's drawn extent against the HUD and the dock
FILM = r"""() => {
  const R = e => e.getBoundingClientRect(), root = document.querySelector('.cc');
  const small = [...root.querySelectorAll('button, a, input, summary')].filter(e => e.checkVisibility())
    .map(e => [e.className, (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 14), Math.round(R(e).width), Math.round(R(e).height)])
    .filter(x => x[2] < 44 || x[3] < 44);
  const cap = root.querySelector('.cc-cap'), hud = R(root.querySelector('.cc-hud')), dock = R(root.querySelector('.cc-dock'));
  let t = 1e9, b = 0, l = 1e9, r = 0;
  cap.querySelectorAll('*').forEach(e => { if (!e.checkVisibility()) return; const q = R(e); if (!q.height) return;
    t = Math.min(t, q.top); b = Math.max(b, q.bottom); l = Math.min(l, q.left); r = Math.max(r, q.right); });
  return { small, title: (root.querySelector('.cc-cap-title') || {}).textContent, top: Math.round(t), bottom: Math.round(b), dock: Math.round(dock.top),
    overHud: r > hud.left && l < hud.right && t < hud.bottom && b > hud.top };
}"""


async def test_film_controls_fit_a_finger():
    """On a touch screen every control of the film, the timeline included, is at least 44 x 44 px, held upright or on its side."""
    for w, h in ((390, 844), (844, 390)):
        s = await open_touch(w, h)
        try:
            r = await s.page.evaluate(FILM)
            assert not r['small'], ((w, h), r['small'])
            assert not s.errors, s.errors
        finally:
            await s.close()


async def test_film_captions_fit_a_phone_on_its_side():
    """On a phone on its side (740 x 360) the readouts shrink to the corner and the caption widens, so every era's caption
    is whole on screen, clear of the readouts and above the dock."""
    s = await open_touch(740, 360)
    try:
        await s.page.click('.cc-play')                        # hold still, then step through the eras
        seen = set()
        for _ in range(14):
            await s.page.wait_for_timeout(1700)
            r = await s.page.evaluate(FILM)
            seen.add(r['title'])
            assert r['top'] >= 0 and r['bottom'] <= r['dock'] and not r['overHud'], r
            nxt = await s.page.query_selector('.cc-btn[data-act=next]')
            if not nxt or not await nxt.is_enabled():
                break
            await nxt.click()
        assert len(seen) >= 8, seen
        assert not s.errors, s.errors
    finally:
        await s.close()


if __name__ == '__main__':
    run_tests(globals())
