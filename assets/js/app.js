/* ════════════════ router ════════════════
   #home · #<id> (บทเรียน; ?s=<section>&q=<question left open>) · #<id>-sim (การจำลอง; ?p=<preset>&from=<section>) · #<id>-quiz (แบบฝึกหัด; ?i=<item>; PracticeUI) */
const view = $('#view');
let currentSim = null;
function stopSim() { if (currentSim) { try { currentSim.dispose(); } catch (e) {} currentSim = null; } }

$('#mainnav').innerHTML = MODS.map(m => `<a class="navlink" data-id="${m.id}" href="#${m.id}" title="${m.title}">${m.short}</a>`).join('');

function setFocus(on) { document.body.classList.toggle('focus', on); store.set('focus', on); $('#focusBtn').setAttribute('aria-pressed', on); }
$('#focusBtn').onclick = () => setFocus(!document.body.classList.contains('focus'));
$('#focusExit').onclick = () => setFocus(false);
setFocus(store.get('focus', false));

$('#themeBtn').onclick = () => Theme.toggle();
// 3D scenes pick colours when they are built, so rebuild the open view after a theme switch
window.addEventListener('themechange', () => {
  if (typeof Cosmos !== 'undefined' && Cosmos.isOpen()) return;
  const h = location.hash.slice(1);
  if (!h || h === 'home' || h.endsWith('-sim')) route(true);
});

