"""Simulations on a phone: the scene is not covered, everything to press is big enough for a finger, and a simulation opened
from its tab starts with a question whose answer is what its own numbers show.
Run: python3 tests/e2e/test_phone_sims.py [test_name ...]"""
from harness import open_page, run_tests

MODS = ['mech', 'thermo', 'waves', 'estat', 'circuit', 'particle', 'em', 'atom', 'nuclear']
GO = """async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 900)); }"""
SET = """([label, x]) => { const c = [...document.querySelectorAll('#panel .ctl')].find(c => c.style.display !== 'none' && c.querySelector('label') && c.querySelector('label').textContent.trim() === label);
    const el = c.querySelector('input'); el.value = x; el.dispatchEvent(new Event('input', { bubbles: true })); return c.querySelector('.ctl-val').textContent; }"""
BAR = """() => Object.fromEntries([...document.querySelectorAll('.sim-strip [data-k]')].map(e => [e.dataset.k, e.textContent.replace('−', '-')]))"""
PRESS = """(t) => [...document.querySelectorAll('#panel button')].find(b => b.textContent.includes(t)).click()"""


def num(t):
    """'6.31 × 10⁻⁷ m' → 6.31e-7"""
    sup = str.maketrans('⁰¹²³⁴⁵⁶⁷⁸⁹⁻', '0123456789-')
    parts = t.replace(',', '').split()
    x = float(parts[0])
    return x * 10 ** int(parts[2][2:].translate(sup)) if len(parts) > 2 and parts[1] == '×' else x


async def test_nothing_small_to_press():
    s = await open_page('home', viewport=(390, 844))
    try:
        for mod in MODS:
            await s.page.evaluate(GO, '#%s-sim' % mod)
            r = await s.page.evaluate("""() => { document.querySelectorAll('#panel details').forEach(d => { d.open = true; }); const out = [];
                document.querySelectorAll('.tabs a, #simwrap button, #simwrap a, #simwrap summary, #simwrap label.chk, #simwrap input[type=range]').forEach(e => {
                    if (!e.checkVisibility()) return; const b = e.getBoundingClientRect(); if (b.height < 43.5 || b.width < 43.5) out.push([e.className || e.tagName, e.textContent.slice(0, 20), b.width, b.height]); });
                return { out, w: document.documentElement.scrollWidth }; }""")
            assert not r['out'] and r['w'] <= 390, (mod, r)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_chapter_name_is_whole():
    """The phone header gives the chapter one line, number and name, and never cuts the name."""
    for w in (360, 390):
        s = await open_page('home', viewport=(w, 780))
        try:
            for mod in MODS:
                await s.page.evaluate(GO.replace('900', '250'), '#' + mod)
                r = await s.page.evaluate("""() => { const t = document.querySelector('.chp-name').lastElementChild, n = document.querySelector('.chp-name');
                    return { cut: t.scrollWidth > t.clientWidth + 1, lines: n.getBoundingClientRect().height < 32, text: n.innerText }; }""")
                assert not r['cut'] and r['lines'] and 'บทที่' in r['text'], (w, mod, r)
            assert not s.errors, s.errors
        finally:
            await s.close()


