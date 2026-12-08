/* ════════════════ practice-ui: แผนที่ระดับ · ตัวทำโจทย์ทีละข้อ · ความคืบหน้า ════════════════
   Global PracticeUI = { render(tv, m, item), progressText(id), solved(id), standing(id), ownMove(), enhanceWorked(root) }.
   Addresses: #<id>-quiz is the level map, #<id>-quiz?i=<item> one question. Opening a question adds one history entry and
   the next ones replace it, so Back always means "the map"; a question left for the lecture comes back as it was.
   Progress lives in store key practice_<id> (localStorage einstein_practice_<id>) and is always
   read through PracticeCore.readRecord. Every screen render bumps `token`; async work (MathJax,
   timers) checks it first, so a stale callback never writes into a newer item (Review Focus 5). */
var PracticeUI = (function () {
  'use strict';
  var PC = PracticeCore;
  var LEVEL_NAMES = { 1: 'เข้าใจแนวคิด', 2: 'คำนวณ', 3: 'โจทย์ประยุกต์' };
  // what a level is like, for a row not started yet (its item count already shows as 0/N beside it)
  var LEVEL_HOW = { 1: 'ปรนัย อธิบายเหตุผลทุกตัวเลือก', 2: 'เติมตัวเลข มีคำใบ้และวิธีทำ สุ่มตัวเลขชุดใหม่ได้', 3: 'เติมตัวเลข มีคำใบ้และวิธีทำ' };
  var LETTERS = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ'];
  var DOT_CLASS = { 'ok': 'ok', 'ok-help': 'okh', 'wrong': 'no', 'seen': 'seen' };
  var DOT_TEXT = { 'ok': 'ถูกเอง', 'ok-help': 'ถูกหลังใช้ตัวช่วย', 'wrong': 'ยังผิด', 'seen': 'ดูวิธีทำแล้ว' };

  var token = 0;
  var cur = null;   // { m, tv, items, session, inst, st, el }

  /* ── progress ── */
  function key(id) { return 'practice_' + id; }
  function load(id) { return PC.readRecord(store.get(key(id), null)); }
  function save(id, itemId, s) {
    var rec = load(id), prev = rec.items[itemId];
    rec.items[itemId] = { s: PC.merge(prev ? prev.s : null, s), n: (prev ? prev.n : 0) + 1, t: Date.now() };
    store.set(key(id), rec);
  }
  function statusOf(rec, itemId) { var e = rec.items[itemId]; return e ? e.s : null; }

  function solved(id) {
    var items = PRACTICE[id] || [], rec = load(id), done = 0, touched = 0;
    items.forEach(function (it) {
      var s = statusOf(rec, it.id);
      if (s) touched++;
      if (PC.isRight(s)) done++;
    });
    return { done: done, total: items.length, touched: touched };
  }
  /* where a learner stands in a chapter's exercises: right answers, levels passed, and when they last answered */
  function standing(id) {
    var items = PRACTICE[id] || [], rec = load(id), sum = PC.summarize(items, rec).filter(function (r) { return r.total; }), s = solved(id);
    var t = Object.keys(rec.items).reduce(function (a, k) { return Math.max(a, +rec.items[k].t || 0); }, 0);
    return { done: s.done, total: s.total, touched: s.touched, t: t, passedAll: sum.length > 0 && sum.every(function (r) { return r.passed; }) };
  }
  function progressText(id) {
    var p = solved(id);
    return p.touched ? p.done + '/' + p.total : 'ยังไม่เริ่ม';
  }

  /* ── helpers ── */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function q(sel) { return cur.el.querySelector(sel); }
  /* keep keyboard focus on the next control to use, never on <body> after a control is disabled/hidden/re-rendered */
  function focusTo(el, keepScroll) {
    if (el && !el.disabled && !el.hidden) el.focus({ preventScroll: !!keepScroll });
  }
  /* show what an answer just produced: scroll only as far as needed to fit `from`…`to`, never hiding the start of `from`
     under the sticky top bar (focus moves without scrolling, so the next button cannot drag the verdict off screen) */
  function reveal(from, to) {
    var top = from.getBoundingClientRect().top - 80, over = (to || from).getBoundingClientRect().bottom + 16 - window.innerHeight;
    var by = top < 0 ? top : Math.min(top, Math.max(0, over));
    if (by) window.scrollBy(0, by);
  }
  function seed() { return (Math.random() * 4294967296) >>> 0; }

  /* typeset only while the screen that asked for it is still the current one; one MathJax job at a time */
  function tset(el, tok) {
    if (tok == null) tok = token;
    if (tok !== token || !el.isConnected) return;
    holdTex(el);                                   // never the TeX: a bar the size of the formula until it is drawn
    if (window.noMathJax) { releaseTex(el); return; }
    if (!(window.MathJax && MathJax.typesetPromise)) { setTimeout(function () { tset(el, tok); }, 150); return; }
    mathJob(function () {
      if (tok === token && el.isConnected) {
        return MathJax.typesetPromise([el]).catch(function () {}).then(function () { releaseTex(el); return fitMath(el); });
      }
    });
  }
  /* forget MathJax items of a screen we are about to throw away */
  function release(el) {
    if (!el) return;
    mathJob(function () {
      if (window.MathJax && MathJax.typesetClear) MathJax.typesetClear([el]);
    });
  }
  function newScreen() {
    token++;
    if (cur.el) release(cur.el);
    cur.inst = null; cur.st = null;
  }

  /* ── addresses (see the top of the file) ── */
  var backing = 0, queued = null;                              // a history.back() of our own is on its way; an entry to add after it
  function addr(id) { return '#' + cur.m.id + '-quiz' + (id ? '?i=' + id : ''); }
  function inQuestion() { return location.hash.indexOf('-quiz?i=') > 0; }
  function enterAddr(id) {
    var u = addr(id);
    if (backing) { queued = u; return; }
    if (location.hash === u) return;
    if (inQuestion()) history.replaceState(history.state, '', u); else history.pushState({ px: 1 }, '', u);
  }
  function leaveAddr() {
    if (!inQuestion() || backing) { queued = null; return; }
    if (history.state && history.state.px) {                   // the map is the entry before this one: go back to it
      backing = setTimeout(function () { backing = 0; }, 1500);
      history.back();
    } else history.replaceState(null, '', addr());             // came straight to the question by its address
  }
  /* the router asks before redrawing: true when the address change is only our own step back to the map, already on screen */
  function ownMove() {
    if (!backing) return false;
    clearTimeout(backing); backing = 0;
    if (queued) { var u = queued; queued = null; history.pushState({ px: 1 }, '', u); }
    return true;
  }
  function toMap(note) { leaveAddr(); showMap(note, true); }

  /* ════════ level map ════════ */
  function render(tv, m, item) {
    /* back from the lecture (or by the Back button) to the question left open: the same screen, numbers and verdict included */
    if (item && cur && cur.m === m && cur.session && cur.inst && cur.inst.id === item && cur.el) {
      cur.tv = tv; tv.innerHTML = ''; tv.appendChild(cur.el);
      var told = cur.st.done || cur.st.sawSolution || cur.st.tries;
      focusTo(told ? q('.px-newbtn.btn-primary') || (q('.px-next').hidden ? q('.px-in') : q('.px-next')) : q('.opt') || q('.px-in'), true);
      if (told) reveal(q('.px-fb'), q('.px-actions'));
      return;
    }
    var data = PRACTICE[m.id];
    if (!data || !data.length) {
      if (cur) newScreen();
      cur = { m: m, tv: tv, items: [], session: null, inst: null, st: null, el: null };
      tv.innerHTML = '<div class="wrap py-16"><p class="text-[16px]" style="color:var(--muted)">แบบฝึกหัดบทนี้กำลังจัดทำ</p></div>';
      return;
    }
    cur = { m: m, tv: tv, items: data, session: null, inst: null, st: null, el: null };
    var it = item && data.find(function (x) { return x.id === item; });
    if (!it) { if (item) history.replaceState(null, '', addr()); return showMap(); }
    var list = data.filter(function (x) { return x.level === it.level; });
    startSession(list, list.indexOf(it), levelLabel(it.level));
  }
  function levelLabel(level) { return 'ระดับ ' + level + ' · ' + LEVEL_NAMES[level]; }

  function showMap(note, focus) {
    newScreen();
    var m = cur.m, items = cur.items, rec = load(m.id);
    var sum = PC.summarize(items, rec), rc = PC.recommend(sum, rec, items);
    var open = items.filter(function (it) { return PC.needsRedo(statusOf(rec, it.id)); });   // wrong, or solution seen
    var touched = items.some(function (it) { return statusOf(rec, it.id); });
    var idx = MODS.findIndex(function (x) { return x.id === m.id; }), nx = MODS[idx + 1];

    var rows = sum.filter(function (r) { return r.total > 0; }).map(function (r) {
      var lv = items.filter(function (it) { return it.level === r.level; });
      var isRec = rc.kind === 'level' && rc.level === r.level;
      var go = r.todo === r.total ? 'เริ่ม' : r.todo > 0 ? 'ทำต่อ' : 'ทำอีกรอบ';
      var dots = lv.map(function (it) {
        var s = statusOf(rec, it.id);
        return '<i class="px-dot' + (s ? ' ' + DOT_CLASS[s] : '') + '" title="' + (s ? DOT_TEXT[s] : 'ยังไม่ทำ') + '"></i>';
      }).join('');
      var sub = r.todo === r.total ? (LEVEL_HOW[r.level] || lv.length + ' ข้อ') :
        'ถูกเอง ' + r.ok + ' · ใช้ตัวช่วย ' + r.okHelp + ' · ยังผิด ' + r.wrong + (r.seen ? ' · ดูวิธีทำ ' + r.seen : '') + ' · ยังไม่ทำ ' + r.todo;
      return '<div class="px-row' + (isRec ? ' rec' : '') + '" data-level="' + r.level + '">' +
        '<div class="px-lhead"><h2 class="px-lname">ระดับ ' + r.level + ' · ' + LEVEL_NAMES[r.level] + '</h2>' +
        (r.passed ? '<span class="px-pass">ผ่านแล้ว</span>' : '') + (isRec ? '<span class="px-rec">แนะนำ</span>' : '') + '<div class="px-sub">' + sub + '</div></div>' +
        '<div class="px-dots" role="img" aria-label="ถูก ' + (r.ok + r.okHelp) + ' ยังผิด ' + r.wrong + (r.seen ? ' ดูวิธีทำ ' + r.seen : '') + ' ยังไม่ทำ ' + r.todo + '">' + dots + '</div>' +
        '<span class="px-count mono">' + (r.ok + r.okHelp) + '/' + r.total + '</span>' +
        '<button class="btn btn-sm px-go ' + (isRec ? 'btn-primary' : 'btn-ghost') + '" aria-label="' + go + ' ระดับ ' + r.level + '">' + go + '</button></div>';
    }).join('');

    var foot = '';
    if (open.length) foot += '<button class="btn btn-sm px-redo ' + (rc.kind === 'redo' ? 'btn-primary' : 'btn-ghost') + '">ทำข้อที่ยังไม่ผ่าน (' + open.length + ')</button>' +
      (rc.kind === 'redo' ? '<span class="px-rec">แนะนำ</span>' : '');
    if (rc.kind === 'next') foot += nx ? '<a class="btn btn-sm btn-primary" href="#' + nx.id + '">บทถัดไป: ' + nx.title + '</a><span class="px-rec">แนะนำ</span>'
      : '<a class="btn btn-sm btn-primary" href="#home">กลับหน้าแรก</a>';
    if (touched) foot += '<button class="px-reset">ล้างความคืบหน้าบทนี้</button>';

    cur.tv.innerHTML = '<div class="quiz px px-map"><h1 class="sr-only">แบบฝึกหัด ' + m.title + '</h1>' +
      '<p class="px-intro">เลือกระดับไหนก็ได้ ไม่ล็อก · ผ่านระดับเมื่อทำถูก 70% ของข้อในระดับ</p>' +
      (note ? '<div class="px-note">' + note + '</div>' : '') +
      '<div class="px-levels">' + rows + '</div>' +
      (foot ? '<div class="px-foot">' + foot + '</div>' : '') +
      '<div class="px-legend"><span><i class="px-sw ok"></i>ถูกเอง</span><span><i class="px-sw okh"></i>ถูกหลังใช้ตัวช่วย</span>' +
      '<span><i class="px-sw no"></i>ยังผิด</span><span><i class="px-sw seen"></i>ดูวิธีทำแล้ว</span><span><i class="px-sw"></i>ยังไม่ทำ</span></div></div>';
    cur.el = cur.tv.firstChild;

    cur.el.querySelectorAll('.px-row').forEach(function (row) {
      row.querySelector('.px-go').onclick = function () {
        var level = +row.dataset.level, r = sum[level - 1];
        var list = items.filter(function (it) { return it.level === level; });
        var start = 0;
        if (r.todo > 0 && r.todo < r.total) start = list.findIndex(function (it) { return !statusOf(load(m.id), it.id); });
        startSession(list, Math.max(0, start), levelLabel(level));
      };
    });
    var redo = q('.px-redo');
    if (redo) redo.onclick = function () {
      var r = load(m.id);
      startSession(items.filter(function (it) { return PC.needsRedo(statusOf(r, it.id)); }), 0, 'ทำข้อที่ยังไม่ผ่าน');
    };
    var reset = q('.px-reset');
    if (reset) reset.onclick = function () {
      if (!confirm('ล้างความคืบหน้าแบบฝึกหัดของบท “' + m.title + '” ทั้งหมด?')) return;
      try { localStorage.removeItem('einstein_' + key(m.id)); } catch (e) {}
      showMap(null, true);
    };
    /* coming back from the runner: focus the recommended action (else the first level button) */
    if (focus) focusTo(q('.px-row.rec .px-go, .px-foot .btn-primary') || q('.px-go'));
  }

  /* ════════ item runner ════════ */
  function startSession(list, idx, label) {
    if (!list.length) return showMap();
    cur.session = { list: list, idx: idx, label: label };
    showItem();
  }

  function sessionDots() {
    var rec = load(cur.m.id), s = cur.session;
    return s.list.map(function (it, k) {
      var st = statusOf(rec, it.id);
      return '<i class="' + (st ? DOT_CLASS[st] : '') + (k === s.idx ? ' cur' : '') + '"></i>';
    }).join('');
  }
  function refreshDots() { var d = q('.qdots'); if (d) d.innerHTML = sessionDots(); }

  function showItem(inst) {
    newScreen();
    var tok = token, s = cur.session, it = s.list[s.idx];
    enterAddr(it.id);
    inst = inst || PC.instantiate(it, PC.makeRng(seed()));
    var st = { tries: 0, usedHint: false, sawSolution: false, done: false, hints: 0, pick: -1 };
    cur.inst = inst; cur.st = st;
    var lvTag = s.label.indexOf('ระดับ') === 0 ? '' : '<span class="px-tag">ระดับ ' + it.level + '</span>';
    var body = it.type === 'mcq' ? mcqHTML(inst) : numHTML(inst, it);
    cur.tv.innerHTML = '<div class="quiz px px-run"><h1 class="sr-only">แบบฝึกหัด ' + cur.m.title + ' ' + s.label + ' ข้อ ' + (s.idx + 1) + ' จาก ' + s.list.length + '</h1>' +
      '<div class="px-top"><button class="px-back">← แผนที่ระดับ</button><span class="mono px-pos">ข้อ ' + (s.idx + 1) + '/' + s.list.length + '</span></div>' +
      '<div class="kicker">' + s.label + '</div><div class="qdots" aria-hidden="true">' + sessionDots() + '</div>' +
      '<div class="qcard px-item" data-id="' + it.id + '">' + lvTag + body + '</div></div>';
    cur.el = cur.tv.firstChild;
    q('.px-back').onclick = function () { toMap(); };
    if (it.type === 'mcq') wireMcq(inst, st); else wireNum(inst, it, st);
    if (cur.tv.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
    focusTo(q(it.type === 'mcq' ? '.opt' : '.px-in'), true);   // the question stays in view
    tset(q('.px-item'), tok);
  }

  /* the lecture section(s) an item practises (topic/topics are <h2> ids of the chapter's lecture), as links back into
     the lesson: shown when an answer is wrong or the solution is opened, where rereading the exact spot helps most */
  function reviewHTML(it) {
    var tpl = document.getElementById('lec-' + cur.m.id); if (!tpl) return '';
    var hs = [].slice.call(tpl.content.querySelectorAll('h2'));
    var links = (it.topics || (it.topic ? [it.topic] : [])).map(function (t) {
      var i = hs.findIndex(function (h) { return h.id === t; });
      return i < 0 ? '' : '<a href="#' + cur.m.id + '?s=' + t + '&q=' + it.id + '">หัวข้อ ' + (i + 1) + ' · ' + esc(hs[i].textContent.replace(/^\d+/, '')) + '&nbsp;→</a>';
    }).filter(Boolean);
    return links.length ? '<div class="px-review"><span class="px-lab">ทบทวนในบทเรียน</span>' + links.join('') + '</div>' : '';
  }

  function nextLabel() { return cur.session.idx < cur.session.list.length - 1 ? 'ข้อถัดไป' : 'จบชุดนี้'; }
  function goNext() {
    var s = cur.session;
    if (s.idx < s.list.length - 1) { s.idx++; showItem(); return; }
    var rec = load(cur.m.id), right = s.list.filter(function (it) { return PC.isRight(statusOf(rec, it.id)); }).length, n = s.list.length;
    var whole = s.label === levelLabel(s.list[0].level), need = PC.passNeed(n) - right;
    toMap('จบชุด “' + s.label + '” แล้ว · ตอนนี้ถูก <span class="mono">' + right + '/' + n + '</span> ข้อ' +
      (standing(cur.m.id).passedAll ? ' · <b>ผ่านครบทุกระดับของบทนี้แล้ว</b>'
        : !whole ? '' : need <= 0 ? ' · <b>ผ่านระดับนี้แล้ว</b>' : ' · ถูกอีก ' + need + ' ข้อจะผ่านระดับนี้'));
  }

  /* ── multiple choice (level 1): one answer per round, then the explanation ── */
  function mcqHTML(inst) {
    var order = inst.options.map(function (_, k) { return k; });
    for (var k = order.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)), t = order[k]; order[k] = order[j]; order[j] = t; }
    return '<div class="qtext px-q" id="pxq">' + inst.q + '</div>' + (inst.fig || '') + '<div class="px-opts" role="group" aria-labelledby="pxq">' +
      order.map(function (oi, k) { return '<button class="opt" aria-pressed="false" data-oi="' + oi + '" data-k="' + LETTERS[k] + '"><span class="k">' + LETTERS[k] + '</span> <span>' + inst.options[oi].t + '</span></button>'; }).join('') +
      '</div><div class="px-fb" aria-live="polite"></div>' +
      '<div class="px-actions"><span class="px-gap px-once">ตอบได้ครั้งเดียวต่อรอบ</span><button class="btn btn-primary px-check" disabled>ตรวจคำตอบ</button>' +
      '<button class="btn btn-primary px-next" hidden>' + nextLabel() + '</button></div>';
  }

  function wireMcq(inst, st) {
    var opts = cur.el.querySelectorAll('.opt'), it = cur.session.list[cur.session.idx];
    q('.px-opts').onclick = function (e) {
      var b = e.target.closest('.opt'); if (!b || st.done) return;
      st.pick = +b.dataset.oi;
      opts.forEach(function (x) { x.classList.toggle('sel', x === b); x.setAttribute('aria-pressed', x === b); });
      q('.px-check').disabled = false;
    };
    q('.px-check').onclick = function () {
      if (st.done || st.pick < 0) return;
      st.done = true; st.tries = 1;
      var ok = st.pick === inst.a, chosen = cur.el.querySelector('.opt[data-oi="' + st.pick + '"]');
      save(cur.m.id, inst.id, PC.classify({ correct: ok, tries: 1, usedHint: false, sawSolution: false, type: 'mcq' }));
      opts.forEach(function (x) {
        x.disabled = true; x.classList.remove('sel');
        var oi = +x.dataset.oi;
        if (oi === inst.a) x.classList.add('right'); else if (oi === st.pick) x.classList.add('wrong');
        if (oi === inst.a) x.insertAdjacentHTML('beforeend', '<span class="sr-only">(คำตอบที่ถูก)</span>');
      });
      var fb = q('.px-fb');
      // a wrong pick: the red panel says why that choice fails; the right reasoning gets its own neutral box
      fb.innerHTML = ok
        ? '<div class="fb ok"><b>ถูกต้อง</b><div class="px-e"><span class="px-lab">เหตุผล</span>' + inst.e + '</div></div>'
        : '<div class="fb no"><b>ยังไม่ถูก</b><div class="px-why"><span class="px-lab">ทำไมข้อ ' + chosen.dataset.k + ' จึงไม่ถูก</span>' +
            inst.options[st.pick].why + '</div></div>' +
          '<div class="fb ans"><div class="px-e"><span class="px-lab">คำตอบที่ถูกและเหตุผล</span>' + inst.e + '</div></div>' + reviewHTML(it);
      q('.px-check').hidden = true; q('.px-once').textContent = '';
      var nb = q('.px-next'); nb.hidden = false; nb.onclick = goNext;
      focusTo(nb, true); reveal(fb, q('.px-actions'));
      refreshDots();
      tset(fb);
    };
  }

  /* ── numeric (levels 2–3): unlimited tries, hints, full solution, new numbers on level 2 ── */
  function numHTML(inst, it) {
    var n = inst.hints.length, text = inst.inputMode === 'text', earned = PC.isRight(statusOf(load(cur.m.id), it.id));
    return '<div class="qtext px-q" id="pxq">' + inst.q + '</div>' + (inst.fig || '') +
      '<div class="px-ans"><input class="px-in mono" aria-describedby="pxq" type="text" inputmode="' + (text ? 'text' : 'decimal') + '" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="คำตอบ' + (inst.unit ? ' (' + esc(inst.unit) + ')' : '') + '">' +
      (inst.unit ? '<span class="px-unit">' + esc(inst.unit) + '</span>' : '') +
      '<button class="btn btn-primary px-check">ตรวจคำตอบ</button></div>' +
      (text ? '<div class="px-help">พิมพ์แบบ 2.1e-2 ได้</div>' : '') +
      '<div class="px-hints"></div><div class="px-fb" aria-live="polite"></div><div class="px-solution" hidden></div>' +
      '<div class="px-actions">' +
      (n ? '<button class="btn btn-ghost btn-sm px-hintbtn">คำใบ้ 1/' + n + '</button>' : '') +
      '<button class="btn btn-ghost btn-sm px-solbtn">' + (earned ? 'ดูวิธีทำ' : 'ดูวิธีทำ (ยังไม่นับว่าผ่าน)') + '</button>' +
      (it.level === 2 ? '<button class="btn btn-ghost btn-sm px-newbtn" hidden>ตัวเลขชุดใหม่</button>' : '') +
      '<span class="px-gap"></span><button class="btn btn-ghost btn-sm px-skip" hidden>ข้ามข้อนี้</button>' +
      '<button class="btn btn-primary btn-sm px-next" hidden>' + nextLabel() + '</button></div>';
  }

  function wireNum(inst, it, st) {
    var input = q('.px-in'), check = q('.px-check'), fb = q('.px-fb'), earned = PC.isRight(statusOf(load(cur.m.id), it.id));
    var unit = inst.unit ? ' ' + esc(inst.unit) : '';
    function say(cls, html, extra) { fb.innerHTML = '<div class="fb ' + cls + '">' + html + '</div>' + (extra || ''); tset(fb); }
    function lock() { input.disabled = true; check.disabled = true; q('.px-skip').hidden = true; }
    function finish() {
      lock();
      var nb = q('.px-next'); nb.hidden = false; nb.onclick = goNext;
      var nw = q('.px-newbtn'); if (nw) nw.hidden = false;
      if (st.done) q('.px-solbtn').textContent = 'ดูวิธีทำ';          // answered: looking costs nothing now
      if (nw && st.sawSolution && !earned) {                         // solution read: trying it yourself is the next step
        nw.classList.replace('btn-ghost', 'btn-primary'); nb.classList.replace('btn-primary', 'btn-ghost');
        focusTo(nw, true);
      } else focusTo(nb, true);
      reveal(fb, q('.px-actions'));
      refreshDots();
    }

    function submit() {
      if (st.done || st.sawSolution) return;
      var raw = input.value, x = PC.parseAnswer(raw);
      if (x === null) { say('warn', '<b>อ่านตัวเลขไม่ออก</b>ลองพิมพ์แบบ 2.1e-2 (ไม่นับเป็นการตอบ)'); return; }
      /* the right value typed in full into a “×10^k …” field: a form slip, not a try; the item's own message wins */
      var k = PC.scaleSlip(x, inst.answer, inst.tol, inst.unit);
      if (k !== null) {
        var pw = '×10<sup>' + String(k).replace('-', '−') + '</sup>';
        var own = PC.checkNumeric(x, inst.answer, inst.tol, inst.mistakes).msg;
        say('warn', (own ? '<b>ยังไม่ต้องพิมพ์ ' + pw + '</b>' + own
          : '<b>ค่าถูกแล้ว แต่ช่องนี้มีหน่วย' + unit + ' อยู่แล้ว</b>ให้พิมพ์เฉพาะตัวเลขหน้า ' + pw) + ' (ไม่นับเป็นการตอบ)');
        return;
      }
      st.tries++;
      var r = PC.checkNumeric(x, inst.answer, inst.tol, inst.mistakes);
      if (r.ok) {
        st.done = true;
        var s = PC.classify({ correct: true, tries: st.tries, usedHint: st.usedHint, sawSolution: false, type: 'num' });
        save(cur.m.id, inst.id, s);
        say('ok', '<b>ถูกต้อง</b>คำตอบ ≈ <span class="mono">' + PC.fmt(inst.answer) + '</span>' + unit +
          (s === 'ok-help' ? ' · นับเป็นถูกหลังใช้ตัวช่วย (เปิดคำใบ้หรือตอบเกิน 2 ครั้ง)' : ''));
        finish();
      } else {
        say('no', '<b>✗ <span class="mono">' + esc(raw.trim()) + '</span>' + unit + '</b>' +
          (r.msg || 'ยังไม่ถูก ลองตรวจการคำนวณอีกครั้ง') + ' · ลองใหม่ได้', reviewHTML(it));
        q('.px-skip').hidden = false;
      }
    }
    check.onclick = submit;
    input.onkeydown = function (e) { if (e.key === 'Enter') submit(); };

    var hb = q('.px-hintbtn');
    if (hb) hb.onclick = function () {
      var n = inst.hints.length;
      if (st.hints >= n) return;
      if (!st.done && !st.sawSolution) st.usedHint = true;
      st.hints++;
      var h = document.createElement('div');
      h.className = 'px-hint';
      h.innerHTML = '<span class="px-lab">คำใบ้ ' + st.hints + '</span>' + inst.hints[st.hints - 1];
      q('.px-hints').appendChild(h);
      hb.textContent = 'คำใบ้ ' + Math.min(st.hints + 1, n) + '/' + n;
      hb.disabled = st.hints >= n;
      if (hb.disabled) focusTo(input.disabled ? q('.px-next') : input, true);
      tset(h);
    };

    q('.px-solbtn').onclick = function () {
      var sol = q('.px-solution');
      if (!sol.hidden) return;
      sol.innerHTML = '<span class="px-lab">วิธีทำ</span>' + (inst.solFig || '') + inst.solution;   // where directions are assumed, the solution draws them
      sol.hidden = false;
      q('.px-solbtn').disabled = true;
      if (st.done) { focusTo(q('.px-next'), true); reveal(sol, q('.px-actions')); }
      else {
        st.sawSolution = true;
        save(cur.m.id, inst.id, PC.classify({ correct: false, sawSolution: true, tries: st.tries, type: 'num' }));
        say('warn', '<b>ดูวิธีทำแล้ว</b>' + (earned ? 'ผลที่เคยทำข้อนี้ถูกไว้ยังอยู่'
          : 'ไม่นับว่าผิด แต่ยังไม่นับว่าผ่าน ' + (it.level === 2 ? 'กด “ตัวเลขชุดใหม่” แล้วลองทำเอง ทำถูกเมื่อไรก็นับผ่าน'
            : 'กลับมาทำเองได้จาก “ทำข้อที่ยังไม่ผ่าน” ในแผนที่ระดับ')), reviewHTML(it));
        finish();
      }
      tset(sol);
    };

    q('.px-skip').onclick = function () {
      if (st.done || st.sawSolution || !st.tries) return;
      save(cur.m.id, inst.id, PC.classify({ correct: false, skipped: true, tries: st.tries, type: 'num' }));
      goNext();
    };

    var nw = q('.px-newbtn');
    if (nw) nw.onclick = function () {
      var before = JSON.stringify(inst.vars), next;
      for (var k = 0; k < 12; k++) {
        next = PC.instantiate(it, PC.makeRng(seed()));
        if (JSON.stringify(next.vars) !== before) break;
      }
      showItem(next);
    };
  }

  /* ════════ worked examples in the lecture ════════
     Markup: <div class="wx"><div class="wx-q">…</div><ol class="wx-steps"><li>…</li>…</ol></div>
     Steps stay in the DOM (hidden attribute) so the lecture's one MathJax pass typesets them too;
     each click un-hides exactly one. data-wx marks a block as done, so enhancing twice adds nothing. */
  function enhanceWorked(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('.wx').forEach(function (wx) {
      if (wx.getAttribute('data-wx') === 'on') return;
      var list = wx.querySelector('.wx-steps');
      var steps = list ? [].filter.call(list.children, function (x) { return x.tagName === 'LI'; }) : [];
      if (!steps.length) return;
      wx.setAttribute('data-wx', 'on');
      var n = steps.length, shown = 0;
      steps.forEach(function (li) { li.hidden = true; });

      var intro = document.createElement('p');
      intro.className = 'wx-intro';
      intro.textContent = 'ลองคิดเองก่อน แล้วค่อยเปิดทีละขั้น';
      list.parentNode.insertBefore(intro, list);

      var ctrl = document.createElement('div');
      ctrl.className = 'wx-ctrl';
      ctrl.innerHTML = '<button type="button" class="btn btn-ghost btn-sm wx-next">ดูขั้นต่อไป</button>' +
        '<span class="mono wx-count" aria-live="polite">ขั้น 0/' + n + '</span>';
      list.parentNode.insertBefore(ctrl, list.nextSibling);

      var btn = ctrl.querySelector('.wx-next'), count = ctrl.querySelector('.wx-count');
      btn.onclick = function () {
        if (shown >= n) return;
        var li = steps[shown++];
        li.hidden = false;
        li.classList.add('wx-in');
        refit(li);
        count.textContent = 'ขั้น ' + shown + '/' + n;
        if (shown === n) {
          // the button goes away; keep keyboard focus nearby instead of dropping it to <body>
          li.tabIndex = -1;
          btn.remove();
          li.focus({ preventScroll: true });
        }
      };
    });
  }

  window.__px = {
    current: function () { return cur ? cur.inst : null; },
    session: function () { return cur && cur.session ? cur.session.list.map(function (it) { return it.id; }) : null; },
    state: function () { return cur ? cur.st : null; }
  };

  return { render: render, progressText: progressText, solved: solved, standing: standing, ownMove: ownMove, enhanceWorked: enhanceWorked };
})();
