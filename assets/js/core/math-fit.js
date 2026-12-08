/* ════════════════ inline formulas on narrow screens ════════════════
   MathJax draws an inline formula as one unbreakable picture, so "A = √(…) = √(…) = 184" ran off a phone and the step that
   mattered was the part nobody saw. fitMath(el) finds the inline formulas wider than the text they sit in and sets each one
   again as a few shorter ones that can wrap: first at the second = and at ⇒, where a piece is still too wide at every
   relation and + − × too, then between factors in brackets. One big fraction has nowhere to break: it is drawn a little
   smaller, down to 65 %. A formula that fits is never touched, so it never breaks across lines.
   splitTex() is pure and tested in node. */
(function (root) {
  'use strict';
  var REL = /^(=|<|>|\\(approx|Rightarrow|rightarrow|Leftrightarrow|implies|iff|to|le|leq|ge|geq|ne|neq|equiv|propto|sim|simeq))$/;
  var ARROW = /^\\(Rightarrow|rightarrow|Leftrightarrow|implies|iff|to)$/;
  var BIN = /^(\+|-|\\(pm|mp|times|cdot|div))$/;
  var SPACE = /^(\s|\\[,;:! ]|\\(quad|qquad))$/;

  /* TeX → pieces that can stand on separate lines.
     level 1: a left side keeps its first = ("v = …" | "= …" | "⇒ t = …"); two formulas part at their comma or \quad.
     level 2: before every relation and binary operator, but never inside a number like 6.4 × 10⁶.
     level 3: also between (…)(…).
     Nothing inside braces, brackets or \left…\right is split. */
  function splitTex(tex, level) {
    var lead = tex.slice(0, 2) === '{}';                         // a piece of an earlier pass
    if (lead) tex = tex.slice(2);
    var toks = tex.match(/\\[a-zA-Z]+|\\[\s\S]|[\s\S]/g) || [], out = [], cur = [], depth = 0, prev = '';
    function solid() { return cur.some(function (t) { return !SPACE.test(t); }); }
    function equated() { return cur.some(function (t) { return REL.test(t) && !ARROW.test(t); }); }
    function tenth(k) { while (SPACE.test(toks[k] || '')) k++; return toks[k] === '1' && toks[k + 1] === '0' && toks[k + 2] === '^'; }
    function cut() {
      while (cur.length && SPACE.test(cur[cur.length - 1])) cur.pop();
      if (solid()) out.push(cur.join(''));
      cur = [];
    }
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (depth === 0) {
        var sign = !prev || REL.test(prev) || BIN.test(prev) || prev === '^' || prev === '_' || prev === ',';   // −5, not a − 5
        var rel = REL.test(t) && !REL.test(prev) && (level > 1 || ARROW.test(t) || equated());                  // in "⇒ =" the first already began the piece
        var bin = level > 1 && BIN.test(t) && !sign && !(t === '\\times' && tenth(i + 1));
        if (rel || bin || (level > 2 && t === '(' && prev === ')')) cut();
        else if (/^\\q?quad$/.test(t)) { cut(); continue; }
      }
      if (cur.length || !SPACE.test(t)) cur.push(t);
      if (t === '{' || t === '(' || t === '[' || t === '\\left' || t === '\\begin') depth++;
      else if (t === '}' || t === ')' || t === ']' || t === '\\right' || t === '\\end') depth = Math.max(0, depth - 1);
      else if (t === ',' && depth === 0 && SPACE.test(toks[i + 1] || '')) cut();
      if (!SPACE.test(t)) prev = t;
    }
    cut();
    return out.map(function (p, k) {                             // {} keeps the operator's own spacing at the start of a line
      var f = (p.match(/^\\[a-zA-Z]+|^[\s\S]/) || [''])[0];
      return (k || lead) && (REL.test(f) || BIN.test(f)) ? '{}' + p : p;
    });
  }

  function room(el) {                                            // width of the block of text a formula sits in
    for (var b = el.parentElement; b; b = b.parentElement) {
      var s = getComputedStyle(b);
      if (s.display !== 'inline' && s.display !== 'contents') return b.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    }
    return Infinity;
  }
  function tooWide(el) { var w = el.getBoundingClientRect().width; return w > 120 && w > room(el) + 1; }

  /* run inside mathJob(), after the element has been typeset; hidden formulas have no width, so call it again when they show */
  function fitMath(el) {
    var MJ = root.MathJax, doc = MJ && MJ.startup && MJ.startup.document;
    if (!doc || !el || !el.isConnected) return Promise.resolve();
    function wide() {
      return Array.from(doc.getMathItemsWithin([el])).filter(function (it) {
        return !it.display && it.typesetRoot && it.typesetRoot.isConnected && tooWide(it.typesetRoot);
      });
    }
    function pass(level) {
      var spans = [];
      wide().forEach(function (it) {
        var parts = splitTex(it.math, level), box = it.typesetRoot, s = document.createElement('span');
        if (parts.length < 2) return;
        s.className = 'mx';
        parts.forEach(function (p, k) {                            // one formula going on: only a place to break; a new formula after a comma: a space
          if (k) s.appendChild(/^(\{\}|\()/.test(p) ? document.createElement('wbr') : document.createTextNode(' '));
          s.appendChild(document.createTextNode('\\(' + p + '\\)'));
        });
        if (root.holdTex) root.holdTex(s);                         // the pieces wait as bars, not as TeX (helpers.js)
        doc.clearMathItemsWithin([box]);
        box.replaceWith(s);
        spans.push(s);
      });
      return spans.length ? MJ.typesetPromise(spans).then(function () { if (root.releaseTex) spans.forEach(root.releaseTex); }) : Promise.resolve();
    }
    function shrink() {
      wide().forEach(function (it) {
        var box = it.typesetRoot;
        box.style.fontSize = Math.max(65, Math.floor(98 * room(box) / box.getBoundingClientRect().width)) + '%';
        box.setAttribute('data-fit', '');
      });
    }
    el.querySelectorAll('mjx-container[data-fit]').forEach(function (b) { b.style.fontSize = ''; b.removeAttribute('data-fit'); });   // a wider screen now?
    return pass(1).then(function () { return pass(2); }).then(function () { return pass(3); }).then(shrink);
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { splitTex: splitTex };
  else { root.splitTex = splitTex; root.fitMath = fitMath; }
})(typeof self !== 'undefined' ? self : this);