async def test_the_scene_is_left_clear():
    """At rest only the pause button and, for a few seconds, the gesture hint lie on the scene. Turning the view brings the
    way back; on a phone the first touch takes the hint away and the zoom is never printed over the scene."""
    for vp in ((390, 844), (1280, 800)):
        s = await open_page('mech-sim', viewport=vp)
        try:
            phone = vp[0] < 900
            see = """() => Object.fromEntries(['#tPlay', '#tReset', '.zoomtag', '.sim-hint'].map(q => [q, document.querySelector(q).checkVisibility({ checkOpacity: true })]))"""
            await s.page.wait_for_timeout(900)
            assert await s.page.evaluate(see) == {'#tPlay': True, '#tReset': False, '.zoomtag': False, '.sim-hint': True}, vp
            b = await s.page.evaluate("() => { const r = document.querySelector('#stage canvas').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }")
            await s.page.mouse.move(*b)
            await s.page.mouse.down()
            await s.page.mouse.move(b[0] + 90, b[1] + 20, steps=5)
            await s.page.mouse.up()
            await s.page.mouse.wheel(0, -400)
            await s.page.wait_for_function("() => document.querySelector('#stage').classList.contains('moved')", timeout=15000)
            await s.page.wait_for_timeout(900)
            r = await s.page.evaluate(see)
            assert r == {'#tPlay': True, '#tReset': True, '.zoomtag': not phone, '.sim-hint': not phone}, (vp, r)
            # the hint's words are still there, in the fold at the foot of the panel
            assert await s.page.evaluate("() => document.querySelector('.viewfold .note').textContent.includes(document.querySelector('.sim-hint').textContent)")
            assert not await s.page.evaluate("() => document.querySelector('.viewfold').open")
            await s.page.click('#tReset')
            await s.page.wait_for_function("() => !document.querySelector('#stage').classList.contains('moved')", timeout=15000)
            assert await s.page.evaluate("() => document.activeElement.id") == 'tPlay'           # the button leaves; the keyboard does not get lost
            assert not s.errors, s.errors
        finally:
            await s.close()
    # without touching anything, the hint goes by itself on a phone
    s = await open_page('em-sim', viewport=(390, 844))
    try:
        await s.page.wait_for_function("() => document.querySelector('.sim-hint').classList.contains('gone')", timeout=12000)
    finally:
        await s.close()


