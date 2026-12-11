"""Browser tests for PracticeUI (Task 3). Run: python3 tests/e2e/test_practice_ui.py [test_name ...]"""
import os
from harness import open_page, run_tests

REC = "() => JSON.parse(localStorage.getItem('einstein_practice_mech') || 'null')"


async def start_level(s, level):
    await s.page.click(f'.px-row[data-level="{level}"] .px-go')
    await s.page.wait_for_selector('.px-item')


async def answer(s, text):
    await s.page.fill('.px-in', text)
    await s.page.click('.px-check')


async def fb_text(s):
    return await s.page.inner_text('.px-fb')


async def correct_value(s):
    return await s.page.evaluate("() => String(__px.current().answer)")


async def mcq_pick(s, right):
    """Pick the right (or a wrong) option of the current MCQ and check it; returns the picked original index."""
    oi = await s.page.evaluate("""(right) => { const it = __px.current();
        return right ? it.a : it.options.findIndex((o, k) => k !== it.a); }""", right)
    await s.page.click(f'.opt[data-oi="{oi}"]')
    await s.page.click('.px-check')
    return oi


async def test_level_map():
    s = await open_page('mech-quiz')
    try:
        r = await s.page.evaluate("""() => ({
          tab: document.querySelector('.tabs a.on').textContent,
          rows: [...document.querySelectorAll('.px-row')].map(r => ({
            name: r.querySelector('.px-lname').textContent.trim(),
            dots: r.querySelectorAll('.px-dot').length,
            colored: r.querySelectorAll('.px-dot.ok, .px-dot.okh, .px-dot.no').length,
            rec: !!r.querySelector('.px-rec') && r.querySelector('.px-rec').textContent.trim() })) })""")
        assert r['tab'] == 'แบบฝึกหัด', r
        names = [x['name'] for x in r['rows']]
        assert names == ['ระดับ 1 · เข้าใจแนวคิด', 'ระดับ 2 · คำนวณ', 'ระดับ 3 · โจทย์ประยุกต์'], names
        assert [x['dots'] for x in r['rows']] == [7, 7, 6], r
        assert all(x['colored'] == 0 for x in r['rows']), r
        assert [x['rec'] for x in r['rows']] == ['แนะนำ', False, False], r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_mcq_why():
    s = await open_page('mech-quiz')
    try:
        await start_level(s, 1)
        oi = await mcq_pick(s, False)
        await s.page.wait_for_timeout(300)
        it = await s.page.evaluate("() => { const it = __px.current(); return { id: it.id, why: it.options.map(o => o.why), e: it.e }; }")
        html = await s.page.inner_html('.px-fb')
        txt = await fb_text(s)
        assert 'ยังไม่ถูก' in txt, txt
        # plain-text prefix of the why/e strings (MathJax rewrites \( \) parts)
        why = it['why'][oi].split('\\(')[0][:25]
        e = it['e'].split('\\(')[0][:20]
        assert why and why in txt, (why, txt)
        assert e and e in txt, (e, txt)
        assert 'px-why' in html, html
        # the right answer's explanation sits in its own neutral box, not inside the red "wrong" panel
        assert await s.page.locator('.px-fb .fb.no .px-why').count() == 1
        assert await s.page.locator('.px-fb .fb.no .px-e').count() == 0
        assert await s.page.locator('.px-fb .fb.ans .px-e').count() == 1
        rec = await s.page.evaluate(REC)
        assert rec['items'][it['id']]['s'] == 'wrong', rec
        assert await s.page.locator('.opt.right').count() == 1
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_numeric_flow():
    s = await open_page('mech-quiz')
    try:
        await start_level(s, 2)
        it = await s.page.evaluate("() => { const it = __px.current(); return { id: it.id, m: it.mistakes[0] }; }")
        assert it['id'] == 'mech-2-01', it
        await answer(s, repr(it['m']['value']))
        txt = await fb_text(s)
        assert it['m']['msg'][:25] in txt, (it, txt)
        assert await s.page.evaluate(REC) is None
        await answer(s, 'abc')
        assert 'อ่านตัวเลขไม่ออก' in await fb_text(s)
        await answer(s, await correct_value(s))
        assert 'ถูกต้อง' in await fb_text(s)
        rec = await s.page.evaluate(REC)
        assert rec['items']['mech-2-01']['s'] == 'ok', rec      # 2 parsed tries; 'abc' not counted
        assert await s.page.is_disabled('.px-in')
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_hints_and_solution():
    s = await open_page('mech-quiz')
    try:
        await start_level(s, 3)
        n = await s.page.evaluate("() => __px.current().hints.length")
        assert n >= 2
        hb = s.page.locator('.px-hintbtn')
        assert (await hb.inner_text()).strip() == f'คำใบ้ 1/{n}'
        await hb.click()
        assert await s.page.locator('.px-hint').count() == 1
        assert (await hb.inner_text()).strip() == f'คำใบ้ 2/{n}'
        await hb.click()
        assert await s.page.locator('.px-hint').count() == 2
        await s.page.click('.px-solbtn')
        await s.page.wait_for_selector('.px-solution', state='visible')
        assert await s.page.is_disabled('.px-in') and await s.page.is_disabled('.px-check')
        rec = await s.page.evaluate(REC)
        assert rec['items']['mech-3-01']['s'] == 'seen', rec
        await s.page.click('.px-next')
        assert await s.page.evaluate("() => __px.current().id") == 'mech-3-02'
        assert not await s.page.is_disabled('.px-in')
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_solution_says_what_it_costs_and_stays_neutral():
    """The button names its effect before the click; the item then reads as neutral (not red), is offered again, and a
    later right answer passes it. A result earned earlier survives looking at the solution."""
    s = await open_page('mech-quiz')
    try:
        await start_level(s, 2)
        sol = s.page.locator('.px-solbtn')
        assert (await sol.inner_text()).strip() == 'ดูวิธีทำ (ยังไม่นับว่าผ่าน)'
        await sol.click()
        r = await s.page.evaluate("""() => ({ fb: document.querySelector('.px-fb .fb').className, txt: document.querySelector('.px-fb').textContent,
            bar: document.querySelector('.qdots i').className, neu: document.querySelector('.px-newbtn').className, next: document.querySelector('.px-next').className })""")
        assert 'no' not in r['fb'].split() and 'no' not in r['bar'].split() and 'seen' in r['bar'].split(), r
        assert 'ไม่นับว่าผิด' in r['txt'] and 'ตัวเลขชุดใหม่' in r['txt'], r
        assert 'btn-primary' in r['neu'] and 'btn-ghost' in r['next'], r            # trying it yourself is the suggested step
        # the map: its own dot and legend entry, and the item is offered again
        await s.page.click('.px-back')
        r = await s.page.evaluate("""() => { const row = document.querySelectorAll('.px-row')[1], d = row.querySelector('.px-dot');
            return { dot: d.className, title: d.title, sub: row.querySelector('.px-sub').textContent, aria: row.querySelector('.px-dots').getAttribute('aria-label'),
                     legend: document.querySelector('.px-legend').textContent, redo: document.querySelector('.px-redo').textContent.trim() }; }""")
        assert 'seen' in r['dot'] and r['title'] == 'ดูวิธีทำแล้ว', r
        assert 'ดูวิธีทำ 1' in r['sub'] and 'ยังผิด 0' in r['sub'] and 'ดูวิธีทำ 1' in r['aria'], r
        assert 'ดูวิธีทำแล้ว' in r['legend'] and r['redo'] == 'ทำข้อที่ยังไม่ผ่าน (1)', r
        # redo it alone: a right answer passes it
        await s.page.click('.px-redo')
        assert await s.page.evaluate("() => __px.session()") == ['mech-2-01']
        await answer(s, await correct_value(s))
        assert (await s.page.evaluate(REC))['items']['mech-2-01']['s'] == 'ok'
        assert (await sol.inner_text()).strip() == 'ดูวิธีทำ'                        # answered: looking now costs nothing
        # passed earlier, opened on a later round: the button carries no warning and the result stays
        await s.page.click('.px-newbtn')
        assert (await sol.inner_text()).strip() == 'ดูวิธีทำ'
        await sol.click()
        assert 'ยังอยู่' in await fb_text(s)
        assert (await s.page.evaluate(REC))['items']['mech-2-01']['s'] == 'ok'
        assert 'ok' in (await s.page.get_attribute('.qdots i', 'class')).split()
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_verdict_stays_on_screen_on_phones():
    """Focus moves to the next control without dragging the verdict (or the start of the solution) under the top bar."""
    TOP = """(sel) => { const r = document.querySelector(sel).getBoundingClientRect(), bar = document.querySelector('header').getBoundingClientRect().bottom;
        return [Math.round(r.top), Math.round(bar), innerHeight]; }"""
    s = await open_page('circuit-quiz', viewport=(390, 844))
    try:
        await start_level(s, 1)
        await mcq_pick(s, False)
        await s.page.wait_for_timeout(700)
        top, bar, vh = await s.page.evaluate(TOP, '.px-fb .fb')
        assert bar <= top < vh - 120, ('wrong pick', top, bar, vh)
        await s.page.click('.px-back')
        await start_level(s, 2)
        await s.page.click('.px-solbtn')
        await s.page.wait_for_timeout(700)
        top, bar, vh = await s.page.evaluate(TOP, '.px-fb .fb')
        assert bar <= top < vh - 120, ('solution opened', top, bar, vh)
        await s.page.click('.px-newbtn')
        await answer(s, await correct_value(s))
        await s.page.click('.px-solbtn')
        await s.page.wait_for_timeout(700)
        top, bar, vh = await s.page.evaluate(TOP, '.px-solution')
        assert bar <= top < vh - 120, ('solution after a right answer', top, bar, vh)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_single_try_is_announced():
    s = await open_page('mech-quiz')
    try:
        await start_level(s, 1)
        assert 'ตอบได้ครั้งเดียวต่อรอบ' in await s.page.inner_text('.px-actions')
        await mcq_pick(s, True)
        assert 'ตอบได้ครั้งเดียวต่อรอบ' not in await s.page.inner_text('.px-actions')
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_new_numbers():
    s = await open_page('mech-quiz')
    try:
        await start_level(s, 2)
        await answer(s, await correct_value(s))
        q1 = await s.page.inner_text('.px-q')
        await s.page.click('.px-newbtn')
        q2 = await s.page.inner_text('.px-q')
        assert q1 != q2, (q1, q2)
        assert not await s.page.is_disabled('.px-in')
        await answer(s, await correct_value(s))
        assert 'ถูกต้อง' in await fb_text(s)
        rec = await s.page.evaluate(REC)
        assert rec['items']['mech-2-01']['s'] == 'ok' and rec['items']['mech-2-01']['n'] == 2, rec
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_rapid_new_numbers():
    s = await open_page('mech-quiz')
    try:
        await s.page.wait_for_function("() => window.MathJax && MathJax.typesetPromise")
        await start_level(s, 2)
        # 5 new number sets inside 300 ms; the solution is opened before each click so the button is offered
        await s.page.evaluate("""() => new Promise(res => {
          let k = 0;
          const step = () => {
            const sol = document.querySelector('.px-solbtn'); if (sol && !sol.disabled) sol.click();
            document.querySelector('.px-newbtn').click();
            if (++k < 5) setTimeout(step, 55); else res();
          };
          step(); })""")
        await s.page.wait_for_timeout(1500)
        await s.page.click('.px-solbtn')
        await s.page.wait_for_timeout(1200)
        r = await s.page.evaluate("""() => ({ vars: __px.current().vars,
            q: document.querySelector('.px-q').textContent,
            sol: document.querySelector('.px-solution').textContent,
            n: document.querySelectorAll('.px-item').length })""")
        assert r['n'] == 1, r
        for v in r['vars'].values():
            assert str(v) in r['q'], (v, r)
            assert str(v) in r['sol'], (v, r)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_progress_persists():
    s = await open_page('mech-quiz')
    try:
        await start_level(s, 1)
        await mcq_pick(s, False)                    # mech-1-01 wrong
        await s.page.click('.px-next')
        await mcq_pick(s, True)                     # mech-1-02 ok
        await s.page.click('.px-back')
        before = await s.page.evaluate("""() => [...document.querySelectorAll('.px-dot')].map(d => d.className).join('|')
             + '#' + [...document.querySelectorAll('.px-count')].map(d => d.textContent).join('|')""")
        await s.page.reload()
        await s.page.wait_for_selector('.px-map')
        after = await s.page.evaluate("""() => [...document.querySelectorAll('.px-dot')].map(d => d.className).join('|')
             + '#' + [...document.querySelectorAll('.px-count')].map(d => d.textContent).join('|')""")
        assert before == after, (before, after)
        assert 'no' in after and 'ok' in after, after
        redo = s.page.locator('.px-redo')
        assert (await redo.inner_text()).strip() == 'ทำข้อที่ยังไม่ผ่าน (1)'
        await redo.click()
        assert await s.page.evaluate("() => __px.session()") == ['mech-1-01']
        await s.page.click('.px-back')
        s.page.once('dialog', lambda d: d.accept())
        await s.page.click('.px-reset')
        await s.page.wait_for_timeout(200)
        r = await s.page.evaluate("""() => ({ colored: document.querySelectorAll('.px-dot.ok, .px-dot.okh, .px-dot.no').length,
            redo: !!document.querySelector('.px-redo'), rec: localStorage.getItem('einstein_practice_mech') })""")
        assert r['colored'] == 0 and not r['redo'], r
        assert r['rec'] is None or '"items":{}' in r['rec'], r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_corrupt_progress():
    for raw in ['{"bad":1}', 'not json', '{"v":1,"items":{"mech-1-01":{"s":"bogus"},"gone-9-99":{"s":"ok"}}}']:
        script = "localStorage.setItem('einstein_practice_mech', %r)" % raw
        s = await open_page('mech-quiz', init_script=script)
        try:
            r = await s.page.evaluate("""() => ({ dots: document.querySelectorAll('.px-dot').length,
                colored: document.querySelectorAll('.px-dot.ok, .px-dot.okh, .px-dot.no').length })""")
            assert r == {'dots': 20, 'colored': 0}, (raw, r)
            assert not s.errors, (raw, s.errors)
        finally:
            await s.close()


