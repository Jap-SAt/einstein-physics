"""Sim panels hold what the task in front of the learner needs: the rest waits in "ค่าอื่น ๆ" and "มุมมองและขนาด" at the foot
of the panel, a number the chapter has not taught yet is not shown, and symbols carry real subscripts, never v_y.
Run: python3 tests/e2e/test_sim_panels.py [test_name ...]"""
from harness import open_page, run_tests

MODS = ['mech', 'thermo', 'waves', 'estat', 'circuit', 'particle', 'em', 'atom', 'nuclear']
GO = """async (h) => { location.hash = h; await new Promise(f => setTimeout(f, 900)); }"""
TRIES = r"""() => {   // every lecture try link into a sim, as the lecture would follow it
  const out = [];
  document.querySelectorAll('template[id^="lec-"]').forEach(t => {
    const m = t.id.slice(4); let sec = '', i = 0;
    t.content.querySelectorAll('h2, a.try').forEach(e => { if (e.tagName === 'H2') { sec = e.id; return; }
      const h = e.getAttribute('href'); if (h.startsWith('#' + m + '-sim')) out.push(h + (h.includes('?') ? '&' : '?') + 'from=' + sec + '&t=' + i); i++; });
  });
  return out;
}"""
# the panel as it stands: what is in view, what waits in a fold, the bar's numbers against the panel's
PANEL = r"""() => {
  const p = document.getElementById('panel'), kids = [...p.children], seen = e => e.checkVisibility();
  const more = p.querySelector(':scope > .p-more'), view = p.querySelector(':scope > .viewfold');
  const bar = [...document.querySelectorAll('.sim-strip [data-k]')].map(e => {
    const src = p.querySelector('.ro-box [data-k="' + e.dataset.k + '"]');
    return { k: e.dataset.k, inView: !!src && seen(src), same: !!src && src.innerHTML === e.innerHTML };
  });
  return {
    foot: kids.slice(-2).map(e => e.className), more: more ? { open: more.open, n: more.querySelectorAll('.ro, .ctl').length } : null,
    view: view ? { open: view.open, first: view.children[1].className, last: view.lastElementChild.className } : null,
    stray: [...p.querySelectorAll('label.chk')].filter(c => !c.closest('.viewfold')).length,
    keys: [...p.querySelectorAll('.ro [data-k]')].map(e => e.dataset.k),
    bar };
}"""
# every word in the panel and the bar, folds opened: TeX-like v_y or N^(…) is code, not a symbol
RAW = r"""() => { document.querySelectorAll('#panel details').forEach(d => { d.open = true; });
  const t = document.getElementById('panel').innerText + ' ' + document.querySelector('.sim-strip').innerText;
  return (t.match(/[A-Za-z]_\{?[A-Za-z0-9]+|\^\(|\^\{/g) || []); }"""
ROWS = r"""(keys) => Object.fromEntries(keys.map(k => { const e = document.querySelector('#panel .ro [data-k="' + k + '"]');
  return [k, !e ? 'absent' : e.checkVisibility() ? 'shown' : e.closest('.p-more') ? 'folded' : 'hidden']; }))"""


async def hashes(s):
    return ['#%s-sim' % m for m in MODS] + await s.page.evaluate(TRIES)