const HOME_TITLE = document.title;
const taskOf = qp => (/^\d{1,2}$/.test(qp.get('t') || '') ? +qp.get('t') : null);   // `t`: which try link of the chapter, in order
// which of its two doors a sim visit left a lecture by: the try link itself, or the "see it" link in its section's answer
const tryVia = {
  get() { try { return sessionStorage.getItem('einstein_tryvia') || ''; } catch (e) { return ''; } },
  set(href) { try { sessionStorage.setItem('einstein_tryvia', href); } catch (e) {} }
};
function route(keepScroll) {
  if (PracticeUI.ownMove()) return;
  stopSim();
  if (cancelRescroll) { cancelRescroll(); cancelRescroll = null; }
  if (lecObs) { lecObs.disconnect(); lecObs = null; }
  const [h, q] = location.hash.slice(1).split('?');
  const [id, tab] = h.split('-');
  const qp = new URLSearchParams(q || ''), secOf = k => (/^(s\d+[a-z]?|sum)$/.test(qp.get(k) || '') ? qp.get(k) : null), itemOf = k => (/^[a-z]+-\d-\d\d$/.test(qp.get(k) || '') ? qp.get(k) : null);
  const opts = { sec: secOf('s'), item: itemOf('i'), back: itemOf('q'), from: secOf('from'), preset: qp.get('p'), task: taskOf(qp) };
  const m = MODS.find(x => x.id === id);
  document.querySelectorAll('#mainnav a').forEach(a => {
    const on = !!(m && a.dataset.id === m.id);
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  $('#readbar').style.width = '0';
  if (keepScroll !== true) window.scrollTo(0, 0);
  const root = document.documentElement.style;
  if (!m) { document.title = HOME_TITLE; root.setProperty('--macc', 'var(--ink)'); root.setProperty('--msoft', 'var(--soft)'); return renderHome(); }
  document.title = `${tab === 'sim' ? 'การจำลอง ' : tab === 'quiz' ? 'แบบฝึกหัด ' : ''}บทที่ ${m.no} ${m.title} · Einstein`;   // the tab and history name the chapter and which part of it
  root.setProperty('--macc', m.acc);
  root.setProperty('--msoft', m.soft);
  renderModule(m, tab === 'sim' || tab === 'quiz' ? tab : 'learn', opts);
}
window.addEventListener('hashchange', () => { route(); if (!view.contains(document.activeElement) || document.activeElement === view) arrive(); });   // an exercise has already put the cursor in its answer

/* where a keyboard or a screen reader goes on from: the part of the page a link led to, not the link that is gone.
   A simulation's is its panel, a lesson's the section asked for (or the try link a sim visit left from), otherwise the page's heading */
function placeFocus(el, scroll) { if (!el) return; if (el.tabIndex < 0) el.tabIndex = -1; el.focus({ preventScroll: !scroll }); }   // a link keeps its place in the tab order
const mainPart = () => $('#panel') || view.querySelector('h1') || view;
function arrive() { const q = new URLSearchParams(location.hash.split('?')[1] || ''); placeFocus(landing(q.get('s'), taskOf(q)) || mainPart()); }
$('#skip').onclick = e => { e.preventDefault(); placeFocus(mainPart(), true); };

/* ════════════════ home ════════════════ */
const secTitle = h => h.textContent.replace(/^\d+/, '');
// the sections of a chapter the learner has read through: scrolled out of the end of, not jumped over (a look at the formula
// summary is not reading). `max_` is what older visits stored: the furthest section reached
function readSections(m) {
  const tpl = document.getElementById('lec-' + m.id), ids = tpl ? [...tpl.content.querySelectorAll('h2')].map(h => h.id) : [];
  const saved = store.get('read_' + m.id, null);
  return Array.isArray(saved) ? ids.filter(id => saved.includes(id)) : ids.slice(0, store.get('max_' + m.id, 0));
}
function readOf(m) {
  const tpl = document.getElementById('lec-' + m.id);
  return { n: tpl ? tpl.content.querySelectorAll('h2').length : 0, read: readSections(m).length };
}
// the place to pick up: the section (or rest point) last read in the chapter last read
function resumePoint() {
  const m = MODS.find(x => x.id === store.get('last_ch', '')); if (!m) return null;
  const tpl = document.getElementById('lec-' + m.id); if (!tpl) return null;
  const hs = [...tpl.content.querySelectorAll('h2')], sec = store.get('sec_' + m.id, ''), sub = store.get('sub_' + m.id, '');
  const i = hs.findIndex(h => h.id === sec); if (i < 0) return null;
  const subEl = sub && sub.startsWith(sec) && sub.length === sec.length + 1 ? tpl.content.getElementById(sub) : null;
  return { m, i, h: hs[i], target: subEl ? sub : sec, sub: subEl ? subEl.textContent : '', t: store.get('read_t', Infinity),
    end: store.get('end_' + m.id, false) === true && Array.isArray(store.get('read_' + m.id, null)), all: readSections(m).length === hs.length };
}
// the chapter whose exercises were answered last
function practicePoint() {
  return MODS.map(m => Object.assign({ m }, PracticeUI.standing(m.id))).filter(p => p.touched).sort((a, b) => b.t - a.t)[0] || null;
}
// the one thing to do next, and the quieter choices beside it. Nothing read yet: start at chapter 1. Part-way through a
// chapter: carry on there. Read to its formula summary: the next chapter, with this one's exercises beside it.
// Exercises done since the last reading (or instead of it): carry on with them, or the next chapter once every level is passed.
function homeActions(rp, px) {
  const quiet = (href, t) => `<a class="btn btn-ghost" href="${href}">${t}</a>`, simOf = x => quiet(`#${x.id}-sim`, `การจำลองบทที่ ${x.no}`);
  if (!rp && !px) return `<div class="home-acts"><a class="btn btn-primary" href="#mech">เริ่มบทที่ 1</a>${quiet('#mech-sim', 'ลองยิงลูกบอลในการจำลอง')}</div>`;
  const big = (m, href, t, s) => `<a class="btn btn-primary home-resume" href="${href}"><span class="ic" style="background:${m.soft};color:${m.acc}">${ICONS[m.id]}</span>
      <span class="hr-b"><span class="hr-t">${t}</span><span class="hr-s">${s}</span></span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>`;
  const drill = px && (!rp || px.t > rp.t), { m } = drill ? px : rp;
  const name = x => `บทที่ ${x.no} <span class="ib">${x.title}</span>`, nx = MODS[MODS.indexOf(m) + 1], quiz = `#${m.id}-quiz`;
  if (drill) {
    const read = !rp ? quiet('#' + m.id, `อ่านบทที่ ${m.no}`) : rp.end ? '' : quiet(`#${rp.m.id}?s=${rp.target}`, `อ่านต่อ บทที่ ${rp.m.no} หัวข้อ ${rp.i + 1}`);
    return (!px.passedAll ? big(m, quiz, `ทำโจทย์ต่อ ${name(m)}`, `ถูกแล้ว ${px.done} จาก ${px.total} ข้อ`)
      : nx ? big(nx, '#' + nx.id, `ไปต่อ ${name(nx)}`, `ผ่านแบบฝึกหัด${name(m)} ครบทุกระดับแล้ว`)
        : big(m, quiz, `ทบทวนแบบฝึกหัดบทที่ ${m.no}`, 'ผ่านแบบฝึกหัดบทสุดท้ายครบทุกระดับแล้ว')) + `<div class="home-acts">${read}${simOf(m)}</div>`;
  }
  if (rp.end) return (nx ? big(nx, '#' + nx.id, `ไปต่อ ${name(nx)}`, rp.all ? `อ่าน${name(m)} จบแล้ว` : `อ่านถึงท้าย${name(m)} แล้ว`) : big(m, quiz, `ทำแบบฝึกหัดบทที่ ${m.no}`, 'อ่านครบทุกหัวข้อของบทสุดท้ายแล้ว'))
    + `<div class="home-acts">${nx ? quiet(quiz, `ฝึกโจทย์บทที่ ${m.no}`) : ''}${simOf(m)}</div>`;
  return big(m, `#${m.id}?s=${rp.target}`, `อ่านต่อ หัวข้อ ${rp.i + 1} ${secTitle(rp.h)}`, name(m) + (rp.sub ? ' · ' + rp.sub : ''))
    + `<div class="home-acts">${simOf(m)}</div>`;   // starting over at chapter 1 is in the list below, not beside the way back in
}
/* ── guesses: the question that opens every lecture section, and the home page's sample of one ──
   Markup: .predict[data-right=n] > p.pq (question) + ul.po (2–3 choices) + p.pa (the reason).
   A guess comes before the reading, so it is not graded: the right choice turns green, a different pick only stays
   outlined, and the verdict names the answer in words. Guesses last for the browser session (back from a sim, the
   answer is still open) and are fresh on the next visit. */
const guessOf = box => ({ q: box.querySelector('.pq').innerHTML, opts: [...box.querySelectorAll('.po > li')].map(li => li.textContent),
                          right: +box.dataset.right, why: box.querySelector('.pa').innerHTML });
const guessMem = {
  all() { try { return JSON.parse(sessionStorage.getItem('einstein_guess')) || {}; } catch (e) { return {}; } },
  get(id) { const k = this.all()[id]; return Number.isInteger(k) ? k : null; },            // null: not answered; -1: looked without guessing
  set(id, k) { try { sessionStorage.setItem('einstein_guess', JSON.stringify(Object.assign(this.all(), { [id]: k }))); } catch (e) {} }
};
function guessOptions(g, qid) {   // short choices share one row where there is room; the question names the group
  const short = g.opts.every(o => o.replace(/[ัิ-ฺ็-๎]/g, '').length <= 16);
  return `<div class="guess-opts${short ? ' short' : ''}" role="group" aria-labelledby="${qid}">${g.opts.map((o, k) =>
    `<button type="button" class="opt" data-k="${k}"><span class="k">${'กขค'[k]}</span> <span>${o}</span></button>`).join('')}</div>`;
}
function settleGuess(host, g, k) {
  host.querySelectorAll('.guess-opts .opt').forEach((o, j) => { o.disabled = true; o.classList.toggle('right', j === g.right); o.classList.toggle('sel', j === k && j !== g.right); });
}
const guessVerdict = (g, k) => `<b class="guess-v">${k === g.right ? 'ทายถูก' : 'คำตอบคือ'} “${g.opts[g.right]}”</b>`;

// the home page samples one: a question from chapter 1 whose answer the projectile sim shows
const SAMPLE = { ch: 'mech', sec: 's3', preset: 'angle30' };
function sampleQuestion() {
  const tpl = document.getElementById('lec-' + SAMPLE.ch), h = tpl && tpl.content.getElementById(SAMPLE.sec), box = h && h.nextElementSibling;
  if (!box || !box.classList.contains('predict')) return null;
  const t = [...tpl.content.querySelectorAll('a.try')].findIndex(x => x.getAttribute('href').startsWith(`#${SAMPLE.ch}-sim?p=${SAMPLE.preset}`));
  return Object.assign(guessOf(box), { id: SAMPLE.ch + ':' + SAMPLE.sec,
    sim: t >= 0 ? `#${SAMPLE.ch}-sim?p=${SAMPLE.preset}&from=${SAMPLE.sec}&t=${t}` : `#${SAMPLE.ch}-sim`, read: `#${SAMPLE.ch}?s=${SAMPLE.sec}` });
}

function renderHome() {
  const pick = m => {
    const t = PracticeUI.progressText(m.id), r = readOf(m);
    // a progress badge only once the learner has started; nine identical 'not started' pills say nothing
    const badge = /^\d/.test(t) ? `<span class="badge mono" title="แบบฝึกหัดที่ทำถูก">${t}</span>` : '';
    const bar = r.read ? `<span class="pick-bar" role="img" aria-label="อ่านแล้ว ${r.read} จาก ${r.n} หัวข้อ" title="อ่านแล้ว ${r.read} จาก ${r.n} หัวข้อ"><i style="width:${(100 * r.read / r.n).toFixed(1)}%;background:${m.acc}"></i></span>` : '';
    return `<a class="pick compact" href="#${m.id}">
      <span class="ic" style="background:${m.soft};color:${m.acc}">${ICONS[m.id]}</span>
      <span class="flex-1 min-w-0"><span class="t block"><span class="no mono">${m.no}</span>${m.title}<span class="en">${m.en}</span></span><span class="s block truncate"><span class="mins">~${chapterMins(m.id)} นาที</span> · ${m.sub}</span></span>
      ${badge}
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${m.acc}" stroke-width="2" style="flex:none"><path d="m9 6 6 6-6 6"/></svg>${bar}</a>`;
  };
  const lists = GROUPS.map(g => `<h2 class="grp">${g.title} <span lang="en">${g.en}</span></h2>
      <div class="flex flex-col gap-2.5">${MODS.filter(m => m.group === g.id).map(pick).join('')}</div>`).join('');
  const rp = resumePoint(), px = practicePoint(), known = rp || px;
  const sq = known ? null : sampleQuestion(), sm = MODS.find(x => x.id === SAMPLE.ch);   // the taster is for a first visit only
  const sample = sq ? `<section class="tryq" aria-labelledby="tryqH" style="--macc:${sm.acc};--msoft:${sm.soft}">
      <h2 class="tryq-h" id="tryqH">ลองทายก่อนอ่าน</h2>
      <p class="tryq-lead">คำถามเปิดหัวข้อ จากบทที่ ${sm.no} ${sm.title}</p>
      <p class="tryq-q" id="tryqQ">${sq.q}</p>
      ${guessOptions(sq, 'tryqQ')}
      <div class="tryq-out" aria-live="polite"></div>
    </section>` : '';
  const chapters = `<div class="home-list">${lists}</div>`;
  view.innerHTML = `
  <div class="wrap hero">
    <div class="home-intro">
      <div class="hero-head">
        <h1>เห็นฟิสิกส์<br>ก่อน<span class="soft">จำสูตร</span></h1>
        <button class="atom-btn" id="heroAtom" aria-label="คลิกเพื่อย้อนชมกำเนิดจักรวาล" title="คลิกเพื่อย้อนชมกำเนิดจักรวาล">${heroPoster()}<span class="atom-tip">${matchMedia('(hover:none)').matches ? 'แตะอะตอมเพื่อย้อนสู่กำเนิดจักรวาล' : 'คลิกอะตอมเพื่อย้อนสู่กำเนิดจักรวาล'}</span></button>
      </div>
      ${known ? '' : `<p class="home-lead">สำหรับนักเรียน ม.ปลาย และทุกคนที่อยากเข้าใจฟิสิกส์ตั้งแต่พื้นฐาน ทุกหัวข้อเปิดด้วยคำถามให้ทายก่อนอ่าน และทุกบทมีแบบจำลองสามมิติให้ปรับค่าแล้วดูผลด้วยตาตัวเอง บทเรียนใช้ภาษาง่ายและชี้จุดที่มักเข้าใจผิด แล้วฝึกโจทย์บทละ 20 ข้อ จากแนวคิดถึงโจทย์ประยุกต์ พร้อมเฉลยที่อธิบายเหตุผล</p>`}
      ${homeActions(rp, px)}
    </div>
    ${sample + chapters}
  </div>
  <footer class="border-t border-[var(--line)]"><div class="wrap py-8 text-[13px] text-[var(--muted)] flex flex-wrap gap-x-6 gap-y-2">
    <span>ค่าคงที่อ้างอิง CODATA 2022 (NIST)</span></div></footer>`;
  if (sq) {
    const box = view.querySelector('.tryq'), out = box.querySelector('.tryq-out');
    const answer = k => {
      settleGuess(box, sq, k);
      out.innerHTML = `<div class="fb ${k === sq.right ? 'ok' : 'warn'}">${guessVerdict(sq, k)}${sq.why}</div>
        <a class="try" href="${sq.sim}">เห็นกับตาในการจำลอง: ยิง 30° แล้วเทียบกับ 60°</a>
        <a class="tryq-read" href="${sq.read}">อ่านหัวข้อนี้ในบทที่ ${sm.no}&nbsp;→</a>`;
      out.querySelector('.try').onclick = () => tryVia.set(sq.sim);   // the same answer is open in the lecture: back from the sim, it is the place
      typeset(out);
    };
    box.querySelector('.guess-opts').onclick = e => {
      const o = e.target.closest('.opt'); if (!o || o.disabled) return;
      guessMem.set(sq.id, +o.dataset.k); answer(+o.dataset.k);
      out.querySelector('.try').focus({ preventScroll: true });
      out.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });   // the verdict opens below the choices
    };
    if (guessMem.get(sq.id) !== null) answer(guessMem.get(sq.id));
    typeset(box.querySelector('.tryq-q'));
  }
  const btn = $('#heroAtom');
  btn.addEventListener('click', () => Cosmos.primeAudio());   // create the AudioContext inside the click (Safari)
  // the atom comes to life once three.js is here (it is fetched now, after the page): until then the button shows its still,
  // and a click says the film is coming (Cosmos.open waits for the 3D code; the small atom then never starts)
  btn.onclick = () => {
    btn.onclick = null; btn.setAttribute('aria-busy', 'true'); btn.querySelector('.atom-tip').textContent = 'กำลังโหลดภาพยนตร์…';
    Cosmos.open();
  };
  const live = () => {
    if (!btn.isConnected || btn.hasAttribute('aria-busy')) return;
    btn.onclick = () => Cosmos.open();             // if WebGL fails, the still stays and a click still opens the film
    // stop the small atom's render loop before the full-screen journey starts (one WebGL loop at a time)
    try { currentSim = createHeroAtom(btn, () => { stopSim(); Cosmos.open(); }); btn.onclick = null; }
    catch (e) { return; }
    const still = btn.querySelector('.atom-poster');
    requestAnimationFrame(() => still.remove());   // after the atom's first frame (its loop asked first)
  };
  need3D().then(live, () => {});
}