async def test_every_sim_opens_with_something_to_try():
    s = await open_page('home', viewport=(390, 844))
    try:
        for mod in MODS:
            await s.page.evaluate(GO, '#%s-sim' % mod)
            r = await s.page.evaluate("""() => { const m = document.querySelector('#panel .mission.starter'), b = m && m.getBoundingClientRect();
                return m && { first: m === document.querySelector('#panel').firstElementChild, q: m.querySelector('.mission-t').textContent,
                              a: m.querySelector('.mission-ans p').textContent, shut: !m.querySelector('details').open,
                              whole: b.bottom <= innerHeight, ctl: [...document.querySelectorAll('#panel .seg, #panel input[type=range], #panel .lv')].find(e => e.checkVisibility()).getBoundingClientRect().top < innerHeight }; }""")
            assert r and r['first'] and r['whole'] and r['ctl'] and r['shut'], (mod, r)            # all of it on the first screen, with the first control below; the answer folded
            assert r['q'].endswith('?') and len(r['a']) > 40, (mod, r)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_the_atom_can_be_read_and_tapped_on_a_phone():
    """The orbits n = 1 to 4 fill the stage, each named in letters big enough to read; tapping a name or the orbit itself moves the
    electron there; n = 6 makes the view step back by itself (the learner has not moved it) and n = 2 brings it in again; the light's
    colour is named beside its wavelength."""
    s = await open_page('atom-sim', viewport=(390, 844))
    ev = s.page.evaluate
    ORB = "() => __atom.orbits()"
    SETTLED = """(n) => { const on = document.querySelector('.lv.on'); return on && on.dataset.n === n && !document.querySelector('.lv[data-n="1"]').disabled; }"""
    try:
        await s.page.wait_for_function("() => window.__atom && __atom.orbits()[3].near && __atom.orbits()[3].near[1] !== 0", timeout=15000)
        box = await ev("() => { const r = document.querySelector('#stage canvas').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }")
        inside = lambda p, m: abs(p[0]) < box[2] / 2 - m and abs(p[1]) < box[3] / 2 - m
        o = await ev(ORB)
        for x in o[:4]:
            assert x['named'] and x['h'] >= 18 and inside(x['near'], 4) and inside(x['name'], 10), x          # 13 px letters and their margin
        shown = [x for x in o if x['named'] and inside(x['name'], 0)]
        for i, a in enumerate(shown):
            for b in shown[i + 1:]:
                assert abs(a['name'][0] - b['name'][0]) > (a['w'] + b['w']) / 2 - 8 or abs(a['name'][1] - b['name'][1]) > (a['h'] + b['h']) / 2 - 6, (a, b)
        at = lambda p: s.page.mouse.click(box[0] + box[2] / 2 + p[0], box[1] + box[3] / 2 - p[1])
        await at(o[2]['name'])                                                           # the name "n = 3"
        await s.page.wait_for_function(SETTLED, arg='3', timeout=30000)
        await at((await ev(ORB))[1]['near'])                                             # the orbit n = 2 itself
        await s.page.wait_for_function(SETTLED, arg='2', timeout=30000)
        b = await ev(BAR)
        assert b['tr'].startswith('3') and abs(num(b['lam']) - 656) < 1.5 and b['lam'].endswith('แดง'), b
        assert await ev("() => getComputedStyle(document.querySelector('.sim-strip [data-k=lam] .sw')).backgroundColor") == 'rgb(255, 0, 0)'
        await ev("() => document.querySelector('.lv[data-n=\"6\"]').click()")
        await s.page.wait_for_function(SETTLED, arg='6', timeout=30000)
        far = "(n) => { const p = __atom.orbits()[n - 1].near, c = document.querySelector('#stage canvas'); return Math.abs(p[1]) < c.clientHeight / 2 - 4; }"
        await s.page.wait_for_function(far, arg=6, timeout=15000)
        assert await ev("() => [document.querySelector('#stage').classList.contains('moved'), document.querySelector('.zoomtag').hidden]") == [False, True]
        await ev("() => document.querySelector('.lv[data-n=\"2\"]').click()")
        await s.page.wait_for_function(SETTLED, arg='2', timeout=30000)
        await s.page.wait_for_function("(f) => !eval(f)(5) && eval(f)(4)", arg=far, timeout=20000)             # back to n = 1 to 4
        assert not await ev("() => document.querySelector('#stage').classList.contains('moved')")
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_the_innermost_name_keeps_off_the_nucleus():
    """Seen from above, the first orbit is so flat that a name hung under it lies on the nucleus and in the electron's path, so
    "n = 1" goes at the orbit's right instead: on a laptop, a tablet and a phone it is named, and its box stays clear of the
    nucleus and of the electron (its size taken all the way round the orbit), and of every other name."""
    for vp in ((1280, 800), (768, 1024), (390, 844)):
        s = await open_page('atom-sim', viewport=vp)
        try:
            await s.page.wait_for_function("() => window.__atom && __atom.orbits()[3].near && __atom.orbits()[3].near[1] !== 0", timeout=15000)
            await s.page.wait_for_timeout(300)
            o, (cx, cy, r), path = await s.page.evaluate("() => [__atom.orbits(), __atom.core(), __atom.path(1)]")
            one = o[0]
            assert one['named'], (vp, one)
            for (px, py) in [(cx, cy)] + path:              # r is the electron's radius on screen; the nucleus is smaller
                dx = max(abs(one['name'][0] - px) - one['w'] / 2, 0)
                dy = max(abs(one['name'][1] - py) - one['h'] / 2, 0)
                assert dx * dx + dy * dy > r * r, (vp, one, [px, py, r])
            for b in o[1:]:
                if b['named']:
                    assert abs(one['name'][0] - b['name'][0]) >= (one['w'] + b['w']) / 2 or abs(one['name'][1] - b['name'][1]) >= (one['h'] + b['h']) / 2, (vp, one, b)
            assert not s.errors, s.errors
        finally:
            await s.close()


