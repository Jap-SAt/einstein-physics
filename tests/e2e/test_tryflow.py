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
        want = {'up': (['40.0 m/s', '85°', '0.0 m'], ['t', 'vy']), 'angle30': (['20.0 m/s', '30°', '0.0 m'], ['T', 'R', 'H']),
                'energy': (['15.0 m/s', '60°', '10.0 m'], ['ek', 'ep', 'e'])}
        assert [h.split('p=')[1].split('&')[0] for h in links] == list(want), links
        for href, (vals, bar) in zip(links, want.values()):
            await s.page.evaluate(GO, href)
            r = await s.page.evaluate("""() => ({ v: ['อัตราเร็วต้น u', 'มุมยิง θ', 'ความสูงจุดยิง h₀'].map(t => [...document.querySelectorAll('#panel .ctl')].find(c => c.textContent.includes(t)).querySelector('.ctl-val').textContent),
                bar: [...document.querySelectorAll('.sim-strip [data-k]')].map(e => e.dataset.k) })""")
            assert r == {'v': vals, 'bar': bar}, (href, r)               # the bar that stays in view holds the numbers the task asks about
        # ...and they are live: the sum stands still while its parts change
        read = "() => [...document.querySelectorAll('.sim-strip [data-k]')].map(e => parseFloat(e.textContent))"
        a = await s.page.evaluate(read)
        await s.page.wait_for_function("(k) => parseFloat(document.querySelector('.sim-strip [data-k=ek]').textContent) !== k", arg=a[0], timeout=15000)   # software rendering: frames can be far apart
        b = await s.page.evaluate(read)
        assert a[0] != b[0] and a[1] != b[1] and a[2] == b[2] and abs(b[0] + b[1] - b[2]) < 0.11, (a, b)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_gas_does_what_the_lecture_says():
    """Chapter 2's two tasks, done: twice as hot in the same room gives about twice the pressure; an insulated gas pressed to half
    its volume warms by itself, by about 2^(2/3) as theory has it."""
    s = await open_page('home')
    SET = """([label, x]) => { const el = [...document.querySelectorAll('#panel .ctl')].find(c => c.querySelector('label') && c.querySelector('label').textContent.includes(label)).querySelector('input'); el.value = x; el.dispatchEvent(new Event('input', { bubbles: true })); }"""
    BAR = "() => Object.fromEntries([...document.querySelectorAll('.sim-strip [data-k]')].map(e => [e.dataset.k, parseFloat(e.textContent)]))"
    try:
        heat, insulated = await try_links(s, 'thermo')
        assert 'p=heat&' in heat and 'p=insulated&' in insulated, (heat, insulated)
        await s.page.evaluate(GO, heat)
        a = await s.page.evaluate(BAR)
        assert set(a) == {'pm', 'v'}, a
        lo = []
        for _ in range(10):
            lo.append((await s.page.evaluate(BAR))['pm']); await s.page.wait_for_timeout(700)
        await s.page.evaluate(SET, ['อุณหภูมิ T', 600]); await s.page.wait_for_timeout(9000)
        hi = []
        for _ in range(10):
            hi.append((await s.page.evaluate(BAR))['pm']); await s.page.wait_for_timeout(700)
        assert 1.7 < (sum(hi) / sum(lo)) < 2.3, (lo, hi)
        await s.page.evaluate(GO, insulated)
        a = await s.page.evaluate(BAR)
        assert set(a) == {'T', 'vrms'} and abs(a['T'] - 300) <= 1, a
        await s.page.evaluate(SET, ['ตำแหน่งลูกสูบ', 5])
        await s.page.wait_for_function("() => parseFloat(document.querySelector('#panel .ro [data-k=v]').textContent) <= 500", timeout=90000)
        await s.page.wait_for_timeout(1000)
        b = await s.page.evaluate(BAR)
        assert 1.5 < b['T'] / a['T'] < 1.85, (a, b)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_waves_do_what_the_lecture_says():
    """Chapter 3's two tasks, done on a phone: a longer wave has a lower frequency and the same speed; P on the middle line is
    strong and P on a dashed line is weak, and the bar in view shows both numbers."""
    s = await open_page('home', viewport=(390, 844))
    SET = """([label, x]) => { const el = [...document.querySelectorAll('#panel .ctl')].find(c => c.querySelector('label') && c.querySelector('label').textContent.includes(label)).querySelector('input'); el.value = x; el.dispatchEvent(new Event('input', { bubbles: true })); }"""
    BAR = "() => Object.fromEntries([...document.querySelectorAll('.sim-strip [data-k]')].map(e => [e.dataset.k, parseFloat(e.textContent.replace('≈', ''))]))"
    try:
        speed, probe = await try_links(s, 'waves')
        assert 'p=speed&' in speed and 'p=probe&' in probe, (speed, probe)
        await s.page.evaluate(GO, speed)
        assert await s.page.evaluate(BAR) == {'lam': 3, 'f': 2, 'v': 6}
        await s.page.evaluate(SET, ['ความยาวคลื่น', 6])
        await s.page.wait_for_function("() => document.querySelector('.sim-strip [data-k=lam]').textContent.startsWith('6')", timeout=15000)
        assert await s.page.evaluate(BAR) == {'lam': 6, 'f': 1, 'v': 6}
        await s.page.evaluate(GO, probe)
        await s.page.wait_for_function("() => /[0-9]/.test(document.querySelector('.sim-strip [data-k=amp]').textContent)", timeout=15000)
        assert set(await s.page.evaluate(BAR)) == {'drl', 'amp'}
        box = await s.page.evaluate("() => { const r = document.querySelector('#stage canvas').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }")
        seen = []
        for k in range(14):                                                           # walk P sideways from the middle line
            await s.page.mouse.click(box[0] + box[2] * (0.5 + 0.02 * k), box[1] + box[3] * 0.62); await s.page.wait_for_timeout(500)
            r = await s.page.evaluate(BAR); seen.append((r['drl'], r['amp']))
        assert seen[0][0] < 0.05 and seen[0][1] > 1.95, seen                          # equally far from both: as strong as it gets
        near = min(seen, key=lambda x: abs(x[0] - 0.5))
        assert abs(near[0] - 0.5) < 0.15 and near[1] < 1.0, seen                      # half a wavelength further: they cancel
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_try_link_task_travels_into_the_sim():
    """The sim shows the try link's own words as the task (less "in the simulation": we are in it), with the way back to its section."""
    s = await open_page('home')
    try:
        for mod in ['mech', 'thermo', 'waves', 'estat', 'circuit', 'particle', 'em', 'atom', 'nuclear']:
            await s.page.evaluate(GO, '#' + mod)
            hrefs = await s.page.evaluate("() => [...document.querySelectorAll('#lec a.try')].map(a => a.getAttribute('href'))")
            src = await s.page.evaluate(r"""(m) => [...document.getElementById('lec-' + m).content.querySelectorAll('a.try')].map(a =>
                [a.textContent.replace(/\s*→\s*$/, '').replace(/(\s?)ในการจำลอง(\s?)/, (_, x, y) => x || y).replace(/\s+/g, ' ').trim(), a.textContent.includes('\\(')])""", mod)
            assert len(hrefs) == len(src) > 0, mod
            for i, (href, (text, has_math)) in enumerate(zip(hrefs, src)):
                q = dict(kv.split('=') for kv in href.split('?')[1].split('&'))
                assert q['t'] == str(i), href
                await s.page.evaluate(GO, href)
                r = await s.page.evaluate(r"""() => { const m = document.querySelector('#panel .mission');
                    return m && { first: m === document.querySelector('#panel').firstElementChild, chip: !!document.querySelector('#panel .backchip'),
                                  text: m.querySelector('.mission-t').textContent.replace(/\s+/g, ' ').trim(),
                                  from: m.querySelector('.mission-from').textContent, back: m.querySelector('.mission-back').getAttribute('href') }; }""")
                assert r and r['first'] and not r['chip'], (href, r)
                assert 'ในการจำลอง' not in r['text'] and not await s.page.evaluate("() => !!document.querySelector('#panel .starter')"), (href, r)
                assert r['back'] == '#%s?s=%s&t=%s' % (mod, q['from'], q['t']), (href, r)
                assert ('หัวข้อ %d' % int(q['from'][1:])) in r['from'], (href, r)
                if has_math:
                    await s.page.wait_for_timeout(600)
                    assert await s.page.evaluate("() => !!document.querySelector('#panel .mission mjx-container')"), href
                else:
                    assert r['text'] == text, (href, r['text'], text)
        # an index that does not point at a try link of this sim: no task from the lecture, but the chip back and the sim's own starter
        await s.page.evaluate(GO, '#circuit-sim?from=s2&t=99')
        r = await s.page.evaluate("() => [!!document.querySelector('#panel .mission:not(.starter)'), !!document.querySelector('#panel .starter'), document.querySelector('#panel .backchip').getAttribute('href')]")
        assert r == [False, True, '#circuit?s=s2'], r
        # no section known for a chapter never read: only the starter
        await s.page.evaluate(GO, '#nuclear-sim')
        assert await s.page.evaluate("() => !document.querySelector('#panel .backchip, #panel .mission:not(.starter)') && !!document.querySelector('#panel .starter')")
        assert not s.errors, s.errors
    finally:
        await s.close()


