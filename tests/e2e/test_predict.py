"""See before reading: every lecture section opens with a question whose answer waits behind a button, and the two long
chapters have rest points (sub-headings) listed in the section lists and remembered for "continue reading".
Run: python3 tests/e2e/test_predict.py [test_name ...]"""
from harness import open_page, run_tests

MODS = ['mech', 'thermo', 'waves', 'estat', 'circuit', 'particle', 'em', 'atom', 'nuclear']
GO = """async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 900)); }"""
LONG = {'estat', 'circuit'}                 # rest points in every section, each ending in "check your understanding"
SHOWN_FIRST = ['mech', 'thermo', 'waves']            # chapters written so that something you know or can see comes before every formula
SUBBED = LONG | set(SHOWN_FIRST)            # they have rest points too, one for each new idea


async def test_every_section_opens_with_a_guess():
    """Right after each heading: one question, 2-3 choices to commit to, and the answer kept back until then."""
    s = await open_page('home')
    try:
        seen, rights = 0, {}
        for mod in MODS:
            await s.page.evaluate(GO, '#' + mod)
            r = await s.page.evaluate("""() => [...document.querySelectorAll('#lec h2')].map(h => {
                const box = h.nextElementSibling, pa = box && box.querySelector('.pa'), q = box && box.querySelector('.pq');
                return { id: h.id, predict: !!box && box.classList.contains('predict'),
                         count: (() => { let n = 0; for (let el = h.nextElementSibling; el && el.tagName !== 'H2'; el = el.nextElementSibling) n += el.classList.contains('predict'); return n; })(),
                         q: q ? q.textContent.trim() : '', qVisible: !!q && q.checkVisibility(), aHidden: !!pa && !pa.checkVisibility(), why: pa ? pa.textContent.trim().length : 0,
                         tag: box ? (box.querySelector('.tag') || {}).textContent : '', right: +box.dataset.right,
                         opts: [...box.querySelectorAll('.guess-opts .opt > span:last-child')].map(o => o.textContent.trim()),
                         settled: box.querySelectorAll('.opt:disabled, .opt.right').length }; })""")
            for sec in r:
                assert sec['predict'] and sec['count'] == 1, (mod, sec)                     # right after the heading, once
                assert sec['q'].endswith('?') and sec['qVisible'] and sec['aHidden'] and sec['why'] > 20, (mod, sec)
                assert sec['tag'] == 'ทายก่อนอ่าน' and sec['settled'] == 0, (mod, sec)
                assert 2 <= len(sec['opts']) <= 3 and len(set(sec['opts'])) == len(sec['opts']) and all(sec['opts']), (mod, sec)
                assert 0 <= sec['right'] < len(sec['opts']), (mod, sec)
                rights[sec['right']] = rights.get(sec['right'], 0) + 1
                seen += 1
        assert seen == 45, seen
        assert max(rights.values()) <= 0.5 * seen, rights                                    # no position is a safe bet
        assert not s.errors, s.errors
    finally:
        await s.close()


CHOOSE = """async ([id, k]) => { const box = document.getElementById(id).nextElementSibling, right = +box.dataset.right, n = box.querySelectorAll('.opt').length;
    const pick = k === 'right' ? right : k === 'wrong' ? (right + 1) % n : -1;
    (pick < 0 ? box.querySelector('.guess-skip') : box.querySelectorAll('.opt')[pick]).click(); await new Promise(f => setTimeout(f, 60)); return pick; }"""
STATE = """(id) => { const box = document.getElementById(id).nextElementSibling, pa = box.querySelector('.pa'), os = [...box.querySelectorAll('.opt')];
    return { open: pa.checkVisibility(), focus: document.activeElement === pa, skip: !!box.querySelector('.guess-skip'), locked: os.every(o => o.disabled),
             right: os.findIndex(o => o.classList.contains('right')), sel: os.findIndex(o => o.classList.contains('sel')), bad: os.some(o => o.classList.contains('wrong')),
             verdict: pa.querySelectorAll('.guess-v').length === 1 && pa.querySelector('.guess-v').textContent, name: os[+box.dataset.right].querySelector('span:last-child').textContent }; }"""