NEG_ITEMS = """() => {
  const neg = { id: 'mech-x-neg', level: 2, type: 'num', q: 'ทดสอบค่าลบ', answer: -3.2, unit: 'm/s', hints: [], solution: '' };
  const sci = { id: 'mech-x-sci', level: 2, type: 'num', q: 'ทดสอบค่าเล็ก', answer: 2.1e-5, unit: 'm', hints: [], solution: '' };
  PRACTICE.mech.splice(7, 0, neg, sci);
  location.hash = '#mech-quiz';
}"""


async def test_input_mode():
    s = await open_page('mech-quiz')
    try:
        await start_level(s, 2)
        assert await s.page.get_attribute('.px-in', 'inputmode') == 'decimal'
        assert 'พิมพ์แบบ 2.1e-2 ได้' not in await s.page.inner_text('.px-item')
        await s.page.evaluate(NEG_ITEMS)
        await s.page.wait_for_selector('.px-map')
        await start_level(s, 2)
        for want in ['mech-x-neg', 'mech-x-sci']:
            assert await s.page.evaluate("() => __px.current().id") == want
            assert await s.page.get_attribute('.px-in', 'inputmode') == 'text', want
            assert 'พิมพ์แบบ 2.1e-2 ได้' in await s.page.inner_text('.px-item'), want
            await s.page.click('.px-solbtn')
            await s.page.click('.px-next')
        assert await s.page.evaluate("() => __px.current().id") == 'mech-2-01'
        assert await s.page.get_attribute('.px-in', 'inputmode') == 'decimal'
        assert not s.errors, s.errors
    finally:
        await s.close()


