"""The site without a mouse and without seeing it: what Tab stops at, where the focus goes after a link, headings on every page,
controls that say what they show, the 3D scenes from the keyboard, and the film as a dialog.
Run: python3 tests/e2e/test_keyboard.py [test_name ...]"""
import asyncio, base64
from harness import open_page, run_tests
from playwright.async_api import Error

MODS = ['mech', 'thermo', 'waves', 'estat', 'circuit', 'particle', 'em', 'atom', 'nuclear']
GO = """async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 900)); }"""
WHO = "() => { const a = document.activeElement; return [a.tagName, a.id, (a.getAttribute('aria-label') || a.textContent).trim().replace(/\\s+/g, ' ')]; }"
STOPS = """() => [...document.querySelectorAll('a[href],button,input,summary,[tabindex]')].filter(e => e.tabIndex >= 0 && !e.disabled && e.checkVisibility()).length"""


async def test_formulas_are_read_not_operated():
    """A chapter has 45 to 273 formulas. None of them is a stop on the way through the page, and none opens an English menu;
    the MathML that a screen reader reads is still inside each."""
    s = await open_page('home')
    try:
        for mod in ('mech', 'circuit'):
            await s.page.evaluate(GO, '#' + mod)
            await s.page.wait_for_function("() => document.querySelectorAll('#lec mjx-container').length > 40", timeout=60000)
            r = await s.page.evaluate("""() => { const all = [...document.querySelectorAll('#lec mjx-container')];
                return [all.length, all.filter(c => c.tabIndex >= 0).length, all.filter(c => !c.querySelector('mjx-assistive-mml math')).length]; }""")
            assert r[0] > 40 and r[1] == 0 and r[2] == 0, (mod, r)
            assert await s.page.evaluate(STOPS) < 100, mod
        await s.page.evaluate("() => { const c = document.querySelector('#lec mjx-container'); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 200 })); }")
        await s.page.wait_for_timeout(400)
        assert await s.page.evaluate("() => document.querySelectorAll('[class*=CtxtMenu]').length") == 0
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_focus_goes_where_the_link_led():
    s = await open_page('home')
    key, who = s.page.keyboard.press, lambda: s.page.evaluate(WHO)
    try:
        await key('Tab')
        assert (await who())[1] == 'skip' and await s.page.evaluate("() => document.getElementById('skip').getBoundingClientRect().top >= 0")      # first stop, and it shows
        url = s.page.url
        await key('Enter')
        assert (await who())[0] == 'H1' and s.page.url == url                                  # past the top bar, without leaving the page
        await s.page.focus('.home-acts .btn-primary, .home-acts a')
        await key('Enter')
        await s.page.wait_for_function("() => document.activeElement.tagName === 'H1' && document.activeElement.textContent === 'รากฐานและกลศาสตร์'", timeout=15000)
        await s.page.focus('#tocl a[data-t="s3"]')
        await key('Enter')
        assert (await who())[1] == 's3'                                                        # a section link moves the reader, not only the page
        await key('Tab')
        assert await s.page.evaluate("() => document.querySelector('#s3').nextElementSibling.contains(document.activeElement)")       # its opening question is next
        await s.page.evaluate(GO, '#waves?s=s2')
        assert (await who())[1] == 's2'
        await s.page.evaluate(GO, '#waves-sim')
        assert (await who())[1] == 'panel'
        await s.page.evaluate(GO, '#waves-quiz')
        assert (await who())[0] == 'H1'
        await key('Tab')
        await key('Enter')                                                                     # level 1
        await s.page.wait_for_function("() => document.activeElement.classList.contains('opt')", timeout=15000)
        await s.page.evaluate("() => document.getElementById('themeBtn').focus()")
        await key('Enter')                                                                     # redrawing the same page leaves the focus alone
        await s.page.wait_for_timeout(500)
        assert (await who())[1] == 'themeBtn'
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_the_chapter_list_is_a_list_of_links():
    for vp in ((1280, 800), (390, 844)):
        s = await open_page('waves', viewport=vp)
        key = s.page.keyboard.press
        hidden = "() => document.querySelector('#chsheet').hidden"
        try:
            assert await s.page.evaluate("() => document.querySelectorAll('[role=menu],[role=menuitem],[aria-haspopup]').length") == 0      # no promise of arrow keys
            await s.page.focus('#chpick')
            await key('Enter')
            assert not await s.page.evaluate(hidden) and await s.page.get_attribute('#chpick', 'aria-expanded') == 'true'
            seen = []
            for _ in MODS:
                await key('Tab')
                seen.append(await s.page.evaluate("() => document.activeElement.getAttribute('href')"))
            assert seen == ['#' + m for m in MODS], seen
            await key('Tab')
            assert await s.page.evaluate(hidden) and await s.page.get_attribute('#chpick', 'aria-expanded') == 'false'                       # tabbing on closes it
            assert not s.errors, s.errors
        finally:
            await s.close()