LANDED = r"""([sel, i]) => { const a = document.querySelectorAll(sel)[i], r = a.getBoundingClientRect();
    return { off: Math.round(Math.abs(r.top + r.height / 2 - innerHeight / 2)), focus: document.activeElement === a,
             tabindex: a.getAttribute('tabindex'), drawn: !!document.querySelector('#lec mjx-container'), hash: location.hash }; }"""


async def follow(s, sel, i):
    """the reader scrolls to a link of the lecture and follows it to the sim"""
    await s.page.evaluate("([sel, i]) => document.querySelectorAll(sel)[i].scrollIntoView({ block: 'center' })", [sel, i])
    await s.page.wait_for_timeout(300)
    await s.page.locator(sel).nth(i).click()
    await s.page.wait_for_timeout(900)
    assert '-sim?' in await s.page.evaluate("() => location.hash")


async def test_back_from_the_sim_lands_on_the_try_link():
    """Back from a sim, by its "back to reading" link or by the browser's Back, the try link that was followed is in the middle
    of the screen with the focus once the formulas are drawn: not the top of its section, screens above it. Left by its twin in
    the section's answer, the twin is; with that answer closed again, the try link itself."""
    for vp in [(1280, 800), (390, 844)]:
        s = await open_page('home', viewport=vp)
        try:
            for mod, pick in [('mech', "a => a.dataset.sec === 's2'"), ('circuit', "a => a.getAttribute('href').includes('twoloop-rev')")]:
                await s.page.evaluate(GO, '#' + mod)
                i = await s.page.evaluate("(f) => [...document.querySelectorAll('#lec a.try')].findIndex(eval(f))", pick)
                sec = await s.page.evaluate("(i) => document.querySelectorAll('#lec a.try')[i].dataset.sec", i)
                want = '#%s?s=%s&t=%d' % (mod, sec, i)
                await follow(s, '#lec a.try', i)
                await s.page.click('#panel .mission-back')
                await s.page.wait_for_timeout(2000)
                r = await s.page.evaluate(LANDED, ['#lec a.try', i])
                assert r['off'] < 30 and r['focus'] and r['tabindex'] is None and r['drawn'] and r['hash'] == want, (vp, mod, r)
                if mod == 'mech':                                                     # the critique's case: 2,000 px and more below its heading
                    assert await s.page.evaluate("(id) => document.getElementById(id).getBoundingClientRect().top < -innerHeight / 2", sec)
                # the browser's Back: the lecture's entry was left as the link's place
                await follow(s, '#lec a.try', i)
                await s.page.evaluate("() => history.back()")
                await s.page.wait_for_timeout(2000)
                r = await s.page.evaluate(LANDED, ['#lec a.try', i])
                assert r['off'] < 30 and r['focus'] and r['hash'] == want, (vp, mod, 'Back', r)
            # the twin in an answer: mech's projectile question
            await s.page.evaluate(GO, '#mech')
            box = "document.querySelector('#lec .predict[data-see]')"
            await s.page.evaluate("() => { const b = %s; b.scrollIntoView({ block: 'center' }); b.querySelector('.guess-skip').click(); }" % box)
            await follow(s, '#lec a.predict-try', 0)
            t = await s.page.evaluate("() => +new URLSearchParams(location.hash.split('?')[1]).get('t')")
            await s.page.click('#panel .mission-back')
            await s.page.wait_for_timeout(2000)
            r = await s.page.evaluate(LANDED, ['#lec a.predict-try', 0])
            assert r['off'] < 30 and r['focus'], (vp, 'twin', r)
            assert await s.page.evaluate("(t) => document.querySelectorAll('#lec a.try')[t].getBoundingClientRect().top > innerHeight", t)
            # the answer closed again (a new session): the try link itself
            await s.page.evaluate("() => sessionStorage.removeItem('einstein_guess')")
            await s.page.evaluate(GO, '#home')
            await s.page.evaluate(GO, '#mech?s=s3&t=%d' % t)
            await s.page.wait_for_timeout(1500)
            r = await s.page.evaluate(LANDED, ['#lec a.try', t])
            assert r['off'] < 30, (vp, 'twin hidden', r)
            assert not s.errors, s.errors
        finally:
            await s.close()


