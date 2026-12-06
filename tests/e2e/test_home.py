"""Home: names its audience without a kicker, shows the cosmos entry, and puts one thing to do next first: chapter 1 and a
"guess before you read" question for a first visit, the place to pick up for a returning reader. Shows how far each chapter has been read.
Run: python3 tests/e2e/test_home.py [test_name ...]"""
from harness import open_page, run_tests

GO = """async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 1000)); }"""
SHOW = """async (ids) => { for (const id of [].concat(ids)) { document.getElementById(id).scrollIntoView(); let there = false;      // software rendering: wait for the page to notice, not for a fixed time
    for (let k = 0; k < 200 && !there; k++) { await new Promise(f => setTimeout(f, 50)); there = [...document.querySelectorAll('#tocl a.on')].some(a => a.dataset.t === id); }
    if (!there) throw new Error('never reached ' + id); } }"""
PRIMARY = "() => [...document.querySelectorAll('#view .btn-primary')].map(a => [a.getAttribute('href'), (a.querySelector('.hr-t') || a).textContent])"   # one page, one primary action
QUIET = "() => [...document.querySelectorAll('.home-acts .btn-ghost')].map(a => a.getAttribute('href'))"
MARK = lambda **kv: ''.join("localStorage.setItem('einstein_%s', '%s');" % (k, v) for k, v in kv.items())


async def test_fresh_home():
    s = await open_page('home')
    try:
        r = await s.page.evaluate("""() => ({
            heads: [...document.querySelectorAll('#view h1, #view h2, #view h3')].map(h => h.tagName),
            kicker: !!document.querySelector('.hero .kicker'), steps: document.querySelectorAll('.step').length,
            tip: getComputedStyle(document.querySelector('.atom-tip')).opacity, tipText: document.querySelector('.atom-tip').textContent,
            resume: !!document.querySelector('.home-resume'), bars: document.querySelectorAll('.pick-bar').length,
            opts: [...document.querySelectorAll('.tryq .opt')].map(o => o.textContent.trim()), q: document.querySelector('.tryq-q').textContent,
            lead: document.querySelector('.hero p').textContent })""")
        assert r['heads'] == ['H1'] + ['H2'] * 4, r['heads']                           # no skipped heading level
        assert not r['kicker'] and r['steps'] == 0, r
        assert r['tip'] == '1' and 'กำเนิดจักรวาล' in r['tipText'], r            # the cosmos entry is named without hovering
        assert not r['resume'] and r['bars'] == 0, r                            # nothing read yet: no resume, no bars
        assert await s.page.evaluate(PRIMARY) == [['#mech', 'เริ่มบทที่ 1']]
        # beside it, the simulation of that same chapter: throwing a ball, not the hardest one there is
        assert await s.page.evaluate("() => [...document.querySelectorAll('.home-acts .btn-ghost')].map(a => [a.getAttribute('href'), a.textContent])") == [['#mech-sim', 'ลองยิงลูกบอลในการจำลอง']]
        assert len(r['opts']) == 3 and '30°' in r['q'] and '60°' in r['q'], r
        # it promises what the exercises are, not the name of an exam they were never checked against
        assert 'ทุกคนที่อยากเข้าใจฟิสิกส์' in r['lead'] and 'บทละ 20 ข้อ' in r['lead'] and 'จากแนวคิดถึงโจทย์ประยุกต์' in r['lead'] and 'TPAT3' not in r['lead'], r['lead']
        assert 'TPAT3' not in await s.page.evaluate("() => document.querySelector('meta[name=description]').content")
        # what the page promises is what the site has: a guess in every section, a simulation in every chapter
        assert 'ทุกหัวข้อเปิดด้วยคำถาม' in r['lead'] and 'ทุกบทมีแบบจำลองสามมิติ' in r['lead'], r['lead']
        has = await s.page.evaluate("""() => MODS.map(m => { const c = document.getElementById('lec-' + m.id).content;
            return [m.id, c.querySelectorAll('h2').length === c.querySelectorAll('h2 + .predict').length, typeof SIMS[m.id]]; })""")
        assert all(g and t == 'function' for _, g, t in has) and len(has) == 9, has
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_sample_question_answers_and_leads_on():
    for pick, verdict in ((0, 'คำตอบคือ “ไกลเท่ากัน”'), (2, 'ทายถูก “ไกลเท่ากัน”')):
        s = await open_page('home')
        try:
            await s.page.click('.tryq .opt[data-k="%d"]' % pick)
            await s.page.wait_for_timeout(600)
            r = await s.page.evaluate("""() => ({ fb: document.querySelector('.tryq-out .fb').className, b: document.querySelector('.tryq-out .fb b').textContent,
                right: [...document.querySelectorAll('.tryq .opt.right')].map(o => o.dataset.k), wrong: document.querySelectorAll('.tryq .opt.wrong').length, sel: [...document.querySelectorAll('.tryq .opt.sel')].map(o => o.dataset.k),
                locked: [...document.querySelectorAll('.tryq .opt')].every(o => o.disabled),
                sim: document.querySelector('.tryq-out a.try').getAttribute('href'), read: document.querySelector('.tryq-out .tryq-read').getAttribute('href'),
                ans: document.querySelector('.tryq-out .fb').textContent })""")
            assert r['b'] == verdict and r['fb'] == ('fb ok' if pick == 2 else 'fb warn'), r      # a guess is not an error
            assert r['right'] == ['2'] and r['wrong'] == 0 and r['sel'] == ([] if pick == 2 else [str(pick)]) and r['locked'], r
            assert 'ไกลเท่ากัน' in r['ans'], r
            assert r['read'] == '#mech?s=s3', r
            assert r['sim'].startswith('#mech-sim?p=angle30&from=s3&t='), r
            # the sim opens at 30° with the lecture's task card
            await s.page.click('.tryq-out a.try')
            await s.page.wait_for_timeout(2000)
            r = await s.page.evaluate("""() => ({ th: [...document.querySelectorAll('#panel .ctl')].find(c => c.textContent.includes('มุมยิง θ')).querySelector('.ctl-val').textContent,
                mission: !!document.querySelector('#panel .mission') })""")
            assert r == {'th': '30°', 'mission': True}, r
            # "back to reading": the lecture opens at the same answer, its link to the sim in the middle of the screen
            await s.page.click('#panel .mission-back')
            await s.page.wait_for_timeout(2000)
            r = await s.page.evaluate("""() => { const a = document.querySelector('#s3 + .predict a.predict-try'), b = a.getBoundingClientRect();
                return [Math.abs(b.top + b.height / 2 - innerHeight / 2) < 30, document.activeElement === a]; }""")
            assert r == [True, True], r
            # the same question in the lecture already shows the answer just seen, and so does home on the way back
            await s.page.evaluate(GO, '#mech')
            assert await s.page.evaluate("() => document.querySelector('#s3 + .predict .pa').checkVisibility()")
            await s.page.evaluate(GO, '#home')
            assert await s.page.inner_text('.tryq-out .fb b') == verdict
            assert not s.errors, s.errors
        finally:
            await s.close()