FULL_VALUE = "(k) => __px.current().answer + 'e' + k"
NUC_REC = "() => JSON.parse(localStorage.getItem('einstein_practice_nuclear') || 'null')"


async def test_full_value_in_power_unit():
    """Typing answer·10^k in a '×10^k …' field says the value is right but the form is not; no try is counted."""
    s = await open_page('nuclear-quiz')
    try:
        await start_level(s, 3)
        assert await s.page.evaluate("() => __px.current().id") == 'nuclear-3-01'
        assert await s.page.evaluate("() => __px.current().unit") == '×10⁹ ปี'
        await answer(s, await s.page.evaluate(FULL_VALUE, 9))
        txt = await fb_text(s)
        assert 'ค่าถูกแล้ว' in txt and 'ให้พิมพ์เฉพาะตัวเลขหน้า' in txt, txt
        assert 'ลองตรวจการคำนวณ' not in txt, txt
        assert await s.page.evaluate(NUC_REC) is None
        assert await s.page.evaluate("() => __px.state().tries") == 0
        assert not await s.page.is_disabled('.px-in')
        await answer(s, await correct_value(s))
        assert 'ถูกต้อง' in await fb_text(s)
        rec = await s.page.evaluate(NUC_REC)
        assert rec['items']['nuclear-3-01']['s'] == 'ok', rec
        # an item with its own message for this slip keeps that message, and it is not counted either
        await s.page.click('.px-back')
        await start_level(s, 2)
        assert await s.page.evaluate("() => __px.current().id") == 'nuclear-2-01'
        await answer(s, await s.page.evaluate(FULL_VALUE, -15))
        txt = await fb_text(s)
        assert 'ตัวเลขถูกแล้ว แต่ช่องคำตอบมีหน่วย' in txt, txt
        assert await s.page.evaluate("() => __px.state().tries") == 0
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_signed_item_keyboard():
    """waves-2-07 (sign tells real/virtual image): the text keyboard with '−' and the helper on a positive draw too."""
    s = await open_page('waves-quiz')
    try:
        await start_level(s, 2)
        for _ in range(6):
            await s.page.click('.px-solbtn')
            await s.page.click('.px-next')
        assert await s.page.evaluate("() => __px.current().id") == 'waves-2-07'
        for _ in range(40):
            if await s.page.evaluate("() => __px.current().answer > 0"):
                break
            await s.page.click('.px-solbtn')
            await s.page.click('.px-newbtn')
        assert await s.page.evaluate("() => __px.current().answer > 0"), 'no positive draw'
        mode = await s.page.get_attribute('.px-in', 'inputmode')
        assert mode == 'text', f'positive draw of waves-2-07 has inputmode={mode}'
        assert 'พิมพ์แบบ 2.1e-2 ได้' in await s.page.inner_text('.px-item')
        assert not s.errors, s.errors
    finally:
        await s.close()


