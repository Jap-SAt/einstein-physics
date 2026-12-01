/* ════════════════ router ════════════════
   #home · #<id> (บทเรียน; ?s=<section>) · #<id>-sim (การจำลอง; ?p=<preset>&from=<section>) · #<id>-quiz (แบบฝึกหัด; PracticeUI) */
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
function route(keepScroll) {
  stopSim();
  if (cancelRescroll) { cancelRescroll(); cancelRescroll = null; }
  if (lecObs) { lecObs.disconnect(); lecObs = null; }
  const [h, q] = location.hash.slice(1).split('?');
  const [id, tab] = h.split('-');
  const qp = new URLSearchParams(q || ''), secOf = k => (/^(s\d+[a-z]?|sum)$/.test(qp.get(k) || '') ? qp.get(k) : null);
  const opts = { sec: secOf('s'), from: secOf('from'), preset: qp.get('p'), task: /^\d{1,2}$/.test(qp.get('t') || '') ? +qp.get('t') : null };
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
  document.title = `บทที่ ${m.no} ${m.title} · Einstein`;   // the tab and history name the chapter
  root.setProperty('--macc', m.acc);
  root.setProperty('--msoft', m.soft);
  renderModule(m, tab === 'sim' || tab === 'quiz' ? tab : 'learn', opts);
}
window.addEventListener('hashchange', () => route());

/* ════════════════ home ════════════════ */
function renderHome() {
  const pick = m => {
    const t = PracticeUI.progressText(m.id);
    // a progress badge only once the learner has started; nine identical 'not started' pills say nothing
    const badge = /^\d/.test(t) ? `<span class="badge mono">${t}</span>` : '';
    return `<a class="pick compact" href="#${m.id}">
      <span class="ic" style="background:${m.soft};color:${m.acc}">${ICONS[m.id]}</span>
      <span class="flex-1 min-w-0"><span class="t block">${m.title}<span class="en">${m.en}</span></span><span class="s block truncate"><span class="mins">~${chapterMins(m.id)} นาที</span> · ${m.sub}</span></span>
      ${badge}
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${m.acc}" stroke-width="2" style="flex:none"><path d="m9 6 6 6-6 6"/></svg></a>`;
  };
  const lists = GROUPS.map(g => `<div class="grp">${g.title}<span>${g.en}</span></div>
      <div class="flex flex-col gap-2.5">${MODS.filter(m => m.group === g.id).map(pick).join('')}</div>`).join('');
  view.innerHTML = `
  <section class="wrap hero grid lg:grid-cols-2 gap-14 items-center pt-14 pb-14">
    <div>
      <div class="kicker mb-5">ฟิสิกส์ ม.ปลาย</div>
      <div class="hero-head">
        <h1>เห็นฟิสิกส์<br>ก่อน<span class="soft">จำสูตร</span></h1>
        <button class="atom-btn" id="heroAtom" aria-label="คลิกเพื่อย้อนชมกำเนิดจักรวาล" title="คลิกเพื่อย้อนชมกำเนิดจักรวาล"><span class="atom-tip">${matchMedia('(hover:none)').matches ? 'แตะอะตอมเพื่อย้อนสู่กำเนิดจักรวาล' : 'คลิกเพื่อย้อนสู่กำเนิดจักรวาล'}</span></button>
      </div>
      <p class="mt-6 text-[18px] leading-8 max-w-[540px]" style="color:var(--text2)">เริ่มจากกลศาสตร์ ความร้อน คลื่น ไฟฟ้าสถิต และไฟฟ้ากระแส แล้วต่อไปถึงอนุภาค คลื่นแม่เหล็กไฟฟ้า อะตอม และนิวเคลียส ผ่านบทเรียนสั้นที่อ่านจบได้ในครั้งเดียว แบบจำลองสามมิติที่หมุน ซูม และปรับค่าได้เอง แล้วฝึกทำโจทย์ทีละระดับด้วยแบบฝึกหัด</p>
      <div class="flex flex-wrap gap-3 mt-8">
        <a class="btn btn-primary" href="#mech">เริ่มบทที่ 1</a>
        <a class="btn btn-ghost" href="#atom-sim">ลองการจำลองอะตอม</a>
      </div>
    </div>
    <div>${lists}</div>
  </section>
  <section class="wrap pb-20">
    <div class="grid md:grid-cols-3 gap-4">
      <div class="step"><div class="n mono">01</div><h3>อ่านให้เข้าใจ</h3><p>เนื้อหาสั้นในคอลัมน์เดียว มีคำอธิบายแบบ Feynman และกล่องตรวจความเข้าใจผิดที่พบบ่อย</p></div>
      <div class="step"><div class="n mono">02</div><h3>ลองด้วยมือ</h3><p>หมุน ซูม และปรับพารามิเตอร์ในแบบจำลอง 3 มิติ ดูตัวเลขที่เปลี่ยนตามแบบเรียลไทม์</p></div>
      <div class="step"><div class="n mono">03</div><h3>ทดสอบตัวเอง</h3><p>โจทย์แนว TPAT3 ทีละข้อ พร้อมเฉลยที่อธิบายเหตุผล ไม่ใช่แค่คำตอบ</p></div>
    </div>
  </section>
  <footer class="border-t border-[var(--line)]"><div class="wrap py-8 text-[13px] text-[var(--muted)] flex flex-wrap gap-x-6 gap-y-2">
    <span>ค่าคงที่อ้างอิง CODATA 2022 (NIST)</span></div></footer>`;
  const btn = $('#heroAtom');
  btn.addEventListener('click', () => Cosmos.primeAudio());   // create the AudioContext inside the click (Safari)
  if (window.THREE) {
    // stop the small atom's render loop before the full-screen journey starts (one WebGL loop at a time)
    try { currentSim = createHeroAtom(btn, () => { stopSim(); Cosmos.open(); }); }
    catch (e) { btn.onclick = () => Cosmos.open(); }
  }
}

