"""Lecture ⇄ sim round trip: "try" links open the sim set up for that experiment, the sim offers the way back
to the section, and a returning reader is offered the section they last read.
Run: python3 tests/e2e/test_tryflow.py [test_name ...]"""
from harness import open_page, run_tests

GO = """async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 900)); }"""


async def try_links(s, mod):
    await s.page.evaluate(GO, '#' + mod)
    return await s.page.evaluate("() => [...document.querySelectorAll('#lec a.try')].map(a => a.getAttribute('href'))")


async def test_every_try_link_names_its_section():
    s = await open_page('home')
    try:
        for mod in ['mech', 'thermo', 'waves', 'estat', 'circuit', 'particle', 'em', 'atom', 'nuclear']:
            await s.page.evaluate(GO, '#' + mod)
            r = await s.page.evaluate("""() => [...document.querySelectorAll('#lec a.try')].map(a => {
                const hs = [...document.querySelectorAll('#lec h2')];
                const h = hs.filter(x => x.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
                return [a.getAttribute('href'), h.id]; })""")
            assert r, mod
            for href, sec in r:
                assert href.startswith('#%s-sim?' % mod), href
                assert ('from=' + sec) in href.split('?')[1].split('&'), (href, sec)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_presets_set_up_the_experiment():
    s = await open_page('home')
    try:
        # leave every sim in a different state first: the presets must not depend on a fresh start
        await s.page.evaluate(GO, '#circuit-sim')
        await s.page.evaluate("() => { __ck.scene('mixed'); __ck.setParam('r', 4); }")
        await s.page.evaluate(GO, '#estat-sim')
        await s.page.evaluate("() => __ef.preset('plates')")

        links = await try_links(s, 'circuit')
        want = {'single': ('single', {}, None), 'parallel': ('parallel', {}, None), 'rc': ('rc', {}, None),
                'single-r2': ('single', {'r': 2}, None),
                'twoloop-rev': ('twoloop', {'eps': 12, 'eps2': 3, 'R1': 1.5, 'R2': 1.5, 'R3': 4, 'r': 0.5}, 'eps2')}
        seen = set()
        for href in links:
            p = dict(kv.split('=') for kv in href.split('?')[1].split('&'))['p']
            scene, params, sel = want[p]; seen.add(p)
            await s.page.evaluate(GO, href)
            r = await s.page.evaluate("() => ({ scene: __ck.current(), p: __ck.params(), sel: __ck.selected() })")
            assert r['scene'] == scene, (href, r)
            for k, v in params.items():
                assert abs(r['p'][k] - v) < 1e-9, (href, k, r)
            if p == 'single':
                assert abs(r['p']['r'] - 0.5) < 1e-9, r          # a fresh single circuit, not the r = 4 left behind
            if sel:
                assert r['sel'] == sel, r
        assert seen == set(want), seen
        # the two-loop preset shows the reversed current the lecture talks about
        await s.page.evaluate(GO, [h for h in links if 'twoloop-rev' in h][0])
        txt = await s.page.evaluate("() => document.querySelector('#panel .ck-pick [data-k=\"I\"]').textContent.trim()")
        assert txt.startswith('−'), txt

        links = await try_links(s, 'estat')
        assert [h.split('&')[0] for h in links] == ['#estat-sim?p=dipole', '#estat-sim?p=dipole-mid'], links
        for href in links:
            await s.page.evaluate(GO, href)
            r = await s.page.evaluate("() => ({ c: __ef.charges().map(c => [c.x, c.z, c.q]), locked: __ef.locked(), P: document.querySelector('.ro-key [data-k=\"P\"]').textContent })")
            assert r['c'] == [[-5, 0, 2], [5, 0, -2]] and not r['locked'], r
            if 'dipole-mid' in href:
                assert r['P'].startswith('(0.0, 0.0)'), r

        links = await try_links(s, 'mech')
        await s.page.evaluate(GO, links[0])
        th = await s.page.evaluate("() => [...document.querySelectorAll('#panel .ctl')].find(c => c.textContent.includes('มุมยิง θ')).querySelector('.ctl-val').textContent")
        assert th == '30°', th
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_back_chip_returns_to_the_section():
    s = await open_page('home')
    try:
        links = await try_links(s, 'circuit')
        href = [h for h in links if 'twoloop-rev' in h][0]
        sec = dict(kv.split('=') for kv in href.split('?')[1].split('&'))['from']
        title = await s.page.evaluate("(id) => document.getElementById(id).textContent.replace(/^\\d+/, '')", sec)
        await s.page.evaluate(GO, href)
        chip = await s.page.evaluate("() => { const a = document.querySelector('#panel .backchip'); return a && [a.getAttribute('href'), a.textContent, a === document.querySelector('#panel').firstElementChild]; }")
        assert chip and chip[0] == '#circuit?s=' + sec and title in chip[1] and chip[2], (chip, title)
        await s.page.click('#panel .backchip')
        await s.page.wait_for_timeout(1500)
        top = await s.page.evaluate("(id) => document.getElementById(id).getBoundingClientRect().top", sec)
        assert 0 <= top < 200, top
        # no section known for a chapter never read: no chip
        await s.page.evaluate(GO, '#nuclear-sim')
        assert await s.page.evaluate("() => !document.querySelector('#panel .backchip')")
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_resume_offers_the_last_section():
    s = await open_page('home')
    try:
        await s.page.evaluate(GO, '#estat')
        assert await s.page.evaluate("() => !document.querySelector('#lec .resume')")   # first visit: nothing to resume
        sec = await s.page.evaluate("""async () => { const h = document.querySelectorAll('#lec h2')[3]; h.scrollIntoView();
            await new Promise(f => setTimeout(f, 400)); return h.id; }""")
        await s.page.evaluate(GO, '#home')
        await s.page.evaluate(GO, '#estat')
        r = await s.page.evaluate("() => { const a = document.querySelector('#lec .resume'); return a && [a.getAttribute('href'), a.textContent, scrollY]; }")
        assert r and r[0] == '#estat?s=' + sec and 'หัวข้อ 4' in r[1], r
        assert r[2] == 0, r                                                       # offered, not jumped to
        # the sim without a try link offers the same section
        await s.page.evaluate(GO, '#estat-sim')
        chip = await s.page.evaluate("() => document.querySelector('#panel .backchip').getAttribute('href')")
        assert chip == '#estat?s=' + sec, chip
        # arriving by a section link: no resume card
        await s.page.evaluate(GO, '#estat?s=s2')
        assert await s.page.evaluate("() => !document.querySelector('#lec .resume')")
        assert not s.errors, s.errors
    finally:
        await s.close()


run_tests(globals())
