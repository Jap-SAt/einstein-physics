/* ════════════════ helpers ════════════════ */
const $ = (s, el = document) => el.querySelector(s);
const isDark = () => document.documentElement.classList.contains('dark');
const inkHex = () => (isDark() ? 0xe9e6df : 0x17191e);
const gridHex = () => (isDark() ? [0x33353b, 0x23252a] : [0xdcd8cf, 0xebe8e1]);
const store = {
  get(k, d) { try { const v = localStorage.getItem('einstein_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('einstein_' + k, JSON.stringify(v)); } catch (e) {} }
};
// MathJax does one job at a time: every caller queues here. After typesetting, formulas too wide for their text are broken up
let mathJobs = Promise.resolve();
function mathJob(job) { mathJobs = mathJobs.then(job).catch(() => {}); return mathJobs; }
function typeset(el) {   // settles once the formulas in `el` are drawn and fitted (MathJax may still be loading)
  holdTex(el);
  if (window.noMathJax) { releaseTex(el); return Promise.resolve(); }
  if (window.MathJax && MathJax.typesetPromise) return mathJob(() => MathJax.typesetPromise([el]).catch(() => {}).then(() => { releaseTex(el); return fitMath(el); }));
  return new Promise(go => setTimeout(go, 150)).then(() => (el.isConnected ? typeset(el) : undefined));
}
/* a formula is never shown as its TeX: until MathJax has drawn it (≈680 kB gzipped, seconds on a slow phone, and a lecture's
   formulas take a while even once it is here), each \(…\) and \[…\] waits in a span the rough size of the formula to come,
   drawn as a quiet bar (style.css .tx). MathJax draws inside the span; releaseTex then takes the span away again. If MathJax
   cannot load at all (index.html sets noMathJax), the TeX is let out: better code than nothing */
const TEX_IN = /\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g, TEX_SKIP = 'script,noscript,style,textarea,pre,code,svg,mjx-container,.tx';
function texSize(tex, display) {   // in em: one per glyph the TeX will draw (a fraction is as wide as its longer half)
  let s = tex;
  for (let k = 0; k < 4 && /\\[dt]?frac\s*\{/.test(s); k++) s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\{([^{}]*)\}/g, (_, a, b) => (a.length > b.length ? a : b));
  s = s.replace(/\\(?:text|mathrm|mathbf|operatorname)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\(?:left|right|[bB]igg?|displaystyle|textstyle|vec|hat|bar|overline|limits)(?![a-zA-Z])/g, '')
    .replace(/\\q?quad(?![a-zA-Z])/g, '  ').replace(/\\[,;:! ]/g, ' ').replace(/\\[a-zA-Z]+/g, 'x')   // \alpha, \times: one glyph
    .replace(/[=+<>−×≈→]/g, ' = ').replace(/[{}^_&\\]/g, '').replace(/\s+/g, ' ');                      // relations come with space
  const glyphs = s.trim().length;
  return {   // checked against the drawn chapter 1: inline widths within -30%/+45% (median 4%); one line of display ≈ 1.9 em
    w: Math.min(display ? 24 : 14, Math.max(0.8, glyphs * 0.52)),
    h: display ? Math.max(1.9, ((tex.match(/\\\\/g) || []).length + 1) * 1.6, /\\[dt]?frac|\\sum|\\int/.test(tex) ? 2.6 : 0) : 0
  };
}
function holdTex(el) {
  if (!el || window.noMathJax) return;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), found = [];
  for (let n; (n = walk.nextNode());) if (n.data.includes('\\') && !n.parentElement.closest(TEX_SKIP)) found.push(n);
  found.forEach(n => {
    const f = document.createDocumentFragment(); let at = 0;
    n.data.replace(TEX_IN, (m, inl, disp, pos) => {
      if (pos > at) f.append(n.data.slice(at, pos));
      const d = disp !== undefined, z = texSize(d ? disp : inl, d), s = document.createElement('span');
      s.className = d ? 'tx tx-d' : 'tx'; s.setAttribute('aria-hidden', 'true');
      s.style.setProperty('--w', z.w.toFixed(1) + 'em'); if (d) s.style.setProperty('--h', z.h.toFixed(1) + 'em');
      s.textContent = m; f.append(s); at = pos + m.length; return m;
    });
    if (!at) return;
    if (at < n.data.length) f.append(n.data.slice(at));
    n.replaceWith(f);
  });
}
function releaseTex(el) { if (el) el.querySelectorAll('.tx').forEach(s => s.replaceWith(...s.childNodes)); }
/* three.js and its eight helpers (≈170 kB gzipped) come only to the pages that draw in 3D: the home atom, the simulations
   and the cosmos film. All are fetched at once; the helpers run, in this order, only once three.js has. A failed load can be
   tried again (`retry`) */
const THREE_DIR = 'assets/vendor/three/', THREE_HELPERS = ['OrbitControls.js', 'shaders/CopyShader.js', 'shaders/LuminosityHighPassShader.js',
  'postprocessing/EffectComposer.js', 'postprocessing/RenderPass.js', 'postprocessing/ShaderPass.js', 'postprocessing/UnrealBloomPass.js'];
let threeLoad = null, threeFailed = false;
const ready3D = () => !!(window.THREE && THREE.OrbitControls && THREE.UnrealBloomPass);
function need3D(retry) {
  if (ready3D()) return Promise.resolve();
  if (threeLoad && !(retry && threeFailed)) return threeLoad;
  threeFailed = false;
  const run = f => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = THREE_DIR + f; s.async = false;
    s.onload = ok; s.onerror = () => no(new Error('3D code did not load: ' + f));
    document.head.appendChild(s);
  });
  THREE_HELPERS.forEach(f => {
    if (document.querySelector(`link[href="${THREE_DIR + f}"]`)) return;
    const l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = THREE_DIR + f; document.head.appendChild(l);
  });
  threeLoad = run('three.min.js').then(() => Promise.all(THREE_HELPERS.map(run))).catch(e => { threeFailed = true; throw e; });
  return threeLoad;
}
// text that was hidden (a step, an answer, a fold) has no width until it shows; a turned phone has another one
function refit(el) { if (el) mathJob(() => fitMath(el)); }
let fitW = 0, fitT = 0;
window.addEventListener('resize', () => {
  if (window.innerWidth === fitW) return;        // a phone's address bar changes only the height
  fitW = window.innerWidth; clearTimeout(fitT); fitT = setTimeout(() => refit(document.getElementById('view')), 250);
});
const SUP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
function sci(x, d = 2) {
  if (!isFinite(x)) return '—';
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e < 4) return x.toFixed(Math.max(0, d - e));
  const m = x / Math.pow(10, e);
  return m.toFixed(d) + ' × 10' + String(e).split('').map(c => SUP[c]).join('');
}
function si(x, unit, d = 3) {
  const P = [[1e24,'Y'],[1e21,'Z'],[1e18,'E'],[1e15,'P'],[1e12,'T'],[1e9,'G'],[1e6,'M'],[1e3,'k'],[1,''],[1e-3,'m'],[1e-6,'µ'],[1e-9,'n'],[1e-12,'p'],[1e-15,'f']];
  for (const [v, p] of P) if (Math.abs(x) >= v * 0.9995) return (x / v).toPrecision(d) + ' ' + p + unit;
  return sci(x) + ' ' + unit;
}
/* fixed-width signed number with a real minus sign; rounds first so −0.0001 shows as " 0.000", not "−0.000" */
function fx(x, d) { const v = Number(x.toFixed(d)); return (v < 0 ? '−' : ' ') + Math.abs(v).toFixed(d); }
function wl2rgb(nm) {
  if (nm < 380 || nm > 750) return null;
  let r = 0, g = 0, b = 0;
  if (nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else { r = 1; }
  let f = 1;
  if (nm < 420) f = 0.35 + 0.65 * (nm - 380) / 40; else if (nm > 700) f = 0.35 + 0.65 * (750 - nm) / 50;
  return [r * f, g * f, b * f];
}
const rgbCss = a => `rgb(${Math.round(a[0]*255)},${Math.round(a[1]*255)},${Math.round(a[2]*255)})`;

/* theme: 'light' | 'dark' — stored per browser, applied on <html> */
const Theme = {
  get() { return isDark() ? 'dark' : 'light'; },
  set(t) { store.set('theme', t); this.show(t); },
  // show a theme without choosing it for the learner (the cosmos journey plays in the dark and hands the old one back)
  show(t) {
    document.documentElement.classList.toggle('dark', t === 'dark');
    window.dispatchEvent(new CustomEvent('themechange', { detail: t }));
  },
  toggle() { this.set(isDark() ? 'light' : 'dark'); }
};