/* ════════════════ module page ════════════════ */
function renderModule(m, tab, opts) {
  const tabs = [['learn', 'บทเรียน', m.id], ['sim', 'การจำลอง 3D', m.id + '-sim'], ['quiz', 'แบบฝึกหัด', m.id + '-quiz']];
  view.innerHTML = `
  <div class="modhead"><div class="wrap modhead-in">
    <div class="chpick-wrap min-w-0 mr-auto">
      <button class="chpick" id="chpick" aria-haspopup="true" aria-expanded="false" aria-controls="chsheet" title="เปลี่ยนบท">
        <span class="hidefocus" style="color:${m.acc}">${ICONS[m.id]}</span>
        <span class="min-w-0"><span class="block text-[12px] text-[var(--muted)] truncate"><span class="mono">บทที่ ${m.no}</span> · ${m.en}</span><span class="block font-semibold text-[16px] leading-tight truncate">${m.title}</span></span>
        <span class="chpick-chev" aria-hidden="true"></span>
      </button>
      <div class="chsheet" id="chsheet" hidden>${chapterList(m)}</div>
    </div>
    <nav class="tabs">${tabs.map(([k, l, h]) => `<a href="#${h}"${k === tab ? ' class="on" aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
  </div></div>
  <div id="tabview"></div>`;
  const pickBtn = $('#chpick'), sheet = $('#chsheet');
  const openSheet = on => { sheet.hidden = !on; pickBtn.setAttribute('aria-expanded', on); document.body.classList.toggle('sheet-open', on); };
  pickBtn.onclick = e => { e.stopPropagation(); openSheet(sheet.hidden); };
  sheet.onclick = e => { if (e.target === sheet || e.target.closest('a')) openSheet(false); };
  const tv = $('#tabview');
  if (tab === 'learn') renderLecture(tv, m, opts.sec);
  else if (tab === 'sim') renderSim(tv, m, opts);
  else PracticeUI.render(tv, m);
}

/* chapter picker (the top-bar chapter nav is hidden below 1280 px): every chapter with its progress */
function chapterList(cur) {
  return `<div class="chsheet-in" role="menu" aria-label="เลือกบท">${GROUPS.map(g => `<div class="chsheet-grp">${g.title}</div>` +
    MODS.filter(x => x.group === g.id).map(x => {
      const t = PracticeUI.progressText(x.id), done = /^\d/.test(t);
      return `<a role="menuitem" href="#${x.id}"${x.id === cur.id ? ' aria-current="page" class="on"' : ''} style="--ca:${x.acc}">
        <span class="mono chs-no">${x.no}</span><span class="chs-t">${x.title}</span>${done ? `<span class="mono chs-p">${t}</span>` : ''}</a>`;
    }).join('')).join('')}</div>`;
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
    d.innerHTML = `<summary><span class="tag">เข้าใจผิดบ่อย</span><span class="cf-q">${x.innerHTML.trim()}</span></summary>`;
    x.remove(); const tag = el.querySelector('.tag'); if (tag) tag.remove();
    while (el.firstChild) d.appendChild(el.firstChild);
    el.replaceWith(d);
  });
}

/* "predict first": every section opens with a question about something you can see; the answer waits behind a button,
   and a box marked data-see (its section's sim "try" link shows exactly this) also offers to see it there */
function enhancePredict(art) {
  art.querySelectorAll('.predict').forEach((box, k) => {
    const pa = box.querySelector('.pa'); if (!pa || box.dataset.ready) return;
    box.dataset.ready = '1';
    box.insertAdjacentHTML('afterbegin', '<div class="tag">ทายก่อนอ่าน</div>');
    let tryA = null;
    for (let el = box.nextElementSibling; el && el.tagName !== 'H2' && !el.classList.contains('nextcards'); el = el.nextElementSibling) {
      tryA = el.matches('a.try') ? el : el.querySelector('a.try');
      if (tryA) break;
    }
    if (tryA && box.hasAttribute('data-see')) pa.insertAdjacentHTML('beforeend', ` <a class="predict-try" href="${tryA.getAttribute('href')}">เห็นกับตาในการจำลอง&nbsp;→</a>`);
    pa.id = 'pa-' + k; pa.hidden = true; pa.tabIndex = -1;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn btn-ghost btn-sm predict-btn'; btn.textContent = 'ทายแล้ว ดูคำตอบ';
    btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', pa.id);
    btn.onclick = () => { pa.hidden = false; btn.remove(); pa.focus({ preventScroll: true }); };
    pa.before(btn);
  });
}

/* ── lecture ── */
let lecObs = null, rescrollT = null, cancelRescroll = null;
function renderLecture(tv, m, sec) {
  const tpl = document.getElementById('lec-' + m.id);
  tv.innerHTML = `<div class="lec-grid"><aside class="toc"><div class="kicker">ในบทนี้</div><div id="tocl"></div></aside>
    <article class="lec" id="lec"><h1>${m.title}</h1></article></div>`;
  const art = $('#lec');
  art.appendChild(tpl.content.cloneNode(true));
  const nx = MODS[MODS.findIndex(x => x.id === m.id) + 1];
  art.insertAdjacentHTML('beforeend', `<div class="nextcards">
     <a href="#${m.id}-sim"><b>ลองในการจำลอง 3D →</b><span>ปรับค่าเองแล้วสังเกตผล</span></a>
     <a href="#${m.id}-quiz"><b>ทำแบบฝึกหัด →</b><span>${(PRACTICE[m.id] || []).length ? `แบบฝึกหัด ${PRACTICE[m.id].length} ข้อ · ทำถูกแล้ว ${PracticeUI.solved(m.id).done}` : 'กำลังจัดทำ'}</span></a>
     ${nx ? `<a class="nc-next" href="#${nx.id}" style="--ca:${nx.acc};--cs:${nx.soft}"><b>บทถัดไป: บทที่ ${nx.no} ${nx.title}&nbsp;→</b><span>${nx.sub}</span></a>`
          : `<a class="nc-next" href="#home"><b>เรียนครบทุกบทแล้ว · กลับหน้าแรก&nbsp;→</b><span>ทบทวนบทที่อยากกลับไปอ่าน หรือดูกำเนิดจักรวาลอีกครั้ง</span></a>`}</div>`);
  foldChecks(art);
  const hs = [...art.querySelectorAll('h2')];
  // the formula summary closes every chapter: give it a place in the section lists
  const sum = art.querySelector('.sumbox'); if (sum) sum.id = 'sum';
  // a "try" link carries its section (the way back) and its own index (the sim shows its text as the task)
  art.querySelectorAll('a.try').forEach((a, i) => {
    const h = hs.filter(x => x.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
    if (h) a.setAttribute('href', a.getAttribute('href') + (a.getAttribute('href').includes('?') ? '&' : '?') + 'from=' + h.id + '&t=' + i);
  });
  enhancePredict(art);
  // the long chapters have rest points: sub-headings inside a section, listed under it
  const parentOf = el => hs.filter(x => x.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
  const subs = [...art.querySelectorAll('h3.sub')].map(h => ({ h, sec: parentOf(h) }));
  const mins = sectionMins(tpl.content);   // the same count as the home cards: the authored text, not the buttons added at render
  const total = mins.reduce((a, b) => a + b, 0);
  const title = h => h.textContent.replace(/^\d+/, '');
  const links = hs.map((h, i) => `<a href="#${m.id}?s=${h.id}" data-t="${h.id}"><span>${title(h)}</span><span class="toc-min">~${mins[i]} นาที</span></a>`
      + subs.filter(x => x.sec === h).map(x => `<a class="toc-sub" href="#${m.id}?s=${x.h.id}" data-t="${x.h.id}"><span>${x.h.textContent}</span></a>`).join('')).join('')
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
    document.getElementById(a.dataset.t).scrollIntoView({ behavior: 'smooth' });
  };
  $('#tocl').onclick = jump; secmenu.onclick = jump;
  tv.querySelector('.secbar').onkeydown = e => { if (e.key === 'Escape' && !secmenu.hidden) { openMenu(false); secbtn.focus(); } };
  // the current section is the last heading above the upper third of the screen, in either scroll direction
  let shown = -1, raf = 0;
  const sync = () => {
    raf = 0;
    let i = 0;
    hs.forEach((h, k) => { if (h.getBoundingClientRect().top <= innerHeight * 0.3) i = k; });
    if (sum && sum.getBoundingClientRect().top <= innerHeight * 0.3) i = hs.length;   // the summary, after the last section
    const sub = i < hs.length ? subs.filter(x => x.sec === hs[i] && x.h.getBoundingClientRect().top <= innerHeight * 0.3).pop() : null;
    const key = i + (sub ? sub.h.id : '');
    if (key === shown) return;
    if (shown !== -1 && i < hs.length) { store.set('sec_' + m.id, hs[i].id); store.set('sub_' + m.id, sub ? sub.h.id : ''); }   // only once the learner scrolls: the first paint is not reading
    shown = key;
    const on = i < hs.length ? hs[i].id : 'sum';
    document.querySelectorAll('.toc a, .secmenu a').forEach(a => a.classList.toggle('on', a.dataset.t === on || !!(sub && a.dataset.t === sub.h.id)));
    if (i < hs.length) { $('#sbN').textContent = `${i + 1}/${hs.length}`; $('#sbT').textContent = title(hs[i]); $('#sbM').textContent = `~${mins[i]} นาที`; }
    else { $('#sbN').textContent = 'สรุป'; $('#sbT').textContent = 'สูตรสำคัญ'; $('#sbM').textContent = ''; }
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(sync); };
  if (lecObs) lecObs.disconnect();
  window.addEventListener('scroll', onScroll, { passive: true });
  lecObs = { disconnect() { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); } };
  sync();
  if (typeof PracticeUI !== 'undefined') PracticeUI.enhanceWorked(art);
  typeset(art);
  if (sec) {
    goSection(sec);
    // again once MathJax has settled the layout, unless the user has moved on or started scrolling
    const cancel = () => { clearTimeout(rescrollT); rescrollT = null; ['wheel', 'touchstart', 'keydown'].forEach(ev => window.removeEventListener(ev, cancel)); };
    rescrollT = setTimeout(() => { cancel(); if (location.hash.endsWith('?s=' + sec) && document.getElementById('lec')) goSection(sec); }, 700);
    ['wheel', 'touchstart', 'keydown'].forEach(ev => window.addEventListener(ev, cancel, { once: true, passive: true }));
    cancelRescroll = cancel;
  }
}
// a click anywhere outside the open section menu closes it
document.addEventListener('click', e => {
  const menu = $('#secmenu');
  if (menu && !menu.hidden && !e.target.closest('.secbar')) { menu.hidden = true; $('#secbtn').setAttribute('aria-expanded', 'false'); }
});
function goSection(sec) { const h = document.querySelector('#lec #' + sec); if (h) h.scrollIntoView(); }   // h2 has scroll-margin-top (sticky header)
// a link to the section of the lecture that is already open does not fire hashchange: just scroll
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href*="?s="]');
  if (a && a.getAttribute('href') === location.hash && $('#lec')) { e.preventDefault(); goSection(location.hash.split('?s=')[1]); }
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
function renderSim(tv, m, opts = {}) {
  tv.innerHTML = `<div class="sim-wrap" id="simwrap">
    <div class="sim-stage" id="stage">
      <div class="sim-tools">
        <button class="tool" id="tPlay"><span id="tPlayI">❚❚</span><span id="tPlayL">หยุด</span></button>
        <button class="tool" id="tReset">↺ มุมมองเริ่มต้น</button>
      </div>
      <div class="zoomtag mono"></div>
      <div class="sim-hint">${matchMedia('(pointer:coarse)').matches ? 'ลากนิ้ว: หมุน · สองนิ้ว: ซูมและเลื่อน' : 'ลาก: หมุน · ล้อเมาส์: ซูม · คลิกขวาลาก: เลื่อน'}</div>
    </div>
    <div class="sim-strip" id="simstrip" title="แตะเพื่อดูค่าทั้งหมด" aria-hidden="true" hidden></div>
    <aside class="sim-panel" id="panel"></aside></div>`;
  const wrap = $('#simwrap'), stage = $('#stage'), panel = $('#panel');
  const fit = () => { if (innerWidth > 900) wrap.style.height = Math.max(540, innerHeight - wrap.getBoundingClientRect().top - scrollY) + 'px'; else wrap.style.height = ''; };
  const showError = msg => stage.insertAdjacentHTML('beforeend', `<div class="nogl">${msg}</div>`);
  fit();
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
  let sim;
  try { sim = SIMS[m.id]()(host, U); }
  catch (e) {                                    // a broken sim must not leave its render loop running
    console.error(e); stopSim();
    showError('การจำลองนี้โหลดไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง');
    return;
  }
  if (opts.preset && sim.preset) sim.preset(opts.preset);
  // arriving from a lecture "try" link: its words become the task at the top of the panel, with the way back;
  // otherwise a chip back to the section this visit came from, or the one last read
  const back = opts.from || store.get('sec_' + m.id, '');
  const tpl = document.getElementById('lec-' + m.id), hs = tpl ? [...tpl.content.querySelectorAll('h2')] : [];
  const bi = hs.findIndex(h => h.id === back), secName = bi >= 0 ? `หัวข้อ ${bi + 1} · ${hs[bi].textContent.replace(/^\d+/, '')}` : '';
  const tryA = tpl && opts.task !== null ? tpl.content.querySelectorAll('a.try')[opts.task] : null;
  const task = tryA && tryA.getAttribute('href').startsWith('#' + m.id + '-sim') ? tryA.innerHTML.replace(/\s*→\s*$/, '') : '';
  if (task && bi >= 0) panel.insertAdjacentHTML('afterbegin', `<section class="mission" aria-label="ภารกิจจากบทเรียน">
      <div class="mission-from">ภารกิจจาก${secName}</div><p class="mission-t">${task}</p>
      <a class="mission-back" href="#${m.id}?s=${back}"><span aria-hidden="true">←</span> เห็นแล้ว กลับไปอ่านต่อ</a></section>`);
  else if (bi >= 0) panel.insertAdjacentHTML('afterbegin',
    `<a class="backchip" href="#${m.id}?s=${back}"><span aria-hidden="true">←</span> กลับไปที่${secName}</a>`);
  U.group('มุมมองและขนาด');
  U.slider({ label: 'ขนาดวัตถุ (scale)', min: 0.25, max: 4, step: 0.05, value: 1, fmt: x => '×' + x.toFixed(2) }, x => host.world.scale.setScalar(x));
  U.note('ซูมได้อิสระด้วยล้อเมาส์หรือสองนิ้ว ส่วนแถบ scale ขยายวัตถุทั้งฉากโดยไม่เปลี่ยนมุมกล้อง');
  const setPlayUI = p => { $('#tPlayI').textContent = p ? '❚❚' : '▶'; $('#tPlayL').textContent = p ? 'หยุด' : 'เล่น'; };
  $('#tPlay').onclick = () => setPlayUI(sim.toggle());
  $('#tReset').onclick = () => host.resetView();
  sim.onPlayChange = setPlayUI;
  currentSim = { dispose() { window.removeEventListener('resize', fit); if (sim.dispose) sim.dispose(); host.dispose(); } };
  typeset(panel);
}