async def test_every_page_has_its_headings():
    """One h1 that names the page, no level skipped, and a title that tells a chapter's three pages apart."""
    s = await open_page('home')
    titles = []
    try:
        for h in ['home'] + [m + t for m in MODS for t in ('', '-sim', '-quiz')]:
            await s.page.evaluate(GO, '#' + h)
            r = await s.page.evaluate("() => [...document.querySelectorAll('#view h1,#view h2,#view h3,#view h4')].filter(x => x.checkVisibility()).map(x => [+x.tagName[1], x.textContent.trim()])")
            assert r and r[0][0] == 1 and [x[0] for x in r].count(1) == 1 and all(x[1] for x in r), (h, r[:4])
            assert all(b[0] <= a[0] + 1 for a, b in zip(r, r[1:])), (h, [x[0] for x in r])
            titles.append(await s.page.title())
        assert len(set(titles)) == len(titles) == 28, titles
        await s.page.evaluate(GO, '#mech-quiz')
        await s.page.click('.px-go')
        await s.page.wait_for_selector('.px-run')
        assert 'ข้อ 1 จาก' in await s.page.evaluate("() => document.querySelector('#view h1').textContent")
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_controls_say_what_they_show():
    s = await open_page('home')
    ROW = """() => { const bad = [];
        document.querySelectorAll('#panel .seg').forEach(g => { if (g.getAttribute('role') !== 'group' || !g.getAttribute('aria-label')) bad.push(['no name', g.textContent]); });
        document.querySelectorAll('#panel .seg button,#panel .lv').forEach(b => { if (b.getAttribute('aria-pressed') !== String(b.classList.contains('on'))) bad.push(['pressed', b.textContent]); });
        document.querySelectorAll('#panel input[type=range]').forEach(i => { const v = i.closest('.ctl').querySelector('.ctl-val').textContent; if (i.getAttribute('aria-valuetext') !== v) bad.push(['value', v, i.getAttribute('aria-valuetext')]); });
        return bad; }"""
    try:
        for mod in MODS:
            await s.page.evaluate(GO, '#%s-sim' % mod)
            assert await s.page.evaluate(ROW) == [], (mod, await s.page.evaluate(ROW))
            await s.page.evaluate("""() => { document.querySelectorAll('#panel .seg').forEach(g => { if (g.checkVisibility()) g.lastElementChild.click(); });
                document.querySelectorAll('#panel input[type=range]').forEach(i => { if (i.disabled || !i.checkVisibility()) return; i.stepUp(); i.dispatchEvent(new Event('input', { bubbles: true })); }); }""")
            await s.page.wait_for_timeout(150)
            assert await s.page.evaluate(ROW) == [], (mod, await s.page.evaluate(ROW))
        # another circuit brings its own numbers to the same sliders
        await s.page.evaluate(GO, '#circuit-sim')
        n = await s.page.evaluate("() => document.querySelectorAll('.ck-scenes button').length")
        assert n > 3, n
        for k in range(n):
            await s.page.evaluate("(k) => document.querySelectorAll('.ck-scenes button')[k].click()", k)
            assert await s.page.evaluate(ROW) == [], (k, await s.page.evaluate(ROW))
        # a logarithmic slider says nanometres, and the result of moving it is said as well
        await s.page.evaluate(GO, '#em-sim')
        await s.page.focus('#panel input[type=range]')
        await s.page.keyboard.press('ArrowRight')
        assert (await s.page.evaluate("() => document.activeElement.getAttribute('aria-valuetext')")).endswith(' nm')
        await s.page.wait_for_function("() => /THz/.test(document.querySelector('#simsay').textContent)", timeout=10000)
        # a question names its choices; the chosen one is pressed; the right one is said, not only coloured
        await s.page.evaluate(GO, '#mech')
        assert await s.page.evaluate("() => [...document.querySelectorAll('.guess-opts')].every(g => document.getElementById(g.getAttribute('aria-labelledby')).textContent.endsWith('?'))")
        await s.page.evaluate(GO, '#mech-quiz')
        await s.page.click('.px-go')
        await s.page.wait_for_selector('.px-opts')
        assert await s.page.evaluate("() => document.getElementById(document.querySelector('.px-opts').getAttribute('aria-labelledby')).classList.contains('px-q')")
        await s.page.keyboard.press('Space')
        assert await s.page.evaluate("() => [...document.querySelectorAll('.px-opts .opt')].map(o => o.getAttribute('aria-pressed'))") == ['true', 'false', 'false', 'false']
        await s.page.click('.px-check')
        assert await s.page.evaluate("() => [...document.querySelectorAll('.px-opts .opt')].filter(o => o.textContent.includes('(คำตอบที่ถูก)')).map(o => o.classList.contains('right'))") == [True]
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_the_scene_from_the_keyboard():
    s = await open_page('mech-sim')
    key, ev = s.page.keyboard.press, s.page.evaluate
    try:
        moved = "() => document.querySelector('#stage').classList.contains('moved')"
        await s.page.focus('#stage canvas')
        assert await ev("() => document.querySelector('#stage canvas').getAttribute('aria-label').includes('ลูกศร: หมุน')")
        for k in ('ArrowRight', 'ArrowUp', '+'):
            await key(k)
        await s.page.wait_for_function(moved, timeout=10000)
        await s.page.click('#tReset')
        await s.page.wait_for_function("() => !document.querySelector('#stage').classList.contains('moved')", timeout=10000)

        # electrostatics: measure, place, pick up, move, put down, delete
        await ev(GO, '#estat-sim')
        await key('Shift+Tab')
        await key('Shift+Tab')                                                                 # back from the panel, over the pause button, to the scene
        assert (await ev(WHO))[0] == 'CANVAS' and 'Enter' in await ev("() => document.querySelector('.sim-hint').textContent")                # reached with Tab, the hint speaks of keys
        n = await ev("() => __ef.charges().length")
        P = "() => document.querySelector('.sim-strip [data-k=P]').textContent"
        a = await ev(P)
        for _ in range(4):
            await key('ArrowUp')
        b = await ev(P)
        z = lambda t: float(t.split(',')[1].split(')')[0].replace('−', '-'))
        assert z(b) == z(a) - 2, (a, b)                                                        # half a centimetre a press, away from the viewer
        await s.page.wait_for_function("(p) => document.querySelector('#simsay').textContent.includes(p)", arg=b, timeout=10000)                # and the reading there is said
        await ev("() => document.querySelector('#panel .ef-mode button[data-v=pos]').click()")
        await key('Enter')
        assert await ev("() => __ef.charges().length") == n + 1
        x0 = await ev("() => __ef.charges().pop().x")
        await key('Enter')
        for _ in range(3):
            await key('ArrowLeft')
        await key('Enter')
        assert await ev("() => __ef.charges().pop().x") == x0 - 1.5 and 'วาง' in await ev("() => document.querySelector('.ef-msg').textContent")
        await key('ArrowLeft')
        assert await ev("() => __ef.charges().pop().x") == x0 - 1.5                             # put down: arrows move P again
        await key('Delete')
        assert await ev("() => __ef.charges().length") == n

        # waves: P moves and what the water does there is said
        await ev(GO, '#waves-sim')
        await s.page.focus('#stage canvas')
        await key('ArrowLeft')
        await s.page.wait_for_function("() => document.querySelector('#simsay').textContent.startsWith('จุด P')", timeout=10000)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_the_film_is_a_dialog():
    s = await open_page('home')
    key, ev = s.page.keyboard.press, s.page.evaluate
    try:
        await s.page.focus('#heroAtom')
        await key('Enter')
        await s.page.wait_for_function("() => document.activeElement.closest('.cc')", timeout=30000)
        for k in ['Tab'] * 14 + ['Shift+Tab'] * 14:                                            # all the way round, both ways: never behind it
            await key(k)
            assert await ev("() => document.activeElement === document.body || !!document.activeElement.closest('.cc')"), await ev(WHO)
        assert await ev("() => document.getElementById('view').inert && document.querySelector('.topbar').inert")
        await s.page.wait_for_function("() => /[ก-๙]/.test(document.querySelector('.cc-range').getAttribute('aria-valuetext') || '')", timeout=10000)                # the era and the time, not 0.37
        await key('Escape')
        await s.page.wait_for_function("() => document.activeElement.id === 'heroAtom'", timeout=15000)
        assert await ev("() => [...document.body.children].filter(e => e.inert).length") == 0
        assert not s.errors, s.errors
    finally:
        await s.close()