/* ════════════════ module page ════════════════ */
function renderModule(m, tab, opts) {
  const tabs = [['learn', 'บทเรียน', m.id], ['sim', 'การจำลอง 3D', m.id + '-sim'], ['quiz', 'แบบฝึกหัด', m.id + '-quiz']];
  view.innerHTML = `
  <div class="modhead"><div class="wrap modhead-in">
    <div class="chpick-wrap min-w-0 mr-auto">
      <button class="chpick" id="chpick" aria-expanded="false" aria-controls="chsheet" title="เปลี่ยนบท">
        <span class="hidefocus" style="color:${m.acc}">${ICONS[m.id]}</span>
        <span class="min-w-0 chp-name"><span class="block text-[12px] text-[var(--muted)] truncate"><span class="mono">บทที่ ${m.no}</span><span class="chp-en"> · ${m.en}</span></span><span class="block font-semibold text-[16px] leading-tight truncate">${m.title}</span></span>
        <span class="chpick-chev" aria-hidden="true"></span>
      </button>
      <div class="chsheet" id="chsheet" hidden>${chapterList(m)}</div>
    </div>
    <nav class="tabs" aria-label="ส่วนของบทนี้">${tabs.map(([k, l, h]) => `<a href="#${h}"${k === tab ? ' class="on" aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
  </div></div>
  <div id="tabview"></div>`;
  const pickBtn = $('#chpick'), sheet = $('#chsheet');
  const openSheet = on => { sheet.hidden = !on; pickBtn.setAttribute('aria-expanded', on); document.body.classList.toggle('sheet-open', on); };
  pickBtn.onclick = e => { e.stopPropagation(); openSheet(sheet.hidden); };
  sheet.onclick = e => { if (e.target === sheet || e.target.closest('a')) openSheet(false); };
  leaving(pickBtn.parentElement, () => openSheet(false));
  const tv = $('#tabview');
  if (tab === 'learn') renderLecture(tv, m, opts.sec, opts.back, opts.task);
  else if (tab === 'sim') renderSim(tv, m, opts);
  else PracticeUI.render(tv, m, opts.item);
}

// tabbing out of an open list closes it: what has the focus is never underneath
const leaving = (box, close) => box.addEventListener('focusout', e => { if (e.relatedTarget && !box.contains(e.relatedTarget)) close(); });

/* chapter picker (the top-bar chapter nav is hidden below 1280 px): every chapter with its progress */
function chapterList(cur) {
  return `<nav class="chsheet-in" aria-label="เลือกบท">${GROUPS.map(g => `<div class="chsheet-grp">${g.title}</div>` +
    MODS.filter(x => x.group === g.id).map(x => {
      const t = PracticeUI.progressText(x.id), done = /^\d/.test(t);
      return `<a href="#${x.id}"${x.id === cur.id ? ' aria-current="page" class="on"' : ''} style="--ca:${x.acc}">
        <span class="mono chs-no">${x.no}</span> <span class="chs-t">${x.title}</span>${done ? `<span class="mono chs-p">${t}</span>` : ''}</a>`;
    }).join('')).join('')}</nav>`;
}
document.addEventListener('keydown', e => {   // Esc closes the chapter sheet wherever focus is
  const sh = $('#chsheet');
  if (e.key === 'Escape' && sh && !sh.hidden) { sh.hidden = true; $('#chpick').setAttribute('aria-expanded', 'false'); document.body.classList.remove('sheet-open'); $('#chpick').focus(); }
});
document.addEventListener('click', e => {   // outside click closes the chapter sheet
  const sh = $('#chsheet');
  if (sh && !sh.hidden && !e.target.closest('.chsheet-in') && !e.target.closest('#chpick')) {
    sh.hidden = true; $('#chpick').setAttribute('aria-expanded', 'false'); document.body.classList.remove('sheet-open');
  }
});

/* reading time per section: technical Thai prose read with care, about 600 characters a minute;
   each formula counts as a short phrase (its TeX source would overstate it). The formula summary counts with the last section. */
function sectionMins(root) {
  return [...root.querySelectorAll('h2')].map(h => {
    let n = 0;
    for (let el = h.nextElementSibling; el && el.tagName !== 'H2' && !el.classList.contains('nextcards'); el = el.nextElementSibling) {
      const math = el.textContent.match(/\\\(|\\\[/g) || [];
      n += el.textContent.replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, '').length + 12 * math.length;
    }
    return Math.max(1, Math.round(n / 600));
  });
}
const chapterMins = id => { const t = document.getElementById('lec-' + id); return t ? sectionMins(t.content).reduce((a, b) => a + b, 0) : 0; };

/* a section with several "common misconception" boxes keeps the first open; the others fold to the wrong idea itself,
   so a learner who already knows it can skip it, and one who does not opens it for the fix */
function foldChecks(art) {
  let seen = 0;
  [...art.children].forEach(el => {
    if (el.tagName === 'H2') { seen = 0; return; }
    if (!el.classList.contains('check') || seen++ === 0) return;
    const x = el.querySelector('p.x'); if (!x) return;
    const label = x.querySelector('b'); if (label) label.remove();
    const d = document.createElement('details');
    d.className = 'check check-fold';
    d.innerHTML = `<summary><span class="cf-q">${x.innerHTML.trim()}</span></summary>`;   // "เข้าใจผิด:" marks it; a tag would repeat it
    x.remove(); const tag = el.querySelector('.tag'); if (tag) tag.remove();
    while (el.firstChild) d.appendChild(el.firstChild);
    d.addEventListener('toggle', () => { if (d.open) refit(d); });
    el.replaceWith(d);
  });
}

/* "predict first": every section opens with a question to commit to; choosing (or asking) opens the answer, and a box
   marked data-see (its section's sim "try" link shows exactly this) also offers to see it there */
function enhancePredict(art, ch) {
  art.querySelectorAll('.predict').forEach((box, n) => {
    const pa = box.querySelector('.pa'), po = box.querySelector('.po'); if (!pa || !po) return;
    const g = guessOf(box), id = ch + ':' + box.previousElementSibling.id;
    box.insertAdjacentHTML('afterbegin', '<div class="tag">ทายก่อนอ่าน</div>');
    let tryA = null;
    for (let el = box.nextElementSibling; el && el.tagName !== 'H2' && !el.classList.contains('nextcards'); el = el.nextElementSibling) {
      tryA = el.matches('a.try') ? el : el.querySelector('a.try');
      if (tryA) break;
    }
    if (tryA && box.hasAttribute('data-see')) pa.insertAdjacentHTML('beforeend', ` <a class="predict-try" href="${tryA.getAttribute('href')}">เห็นกับตาในการจำลอง&nbsp;→</a>`);
    pa.id = 'pa-' + n; pa.hidden = true; pa.tabIndex = -1; box.querySelector('.pq').id = 'pq-' + n;
    po.outerHTML = guessOptions(g, 'pq-' + n) + `<button type="button" class="guess-skip" aria-controls="${pa.id}">ยังไม่ทาย ดูคำตอบเลย</button>`;
    const open = k => {
      settleGuess(box, g, k); box.querySelector('.guess-skip').remove();
      pa.insertAdjacentHTML('afterbegin', guessVerdict(g, k)); pa.hidden = false; refit(pa);
    };
    const choose = k => { guessMem.set(id, k); open(k); pa.focus({ preventScroll: true }); };
    box.querySelector('.guess-opts').onclick = e => { const o = e.target.closest('.opt'); if (o && !o.disabled) choose(+o.dataset.k); };
    box.querySelector('.guess-skip').onclick = () => choose(-1);
    if (guessMem.get(id) !== null) open(guessMem.get(id));
  });
}

// the end of a chapter leads to its exercises: what the set holds, or how far the learner has got (never "0 right"),
// and the kind of problem the chapter has just made solvable
function practiceCard(m) {
  const n = (PRACTICE[m.id] || []).length, p = PracticeUI.standing(m.id);
  const t = !n ? 'แบบฝึกหัดบทนี้กำลังจัดทำ' : p.passedAll ? 'ทบทวนแบบฝึกหัด · ผ่านครบทุกระดับแล้ว'
    : p.done ? `ทำแบบฝึกหัดต่อ · ถูกแล้ว ${p.done} จาก ${n} ข้อ` : `ทำแบบฝึกหัด ${n} ข้อ`;
  return `<a class="btn btn-primary nc-main" href="#${m.id}-quiz"><span class="ic" style="background:${m.soft};color:${m.acc}">${ICONS[m.id]}</span>
      <span class="hr-b"><span class="hr-t">${t}</span>${n && m.can ? `<span class="hr-s">ตอนนี้แก้ได้แล้ว: ${m.can}</span>` : ''}</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>`;
}

/* ── lecture ── */
let lecObs = null, cancelRescroll = null, onJump = null;   // onJump: a link is about to move the open lecture
function renderLecture(tv, m, sec, back, task) {
  const tpl = document.getElementById('lec-' + m.id);
  tv.innerHTML = `<div class="lec-grid"><aside class="toc" aria-label="หัวข้อในบทนี้"><div class="kicker">ในบทนี้</div><div id="tocl"></div></aside>
    <article class="lec" id="lec"><h1>${m.title}</h1></article></div>`;
  const art = $('#lec');
  art.appendChild(tpl.content.cloneNode(true));
  const nx = MODS[MODS.findIndex(x => x.id === m.id) + 1];
  art.insertAdjacentHTML('beforeend', `<div class="nextcards">
     ${practiceCard(m)}
     <a href="#${m.id}-sim"><b>ลองในการจำลอง 3D →</b><span>ปรับค่าเองแล้วสังเกตผล</span></a>
     ${nx ? `<a class="nc-next" href="#${nx.id}" style="--ca:${nx.acc};--cs:${nx.soft}"><b>บทถัดไป: บทที่ ${nx.no} <span class="ib">${nx.title}&nbsp;→</span></b><span>${nx.sub}</span></a>`
          : `<a class="nc-next" href="#home"><b>เรียนครบทุกบทแล้ว · กลับหน้าแรก&nbsp;→</b><span>ทบทวนบทที่อยากกลับไปอ่าน หรือดูกำเนิดจักรวาลอีกครั้ง</span></a>`}</div>`);
  foldChecks(art);
  art.querySelectorAll('figure svg').forEach(x => x.setAttribute('aria-hidden', 'true'));   // loose labels without the picture say nothing; the caption says it in words
  const hs = [...art.querySelectorAll('h2')];
  // the formula summary closes every chapter: give it a place in the section lists
  const sum = art.querySelector('.sumbox'); if (sum) sum.id = 'sum';
  // a "try" link carries its section (the way back) and its own index (the sim shows its text as the task)
  art.querySelectorAll('a.try').forEach((a, i) => {
    a.innerHTML = `<span>${a.innerHTML}</span>`;   // the card is a flex row: its words, subscripts and formulas stay one piece
    const h = hs.filter(x => x.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
    if (h) { a.setAttribute('href', a.getAttribute('href') + (a.getAttribute('href').includes('?') ? '&' : '?') + 'from=' + h.id + '&t=' + i); a.dataset.sec = h.id; }
  });
  enhancePredict(art, m.id);
  // leaving for the sim by a try link (or its twin in the answer): this page's history entry becomes that link's place,
  // so the browser's Back lands on it as the sim's "back to reading" does
  art.addEventListener('click', e => {
    const a = e.target.closest('a.try, a.predict-try');
    if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const to = new URLSearchParams(a.getAttribute('href').split('?')[1] || ''); if (taskOf(to) === null || !to.get('from')) return;
    const here = new URLSearchParams(location.hash.split('?')[1] || '');
    here.set('s', to.get('from')); here.set('t', to.get('t'));
    history.replaceState(null, '', '#' + m.id + '?' + here);
    tryVia.set(a.classList.contains('predict-try') ? a.getAttribute('href') : '');
  });
  // the long chapters have rest points: sub-headings inside a section, listed under it
  const parentOf = el => hs.filter(x => x.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
  const subs = [...art.querySelectorAll('h3.sub')].map(h => ({ h, sec: parentOf(h) }));
  const mins = sectionMins(tpl.content);   // the same count as the home cards: the authored text, not the buttons added at render
  const total = mins.reduce((a, b) => a + b, 0);
  const title = h => h.textContent.replace(/^\d+/, '');
  const links = hs.map((h, i) => `<a href="#${m.id}?s=${h.id}" data-t="${h.id}"><span>${title(h)}</span><span class="toc-min">~${mins[i]} นาที</span></a>`
      + subs.filter(x => x.sec === h).map(x => `<a class="toc-sub" data-sec="${h.id}" href="#${m.id}?s=${x.h.id}" data-t="${x.h.id}"><span>${x.h.textContent}</span></a>`).join('')).join('')
    + (sum ? `<a class="toc-sum" href="#${m.id}?s=sum" data-t="sum"><span>สูตรสำคัญ</span><span class="toc-min">สรุปท้ายบท</span></a>` : '');
  $('#tocl').innerHTML = links;
  tv.querySelector('.toc .kicker').textContent = `ในบทนี้ · ~${total} นาที`;
  // coming back without a section link: offer the section the learner last read (never jump there by itself)
  const lastI = hs.findIndex(h => h.id === store.get('sec_' + m.id, ''));
  const lastSub = lastI >= 0 ? subs.find(x => x.h.id === store.get('sub_' + m.id, '') && x.sec === hs[lastI]) : null;
  if (!sec && (lastI > 0 || lastSub)) art.querySelector('h1').insertAdjacentHTML('afterend',
    `<a class="resume" href="#${m.id}?s=${lastSub ? lastSub.h.id : hs[lastI].id}"><span>อ่านต่อจากที่ค้างไว้</span><b>หัวข้อ ${lastI + 1} · ${title(hs[lastI])}${lastSub ? ' › ' + lastSub.h.textContent : ''}&nbsp;→</b></a>`);
  // phones and tablets: the TOC column is hidden, so a sticky bar names the current section and opens the list
  tv.insertAdjacentHTML('afterbegin', `<nav class="secbar" aria-label="หัวข้อในบทนี้"><div class="wrap secbar-in">
    <button class="secbtn" id="secbtn" aria-expanded="false" aria-controls="secmenu">
      <span class="mono sb-n" id="sbN">1/${hs.length}</span><span class="sb-t" id="sbT">${title(hs[0])}</span><span class="sb-min" id="sbM">~${mins[0]} นาที</span><span class="sb-chev" aria-hidden="true"></span></button>
    <div class="secmenu" id="secmenu" hidden><div class="secmenu-h">ในบทนี้ · ~${total} นาที</div>${links}</div></div></nav>`);
  const secbtn = $('#secbtn'), secmenu = $('#secmenu');
  const openMenu = on => { secmenu.hidden = !on; secbtn.setAttribute('aria-expanded', on); };
  secbtn.onclick = () => openMenu(secmenu.hidden);
  const jump = e => {   // section links scroll in place; the hash records the section so a refresh returns to it
    const a = e.target.closest('a[data-t]'); if (!a) return;
    e.preventDefault(); openMenu(false);
    history.replaceState(null, '', a.getAttribute('href'));
    onJump();
    const to = document.getElementById(a.dataset.t);
    to.scrollIntoView({ behavior: 'smooth' }); placeFocus(to);
  };
  $('#tocl').onclick = jump; secmenu.onclick = jump;
  tv.querySelector('.secbar').onkeydown = e => { if (e.key === 'Escape' && !secmenu.hidden) { openMenu(false); secbtn.focus(); } };
  leaving(tv.querySelector('.secbar'), () => openMenu(false));
  // the current section is the last heading above the upper third of the screen, in either scroll direction
  // what is remembered is reading, not looking something up: a link that moves the page records nothing until the learner
  // scrolls on from where it landed, and only a section scrolled out of the end of counts as read
  let shown = -1, raf = 0, at = 0, noted = '', landY = 0, jumping = false, jumpT = 0;
  const land = () => { jumping = false; landY = scrollY; at = now; };
  let now = 0;
  onJump = wait => { jumping = true; clearTimeout(jumpT); jumpT = setTimeout(land, wait || 700); };
  const note = (i, sub, key) => {
    if (back || jumping || key === noted) return;                       // `back`: here from a question, to review
    if (landY !== null) { if (Math.abs(scrollY - landY) < 24) return; landY = null; }
    noted = key;
    store.set('last_ch', m.id); store.set('read_t', Date.now());
    if (i < hs.length) { store.set('sec_' + m.id, hs[i].id); store.set('sub_' + m.id, sub ? sub.h.id : ''); }
    const read = readSections(m);
    if (i === at + 1 && !read.includes(hs[at].id)) read.push(hs[at].id);
    store.set('read_' + m.id, read);
    if (i === hs.length && at === hs.length - 1) store.set('end_' + m.id, true);      // through to the summary: home offers the next chapter
    else if (i < hs.length - 1) store.set('end_' + m.id, false);
    at = i;
  };
  const sync = () => {
    raf = 0;
    let i = 0;
    hs.forEach((h, k) => { if (h.getBoundingClientRect().top <= innerHeight * 0.3) i = k; });
    if (sum && sum.getBoundingClientRect().top <= innerHeight * 0.3) i = hs.length;   // the summary, after the last section
    const sub = i < hs.length ? subs.filter(x => x.sec === hs[i] && x.h.getBoundingClientRect().top <= innerHeight * 0.3).pop() : null;
    const key = i + (sub ? sub.h.id : '');
    now = i;
    if (shown === -1) land(); else note(i, sub, key);
    if (key === shown) return;
    shown = key;
    const on = i < hs.length ? hs[i].id : 'sum';
    document.querySelectorAll('.toc a, .secmenu a').forEach(a => {
      a.classList.toggle('on', a.dataset.t === on || !!(sub && a.dataset.t === sub.h.id));
      if (a.dataset.sec) a.classList.toggle('show', a.dataset.sec === on || a === document.activeElement);   // rest points: only the section being read lists its own
    });
    if (i < hs.length) { $('#sbN').textContent = `${i + 1}/${hs.length}`; $('#sbT').textContent = title(hs[i]); $('#sbM').textContent = `~${mins[i]} นาที`; }
    else { $('#sbN').textContent = 'สรุป'; $('#sbT').textContent = 'สูตรสำคัญ'; $('#sbM').textContent = ''; }
  };
  const onScroll = () => {
    if (jumping) { clearTimeout(jumpT); jumpT = setTimeout(land, 160); }     // still moving
    if (!raf) raf = requestAnimationFrame(sync);
  };
  if (lecObs) lecObs.disconnect();
  window.addEventListener('scroll', onScroll, { passive: true });
  lecObs = { disconnect() { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); clearTimeout(jumpT); onJump = null; } };
  sync();
  if (typeof PracticeUI !== 'undefined') PracticeUI.enhanceWorked(art);
  const drawn = typeset(art);
  if (back) tv.insertAdjacentHTML('beforeend', `<a class="btn btn-primary px-return" href="#${m.id}-quiz?i=${back}"><span aria-hidden="true">←</span> กลับไปทำโจทย์ต่อ</a>`);
  if (sec) {
    goSection(sec, task);
    // again once MathJax has drawn the formulas (they change the height of everything above), unless the user has moved on
    // or started scrolling
    const here = location.hash, EV = ['wheel', 'touchstart', 'mousedown', 'keydown'];
    let live = true;
    const cancel = () => { live = false; EV.forEach(ev => window.removeEventListener(ev, cancel)); };
    drawn.then(() => { if (live && location.hash === here && $('#lec') === art) goSection(sec, task); cancel(); });
    EV.forEach(ev => window.addEventListener(ev, cancel, { once: true, passive: true }));
    cancelRescroll = cancel;
  }
}
// a pointer or the focus on the way to a simulation starts fetching the 3D code it will need (helpers.js need3D)
['pointerover', 'focusin', 'touchstart'].forEach(ev => document.addEventListener(ev, e => {
  if (!ready3D() && e.target.closest && e.target.closest('a[href*="-sim"]')) need3D().catch(() => {});
}, { passive: true }));
// a click anywhere outside the open section menu closes it
document.addEventListener('click', e => {
  const menu = $('#secmenu');
  if (menu && !menu.hidden && !e.target.closest('.secbar')) { menu.hidden = true; $('#secbtn').setAttribute('aria-expanded', 'false'); }
});
/* where a section link lands in the open lecture: its heading, or (`t`, back from a sim) the try link that visit left by, or
   that link's twin in the section's answer when the visit left by that one. Hidden (an answer not opened again): the heading */
function landing(sec, t) {
  const art = $('#lec'); if (!art || !sec) return null;
  const a = t === null ? null : art.querySelectorAll('a.try')[t];
  if (a && a.dataset.sec === sec) {
    const twin = tryVia.get() === a.getAttribute('href') && [...art.querySelectorAll('a.predict-try')].find(x => x.getAttribute('href') === a.getAttribute('href'));
    const to = [twin, a].find(x => x && x.getClientRects().length);
    if (to) return to;
  }
  const h = document.getElementById(sec);
  return h && art.contains(h) ? h : null;
}
// a heading goes under the sticky bars (h2 has scroll-margin-top); a try link to the middle of the screen, where the eye is
function goSection(sec, t) { const el = landing(sec, t); if (el) { if (onJump) onJump(80); el.scrollIntoView(el.tagName === 'A' ? { block: 'center' } : undefined); } }
// a link to the section of the lecture that is already open does not fire hashchange: just scroll
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href*="?s="]');
  if (a && a.getAttribute('href') === location.hash && $('#lec')) { e.preventDefault(); const q = new URLSearchParams(location.hash.split('?')[1]); goSection(q.get('s'), taskOf(q)); arrive(); }
});
window.addEventListener('scroll', () => {
  const bar = $('#readbar'); if (!$('#lec')) { bar.style.width = '0'; return; }
  const d = document.documentElement, max = d.scrollHeight - innerHeight;
  bar.style.width = (max > 0 ? Math.min(100, 100 * scrollY / max) : 0) + '%';
}, { passive: true });

/* ── simulation page ── */
const SIMS = {
  mech: () => simProjectile, thermo: () => simGas, waves: () => simRipple, estat: () => simEField, circuit: () => simCircuit,
  particle: () => simParticle, em: () => simEM, atom: () => simAtom, nuclear: () => simNuclear
};
/* opened from its tab, a simulation starts with one thing to try: a question its controls can answer and whose numbers are in
   the bar that stays in view, with the answer behind a fold (a lecture's "try" link brings its own task instead) */
const STARTERS = {
  mech: ['มุมยิงตอนนี้คือ 45° ลองเพิ่มและลดมุมยิง θ มีมุมไหนที่ระยะตก R ไกลกว่านี้ไหม?',
    'ไม่มี ถ้ายิงจากพื้นและไม่คิดแรงต้านอากาศ 45° ไกลที่สุด ส่วนมุมคู่ที่รวมกันได้ 90° เช่น 30° กับ 60° ตกไกลเท่ากัน'],
  thermo: ['เปลี่ยนแก๊สจาก N₂ เป็น He โดยอุณหภูมิเท่าเดิม โมเลกุลวิ่งเร็วขึ้นไหม และพลังงานจลน์เฉลี่ย Eₖ เปลี่ยนไหม?',
    'โมเลกุลวิ่งเร็วขึ้นราว 2.6 เท่าเพราะเบากว่า แต่ Eₖ เท่าเดิม เพราะ Eₖ เฉลี่ยขึ้นกับอุณหภูมิอย่างเดียว'],
  waves: ['เพิ่มระยะห่างแหล่ง d จาก 10 เป็น 20 cm แนวบัพ (แนวที่น้ำเกือบนิ่ง) จะมากขึ้นหรือน้อยลง?',
    'มากขึ้น แหล่งยิ่งห่างกัน ผลต่างทางเดินยิ่งมีค่าได้มาก จึงมีจุดที่คลื่นหักล้างกันได้หลายแนวขึ้น'],
  estat: ['ในฉากไดโพล (+ −) แตะพื้นใกล้ประจุบวก แล้วแตะใกล้ประจุลบ ค่า V ต่างกันอย่างไร และตรงไหนที่ V เป็นศูนย์?',
    'ใกล้ประจุบวก V เป็นบวก ใกล้ประจุลบ V เป็นลบ ส่วนแนวกึ่งกลางระหว่างสองประจุ V เป็นศูนย์ตลอดแนว แต่สนาม |E| ตรงนั้นไม่เป็นศูนย์'],
  circuit: ['ในวงจรเดี่ยว เลื่อน R จาก 2 Ω ลงเหลือ 1 Ω กระแส I เพิ่มเป็นสองเท่าพอดีไหม?',
    'ไม่ถึงสองเท่า จาก 4.80 A เป็น 8.00 A เพราะแบตเตอรี่มีความต้านทานภายใน r = 0.50 Ω อยู่ด้วย กระแสจึงเป็น I = ε/(R + r)'],
  particle: ['เลื่อนอัตราเร็ว v จาก 5 เป็น 10 (× 10⁵ m/s) รัศมีวง r เปลี่ยนกี่เท่า และเวลาครบรอบ T เปลี่ยนไหม?',
    'รัศมีเป็นสองเท่า แต่ T เท่าเดิม ทางยาวขึ้นสองเท่าพอดีกับที่วิ่งเร็วขึ้นสองเท่า'],
  em: ['กดปุ่ม “แดง” แล้วกด “ม่วง” ความถี่ f เพิ่มหรือลด และคลื่นวิ่งเร็วขึ้นไหม?',
    'ความถี่เพิ่มขึ้นเพราะความยาวคลื่นสั้นลง แต่คลื่นวิ่งเร็วเท่าเดิม แสงทุกสีในสุญญากาศเร็ว c เท่ากัน (ค่า E / B ท้ายแผงคือ c และไม่เปลี่ยนเลย)'],
  atom: ['แตะ n = 3 รอให้อิเล็กตรอนย้ายวง แล้วแตะ n = 2 แสงที่ปล่อยออกมาเป็นสีอะไร?',
    'สีแดง ความยาวคลื่นราว 656 nm อิเล็กตรอนลงจากระดับ 3 มาระดับ 2 ปล่อยพลังงานที่ต่างกัน 1.89 eV ออกมาเป็นโฟตอนหนึ่งตัว'],
  nuclear: ['กด “เริ่มใหม่” แล้วจับตาจำนวน N ผ่านไปหนึ่งครึ่งชีวิต (4 s) เหลือเท่าไร และอีก 4 s ต่อมาเหลือศูนย์ไหม?',
    'เหลือราว 500 แล้วเหลือราว 250 ไม่ใช่ศูนย์ ทุกครึ่งชีวิตจะหายไปครึ่งหนึ่งของที่เหลืออยู่ ตัวเลขไม่ลงตัวพอดีเพราะแต่ละนิวเคลียสสลายแบบสุ่ม']
};
const TOOL_SVG = d => `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">${d}</svg>`;
const SVG_PAUSE = TOOL_SVG('<path d="M3 2h3v10H3zM8 2h3v10H8z" fill="currentColor"/>'), SVG_PLAY = TOOL_SVG('<path d="M3 1.8v10.4L12 7z" fill="currentColor"/>'),
  SVG_RESET = TOOL_SVG('<path d="M2.6 5.2A4.9 4.9 0 1 1 2.1 8M2.2 1.9v3.4h3.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>');
function renderSim(tv, m, opts = {}) {
  tv.innerHTML = `<div class="sim-wrap" id="simwrap">
    <div class="sim-stage" id="stage">
      <div class="sim-tools">
        <button class="tool" id="tPlay"><span id="tPlayI">${SVG_PAUSE}</span><span id="tPlayL">หยุด</span></button>
        <button class="tool" id="tReset">${SVG_RESET}มุมมองเริ่มต้น</button>
      </div>
      <div class="zoomtag mono"></div>
      <div class="sim-hint">${matchMedia('(pointer:coarse)').matches ? 'ลากนิ้ว: หมุน · สองนิ้ว: ซูมและเลื่อน' : 'ลาก: หมุน · ล้อเมาส์: ซูม · คลิกขวาลาก: เลื่อน'}</div>
    </div>
    <div class="sim-strip" id="simstrip" title="ดูค่าทั้งหมด" aria-hidden="true" hidden></div>
    <aside class="sim-panel" id="panel" aria-label="การจำลอง ${m.title}"></aside>
    <div class="sr-only" role="status" id="simsay"></div></div>`;
  const wrap = $('#simwrap'), stage = $('#stage'), panel = $('#panel');
  const fit = () => { if (innerWidth > 900) wrap.style.height = Math.max(540, innerHeight - wrap.getBoundingClientRect().top - scrollY) + 'px'; else wrap.style.height = ''; };
  const showError = msg => stage.insertAdjacentHTML('beforeend', `<div class="nogl">${msg}</div>`);
  fit();
  // arriving from a lecture "try" link: its words become the task at the top of the panel, with the way back;
  // otherwise a chip back to the section this visit came from, or the one last read
  const back = opts.from || store.get('sec_' + m.id, '');
  const tpl = document.getElementById('lec-' + m.id), hs = tpl ? [...tpl.content.querySelectorAll('h2')] : [];
  const bi = hs.findIndex(h => h.id === back), secName = bi >= 0 ? `หัวข้อ ${bi + 1} · <span class="sec-nm">${hs[bi].textContent.replace(/^\d+/, '')}</span>` : '';
  const tryA = tpl && opts.task !== null ? tpl.content.querySelectorAll('a.try')[opts.task] : null;
  const task = tryA && tryA.getAttribute('href').startsWith('#' + m.id + '-sim')
    ? tryA.innerHTML.replace(/(\s|&nbsp;)*→\s*$/, '').replace(/(\s?)ในการจำลอง(\s?)/, (_, a, b) => a || b) : '';   // we are in the simulation already
  if (task && bi >= 0) panel.insertAdjacentHTML('afterbegin', `<section class="mission" aria-label="ภารกิจจากบทเรียน">
      <div class="mission-from">ภารกิจจาก${secName}</div><p class="mission-t">${task}</p>
      <a class="mission-back" href="#${m.id}?s=${back}&t=${opts.task}"><span aria-hidden="true">←</span> เห็นแล้ว กลับไปอ่านต่อ</a></section>`);
  else {
    const [q, a] = STARTERS[m.id];
    panel.insertAdjacentHTML('afterbegin', (bi >= 0 ? `<a class="backchip" href="#${m.id}?s=${back}"><span aria-hidden="true">←</span> <span>กลับไปที่${secName}</span></a>` : '') +
      `<section class="mission starter" aria-label="ลองทำก่อน"><div class="mission-from">ลองทำก่อน</div><p class="mission-t">${q}</p>
        <details class="mission-ans"><summary>ดูเฉลย</summary><p>${a}</p></details></section>`);
  }
  // the scene needs three.js, which comes only to pages that draw in 3D (helpers.js need3D): the task above is there to read meanwhile
  if (!ready3D()) {
    stage.classList.add('waiting');
    stage.insertAdjacentHTML('beforeend', '<div class="nogl sim-wait" role="status">กำลังโหลดภาพสามมิติ…</div>');
    typeset(panel);
    const done = ok => { if (!stage.isConnected) return false; stage.querySelector('.sim-wait').remove(); if (ok) stage.classList.remove('waiting'); return true; };
    need3D(true).then(() => { if (done(true)) start(); },
      () => { if (done(false)) showError('โหลดภาพสามมิติไม่สำเร็จ<br>ตรวจการเชื่อมต่อแล้วเปิดหน้านี้อีกครั้ง'); });
    return;
  }
  start();
  function start() {
    let host;
    try {
      if (!window.THREE || !THREE.OrbitControls) throw new Error('three');
      host = makeHost(stage);
    } catch (e) {
      showError('เบราว์เซอร์นี้แสดงกราฟิก 3 มิติ (WebGL) ไม่ได้<br>ลองเปิดด้วย Chrome, Edge หรือ Safari รุ่นล่าสุด');
      return;
    }
    window.addEventListener('resize', fit);        // only once the page really owns a 3D view
    currentSim = { dispose() { window.removeEventListener('resize', fit); host.dispose(); } };
    const U = makeUI(panel);
    // what the sim is open for: a lecture task's preset, and how far the chapter has been read, so a sim leaves out numbers the
    // lecture has not taught yet (chapter 1's energy before its section 5)
    const order = hs.map(h => h.id), readIds = readSections(m), atI = Math.max(order.indexOf(store.get('sec_' + m.id, '')), order.indexOf(back));
    U.focus = opts.preset || '';
    U.reached = id => { const i = order.indexOf(id); return i < 0 || readIds.includes(id) || atI >= i; };
    let sim;
    try { sim = SIMS[m.id]()(host, U); }
    catch (e) {                                    // a broken sim must not leave its render loop running
      console.error(e); stopSim();
      showError('การจำลองนี้โหลดไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง');
      return;
    }
    if (opts.preset && sim.preset) sim.preset(opts.preset);
    // how to move the view, what the picture draws and the size of the things in it: rarely needed, so folded at the foot of
    // the panel, under the other settings and numbers ("ค่าอื่น ๆ") the task in front of the learner does without
    const hint = stage.querySelector('.sim-hint');
    const vf = U.view();
    const small = matchMedia('(max-width:900px),(pointer:coarse)').matches, K = sim.keys;
    const byKey = K ? K.hint + ' · Shift + ลูกศร: หมุน · + และ −: ซูม' : 'ลูกศร: หมุน · + และ −: ซูม';
    vf.querySelector('summary').after(U.note(`<b>หมุนและซูมภาพ</b> ${hint.textContent}${small ? '' : `<br><b>แป้นพิมพ์</b> กด Tab จนมีกรอบรอบภาพ แล้วใช้ ${byKey}`}`));
    vf.append(U.slider({ label: 'ขนาดวัตถุ', min: 0.25, max: 4, step: 0.05, value: 1, fmt: x => '×' + x.toFixed(2) }, x => host.world.scale.setScalar(x)).closest('.ctl'));
    const more = panel.querySelector(':scope > .p-more');
    if (more) panel.append(more);
    panel.append(vf);
    // on a phone the hint gives the scene back after a few seconds or the first touch; its words stay in the fold above
    const hideHint = () => hint.classList.add('gone'), hintT = small ? setTimeout(hideHint, 7000) : 0;
    if (small) stage.addEventListener('pointerdown', e => { if (e.target.tagName === 'CANVAS') hideHint(); });
    const setPlayUI = p => { $('#tPlayI').innerHTML = p ? SVG_PAUSE : SVG_PLAY; $('#tPlayL').textContent = p ? 'หยุด' : 'เล่น'; };
    $('#tPlay').onclick = () => setPlayUI(sim.toggle());
    $('#tReset').onclick = () => { host.resetView(); $('#tPlay').focus({ preventScroll: true }); };   // the button leaves once the view is back
    sim.onPlayChange = setPlayUI;

    // ── the scene from the keyboard: arrows turn the view, or move the point this sim lets you place (Shift + arrows then turn it)
    const canvas = host.renderer.domElement, ARROW = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    canvas.tabIndex = 0; canvas.setAttribute('role', K ? 'application' : 'img');
    canvas.setAttribute('aria-label', `ภาพสามมิติ ${(panel.querySelector('.p-title') || {}).textContent || m.title} · ${byKey}`);
    canvas.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = ARROW[e.key];
      if (a && K && !e.shiftKey) {      // the ground direction nearest to the arrow as seen from here
        const c = host.camera.position, t = host.controls.target, q = Math.round(Math.atan2(c.x - t.x, c.z - t.z) / (Math.PI / 2)) * Math.PI / 2, co = Math.round(Math.cos(q)), si = Math.round(Math.sin(q));
        K.move(a[0] * co + a[1] * si, a[1] * co - a[0] * si); speak();
      } else if (a) host.turn(a[0] * 0.12, -a[1] * 0.08);
      else if (e.key === '+' || e.key === '=') host.zoom(1 / 1.12);
      else if (e.key === '-' || e.key === '_') host.zoom(1.12);
      else if (K && K.press && K.press(e.key)) speak();
      else return;
      e.preventDefault();
    });
    let hintWas = null;                 // reached with Tab: the hint on the scene speaks of keys while the focus is there
    canvas.addEventListener('focus', () => { if (canvas.matches(':focus-visible')) { hintWas = hint.textContent; hint.textContent = byKey; hint.classList.remove('gone'); } });
    canvas.addEventListener('blur', () => { if (hintWas !== null) { hint.textContent = hintWas; hintWas = null; if (small) hideHint(); } });

    // what a change did, for someone who cannot see the numbers change: the key numbers, said once things settle
    let sayT = 0;
    const speak = () => { clearTimeout(sayT); sayT = setTimeout(() => { const s = $('#simsay'); if (s) s.textContent = K && K.say ? K.say() : [...document.querySelectorAll('.sim-strip .ss')].map(x => [...x.children].map(c => c.textContent).join(' ')).join(' · '); }, 700); };
    panel.addEventListener('change', speak);
    panel.addEventListener('click', e => { if (e.target.closest('button')) speak(); });

    // which of a row of choices is on, said as well as shown; some are switched by the sim itself, so follow the class
    const press = () => panel.querySelectorAll('.seg button,.lv').forEach(b => { const on = String(b.classList.contains('on')); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
    new MutationObserver(press).observe(panel, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    press();
    currentSim = { dispose() { clearTimeout(hintT); clearTimeout(sayT); window.removeEventListener('resize', fit); if (sim.dispose) sim.dispose(); host.dispose(); } };
    typeset(panel);
  }
}