ACTIVE = """(scope) => { const a = document.activeElement;
  return { tag: a.tagName, cls: String(a.className), inside: !!a.closest(scope),
           live: a.matches('button:not([disabled]):not([hidden]), input:not([disabled]), a[href]') }; }"""


async def focus_on(s, sel, step, scope='.px-run'):
    r = await s.page.evaluate(ACTIVE, scope)
    assert r['inside'] and r['live'], (step, r)
    assert await s.page.evaluate("(sel) => document.activeElement.matches(sel)", sel), (step, sel, r)


async def test_focus_follows_the_runner():
    """Keyboard focus never falls to <body>: after each runner step it sits on the next control to use."""
    s = await open_page('mech-quiz')
    try:
        await start_level(s, 1)
        await focus_on(s, '.opt', 'start level 1')
        await mcq_pick(s, True)
        await focus_on(s, '.px-next', 'mcq checked')
        await s.page.click('.px-next')
        await focus_on(s, '.opt', 'next mcq')
        for k in range(6):                                  # finish the set: the map gets focus back
            await mcq_pick(s, True)
            await s.page.keyboard.press('Enter')            # Enter on the focused .px-next
            await s.page.wait_for_timeout(50)
        await s.page.wait_for_selector('.px-map')
        await focus_on(s, '.px-go, .px-redo, a.btn', 'set finished', scope='.px-map')

        await start_level(s, 2)
        await focus_on(s, '.px-in', 'start level 2')
        await s.page.fill('.px-in', '123456')
        await s.page.keyboard.press('Enter')
        await focus_on(s, '.px-in', 'wrong answer')
        await answer(s, await correct_value(s))
        await focus_on(s, '.px-next', 'correct answer')
        await s.page.click('.px-next')
        await focus_on(s, '.px-in', 'next numeric item')
        n = await s.page.evaluate("() => __px.current().hints.length")
        assert n >= 1, n
        for _ in range(n):
            await s.page.click('.px-hintbtn')
        await focus_on(s, '.px-in', 'last hint')
        await s.page.click('.px-solbtn')
        await focus_on(s, '.px-newbtn', 'solution opened')
        await s.page.click('.px-newbtn')
        await focus_on(s, '.px-in', 'new numbers')
        assert not s.errors, s.errors
    finally:
        await s.close()


NO_HSCROLL = "() => document.documentElement.scrollWidth <= window.innerWidth"