# the caption's lines with their colours, and the picture that is behind them once the words are taken away
CAP = """() => { const out = [], w = document.createTreeWalker(document.querySelector('.cc-cap'), NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode, e = n.parentElement; if (!n.textContent.trim() || !e.checkVisibility({ opacityProperty: true })) continue;
        const r = document.createRange(); r.selectNodeContents(n); for (const b of r.getClientRects()) if (b.width > 4) out.push([b.x, b.y, b.width, b.height, getComputedStyle(e).color, n.textContent.trim().slice(0, 20)]); }
    const st = document.createElement('style'); st.id = 'nowords'; st.textContent = '.cc-cap *{color:transparent!important;text-shadow:none!important}'; document.head.append(st); return out; }"""
RATIO = """async ([png, lines]) => { document.getElementById('nowords').remove();
    const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const lin = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, L = p => .2126 * lin(p[0]) + .7152 * lin(p[1]) + .0722 * lin(p[2]);
    return lines.map(([x, y, w, h, col, t]) => { const d = g.getImageData(x, y, w, h).data, a = []; for (let i = 0; i < d.length; i += 4) a.push(L([d[i], d[i + 1], d[i + 2]]));
        a.sort((p, q) => p - q); return [+((L(col.match(/[\\d.]+/g).map(Number)) + .05) / (a[Math.floor(a.length * .9)] + .05)).toFixed(1), t]; }); }"""