async def test_starter_answers_are_what_the_sim_shows():
    """Do what each starter says and read the bar: the numbers in the folded answers are the simulation's own."""
    s = await open_page('home')
    ev = s.page.evaluate
    try:
        await ev(GO, '#mech-sim')
        rng = {}
        for th in (15, 30, 40, 45, 50, 60, 75):
            await ev(SET, ['มุมยิง θ', th]); rng[th] = num((await ev(BAR))['R'])
        assert max(rng, key=rng.get) == 45 and abs(rng[30] - rng[60]) < 0.02, rng

        await ev(GO, '#thermo-sim')
        a = await ev(BAR); await ev(PRESS, 'He'); await s.page.wait_for_timeout(1500); b = await ev(BAR)
        assert 2.45 < num(b['vrms']) / num(a['vrms']) < 2.8 and abs(num(b['ek']) / num(a['ek']) - 1) < 0.05, (a, b)

        await ev(GO, '#waves-sim')
        a = await ev(BAR); assert await ev(SET, ['ระยะห่างแหล่ง d', 20]) == '20.0 cm'; b = await ev(BAR)
        assert num(b['nn']) > num(a['nn']) > 0, (a, b)

        await ev(GO, '#estat-sim')
        async def tap(x, z):
            p = await ev("([x, z]) => { const p = __ef.screenOfPointFresh(x, z), r = document.querySelector('#stage canvas').getBoundingClientRect(); return Array.isArray(p) ? p : [p.x, p.y]; }", [x, z])
            await s.page.mouse.click(*p); await s.page.wait_for_timeout(400)
            return (await ev(BAR))
        plus, minus, mid = await tap(-5, 2.5), await tap(5, 2.5), await tap(0, 3)
        assert not plus['V'].startswith('-') and num(plus['V']) > 0 and minus['V'].startswith('-'), (plus, minus)
        assert abs(num(mid['V'])) < 0.05 * num(plus['V']) and num(mid['E']) > 0, (plus, mid)

        await ev(GO, '#circuit-sim')
        a = await ev(BAR); await ev(SET, ['ความต้านทาน R', 0]); b = await ev(BAR)
        assert [a['It'], b['It'], a['Rt'], b['Rt']] == ['4.80 A', '8.00 A', '2.00 Ω', '1.00 Ω'], (a, b)

        await ev(GO, '#particle-sim')
        a = await ev(BAR); await ev(SET, ['อัตราเร็ว v', 10]); b = await ev(BAR)
        assert abs(num(b['r']) / num(a['r']) - 2) < 0.02 and a['T'] == b['T'], (a, b)

        await ev(GO, '#em-sim')
        speed = "() => document.querySelector('#panel .ro [data-k=ratio]').textContent"
        await ev(PRESS, 'แดง'); a = await ev(BAR); await s.page.wait_for_timeout(600); c1 = await ev(speed)
        await ev(PRESS, 'ม่วง'); b = await ev(BAR); await s.page.wait_for_timeout(600); c2 = await ev(speed)
        assert c1 == c2 and abs(num(c1) / 2.998e8 - 1) < 1e-3, (c1, c2)
        assert a['f'].split()[-1] == b['f'].split()[-1] and num(b['f']) > num(a['f']), (a, b)

        await ev(GO, '#atom-sim')
        await ev("() => document.querySelector('.lv[data-n=\"3\"]').click()")
        await s.page.wait_for_function("() => document.querySelector('.lv.on') && document.querySelector('.lv.on').dataset.n === '3' && !document.querySelector('.lv[data-n=\"2\"]').disabled", timeout=30000)
        await ev("() => document.querySelector('.lv[data-n=\"2\"]').click()")
        await s.page.wait_for_function("() => document.querySelector('.sim-strip [data-k=tr]').textContent.startsWith('3')", timeout=30000)
        b = await ev(BAR)
        assert abs(num(b['lam']) - 656) < 1.5 and abs(num(b['dE']) - 1.89) < 0.005, b

        await ev(GO, '#nuclear-sim')
        assert await ev(SET, ['ความเร็วเวลา', 4]) == '×4.00'
        await ev(PRESS, 'เริ่มใหม่')
        left = []
        for t in (4, 8):
            left.append(await (await s.page.wait_for_function("""(t) => { const g = k => parseFloat(document.querySelector(`.sim-strip [data-k=${k}]`).textContent); return g('t') >= t && g('t') < t + 1 && [g('t'), g('N')]; }""", arg=t, timeout=60000)).json_value())
        assert 380 < left[0][1] < 580 and 150 < left[1][1] < 320, left
        assert not s.errors, s.errors
    finally:
        await s.close()


run_tests(globals())