async def test_choosing_opens_the_answer():
    """Right, wrong or skipped: the choices lock, the right one is marked and named, and nothing is painted as an error."""
    s = await open_page('waves')
    try:
        for sec, how, word in (('s1', 'right', 'ทายถูก'), ('s2', 'wrong', 'คำตอบคือ'), ('s3', 'skip', 'คำตอบคือ')):
            pick = await s.page.evaluate(CHOOSE, [sec, how])
            r = await s.page.evaluate(STATE, sec)
            assert r['open'] and r['focus'] and r['locked'] and not r['skip'] and not r['bad'], (how, r)
            assert r['sel'] == (pick if how == 'wrong' else -1), (how, r)
            assert r['verdict'].startswith(word) and r['name'] in r['verdict'], (how, r)
        assert not (await s.page.evaluate(STATE, 's4'))['open']                              # the others still wait
        # back from another page in the same session the answers are still open, said once
        await s.page.evaluate(GO, '#waves-sim')
        await s.page.evaluate(GO, '#waves')
        r = await s.page.evaluate(STATE, 's2')
        assert r['open'] and r['locked'] and r['verdict'].startswith('คำตอบคือ') and not r['focus'], r
        assert not (await s.page.evaluate(STATE, 's4'))['open']
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_guesses_fit_a_phone():
    s = await open_page('home', viewport=(360, 780))
    try:
        for mod in MODS:
            await s.page.evaluate(GO, '#' + mod)
            bad = await s.page.evaluate("""() => [...document.querySelectorAll('#lec .guess-opts .opt')].filter(o => { const r = o.getBoundingClientRect();
                return r.height < 44 || r.right > innerWidth || o.scrollWidth > o.clientWidth + 1; }).map(o => o.textContent)""")
            assert not bad, (mod, bad)
            assert await s.page.evaluate("() => document.documentElement.scrollWidth <= innerWidth"), mod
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
        assert marked == 13, marked
        # following it opens the sim with the try link's task card
        await s.page.evaluate(GO, '#particle')
        await s.page.evaluate(CHOOSE, ['s2', 'right'])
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
            if mod not in SUBBED:
                assert r['subs'] == [], (mod, r['subs'])
                continue
            per = {}
            for sid, parent, text in r['subs']:
                assert sid.startswith(parent) and len(sid) == len(parent) + 1, (mod, sid, parent)   # s3b sits in s3
                per.setdefault(parent, []).append(text)
            assert set(per) == set(r['secs']), (mod, per)                                     # every section has a rest point
            if mod in LONG:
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