async def test_old_route_and_mobile():
    s = await open_page('mech-quiz', viewport=(390, 844))
    try:
        assert await s.page.locator('.px-map').count() == 1
        assert await s.page.evaluate(NO_HSCROLL)
        await start_level(s, 2)
        await answer(s, '1')
        await s.page.click('.px-hintbtn')
        await s.page.wait_for_timeout(400)
        assert await s.page.evaluate(NO_HSCROLL)
        await s.page.evaluate("() => Theme.set('dark')")
        await s.page.wait_for_timeout(200)
        assert await s.page.evaluate("() => document.documentElement.classList.contains('dark')")
        assert await s.page.locator('.px-item').count() == 1      # theme switch keeps the open item
        await s.page.click('.px-back')
        assert await s.page.locator('.px-map').count() == 1
        assert await s.page.evaluate(NO_HSCROLL)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_chapter_end_leads_to_the_exercises():
    """Every chapter ends on its exercises as the one primary action, across the column, naming the problems the chapter has
    made solvable; the sim and the next chapter sit quietly under it. Started: how far. Every level passed: review."""
    END = r"""() => { const n = document.querySelector('.nextcards'), a = [...n.children], m = a[0], W = n.getBoundingClientRect().width;
        return { first: [m.getAttribute('href'), m.matches('.btn-primary.nc-main'), Math.round(m.getBoundingClientRect().width - W)],
                 rest: a.slice(1).map(x => [x.getAttribute('href'), x.matches('.btn-primary'), x.getBoundingClientRect().top >= m.getBoundingClientRect().bottom]),
                 primaries: document.querySelectorAll('#view .btn-primary').length, t: m.querySelector('.hr-t').textContent,
                 s: (m.querySelector('.hr-s') || {}).textContent, sw: document.documentElement.scrollWidth }; }"""
    for vp in [(1280, 800), (390, 844)]:
        s = await open_page('home', viewport=vp)
        try:
            for mod in ['mech', 'thermo', 'waves', 'estat', 'circuit', 'particle', 'em', 'atom', 'nuclear']:
                await s.page.evaluate("async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 700)); }", '#' + mod)
                r = await s.page.evaluate(END)
                can = await s.page.evaluate("(id) => MODS.find(m => m.id === id).can", mod)
                assert r['first'] == ['#%s-quiz' % mod, True, 0] and r['primaries'] == 1, (vp, mod, r)
                assert [h for h, _, _ in r['rest']][0] == '#%s-sim' % mod and not any(p for _, p, _ in r['rest']) and all(b for _, _, b in r['rest']), (vp, mod, r)
                assert r['t'] == 'ทำแบบฝึกหัด 20 ข้อ' and r['s'] == 'ตอนนี้แก้ได้แล้ว: ' + can and len(can) > 40, (vp, mod, r)
                assert r['sw'] <= vp[0], (vp, mod, r)
            assert not s.errors, s.errors
        finally:
            await s.close()
    every = """localStorage.setItem('einstein_practice_mech', JSON.stringify({ v: 1, items: Object.fromEntries(PRACTICE.mech.map(it => [it.id, { s: 'ok', n: 1, t: 1 }])) }));"""
    s = await open_page('mech')
    try:
        await s.page.evaluate(every)
        await s.page.evaluate("async () => { location.hash = '#home'; await new Promise(f => setTimeout(f, 300)); location.hash = '#mech'; await new Promise(f => setTimeout(f, 700)); }")
        assert await s.page.inner_text('.nc-main .hr-t') == 'ทบทวนแบบฝึกหัด · ผ่านครบทุกระดับแล้ว'
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_lecture_card_and_home_badge():
    script = """localStorage.setItem('einstein_practice_mech', JSON.stringify({ v: 1, items: {
        'mech-1-01': { s: 'ok', n: 1, t: 1 }, 'mech-1-02': { s: 'ok-help', n: 2, t: 1 }, 'mech-1-03': { s: 'wrong', n: 1, t: 1 } } }))"""
    s = await open_page('mech', init_script=script)
    try:
        card = await s.page.inner_text('.nextcards a[href="#mech-quiz"]')
        assert 'ทำแบบฝึกหัดต่อ · ถูกแล้ว 2 จาก 20 ข้อ' in card, card
        await s.page.evaluate("() => { location.hash = '#home'; }")
        await s.page.wait_for_timeout(300)
        badge = await s.page.inner_text('a.pick[href="#mech"] .badge')
        assert badge.strip() == await s.page.evaluate("() => PracticeUI.progressText('mech')"), badge
        assert '2/20' in badge, badge
        assert not s.errors, s.errors
    finally:
        await s.close()


WX_STATE = """() => { const w = document.querySelector('#lec .wx'); const li = [...w.querySelectorAll('.wx-steps > li')];
  const b = w.querySelector('.wx-next'), c = w.querySelector('.wx-count');
  return { n: li.length, shown: li.filter(x => x.offsetParent !== null).length,
    firstHidden: li.findIndex(x => x.offsetParent === null),
    btn: b ? b.textContent.trim() : null, count: c ? c.textContent.trim() : null,
    countMono: !!c && c.classList.contains('mono'),
    intro: (w.querySelector('.wx-intro') || {}).textContent || null,
    nBtn: w.querySelectorAll('.wx-next').length, nCount: w.querySelectorAll('.wx-count').length,
    nIntro: w.querySelectorAll('.wx-intro').length }; }"""