async def test_resume_and_reading_bars():
    s = await open_page('home')
    try:
        # read circuit into section 3, rest point included: two sections read through
        await s.page.evaluate(GO, '#circuit')
        await s.page.evaluate(SHOW, ['s2', 's3', 's3b'])
        # in mechanics jump ahead, then to the formula summary: nothing read through
        await s.page.evaluate(GO, '#mech')
        await s.page.evaluate(SHOW, ['s3', 'sum'])
        # then back to circuit, which becomes the chapter last read
        await s.page.evaluate(GO, '#circuit?s=s3b')
        # reading on from there: a nudge of 30 px, up and down, until the page has settled from the jump and counts it
        await s.page.wait_for_function("() => { window.__nudge = !window.__nudge; window.scrollBy(0, __nudge ? 30 : -30); return localStorage.einstein_last_ch === '\"circuit\"'; }", polling=400, timeout=15000)
        await s.page.evaluate(GO, '#home')
        r = await s.page.evaluate("""() => { const a = document.querySelector('.home-resume'), bar = id => { const b = document.querySelector(`a.pick[href="#${id}"] .pick-bar`);
                return b && [b.getAttribute('aria-label'), parseFloat(b.querySelector('i').style.width)]; };
            return { href: a && a.getAttribute('href'), text: a && a.textContent, circuit: bar('circuit'), mech: bar('mech'), waves: bar('waves') }; }""")
        assert r['href'] == '#circuit?s=s3b' and 'บทที่ 05' in r['text'] and 'หัวข้อ 3' in r['text'], r
        assert await s.page.evaluate(PRIMARY) == [['#circuit?s=s3b', 'อ่านต่อ หัวข้อ 3 วงจรอนุกรมและขนาน']]    # it outranks starting chapter 1
        assert await s.page.evaluate(QUIET) == ['#circuit-sim']                         # the simulation of the chapter being read; no "start chapter 1" beside it
        assert r['circuit'] == ['อ่านแล้ว 2 จาก 5 หัวข้อ', 40], r
        assert r['mech'] is None, r                                               # looked up, not read
        assert r['waves'] is None, r                                              # never opened: no bar
        await s.page.click('.home-resume')
        await s.page.wait_for_timeout(1500)
        top = await s.page.evaluate("() => document.getElementById('s3b').getBoundingClientRect().top")
        assert 0 <= top < 200, top
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_next_step_follows_the_reading():
    """Read to a chapter's summary: home goes on to the next chapter. Going back into a section: that section again."""
    s = await open_page('mech')
    try:
        await s.page.evaluate(SHOW, 's2')
        await s.page.evaluate(GO, '#home')
        assert await s.page.evaluate(PRIMARY) == [['#mech?s=s2', 'อ่านต่อ หัวข้อ 2 การเคลื่อนที่แนวตรงด้วยความเร่งคงตัว']]
        assert await s.page.evaluate(QUIET) == ['#mech-sim']                      # no "start chapter 1" beside carrying on in chapter 1
        await s.page.evaluate(GO, '#mech')
        await s.page.evaluate(SHOW, ['s6', 'sum'])
        await s.page.evaluate(GO, '#home')
        assert await s.page.evaluate(PRIMARY) == [['#thermo', 'ไปต่อ บทที่ 02 สสารและอุณหพลศาสตร์']]
        assert 'อ่านถึงท้าย' in await s.page.inner_text('.hr-s') and await s.page.evaluate(QUIET) == ['#mech-quiz', '#mech-sim']     # sections were skipped: it does not say all was read
        await s.page.evaluate(GO, '#mech')
        await s.page.evaluate(SHOW, ['s2', 's3', 's4', 's5', 's6', 'sum'])
        await s.page.evaluate(GO, '#home')
        assert 'จบแล้ว' in await s.page.inner_text('.hr-s')
        await s.page.evaluate(GO, '#mech?s=s4')
        await s.page.evaluate("() => window.scrollBy(0, 30)")
        await s.page.wait_for_function("() => localStorage.einstein_sec_mech === '\"s4\"'", timeout=15000)
        await s.page.evaluate(GO, '#home')
        assert (await s.page.evaluate(PRIMARY))[0][0] == '#mech?s=s4'
        assert not s.errors, s.errors
    finally:
        await s.close()
    s = await open_page('home', init_script=MARK(last_ch='"nuclear"', sec_nuclear='"s5"', read_nuclear='["s1","s2","s3","s4","s5"]', end_nuclear='true'))
    try:
        assert await s.page.evaluate(PRIMARY) == [['#nuclear-quiz', 'ทำแบบฝึกหัดบทที่ 09']]     # nothing after the last chapter
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_a_look_at_the_formulas_is_not_reading():
    """Half-way through section 2, opening the formula summary (or any section) from the list leaves the place to pick up alone."""
    s = await open_page('mech', viewport=(390, 844))
    try:
        await s.page.wait_for_timeout(1500)
        await s.page.evaluate(SHOW, 's2')
        for t in ('sum', 's5'):
            await s.page.click('#secbtn')
            await s.page.click('#secmenu a[data-t="%s"]' % t)
            await s.page.wait_for_timeout(2200)
            assert abs(await s.page.evaluate("(t) => document.getElementById(t).getBoundingClientRect().top", t)) < 200
            r = await s.page.evaluate("() => ['sec_mech', 'read_mech', 'end_mech'].map(k => JSON.parse(localStorage.getItem('einstein_' + k)))")
            assert r == ['s2', ['s1'], False], (t, r)
        await s.page.evaluate(GO, '#home')
        assert await s.page.evaluate(PRIMARY) == [['#mech?s=s2', 'อ่านต่อ หัวข้อ 2 การเคลื่อนที่แนวตรงด้วยความเร่งคงตัว']]
        # reading on from where a link landed does count
        await s.page.evaluate(GO, '#mech?s=s5')
        await s.page.wait_for_timeout(900)
        await s.page.evaluate("() => window.scrollBy(0, 200)")
        await s.page.wait_for_function("() => localStorage.einstein_sec_mech === '\"s5\"'", timeout=15000)
        await s.page.evaluate(SHOW, 's6')
        r = await s.page.evaluate("() => ['sec_mech', 'read_mech'].map(k => JSON.parse(localStorage.getItem('einstein_' + k)))")
        assert r == ['s6', ['s1', 's5']], r
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_exercises_count_as_having_started():
    """Someone who only does exercises is not a first visitor: carry on with them, or the next chapter once every level is passed."""
    rec = lambda n, t=5: "localStorage.setItem('einstein_practice_mech', JSON.stringify({ v: 1, items: Object.fromEntries(Array.from({ length: %d }, (_, i) => ['mech-' + (i < 7 ? 1 : i < 14 ? 2 : 3) + '-0' + (i < 7 ? i + 1 : i < 14 ? i - 6 : i - 13), { s: 'ok', n: 1, t: %d }])) }));" % (n, t)
    read = MARK(last_ch='"circuit"', sec_circuit='"s3"', read_circuit='["s1","s2"]', read_t=3)
    for init, want, quiet in (
            (rec(6), ['#mech-quiz', 'ทำโจทย์ต่อ บทที่ 01 รากฐานและกลศาสตร์'], ['#mech', '#mech-sim']),
            (rec(20), ['#thermo', 'ไปต่อ บทที่ 02 สสารและอุณหพลศาสตร์'], ['#mech', '#mech-sim']),
            (rec(6) + read, ['#mech-quiz', 'ทำโจทย์ต่อ บทที่ 01 รากฐานและกลศาสตร์'], ['#circuit?s=s3', '#mech-sim']),      # exercises were later
            (rec(6, 2) + read, ['#circuit?s=s3', 'อ่านต่อ หัวข้อ 3 วงจรอนุกรมและขนาน'], ['#circuit-sim'])):         # reading was later
        s = await open_page('home', viewport=(390, 844), init_script=init)
        try:
            assert await s.page.evaluate(PRIMARY) == [want] and await s.page.evaluate(QUIET) == quiet, (want, await s.page.evaluate(PRIMARY), await s.page.evaluate(QUIET))
            assert await s.page.evaluate("() => !document.querySelector('.home-lead, .tryq')")      # nor the first visit's taster
            assert not s.errors, s.errors
        finally:
            await s.close()


