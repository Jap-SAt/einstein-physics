"""Lighter lectures: extra misconception boxes fold, the formula summary has a place in the section lists,
and the home cards say how long each chapter takes.
Run: python3 tests/e2e/test_distill.py [test_name ...]"""
from harness import open_page, run_tests

MODS = ['mech', 'thermo', 'waves', 'estat', 'circuit', 'particle', 'em', 'atom', 'nuclear']
GO = """async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 900)); }"""


async def test_extra_misconceptions_fold():
    s = await open_page('home')
    try:
        total_open = total_fold = 0
        for mod in MODS:
            await s.page.evaluate(GO, '#' + mod)
            secs = await s.page.evaluate("""() => {
                const out = []; let cur = null;
                for (const el of document.querySelector('#lec').children) {
                    if (el.tagName === 'H2') { cur = { id: el.id, open: 0, fold: [] }; out.push(cur); continue; }
                    if (!cur || !el.classList.contains('check')) continue;
                    if (el.tagName === 'DETAILS') cur.fold.push({ open: el.open, q: el.querySelector('.cf-q').textContent.trim(),
                                                                 fix: !!el.querySelector(':scope > p.ok'), x: !!el.querySelector('p.x') });
                    else cur.open++;
                }
                return out; }""")
            for sec in secs:
                n = sec['open'] + len(sec['fold'])
                assert sec['open'] == (1 if n else 0), (mod, sec)                 # the first box stays open
                for f in sec['fold']:
                    assert not f['open'] and f['q'] and f['fix'] and not f['x'], (mod, sec)  # the wrong idea is the summary
                total_open += sec['open']; total_fold += len(sec['fold'])
        assert total_open + total_fold == 46 and total_fold > 0, (total_open, total_fold)   # no box lost
        # opening a fold shows the fix
        await s.page.evaluate(GO, '#circuit')
        r = await s.page.evaluate("""async () => { const d = document.querySelector('#lec details.check-fold'); const p = d.querySelector('p.ok');
            const before = p.checkVisibility(); d.querySelector('summary').click(); await new Promise(f => setTimeout(f, 50));
            return [before, p.checkVisibility(), d.open]; }""")
        assert r == [False, True, True], r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_summary_in_section_lists():
    s = await open_page('home')
    try:
        for mod in MODS:
            await s.page.evaluate(GO, '#' + mod)
            r = await s.page.evaluate("""() => [...document.querySelectorAll('.toc a, .secmenu a')].filter(a => a.dataset.t === 'sum').map(a => [a.getAttribute('href'), a.textContent])""")
            assert len(r) == 2 and all(h == '#%s?s=sum' % mod and 'สูตรสำคัญ' in t for h, t in r), (mod, r)
        await s.page.click('.toc a[data-t="sum"]')
        await s.page.wait_for_timeout(1200)
        r = await s.page.evaluate("() => ({ top: document.getElementById('sum').getBoundingClientRect().top, on: document.querySelector('.toc a.on').dataset.t, hash: location.hash })")
        assert 0 <= r['top'] < 200 and r['on'] == 'sum' and r['hash'] == '#nuclear?s=sum', r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_summary_link_and_section_bar_on_phone():
    s = await open_page('circuit?s=sum', viewport=(390, 844))
    try:
        await s.page.wait_for_timeout(1500)
        r = await s.page.evaluate("""() => ({ top: document.getElementById('sum').getBoundingClientRect().top,
            n: document.getElementById('sbN').textContent, t: document.getElementById('sbT').textContent,
            bar: document.querySelector('.secbar').getBoundingClientRect().bottom })""")
        assert r['n'] == 'สรุป' and r['t'] == 'สูตรสำคัญ', r
        assert r['bar'] <= r['top'] < r['bar'] + 120, r                      # not hidden under the sticky bars
        # back up into a section: the bar names it again, and the summary is not remembered as a reading place
        await s.page.evaluate("() => { document.getElementById('s2').scrollIntoView(); }")
        await s.page.wait_for_timeout(400)
        assert await s.page.evaluate("() => document.getElementById('sbN').textContent") == '2/5'
        await s.page.evaluate("() => { document.getElementById('sum').scrollIntoView(); }")
        await s.page.wait_for_timeout(400)
        assert await s.page.evaluate("() => JSON.parse(localStorage.getItem('einstein_sec_circuit'))") == 's2'
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_home_cards_show_minutes():
    s = await open_page('home')
    try:
        home = await s.page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('a.pick')].map(a =>
            [a.getAttribute('href').slice(1), a.querySelector('.mins').textContent]))""")
        for mod in MODS:
            await s.page.evaluate(GO, '#' + mod)
            toc = await s.page.evaluate("() => document.querySelector('.toc .kicker').textContent")
            n = toc.split('~')[1].split(' ')[0]
            assert home[mod] == '~%s นาที' % n, (mod, home[mod], toc)
        assert not s.errors, s.errors
    finally:
        await s.close()


run_tests(globals())