async def test_practice_points_back_to_the_lesson():
    """A wrong answer or an opened solution links to the lecture section(s) the item practises; a right answer does not."""
    s = await open_page('circuit-quiz')
    try:
        await s.page.wait_for_selector('.px-go')
        TOPICS = "() => { const it = PRACTICE.circuit.find(x => x.id === __px.current().id); return it.topics || [it.topic]; }"
        LINKS = "() => [...document.querySelectorAll('.px-fb .px-review a')].map(a => [a.getAttribute('href'), a.textContent])"
        # level 1, wrong pick
        await s.page.evaluate("() => document.querySelectorAll('.px-go')[0].click()")
        await s.page.wait_for_selector('.opt')
        topics = await s.page.evaluate(TOPICS)
        await s.page.evaluate("() => { const a = __px.current().a; [...document.querySelectorAll('.opt')].find(o => +o.dataset.oi !== a).click(); document.querySelector('.px-check').click(); }")
        links = await s.page.evaluate(LINKS)
        OPEN = "() => '&q=' + __px.current().id"                              # the lecture is told which question to come back to
        q = await s.page.evaluate(OPEN)
        assert [h for h, _ in links] == ['#circuit?s=' + t + q for t in topics], (links, topics)
        for (h, text), t in zip(links, topics):
            title = await s.page.evaluate(r"(t) => document.getElementById('lec-circuit').content.getElementById(t).textContent.replace(/^\d+/, '')", t)
            assert ('หัวข้อ %s' % t[1:]) in text and title in text, (text, title)
        # level 1, right pick: no review link
        await s.page.click('.px-next')
        await s.page.wait_for_selector('.opt')
        await s.page.evaluate("() => { const a = __px.current().a; document.querySelector('.opt[data-oi=\"' + a + '\"]').click(); document.querySelector('.px-check').click(); }")
        assert await s.page.evaluate(LINKS) == []
        # level 2: a wrong number, then the solution
        await s.page.click('.px-back')
        await s.page.evaluate("() => document.querySelectorAll('.px-go')[1].click()")
        await s.page.wait_for_selector('.px-in')
        topics = await s.page.evaluate(TOPICS)
        await s.page.fill('.px-in', '123456')
        await s.page.click('.px-check')
        q = await s.page.evaluate(OPEN)
        assert [h for h, _ in await s.page.evaluate(LINKS)] == ['#circuit?s=' + t + q for t in topics]
        await s.page.click('.px-solbtn')
        assert [h for h, _ in await s.page.evaluate(LINKS)] == ['#circuit?s=' + t + q for t in topics]
        # following it opens the lecture at that section
        await s.page.click('.px-fb .px-review a')
        await s.page.wait_for_timeout(1500)
        top = await s.page.evaluate("(id) => document.getElementById(id).getBoundingClientRect().top", topics[0])
        assert 0 <= top < 200, top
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