async def test_worked_stepper():
    s = await open_page('mech')
    try:
        await s.page.wait_for_selector('#lec .wx .wx-next')
        r = await s.page.evaluate(WX_STATE)
        n = r['n']
        assert n >= 2, r
        assert r['shown'] == 0, r
        assert r['intro'].strip() == 'ลองคิดเองก่อน แล้วค่อยเปิดทีละขั้น', r
        assert r['btn'] == 'ดูขั้นต่อไป' and r['count'] == f'ขั้น 0/{n}' and r['countMono'], r
        nwx = await s.page.evaluate("() => document.querySelectorAll('#lec .wx').length")
        assert nwx >= 6, nwx
        # every example on the page starts closed
        assert await s.page.evaluate("() => [...document.querySelectorAll('#lec .wx-steps > li')].every(x => x.offsetParent === null)")
        btn = s.page.locator('#lec .wx >> nth=0').locator('.wx-next')
        for k in range(1, n + 1):
            await btn.click()
            r = await s.page.evaluate(WX_STATE)
            assert r['shown'] == k, (k, r)
            assert r['firstHidden'] == (k if k < n else -1), (k, r)
            assert r['count'] == f'ขั้น {k}/{n}', (k, r)
            if k == 2:
                assert r['count'] == f'ขั้น 2/{n}', r
            if k < n:
                assert r['btn'] == 'ดูขั้นต่อไป', (k, r)
        assert r['btn'] is None and r['nBtn'] == 0, r
        # other examples are untouched
        assert await s.page.evaluate("() => [...document.querySelectorAll('#lec .wx')].slice(1).every(w => w.querySelectorAll('.wx-steps > li:not([hidden])').length === 0)")
        # enhancing again does not duplicate controls
        await s.page.evaluate("() => PracticeUI.enhanceWorked(document.getElementById('lec'))")
        r = await s.page.evaluate(WX_STATE)
        assert r['nBtn'] == 0 and r['nCount'] == 1 and r['nIntro'] == 1 and r['shown'] == n, r
        dup = await s.page.evaluate("() => [...document.querySelectorAll('#lec .wx')].slice(1).map(w => [w.querySelectorAll('.wx-next').length, w.querySelectorAll('.wx-count').length, w.querySelectorAll('.wx-intro').length].join())")
        assert all(d == '1,1,1' for d in dup), dup
        # MathJax rendered inside the revealed steps
        await s.page.wait_for_function("() => document.querySelector('#lec .wx .wx-steps mjx-container')", timeout=8000)
        size = await s.page.evaluate("""() => { const svgs = [...document.querySelectorAll('#lec .wx')[0].querySelectorAll('.wx-steps mjx-container svg')];
            return svgs.length && svgs.every(x => x.getBoundingClientRect().width > 2 && x.getBoundingClientRect().height > 2); }""")
        assert size, 'math in revealed steps has no size'
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_worked_mobile_dark_reduced_motion():
    s = await open_page('mech', viewport=(390, 844), reduced_motion=True)
    try:
        await s.page.evaluate("() => Theme.set('dark')")
        await s.page.wait_for_selector('#lec .wx .wx-next')
        for _ in range(12):
            b = s.page.locator('#lec .wx >> nth=-1').locator('.wx-next')
            if not await b.count():
                break
            await b.click()
        assert await s.page.locator('#lec .wx >> nth=-1').locator('.wx-next').count() == 0
        r = await s.page.evaluate("""() => { const li = document.querySelectorAll('#lec .wx')[document.querySelectorAll('#lec .wx').length - 1].querySelector('.wx-steps > li');
            return { anim: getComputedStyle(li).animationName, noScroll: document.documentElement.scrollWidth <= window.innerWidth }; }""")
        assert r['anim'] == 'none', r
        assert r['noScroll'], r
        assert not s.errors, s.errors
    finally:
        await s.close()


def practice_chapters():
    d = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'js', 'data', 'practice')
    return sorted(f[:-3] for f in os.listdir(d) if f.endswith('.js'))


async def test_worked_all_open_fit_390():
    """Every worked example of every chapter with practice data, fully opened, fits a 390 px phone (no sideways scroll)."""
    for ch in practice_chapters():
        s = await open_page(ch, viewport=(390, 844))
        try:
            await s.page.wait_for_selector('#lec .wx .wx-next')
            n = await s.page.locator('#lec .wx').count()
            for i in range(n):
                wx = s.page.locator('#lec .wx').nth(i)
                for _ in range(12):
                    if not await wx.locator('.wx-next').count():
                        break
                    await wx.locator('.wx-next').click()
                assert await wx.locator('.wx-next').count() == 0, (ch, i)
            await s.page.evaluate("() => (window.MathJax && MathJax.startup && MathJax.startup.promise) || null")
            await s.page.wait_for_timeout(500)
            r = await s.page.evaluate("""() => {
                const wide = [...document.querySelectorAll('#lec .wx mjx-container')]
                    .filter(m => m.getBoundingClientRect().right > window.innerWidth + 0.5)
                    .map(m => m.textContent.slice(0, 50));
                return { sw: document.documentElement.scrollWidth, vw: window.innerWidth,
                         hidden: document.querySelectorAll('#lec .wx-steps > li[hidden]').length, wide }; }""")
            assert r['hidden'] == 0, (ch, r)
            assert r['sw'] <= 390 and not r['wide'], (ch, r)
            assert not s.errors, (ch, s.errors)
        finally:
            await s.close()



async def test_all_chapters_have_practice():
    """Every chapter's #<id>-quiz tab shows the level map with 7/7/6 dots (the old quiz is gone)."""
    for ch in practice_chapters():
        s = await open_page(ch + '-quiz')
        try:
            await s.page.wait_for_selector('.px-row')
            r = await s.page.evaluate("""() => ({
              dots: [...document.querySelectorAll('.px-row')].map(r => r.querySelectorAll('.px-dot').length),
              old: !!document.querySelector('#qb, #opts') })""")
            assert r['dots'] == [7, 7, 6], (ch, r)
            assert not r['old'], (ch, r)
            assert not s.errors, (ch, s.errors)
        finally:
            await s.close()



async def test_ladder_buttons_name_their_level():
    s = await open_page('mech-quiz')
    try:
        labels = await s.page.evaluate("() => [...document.querySelectorAll('.px-go')].map(b => b.getAttribute('aria-label'))")
        assert labels == ['เริ่ม ระดับ 1', 'เริ่ม ระดับ 2', 'เริ่ม ระดับ 3'], labels
        assert not s.errors, s.errors
    finally:
        await s.close()

