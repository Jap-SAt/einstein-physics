"""See before reading: every lecture section opens with a question whose answer waits behind a button, and the two long
chapters have rest points (sub-headings) listed in the section lists and remembered for "continue reading".
Run: python3 tests/e2e/test_predict.py [test_name ...]"""
from harness import open_page, run_tests

MODS = ['mech', 'thermo', 'waves', 'estat', 'circuit', 'particle', 'em', 'atom', 'nuclear']
GO = """async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 900)); }"""
LONG = {'estat', 'circuit'}


async def test_every_section_opens_with_a_question():
    s = await open_page('home')
    try:
        seen = 0
        for mod in MODS:
            await s.page.evaluate(GO, '#' + mod)
            r = await s.page.evaluate("""() => [...document.querySelectorAll('#lec h2')].map(h => {
                const box = h.nextElementSibling, pa = box && box.querySelector('.pa'), q = box && box.querySelector('.pq');
                return { id: h.id, predict: !!box && box.classList.contains('predict'),
                         count: (() => { let n = 0; for (let el = h.nextElementSibling; el && el.tagName !== 'H2'; el = el.nextElementSibling) n += el.classList.contains('predict'); return n; })(),
                         q: q ? q.textContent.trim() : '', qVisible: !!q && q.checkVisibility(), aHidden: !!pa && !pa.checkVisibility(),
                         tag: box ? (box.querySelector('.tag') || {}).textContent : '', btn: !!box && !!box.querySelector('.predict-btn') }; })""")
            for sec in r:
                assert sec['predict'] and sec['count'] == 1, (mod, sec)                     # right after the heading, once
                assert sec['q'].endswith('?') and sec['qVisible'] and sec['aHidden'], (mod, sec)
                assert sec['tag'] == 'ทายก่อนอ่าน' and sec['btn'], (mod, sec)
                seen += 1
        assert seen == 45, seen
        # the button reveals the answer, then gets out of the way
        await s.page.evaluate(GO, '#waves')
        r = await s.page.evaluate("""async () => { const box = document.querySelector('#lec .predict'), b = box.querySelector('.predict-btn'), pa = box.querySelector('.pa');
            const ctl = b.getAttribute('aria-controls') === pa.id && b.getAttribute('aria-expanded') === 'false';
            b.click(); await new Promise(f => setTimeout(f, 50));
            return [ctl, pa.checkVisibility(), !box.querySelector('.predict-btn'), document.activeElement === pa]; }""")
        assert r == [True, True, True, True], r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_see_it_links_only_where_the_sim_shows_it():
    s = await open_page('home')
    try:
        marked = 0
        for mod in MODS:
            await s.page.evaluate(GO, '#' + mod)
            r = await s.page.evaluate("""() => [...document.querySelectorAll('#lec .predict')].map(box => {
                const h = box.previousElementSibling; let t = null;
                for (let el = box.nextElementSibling; el && el.tagName !== 'H2' && !el.classList.contains('nextcards'); el = el.nextElementSibling) {
                    t = el.matches('a.try') ? el : el.querySelector('a.try'); if (t) break; }
                const see = box.querySelector('.predict-try');
                return { sec: h.id, marked: box.hasAttribute('data-see'), see: see && see.getAttribute('href'), first: t && t.getAttribute('href') }; })""")
            for x in r:
                if x['marked']:
                    marked += 1
                    assert x['first'] and x['see'] == x['first'], (mod, x)                  # the section's own try link, with from= and t=
                    assert ('from=' + x['sec']) in x['see'], (mod, x)
                else:
                    assert x['see'] is None, (mod, x)
        assert marked == 14, marked
        # following it opens the sim with the try link's task card
        await s.page.evaluate(GO, '#particle')
        await s.page.evaluate("() => document.querySelector('#s2').nextElementSibling.querySelector('.predict-btn').click()")
        await s.page.click('#s2 + .predict .predict-try')
        await s.page.wait_for_timeout(1500)
        r = await s.page.evaluate("() => [location.hash.split('?')[0], !!document.querySelector('#panel .mission')]")
        assert r == ['#particle-sim', True], r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_long_chapters_have_rest_points():
    s = await open_page('home')
    try:
        for mod in MODS:
            await s.page.evaluate(GO, '#' + mod)
            r = await s.page.evaluate("""() => {
                const hs = [...document.querySelectorAll('#lec h2')], subs = [...document.querySelectorAll('#lec h3.sub')];
                const parent = el => hs.filter(h => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).pop().id;
                const toc = [...document.querySelectorAll('#tocl a')].map(a => [a.dataset.t, a.classList.contains('toc-sub')]);
                const menu = [...document.querySelectorAll('#secmenu a')].map(a => a.dataset.t);
                return { secs: hs.map(h => h.id), subs: subs.map(h => [h.id, parent(h), h.textContent]), toc, menu,
                         checkFirst: subs.filter(h => h.textContent.startsWith('ตรวจความเข้าใจ')).every(h => { const n = h.nextElementSibling; return n && n.classList.contains('check'); }) }; }""")
            if mod not in LONG:
                assert r['subs'] == [], (mod, r['subs'])
                continue
            per = {}
            for sid, parent, text in r['subs']:
                assert sid.startswith(parent) and len(sid) == len(parent) + 1, (mod, sid, parent)   # s3b sits in s3
                per.setdefault(parent, []).append(text)
            assert set(per) == set(r['secs']), (mod, per)                                     # every section has a rest point
            assert all(t[-1].startswith('ตรวจความเข้าใจ') for t in per.values()), (mod, per)    # ...ending at "check your understanding"
            assert r['checkFirst'], mod
            # sub entries follow their own section in the TOC and the phone menu
            order = [t for t, _ in r['toc'] if t != 'sum']
            want = []
            for sid in r['secs']:
                want += [sid] + [x[0] for x in r['subs'] if x[1] == sid]
            assert order == want and [t for t in r['menu'] if t != 'sum'] == want, (mod, order, want)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_rest_point_links_and_resume():
    s = await open_page('circuit?s=s5c', viewport=(390, 844))
    try:
        await s.page.wait_for_timeout(1500)
        r = await s.page.evaluate("""() => ({ top: document.getElementById('s5c').getBoundingClientRect().top,
            bar: document.querySelector('.secbar').getBoundingClientRect().bottom,
            on: [...document.querySelectorAll('#secmenu a.on')].map(a => a.dataset.t) })""")
        assert r['bar'] <= r['top'] < r['bar'] + 120, r                    # not hidden under the sticky bars
        assert r['on'] == ['s5', 's5c'], r                                   # section and rest point both marked
        await s.page.evaluate("() => window.scrollBy(0, 40)")               # a little reading
        await s.page.wait_for_timeout(300)
        await s.page.evaluate(GO, '#home')
        await s.page.evaluate(GO, '#circuit')
        r = await s.page.evaluate("() => { const a = document.querySelector('#lec .resume'); return a && [a.getAttribute('href'), a.textContent]; }")
        assert r and r[0] == '#circuit?s=s5c' and 'หัวข้อ 5' in r[1] and 'วงจร RC' in r[1], r
        # the sim's way back still names the section, not the rest point
        await s.page.evaluate(GO, '#circuit-sim')
        assert await s.page.evaluate("() => document.querySelector('#panel .backchip').getAttribute('href')") == '#circuit?s=s5'
        assert not s.errors, s.errors
    finally:
        await s.close()


run_tests(globals())
