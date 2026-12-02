"""Home: names its audience without a kicker, shows the cosmos entry, and puts one thing to do next first: chapter 1 and a
"guess before you read" question for a first visit, the place to pick up for a returning reader. Shows how far each chapter has been read.
Run: python3 tests/e2e/test_home.py [test_name ...]"""
from harness import open_page, run_tests

GO = """async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 1000)); }"""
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
        assert r['heads'] == ['H1', 'H2'], r['heads']                           # no skipped heading level
        assert not r['kicker'] and r['steps'] == 0, r
        assert r['tip'] == '1' and 'กำเนิดจักรวาล' in r['tipText'], r            # the cosmos entry is named without hovering
        assert not r['resume'] and r['bars'] == 0, r                            # nothing read yet: no resume, no bars
        assert await s.page.evaluate(PRIMARY) == [['#mech', 'เริ่มบทที่ 1']]
        assert len(r['opts']) == 3 and '30°' in r['q'] and '60°' in r['q'], r
        assert 'ทุกคนที่อยากเข้าใจฟิสิกส์' in r['lead'] and 'TPAT3' in r['lead'], r['lead']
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
        # read circuit up to section 3, rest point included
        await s.page.evaluate(GO, '#circuit')
        await s.page.evaluate("""async () => { for (const id of ['s2', 's3', 's3b']) { document.getElementById(id).scrollIntoView(); await new Promise(f => setTimeout(f, 250)); } }""")
        # and all of mechanics, to its formula summary
        await s.page.evaluate(GO, '#mech')
        await s.page.evaluate("""async () => { document.getElementById('s3').scrollIntoView(); await new Promise(f => setTimeout(f, 250));
            document.getElementById('sum').scrollIntoView(); await new Promise(f => setTimeout(f, 250)); }""")
        # then back to circuit, which becomes the chapter last read
        await s.page.evaluate(GO, '#circuit?s=s3b')
        await s.page.evaluate("() => window.scrollBy(0, 30)")
        await s.page.wait_for_timeout(300)
        await s.page.evaluate(GO, '#home')
        r = await s.page.evaluate("""() => { const a = document.querySelector('.home-resume'), bar = id => { const b = document.querySelector(`a.pick[href="#${id}"] .pick-bar`);
                return b && [b.getAttribute('aria-label'), parseFloat(b.querySelector('i').style.width)]; };
            return { href: a && a.getAttribute('href'), text: a && a.textContent, circuit: bar('circuit'), mech: bar('mech'), waves: bar('waves') }; }""")
        assert r['href'] == '#circuit?s=s3b' and 'บทที่ 05' in r['text'] and 'หัวข้อ 3' in r['text'], r
        assert await s.page.evaluate(PRIMARY) == [['#circuit?s=s3b', 'อ่านต่อ หัวข้อ 3 วงจรอนุกรมและขนาน']]    # it outranks starting chapter 1
        assert await s.page.evaluate(QUIET) == ['#mech', '#atom-sim']
        assert r['circuit'] == ['อ่านถึงหัวข้อ 3 จาก 5', 60], r
        assert r['mech'] == ['อ่านถึงหัวข้อ 6 จาก 6', 100], r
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
        show = "async (id) => { document.getElementById(id).scrollIntoView(); await new Promise(f => setTimeout(f, 250)); }"
        await s.page.evaluate(show, 's2')
        await s.page.evaluate(GO, '#home')
        assert await s.page.evaluate(PRIMARY) == [['#mech?s=s2', 'อ่านต่อ หัวข้อ 2 การเคลื่อนที่แนวตรงด้วยความเร่งคงตัว']]
        assert await s.page.evaluate(QUIET) == ['#atom-sim']                      # no "start chapter 1" beside carrying on in chapter 1
        await s.page.evaluate(GO, '#mech')
        for sec in ('s6', 'sum'):
            await s.page.evaluate(show, sec)
        await s.page.evaluate(GO, '#home')
        assert await s.page.evaluate(PRIMARY) == [['#thermo', 'ไปต่อ บทที่ 02 สสารและอุณหพลศาสตร์']]
        assert 'จบแล้ว' in await s.page.inner_text('.hr-s') and await s.page.evaluate(QUIET) == ['#mech-quiz', '#atom-sim']
        await s.page.evaluate(GO, '#mech?s=s4')
        await s.page.evaluate("() => window.scrollBy(0, 30)")
        await s.page.wait_for_timeout(300)
        await s.page.evaluate(GO, '#home')
        assert (await s.page.evaluate(PRIMARY))[0][0] == '#mech?s=s4'
        assert not s.errors, s.errors
    finally:
        await s.close()
    s = await open_page('home', init_script=MARK(last_ch='"nuclear"', sec_nuclear='"s5"', max_nuclear=5, end_nuclear='true'))
    try:
        assert await s.page.evaluate(PRIMARY) == [['#nuclear-quiz', 'ทำแบบฝึกหัดบทที่ 09']]     # nothing after the last chapter
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_what_comes_first_on_a_phone():
    """First visit: the question is met before the nine chapters and starts on the first screen. Returning: the way back
    in is on the first screen and the chapters come before the question. Nothing runs off a 360 px phone."""
    back = MARK(last_ch='"circuit"', sec_circuit='"s3"', sub_circuit='"s3b"', max_circuit=3)
    for w in (360, 390):
        for init in (None, back):
            s = await open_page('home', viewport=(w, 780), init_script=init)
            try:
                r = await s.page.evaluate("""() => { const y = q => { const b = document.querySelector(q).getBoundingClientRect(); return [b.top, b.bottom]; };
                    return { q: y('.tryq'), list: y('.home-list'), act: y('.btn-primary'), w: document.documentElement.scrollWidth,
                             h1: Math.round(document.querySelector('.hero h1').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('.hero h1')).lineHeight)) }; }""")
                assert r['w'] <= w and r['h1'] == 2, (w, r)
                if init is None:
                    assert r['act'][1] < r['q'][0] < 780 and r['q'][1] <= r['list'][0], (w, r)
                else:
                    assert r['act'][1] < 500 and r['act'][1] < r['list'][0] < 780 and r['list'][1] <= r['q'][0], (w, r)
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
