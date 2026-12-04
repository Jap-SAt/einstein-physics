"""Formulas on narrow screens: nothing a learner opens (solutions, hints, explanations, worked steps, answers) runs out of its
box, pages never scroll sideways, and a formula that fits is left whole.
Run: python3 tests/e2e/test_math_fit.py [test_name ...]"""
from harness import open_page, run_tests

MODS = ['mech', 'thermo', 'waves', 'estat', 'circuit', 'particle', 'em', 'atom', 'nuclear']
READY = "() => !!(window.MathJax && MathJax.typesetPromise)"
# formulas wider than the text block they sit in (display formulas scroll inside .eq and have their own test)
STICK = """const stick = root => [...document.querySelectorAll(root + ' mjx-container')].filter(e => !e.closest('.eq')).map(e => {
    let b = e.parentElement; while (getComputedStyle(b).display === 'inline') b = b.parentElement;
    return [Math.round(e.getBoundingClientRect().right - b.getBoundingClientRect().right), b.className || b.tagName, e.textContent.slice(0, 40)]; }).filter(x => x[0] > 1);"""
ITEM = """async ([m, id, type]) => { """ + STICK + """
    location.hash = '#' + m + '-quiz?i=' + id; await new Promise(f => setTimeout(f, 60)); await mathJobs;
    const hit = q => { const x = document.querySelector(q); if (x && !x.disabled) x.click(); };
    if (type === 'num') { for (let k = 0; k < 4; k++) hit('.px-hintbtn'); hit('.px-solbtn'); }
    else { const a = __px.current().a; [...document.querySelectorAll('.opt')].find(o => +o.dataset.oi !== a).click(); hit('.px-check'); }
    await new Promise(f => setTimeout(f, 20)); await mathJobs;
    const sol = document.querySelector('.px-solution'), n = sol && !sol.hidden ? sol.querySelectorAll('mjx-container').length : 1;
    return { id: __px.current().id, typeset: n, out: stick('.px-item'), w: document.documentElement.scrollWidth, broken: document.querySelectorAll('.px-item .mx').length }; }"""
LECTURE = """async (m) => { """ + STICK + """
    location.hash = '#' + m; await new Promise(f => setTimeout(f, 300)); await mathJobs;
    document.querySelectorAll('.guess-skip').forEach(x => x.click());
    for (let k = 0; k < 8; k++) document.querySelectorAll('.wx-next').forEach(x => x.click());
    document.querySelectorAll('#lec details').forEach(d => { d.open = true; });
    await new Promise(f => setTimeout(f, 250)); await mathJobs; await mathJobs;
    return { out: stick('#lec'), w: document.documentElement.scrollWidth, broken: document.querySelectorAll('#lec .mx').length,
        gaps: [...document.querySelectorAll('#lec .mx')].filter(x => [...x.childNodes].some(n => n.nodeType === 3 && n.textContent && !n.textContent.trim())).length }; }"""


async def test_solutions_are_whole_on_a_phone():
    for w in (390, 360):
        s = await open_page('home', viewport=(w, 800))
        try:
            await s.page.wait_for_function(READY, timeout=30000)
            n = broken = 0
            for m in MODS:
                for iid, typ in await s.page.evaluate("(m) => PRACTICE[m].map(x => [x.id, x.type])", m):
                    r = await s.page.evaluate(ITEM, [m, iid, typ])
                    assert r['id'] == iid and r['typeset'] > 0 and not r['out'] and r['w'] <= w, (w, iid, r)
                    n += 1; broken += r['broken']
            assert n == 180 and broken > 50, (n, broken)                    # it is the breaking that makes them fit
            assert not s.errors, s.errors
        finally:
            await s.close()


async def test_lectures_fit_with_everything_open():
    gaps = 0
    for w in (360, 320):
        s = await open_page('home', viewport=(w, 800))
        try:
            await s.page.wait_for_function(READY, timeout=30000)
            for m in MODS:
                r = await s.page.evaluate(LECTURE, m); gaps += r['gaps']
                assert not r['out'] and r['w'] <= w, (w, m, r)
                for tab in ('-sim', '-quiz'):
                    assert await s.page.evaluate("async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 250)); return document.documentElement.scrollWidth; }", '#' + m + tab) <= w, (w, m, tab)
            assert not s.errors, s.errors
        finally:
            await s.close()
    assert gaps > 0                                                         # "θ = 30°, g = 10": formulas parted at a comma keep a space between them


async def test_a_formula_that_fits_stays_whole():
    s = await open_page('mech', viewport=(1280, 800))
    try:
        await s.page.wait_for_function(READY, timeout=30000)
        assert (await s.page.evaluate(LECTURE, 'mech'))['broken'] == 0
        # a phone turned upright: what no longer fits is broken up then
        await s.page.set_viewport_size({'width': 360, 'height': 800})
        await s.page.wait_for_function("() => document.querySelectorAll('#lec .mx').length > 2", timeout=15000)
        r = await s.page.evaluate("async () => { await mathJobs; " + STICK + " return [stick('#lec'), document.documentElement.scrollWidth]; }")
        assert r == [[], 360], r
        # and back: one that was drawn smaller returns to its size
        await s.page.evaluate("async () => { const e = document.querySelector('#lec p mjx-container'); e.style.fontSize = '70%'; e.setAttribute('data-fit', ''); }")
        await s.page.set_viewport_size({'width': 1280, 'height': 800})
        await s.page.wait_for_function("() => !document.querySelector('mjx-container[data-fit]')", timeout=15000)
        assert not s.errors, s.errors
    finally:
        await s.close()


run_tests(globals())
