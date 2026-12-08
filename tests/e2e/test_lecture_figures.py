"""Browser tests for lecture figures and the simulation try-cards.
Run: python3 tests/e2e/test_lecture_figures.py [test_name ...]"""
from harness import open_page, run_tests


FIGURED = {'mech': 6, 'thermo': 5, 'waves': 5, 'estat': 5, 'circuit': 5, 'particle': 4, 'em': 5, 'atom': 5, 'nuclear': 5}   # sections per chapter: each carries a figure
MORE = {'mech': [2, 1, 1, 3, 2, 2], 'thermo': [3, 1, 2, 2, 2], 'waves': [2, 3, 4, 2, 2]}   # ...and the chapters rewritten to show before they calculate draw more than one where an idea needs seeing first


async def test_figure_per_section():
    """Every section of an illustrated chapter carries a labelled figure with a caption."""
    for ch, n_sec in FIGURED.items():
        await check_figures(ch, n_sec)


async def check_figures(ch, n_sec):
    s = await open_page(ch)
    try:
        r = await s.page.evaluate("""() => [...document.querySelectorAll('#lec h2')].map(h => {
            let n = 0, ok = true;
            for (let el = h.nextElementSibling; el && el.tagName !== 'H2'; el = el.nextElementSibling)
                if (el.matches('figure.fig')) {
                    n++;
                    const svg = el.querySelector(':scope > svg');
                    ok = ok && !!svg && (svg.getAttribute('aria-label') || '').length > 20 && svg.getAttribute('role') === 'img'
                         && el.querySelector('figcaption').textContent.trim().length > 20;
                }
            return [h.id, n, ok];
        })""")
        assert [x[0] for x in r] == ['s%d' % i for i in range(1, n_sec + 1)], (ch, r)
        assert [x[1] for x in r] == MORE.get(ch, [1] * n_sec) and all(x[2] for x in r), (ch, r)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_figures_fit_phone_and_math_stays_inline():
    for ch in FIGURED:
        await check_fit(ch)


async def check_fit(ch):
    s = await open_page(ch, viewport=(390, 844))
    try:
        await s.page.wait_for_timeout(1500)   # MathJax
        r = await s.page.evaluate("""() => ({
            w: document.documentElement.scrollWidth,
            figs: [...document.querySelectorAll('.fig > svg')].map(e => e.getBoundingClientRect().width),
            capMath: [...document.querySelectorAll('.fig figcaption mjx-container svg')].map(e => e.getBoundingClientRect().height) })""")
        assert r['w'] <= 390, (ch, r)
        assert r['figs'] and all(0 < w <= 390 - 32 for w in r['figs']), r
        # figure CSS must not stretch MathJax's own <svg> inside captions to full width
        assert r['capMath'] and all(h < 40 for h in r['capMath']), r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_try_link_is_a_card():
    s = await open_page('mech')
    try:
        r = await s.page.evaluate("""() => { const a = document.querySelector('#lec a.try[href*="p=angle30"]'); const c = getComputedStyle(a);
            return { href: a.getAttribute('href'), display: c.display, border: c.borderTopWidth, h: a.getBoundingClientRect().height }; }""")
        assert r['href'].startswith('#mech-sim?p=angle30&from=s'), r
        assert r['display'] == 'flex' and r['border'] == '1px' and r['h'] >= 44, r
        await s.page.click('#lec a.try[href*="p=angle30"]')
        await s.page.wait_for_timeout(600)
        assert '#mech-sim?p=angle30&from=s' in s.page.url, s.page.url
    finally:
        await s.close()