async def test_the_film_can_be_read():
    """The first instants are white and the Sun is bright: the words in front of them keep 4.5 to 1."""
    for vp in ((390, 844), (1280, 800)):
        try:
            await read_the_film(vp)
        except Error as e:
            # Once, in a full run on a busy machine, the browser went away mid-film (software WebGL at 1280 px is heavy);
            # twelve runs since, three at a time among them, never did. A browser that is gone says nothing about the
            # captions, so that viewport is read again in a fresh one; a contrast that fails is never tried twice.
            if type(e).__name__ != 'TargetClosedError':
                raise
            print('note: the browser closed during the film at', vp, '- reading it again in a fresh one')
            await read_the_film(vp)


async def read_the_film(vp):
    s = await open_page('home', viewport=vp)
    gone = []
    s.page.on('crash', lambda *_: gone.append('the page crashed'))
    s.browser.on('disconnected', lambda *_: gone.append('the browser disconnected'))
    try:
        await s.page.click('#heroAtom')
        await s.page.wait_for_function("() => document.querySelector('.cc-cap.show') && !document.querySelector('.cc').classList.contains('flashing') && getComputedStyle(document.querySelector('.cc-cap')).opacity === '1' && getComputedStyle(document.querySelector('.cc-cap-text')).opacity === '1'", timeout=40000)
        for at in (0, .85, 1):
            if at:
                await s.page.evaluate("(f) => { const r = document.querySelector('.cc-range'); r.value = +r.min + f * (r.max - r.min); r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }", at)
                await s.page.wait_for_timeout(2500)
            lines = await s.page.evaluate(CAP)
            r = await s.page.evaluate(RATIO, [base64.b64encode(await s.page.screenshot()).decode(), lines])
            assert len(r) >= 3 and min(r)[0] >= 4.5, (vp, at, sorted(r)[:3])
        assert not s.errors, s.errors
    except Error as e:
        if type(e).__name__ == 'TargetClosedError':   # say what went: the events come in just after the error
            await asyncio.sleep(0.5)
            print('note:', ', '.join(gone) or 'no crash or disconnect reported', '| browser still connected:', s.browser.is_connected(),
                  '| last page errors:', s.errors[-3:])
        raise
    finally:
        await s.close()


run_tests(globals())