async def test_what_comes_first_on_a_phone():
    """First visit: the question is met before the nine chapters and starts on the first screen. Returning: the way back
    in is on the first screen, then the chapters; neither "start chapter 1" nor chapter 1's taster question is offered again.
    Nothing runs off a 360 px phone."""
    back = MARK(last_ch='"circuit"', sec_circuit='"s3"', sub_circuit='"s3b"', max_circuit=3)
    for w in (360, 390):
        for init in (None, back):
            s = await open_page('home', viewport=(w, 780), init_script=init)
            try:
                r = await s.page.evaluate("""() => { const y = q => { const e = document.querySelector(q), b = e && e.getBoundingClientRect(); return b && [b.top, b.bottom]; };
                    return { q: y('.tryq'), list: y('.home-list'), act: y('.btn-primary'), w: document.documentElement.scrollWidth,
                             start: [...document.querySelectorAll('.hero a.btn')].filter(a => a.getAttribute('href') === '#mech').length,
                             h1: Math.round(document.querySelector('.hero h1').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('.hero h1')).lineHeight)) }; }""")
                assert r['w'] <= w and r['h1'] == 2, (w, r)
                if init is None:
                    assert r['act'][1] < r['q'][0] < 780 and r['q'][1] <= r['list'][0] and r['start'] == 1, (w, r)
                else:
                    assert r['act'][1] < 500 and r['act'][1] < r['list'][0] < 780 and r['q'] is None and r['start'] == 0, (w, r)
                assert not s.errors, s.errors
            finally:
                await s.close()
    # a laptop shows all of it beside the list, without scrolling
    s = await open_page('home', viewport=(1440, 900))
    try:
        r = await s.page.evaluate("() => [document.querySelector('.tryq').getBoundingClientRect().bottom, document.querySelector('.home-list').getBoundingClientRect().left - document.querySelector('.tryq').getBoundingClientRect().right]")
        assert r[0] < 900 and r[1] > 0, r
    finally:
        await s.close()


run_tests(globals())