async def test_figure_labels_stay_inside_their_frame():
    """Every label lies inside its figure's viewBox (figures draw with overflow: visible, so a label past the frame
    runs off a phone screen), and on a 390 px phone no label crosses the screen edge."""
    for vp in ((390, 844), (1440, 900)):
        s = await open_page('home', viewport=vp)
        try:
            for ch in FIGURED:
                await s.page.evaluate("async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 1200)); }", '#' + ch)
                bad = await s.page.evaluate("""() => { const out = [];
                    document.querySelectorAll('#lec .fig > svg').forEach((svg, i) => { const vb = svg.viewBox.baseVal;
                        svg.querySelectorAll('text').forEach(t => { const b = t.getBBox(), r = t.getBoundingClientRect(); if (!b.width) return;
                            if (b.x < vb.x - 0.5 || b.y < vb.y - 0.5 || b.x + b.width > vb.x + vb.width + 0.5 || b.y + b.height > vb.y + vb.height + 0.5)
                                out.push([i, t.textContent, 'outside viewBox']);
                            if (r.left < -0.5 || r.right > innerWidth + 0.5) out.push([i, t.textContent, 'off screen']); }); });
                    return out; }""")
                assert not bad, (vp, ch, bad)
            assert not s.errors, s.errors
        finally:
            await s.close()


async def test_drawings_stay_inside_their_frame():
    """Figures draw with overflow: visible, so a line, arrow or curve past the viewBox runs over the text beside it, or off a
    phone screen: every shape, stroke included, stays within 3 units of the frame. A curve meant to run on past the edge
    (alpha paths, field lines, ripples) is cut at the frame with a clip-path."""
    s = await open_page('home', viewport=(390, 844))
    try:
        for ch in FIGURED:
            await s.page.evaluate("async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 1200)); }", '#' + ch)
            bad = await s.page.evaluate("""() => { const out = [];
                document.querySelectorAll('#lec .fig > svg').forEach((svg, i) => { const vb = svg.viewBox.baseVal;
                    svg.querySelectorAll('*').forEach(e => {
                        if (e.closest('[clip-path], clipPath, defs, mask, marker, pattern, symbol') || !e.getBBox || ['g', 'tspan'].includes(e.tagName)) return;
                        let b; try { b = e.getBBox(); } catch (x) { return; }
                        if (!b.width && !b.height) return;
                        const h = e.tagName === 'text' ? 0 : (parseFloat(getComputedStyle(e).strokeWidth) || 0) / 2;
                        const d = Math.max(vb.x - b.x + h, b.x + b.width + h - vb.x - vb.width, vb.y - b.y + h, b.y + b.height + h - vb.y - vb.height);
                        if (d > 3) out.push([i, e.tagName, Math.round(d), e.outerHTML.slice(0, 90)]); }); });
                return out; }""")
            assert not bad, (ch, bad)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_formula_sets_wrap_on_phones():
    """A set of formulas wraps onto rows on a phone instead of running off; one still wider than the box scrolls inside
    it with its start visible, never cut off on the left."""
    s = await open_page('home', viewport=(390, 844))
    try:
        for ch in FIGURED:
            await s.page.evaluate("async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 3000)); }", '#' + ch)
            r = await s.page.evaluate("""() => [...document.querySelectorAll('#lec .eq')].map(e => {
                const kids = [...e.children], box = e.getBoundingClientRect();
                return { n: kids.length, rows: new Set(kids.map(k => Math.round(k.getBoundingClientRect().top))).size,
                         over: e.scrollWidth > e.clientWidth + 1, startVisible: kids.every(k => k.getBoundingClientRect().left >= box.left - 0.5),
                         text: e.textContent.slice(0, 30) }; })""")
            for x in r:
                assert x['startVisible'], (ch, x)                       # nothing hidden off the left edge
                if x['over']:
                    assert x['n'] == 1 or x['rows'] == x['n'], (ch, x)  # only a single formula too wide for any row may scroll
            many = [x for x in r if x['n'] >= 4]
            assert all(x['rows'] >= 2 for x in many), (ch, many)        # a long set really wraps
        assert not s.errors, s.errors
    finally:
        await s.close()


run_tests(globals())