async def test_no_raw_subscripts():
    s = await open_page('home')
    try:
        for h in await hashes(s):
            await s.page.evaluate(GO, h)
            raw = await s.page.evaluate(RAW)
            assert not raw, (h, raw)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_folds_at_the_foot_closed():
    """Each panel ends on "ค่าอื่น ๆ" then "มุมมองและขนาด", both closed; every switch for the picture is in the second, between
    the way to turn the view and the size of things; every number the bar mirrors is in view in the panel too, and the same."""
    s = await open_page('home')
    try:
        for h in await hashes(s):
            await s.page.evaluate(GO, h)
            r = await s.page.evaluate(PANEL)
            assert r['view'] == {'open': False, 'first': 'note', 'last': 'ctl'}, (h, r)
            assert r['stray'] == 0 and len(r['keys']) == len(set(r['keys'])), (h, r)
            if r['more']:
                assert r['foot'] == ['p-more', 'viewfold'] and not r['more']['open'] and r['more']['n'] > 0, (h, r)
            else:
                assert r['foot'][-1] == 'viewfold', (h, r)
            await s.page.wait_for_timeout(300)
            r = await s.page.evaluate(PANEL)
            assert r['bar'] and all(b['inView'] and b['same'] for b in r['bar']), (h, r['bar'])
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_every_sim_folds_something():
    s = await open_page('home')
    try:
        for m in MODS:
            await s.page.evaluate(GO, '#%s-sim' % m)
            r = await s.page.evaluate(PANEL)
            assert m in ('estat', 'circuit') or (r['more'] and r['more']['n'] >= 2), (m, r)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_energy_waits_for_its_section():
    """Chapter 1 teaches energy in section 5: before it, the projectile sim shows no energy at all; once it is reached the
    numbers wait in "ค่าอื่น ๆ"; the energy task puts them in view (and its bar mirrors them)."""
    E = ['ek', 'ep', 'e']
    s = await open_page('home')
    try:
        await s.page.evaluate(GO, '#mech-sim')
        assert set((await s.page.evaluate(ROWS, E)).values()) == {'absent'}
        note = await s.page.evaluate("[...document.querySelectorAll('#panel > .note')].map(n => n.textContent).join(' ')")
        assert 'พลังงาน' not in note, note
        # a try link from section 2 has not reached it either
        await s.page.evaluate(GO, '#mech-sim?p=up&from=s2&t=0')
        assert set((await s.page.evaluate(ROWS, E)).values()) == {'absent'}
        r = await s.page.evaluate(ROWS, ['t', 'vy'])
        assert r == {'t': 'shown', 'vy': 'shown'}, r
        # reading as far as section 5 (being there counts) folds them in
        await s.page.evaluate("localStorage.setItem('einstein_sec_mech', JSON.stringify('s5'))")
        await s.page.evaluate(GO, '#home')
        await s.page.evaluate(GO, '#mech-sim')
        assert set((await s.page.evaluate(ROWS, E)).values()) == {'folded'}
        # the energy task: in view, in the bar
        await s.page.evaluate("localStorage.clear()")
        await s.page.evaluate(GO, '#home')
        await s.page.evaluate(GO, '#mech-sim?p=energy&from=s5&t=2')
        assert set((await s.page.evaluate(ROWS, E)).values()) == {'shown'}
        await s.page.wait_for_timeout(300)
        bar = await s.page.evaluate("[...document.querySelectorAll('.sim-strip [data-k]')].map(e => e.dataset.k + ':' + /J\\/kg/.test(e.textContent))")
        assert bar == ['ek:true', 'ep:true', 'e:true'], bar
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_tasks_keep_their_controls_in_view():
    """What a lecture task asks the learner to move or read is never folded away."""
    cases = [
        ('#em-sim?from=s4&t=1', 'มุมระนาบโพลาไรเซชัน', []),
        ('#particle-sim?from=s2&t=0', 'อัตราเร็ว v', ['T']),
        ('#waves-sim?p=speed&from=s1&t=0', 'ความยาวคลื่น λ', ['lam', 'f', 'v']),
        ('#waves-sim?p=probe&from=s2&t=1', 'ระยะห่างแหล่ง d', ['drl', 'amp']),
        ('#thermo-sim?p=insulated&from=s4&t=1', 'ตำแหน่งลูกสูบ (ปริมาตร)', ['T', 'tv']),
        ('#nuclear-sim?from=s3&t=0', 'ครึ่งชีวิต T½ (เวลาจำลอง)', ['t', 'N']),
    ]
    s = await open_page('home')
    try:
        for h, label, keys in cases:
            await s.page.evaluate(GO, h)
            ctl = await s.page.evaluate("""(l) => { const c = [...document.querySelectorAll('#panel .ctl')].find(c => c.querySelector('label') && c.querySelector('label').textContent.trim() === l);
                return c ? c.checkVisibility() : null; }""", label)
            assert ctl is True, (h, label, ctl)
            if keys:
                r = await s.page.evaluate(ROWS, keys)
                assert set(r.values()) == {'shown'}, (h, r)
        assert not s.errors, s.errors
    finally:
        await s.close()