async def test_something_you_know_before_every_formula():
    """The way in for someone new: in every section and rest point there is an everyday event in plain words before the first
    boxed formula, formulas are not piled into one block, and the symbols it introduces come with how to read them."""
    s = await open_page('mech')
    try:
        for mod, n, reads in (('mech', 8, ('อ่านว่า ทีตา', 'ซิกมา', 'อ่านว่า มิว', 'อ่านว่า เดลตา')), ('thermo', 10, ('อ่านว่า โร', 'อ่านว่า อีตา')),
                              ('waves', 11, ('อ่านว่า แลมบ์ดา',))):
            r = await s.page.evaluate("""(mod) => { const parts = [];
            const tpl = document.getElementById('lec-' + mod).content;
            for (const h of tpl.querySelectorAll('h2, h3.sub')) { let plain = 0, eq = false;
                for (let el = h.nextElementSibling; el && !el.matches('h2, h3.sub, .sumbox'); el = el.nextElementSibling) {
                    if (el.matches('.eq')) { eq = true; break; }
                    if (el.matches('p, ul') && !el.querySelector('a.try')) plain += el.textContent.replace(/\\\\\\(.*?\\\\\\)/g, '').trim().length; }
                parts.push([h.id, plain, eq]); }
            return { parts, text: tpl.textContent, most: Math.max(...[...tpl.querySelectorAll('.eq')].map(e => e.textContent.split('\\\\[').length - 1)) }; }""", mod)
            with_eq = [p for p in r['parts'] if p[2]]
            assert len(with_eq) >= n, (mod, r['parts'])
            assert all(p[1] >= 130 for p in with_eq), (mod, with_eq)
            assert r['most'] <= 3, (mod, r['most'])
            for how in reads:
                assert r['text'].count(how) == 1, (mod, how)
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
        await s.page.wait_for_function("() => localStorage.einstein_sub_circuit === '\"s5c\"'", timeout=15000)
        await s.page.evaluate(GO, '#home')
        await s.page.evaluate(GO, '#circuit')
        r = await s.page.evaluate("() => { const a = document.querySelector('#lec .resume'); return a && [a.getAttribute('href'), a.textContent]; }")
        assert r and r[0] == '#circuit?s=s5c' and 'หัวข้อ 5' in r[1] and 'วงจร RC' in r[1], r
        # the lists open only the section being read: its own rest points, nobody else's
        await s.page.evaluate(GO, '#circuit?s=s5c')
        for box in ('#tocl', '#secmenu'):
            r = await s.page.evaluate("(q) => [...document.querySelectorAll(q + ' a.toc-sub')].map(a => [a.dataset.t, getComputedStyle(a).display !== 'none'])", box)
            assert {t[:2] for t, on in r if on} == {'s5'} and [t for t, on in r if t[:2] == 's5' and not on] == [] and len(r) > 8, (box, r)
        # the sim's way back still names the section, not the rest point
        await s.page.evaluate(GO, '#circuit-sim')
        assert await s.page.evaluate("() => document.querySelector('#panel .backchip').getAttribute('href')") == '#circuit?s=s5'
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_contents_list_stays_short():
    """However long the chapter, the contents list shows its sections, the open one's rest points and the summary."""
    s = await open_page('home', viewport=(1280, 800))
    try:
        for mod in MODS:
            await s.page.evaluate(GO, '#' + mod)
            for sec in await s.page.evaluate("() => [...document.querySelectorAll('#lec h2')].map(h => h.id)"):
                r = await s.page.evaluate("""async (id) => { document.getElementById(id).scrollIntoView(); await new Promise(f => setTimeout(f, 120));
                    const seen = [...document.querySelectorAll('#tocl a')].filter(a => a.checkVisibility()), names = seen.map(a => a.firstElementChild.textContent);
                    return { n: seen.length, dup: names.length - new Set(names).size, bottom: document.querySelector('.toc').getBoundingClientRect().bottom }; }""", sec)
                assert r['n'] <= 11 and r['dup'] == 0 and r['bottom'] <= 800, (mod, sec, r)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_each_kind_of_box_has_its_own_look():
    """Guess, formula, worked example, Feynman box and misconception never share a fill-and-outline, in either theme; the
    guess is the one in the chapter's colour, and a link card keeps its words in one piece."""
    for theme in ('light', 'dark'):
        s = await open_page('mech', init_script="localStorage.setItem('einstein_theme', '\"%s\"')" % theme)
        try:
            r = await s.page.evaluate("""() => { const look = q => { const c = getComputedStyle(document.querySelector('#lec ' + q));
                    return [c.backgroundColor, c.borderTopStyle === 'none' || c.borderTopWidth === '0px' ? '-' : c.borderTopStyle, c.borderLeftWidth === '0px' ? 'open' : 'closed'].join(' '); };
                const probe = document.createElement('i'); probe.style.background = 'var(--msoft)'; document.querySelector('#lec').append(probe);
                return { looks: ['.predict', '.eq', '.wx', '.feyn', '.check'].map(look), guess: getComputedStyle(document.querySelector('#lec .predict')).backgroundColor, tint: getComputedStyle(probe).backgroundColor }; }""")
            assert len(set(r['looks'])) == 5, (theme, r)
            assert r['guess'] == r['tint'] and sum(r['tint'] in x for x in r['looks']) == 1, (theme, r)
            for mod in MODS:
                await s.page.evaluate(GO, '#' + mod)
                kids = await s.page.evaluate("() => [...document.querySelectorAll('#lec a.try')].map(a => [...a.childNodes].filter(n => n.nodeType === 1 || n.textContent.trim()).length)")
                assert kids and set(kids) == {1}, (mod, kids)
            assert not s.errors, s.errors
        finally:
            await s.close()


run_tests(globals())