WHERE = "() => ({ hash: location.hash, id: __px.current() && __px.current().id, map: !!document.querySelector('.px-map'), fb: !!document.querySelector('.px-fb .fb') })"
WRONG = """() => { const a = __px.current().a; [...document.querySelectorAll('.opt')].find(o => +o.dataset.oi !== a).click(); document.querySelector('.px-check').click(); }"""
NAV = """async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 900)); }"""


async def test_back_means_the_map():
    """A question has its own address: Back leads to the level map, then out of practice, however many questions were opened."""
    s = await open_page('mech', viewport=(390, 844))
    try:
        await s.page.evaluate(NAV, '#mech-quiz')
        await start_level(s, 1)
        assert (await s.page.evaluate(WHERE))['hash'] == '#mech-quiz?i=mech-1-01'
        for _ in range(2):
            await s.page.evaluate(WRONG)
            await s.page.click('.px-next')
        assert (await s.page.evaluate(WHERE))['hash'] == '#mech-quiz?i=mech-1-03'
        await s.page.go_back(); await s.page.wait_for_timeout(700)
        r = await s.page.evaluate(WHERE)
        assert r['hash'] == '#mech-quiz' and r['map'], r
        # the page's own way to the map leaves the same trail, even when a level is opened before the browser has caught up
        await start_level(s, 1)
        await s.page.evaluate("() => { document.querySelector('.px-back').click(); document.querySelectorAll('.px-go')[1].click(); }")
        await s.page.wait_for_timeout(700)
        r = await s.page.evaluate(WHERE)
        assert r['hash'] == '#mech-quiz?i=mech-2-01' and r['id'] == 'mech-2-01', r
        await s.page.go_back(); await s.page.wait_for_timeout(700)
        assert (await s.page.evaluate(WHERE))['map']
        await s.page.go_back(); await s.page.wait_for_timeout(700)
        assert await s.page.evaluate("() => location.hash") == '#mech'
        # an address opened directly, a bad one, and a refresh
        await s.page.evaluate(NAV, '#mech-quiz?i=mech-3-02')
        assert (await s.page.evaluate(WHERE))['id'] == 'mech-3-02'
        await s.page.evaluate(NAV, '#mech-quiz?i=mech-3-99')
        r = await s.page.evaluate(WHERE)
        assert r['map'] and r['hash'] == '#mech-quiz', r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_review_trip_comes_back_to_the_question():
    """Wrong answer -> the lecture section -> back, by the button there or the browser's: the same question, numbers and verdict.
    Looking something up on the way is not reading: it does not move the place to pick up."""
    s = await open_page('mech-quiz', viewport=(390, 844))
    try:
        await start_level(s, 2)
        await s.page.fill('.px-in', '123456'); await s.page.click('.px-check')
        q = "() => [__px.current().id, JSON.stringify(__px.current().vars), document.querySelector('.px-q').textContent, document.querySelector('.px-fb').textContent, document.querySelector('.px-in').value]"
        before = await s.page.evaluate(q)
        for way in ('button', 'browser'):
            await s.page.click('.px-review a'); await s.page.wait_for_timeout(1800)
            r = await s.page.evaluate("""() => { const a = document.querySelector('.px-return'), b = a.getBoundingClientRect(); return { href: a.getAttribute('href'), seen: b.top > 0 && b.bottom <= innerHeight && b.height >= 44, top: document.getElementById('s1').getBoundingClientRect().top }; }""")
            assert r['href'] == '#mech-quiz?i=mech-2-01' and r['seen'] and 0 <= r['top'] < 200, r
            await s.page.evaluate("async () => { for (let k = 0; k < 14; k++) { window.scrollBy(0, 400); await new Promise(f => setTimeout(f, 60)); } }")
            assert await s.page.evaluate("() => Object.keys(localStorage).filter(k => /last_ch|sec_|read_|end_/.test(k))") == []
            await (s.page.click('.px-return') if way == 'button' else s.page.go_back())
            await s.page.wait_for_timeout(800)
            assert await s.page.evaluate(q) == before, way
            seen = await s.page.evaluate("() => { const b = document.querySelector('.px-fb').getBoundingClientRect(); return [b.top, b.bottom, innerHeight]; }")
            assert 60 <= seen[0] and seen[1] <= seen[2], seen                      # the verdict is on screen
        await s.page.fill('.px-in', str(await s.page.evaluate("() => __px.current().answer"))); await s.page.click('.px-check')      # and the question still works
        assert 'ถูกต้อง' in await s.page.inner_text('.px-fb')
        # a lecture opened any other way has no such button
        await s.page.evaluate(NAV, '#mech?s=s1')
        assert await s.page.evaluate("() => !document.querySelector('.px-return')")
        assert not s.errors, s.errors
    finally:
        await s.close()


# Labels of one figure, in viewBox units: two labels that share a line (not two stacked lines, whose em boxes
# touch by design), a label crossing a part's outline, a label outside the picture.
FIG_CLASH = """(sel) => { const out = [];
  document.querySelectorAll(sel).forEach(svg => {
    const vb = svg.viewBox.baseVal, box = svg.getBoundingClientRect(), k = vb.width / box.width;
    const R = e => { const r = e.getBoundingClientRect(); return { l: r.left * k, r: r.right * k, t: r.top * k, b: r.bottom * k }; };
    const ov = (a, b) => [Math.min(a.r, b.r) - Math.max(a.l, b.l), Math.min(a.b, b.b) - Math.max(a.t, b.t)];
    const inside = (a, b) => a.l >= b.l - 1 && a.r <= b.r + 1 && a.t >= b.t - 1 && a.b <= b.b + 1;
    const texts = [...svg.querySelectorAll('text')], shapes = [...svg.querySelectorAll('rect.box, circle.pt, rect.dash')], sv = R(svg);
    texts.forEach((t, i) => { const a = R(t);
      texts.slice(i + 1).forEach(u => { const [x, y] = ov(a, R(u)); if (x > 1 && y > 8) out.push(['text', t.textContent, u.textContent]); });
      shapes.forEach(s => { const b = R(s), [x, y] = ov(a, b); if (x > 1 && y > 1 && !inside(a, b)) out.push(['shape', t.textContent]); });
      if (a.l < sv.l - 0.5 || a.r > sv.r + 0.5 || a.t < sv.t - 0.5 || a.b > sv.b + 0.5) out.push(['outside', t.textContent]); });
  }); return out; }"""