async def test_folded_chart_draws_when_opened():
    """The speed chart of the gas waits folded and draws at its real width once "ค่าอื่น ๆ" is opened."""
    s = await open_page('thermo-sim')
    try:
        await s.page.wait_for_timeout(900)
        await s.page.click('#panel > .p-more > summary')
        await s.page.wait_for_timeout(500)
        r = await s.page.evaluate("""() => { const c = document.querySelector('#panel .p-more canvas.chart'), g = c.getContext('2d');
            const d = g.getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) ink++;
            return { w: c.width, cw: Math.round(c.clientWidth * Math.min(devicePixelRatio, 2)), ink }; }""")
        assert r['cw'] > 200 and abs(r['w'] - r['cw']) <= 1 and r['ink'] > 500, r
        assert not s.errors, s.errors
    finally:
        await s.close()


# each text of the task box: its words line by line (a formula counts as one word; MathJax's hidden copy for screen readers is
# not on any line), and the section name's own lines, unless it is longer than a line
STRAGGLERS = r"""() => {
  const seg = new Intl.Segmenter('th', { granularity: 'word' });
  const words = t => [...seg.segment(t)].filter(x => x.isWordLike).length;
  const lines = (el, skip) => { const out = [], put = (t, q) => { if (!q || !q.height) return;
      const y = (q.top + q.bottom) / 2; let l = out.find(l => Math.abs(l.y - y) < 8); if (!l) out.push(l = { y, t: '' }); l.t += t; };
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 1) { if (n.matches('mjx-container')) put(' M ', n.getBoundingClientRect()); continue; }
      if (n.parentElement.closest('mjx-container') || (skip && n.parentElement.closest(skip))) continue;
      for (let i = 0; i < n.data.length; i++) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); put(n.data[i], r.getClientRects()[0]); }
    }
    return out.sort((a, b) => a.y - b.y).map(l => l.t); };
  const texts = [...document.querySelectorAll('#panel .mission-t, #panel .mission-from, #panel .mission p, #panel .backchip')].filter(e => e.checkVisibility());
  const alone = texts.map(e => lines(e)).filter(ls => ls.length > 1 && words(ls[ls.length - 1]) < 2);
  const names = [...document.querySelectorAll('#panel .sec-nm')].filter(s => s.offsetWidth < s.parentElement.clientWidth - 2).map(s => lines(s)).filter(ls => ls.length > 1);
  return { alone, names, n: texts.length };
}"""


async def test_no_word_left_alone_in_a_task():
    """A task's text, its "from" line and the chip back never end on a line holding one word alone (body wraps text-wrap:
    pretty), and a section's name moves to the next line whole rather than breaking, unless it is longer than a line."""
    for vp in ((1280, 800), (390, 844)):
        s = await open_page('home', viewport=vp)
        try:
            assert 'pretty' in await s.page.evaluate("() => { const c = getComputedStyle(document.body); return c.textWrapStyle || c.textWrap; }")
            seen = 0
            for h in ['#%s-sim' % m for m in MODS] + ['#mech-sim?from=s2'] + await s.page.evaluate(TRIES):
                await s.page.evaluate(GO, h)
                r = await s.page.evaluate(STRAGGLERS)
                assert not r['alone'] and not r['names'], (vp, h, r)
                seen += r['n']
            assert seen > 50, seen
            assert not s.errors, s.errors
        finally:
            await s.close()


async def test_folds_on_a_phone():
    """On a phone the folds' headings are big enough for a finger and open to their contents."""
    s = await open_page('mech-sim', viewport=(390, 844))
    try:
        await s.page.wait_for_timeout(900)
        r = await s.page.evaluate("""() => [...document.querySelectorAll('#panel > details > summary')].map(e => Math.round(e.getBoundingClientRect().height))""")
        assert len(r) == 2 and min(r) >= 44, r
        await s.page.click('#panel > .p-more > summary')
        await s.page.wait_for_timeout(200)
        r = await s.page.evaluate(ROWS, ['ux', 'x', 'y'])
        assert set(r.values()) == {'shown'}, r
        assert not s.errors, s.errors
    finally:
        await s.close()


if __name__ == '__main__':
    run_tests(globals())