async def new_numbers_until_the_picture_moves(s):
    """Presses "new numbers" until the picture changes. New numbers can leave it as it was (mech-2-03 draws h but not m:
    about 1 press in 19), and the new question hides the button until it is answered or its solution read, so a second
    press reads the solution first."""
    before = await s.page.inner_html('.px-q + .px-fig')
    for k in range(4):
        if k:
            await s.page.click('.px-solbtn'); await s.page.wait_for_selector('.px-newbtn:not([hidden])')
        await s.page.click('.px-newbtn'); await s.page.wait_for_timeout(150)
        if await s.page.inner_html('.px-q + .px-fig') != before:
            return
    assert False, (await s.page.evaluate("() => __px.current().id"), 'four sets of new numbers, the same picture')


async def test_figures_in_questions():
    """A question that is read from a picture shows it under the question on a 390 px phone: whole, labels apart and
    near 12 px; its solution draws the directions it assumes; new numbers redraw it with the question's numbers."""
    for ch in practice_chapters():
        s = await open_page(ch + '-quiz', viewport=(390, 844))
        try:
            ids = await s.page.evaluate("(ch) => PRACTICE[ch].filter(it => it.fig).map(it => [it.id, !!it.solFig])", ch)
            for iid, has_sol in ids:
                await s.page.evaluate(NAV, f'#{ch}-quiz?i={iid}')
                r = await s.page.evaluate("""() => { const svg = document.querySelector('.px-q + .px-fig svg'); if (!svg) return null;
                    const b = svg.getBoundingClientRect(), fs = parseFloat(getComputedStyle(svg).fontSize) * b.width / svg.viewBox.baseVal.width;
                    return { l: b.left, r: b.right, vw: innerWidth, sw: document.documentElement.scrollWidth, px: fs,
                             hidden: svg.getAttribute('aria-hidden') }; }""")
                assert r, (iid, 'no figure under the question')
                assert r['l'] >= 0 and r['r'] <= r['vw'] and r['sw'] <= 390, (iid, r)
                assert r['px'] >= 11, (iid, 'labels at', r['px'])
                assert r['hidden'] == 'true', iid                    # the question's words carry it for a screen reader
                clash = await s.page.evaluate(FIG_CLASH, '.px-q + .px-fig svg')
                assert not clash, (iid, clash)
                await s.page.click('.px-solbtn'); await s.page.wait_for_selector('.px-solution:not([hidden])')
                assert await s.page.locator('.px-solution .px-fig svg').count() == (1 if has_sol else 0), iid
                if has_sol:
                    clash = await s.page.evaluate(FIG_CLASH, '.px-solution .px-fig svg')
                    assert not clash, (iid, 'solution', clash)
                if iid.split('-')[1] == '2':                           # new numbers: the picture follows the question
                    await new_numbers_until_the_picture_moves(s)
                    # the question as written: typeset, 1.01×10⁵ reads as the digits 1.01 and 105, which no picture shows
                    nums = await s.page.evaluate("""() => { const N = /\\d+(?:\\.\\d+)?/g, q = __px.current().q.replace(/<[^>]+>/g, ' ').match(N) || [];
                        const f = [...document.querySelectorAll('.px-q + .px-fig text')].map(t => [...t.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join(''));
                        return { q, f: f.flatMap(t => t.match(N) || []) }; }""")
                    missing = [n for n in nums['f'] if n not in nums['q']]
                    assert not missing, (iid, missing, nums)
            assert not s.errors, (ch, s.errors)
        finally:
            await s.close()


async def test_passing_is_said():
    """The map promises that 70 % passes a level; the level says so when it does, and the closing line how far it is."""
    rec = lambda n: "localStorage.setItem('einstein_practice_mech', JSON.stringify({ v: 1, items: Object.fromEntries(Array.from({ length: %d }, (_, i) => ['mech-1-0' + (i + 1), { s: 'ok', n: 1, t: 1 }])) }));" % n
    for n, said, tags in ((3, 'ถูกอีก 1 ข้อจะผ่านระดับนี้', 0), (4, 'ผ่านระดับนี้แล้ว', 1)):
        s = await open_page('mech-quiz?i=mech-1-07', init_script=rec(n))
        try:
            await s.page.evaluate("() => { const a = __px.current().a; document.querySelector('.opt[data-oi=\"' + a + '\"]').click(); document.querySelector('.px-check').click(); document.querySelector('.px-next').click(); }")
            await s.page.wait_for_timeout(300)
            r = await s.page.evaluate("() => [document.querySelector('.px-note').textContent, [...document.querySelectorAll('.px-pass')].map(x => x.closest('.px-row').dataset.level)]")
            assert said in r[0] and len(r[1]) == tags, r
            assert not s.errors, s.errors
        finally:
            await s.close()


run_tests(globals())
