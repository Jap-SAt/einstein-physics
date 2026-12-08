/* ════════════════ รูปในโจทย์แบบฝึกหัด ════════════════
   An exam gives the picture and asks the student to read it; the practice does the same. Items carry
   fig: (vars) → html, drawn from the same numbers as the question, in the lecture's figure style (.fig in style.css),
   so a new set of numbers redraws the picture. The question text still says everything in words (it is what a
   screen reader reads), so the drawing is aria-hidden.

   PracticeFig.make() starts a drawing; seg(ax, ay, bx, by, parts) lays a straight wire (horizontal or vertical) from a
   to b with parts placed along it (at = fraction of the length) and draws the wire only between them.
   Part kinds: R resistor · r internal resistance (smaller) · cell (long plate = +) · cap · sw open switch ·
   V voltmeter · lamp. Labels: lab (R_1 → R₁) and val ("6 Ω"); side −1 = above/left, 1 = below/right;
   stack puts val under lab.
   Mechanics: ground, block, vec (a force or velocity, named past its head), dim (a measured length),
   angle (an arc between two directions, in degrees anticlockwise from →, as on paper), path, circle.
   Electrostatics: charge (a ball coloured by its sign, as in the lecture; no sign = neutral or unknown) and plate.
   Colours follow the lecture: what the question gives is drawn in ink (class comp), what it asks for in the
   chapter's accent (acc) and named with "?"; guides are thin and grey. */
var PracticeFig = (function () {
  'use strict';

  var LEN = { R: 36, r: 24, cell: 8, cap: 8, sw: 28, V: 24, lamp: 24 };      // length taken along the wire
  var THICK = { R: 7, r: 5, cell: 12, cap: 11, sw: 11, V: 12, lamp: 12 };    // half its size across the wire

  function n1(x) { return String(Math.round(x * 10) / 10); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  /* R_1 → R<sub>1</sub>, ε_{12} → ε<sub>12</sub> */
  function rich(s) {
    return esc(s).replace(/_\{([^}]*)\}|_(\S)/g, function (_, a, b) {
      return '<tspan baseline-shift="sub" font-size="9">' + (a || b) + '</tspan>';
    });
  }

  function Fig() { this.out = []; }
  var P = Fig.prototype;

  P.add = function (s) { this.out.push(s); return this; };
  P.line = function (pts, cls, w) {
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + n1(p[0]) + ' ' + n1(p[1]); }).join('');
    return this.add('<path d="' + d + '" fill="none" stroke-width="' + (w || 1.6) + '"' + (cls ? ' class="' + cls + '"' : '') + '/>');
  };
  P.wire = function () { return this.line([].slice.call(arguments)); };
  P.text = function (x, y, s, anchor, cls) {
    return this.add('<text x="' + n1(x) + '" y="' + n1(y) + '" text-anchor="' + (anchor || 'middle') + '"' +
      (cls ? ' class="' + cls + '"' : '') + '>' + rich(s) + '</text>');
  };
  /* a junction, with its name (A, B) set off by (dx, dy) */
  P.dot = function (x, y, name, dx, dy) {
    this.add('<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="2.6" stroke="none"/>');
    if (name) this.text(x + (dx || 0), y + (dy || 0), name, dx > 0 ? 'start' : dx < 0 ? 'end' : 'middle', 'lab');
    return this;
  };
  /* an arrow from (x1, y1) to (x2, y2), head at the end, as the lecture draws them */
  P.arrow = function (x1, y1, x2, y2, cls, w) {
    var dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, h = 6.4, b = 2.9;
    var bx = x2 - ux * h, by = y2 - uy * h;
    return this.add('<g' + (cls ? ' class="' + cls + '"' : '') + '><path d="M' + n1(x1) + ' ' + n1(y1) + 'L' + n1(bx) + ' ' + n1(by) +
      '" fill="none" stroke-width="' + (w || 1.8) + '"/><path d="M' + n1(x2) + ' ' + n1(y2) + 'L' + n1(bx - uy * b) + ' ' + n1(by + ux * b) +
      'L' + n1(bx + uy * b) + ' ' + n1(by - ux * b) + 'Z" stroke="none"/></g>');
  };
  /* a current on a wire: an arrow 20 long centred at (x, y) pointing r, l, u or d, its name beside it */
  P.current = function (x, y, dir, label, side) {
    var v = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1] }[dir], hz = !v[1];
    this.arrow(x - v[0] * 10, y - v[1] * 10, x + v[0] * 10, y + v[1] * 10, 'acc');
    if (label) {
      if (hz) this.text(x, side > 0 ? y + 17 : y - 8, label, 'middle', 'accl');
      else this.text(side > 0 ? x + 9 : x - 9, y + 4, label, side > 0 ? 'start' : 'end', 'accl');
    }
    return this;
  };
  P.path = function (d, cls, w) {
    return this.add('<path d="' + d + '" fill="none" stroke-width="' + (w || 1.6) + '"' + (cls ? ' class="' + cls + '"' : '') + '/>');
  };
  /* a circle: outlined, or filled when its class fills it (box, pt, band) */
  P.circle = function (x, y, r, cls, w) {
    var solid = /\b(box|pt|band)\b/.test(cls || '');
    return this.add('<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="' + n1(r) + '"' + (solid ? '' : ' fill="none" stroke-width="' + (w || 1.6) + '"') +
      (cls ? ' class="' + cls + '"' : '') + '/>');
  };
  /* the ground from x1 to x2 at height y: a line with short hatch strokes under it */
  P.ground = function (x1, x2, y) {
    this.line([[x1, y], [x2, y]], '', 1.6);
    var d = '';
    for (var x = x1 + 8; x <= x2; x += 10) d += 'M' + n1(x) + ' ' + n1(y + 1) + 'l-6 7';
    return this.add('<path d="' + d + '" fill="none" stroke-width="1" class="guide"/>');
  };
  /* a block (box, crate) with its label in the middle */
  P.block = function (x, y, w, h, label) {
    this.add('<rect x="' + n1(x) + '" y="' + n1(y) + '" width="' + n1(w) + '" height="' + n1(h) + '" rx="3" class="box"/>');
    if (label) this.text(x + w / 2, y + h / 2 + 5, label);
    return this;
  };
  /* a force or velocity from (x, y) by (dx, dy), named just past its head (cls comp: given, acc: asked) */
  P.vec = function (x, y, dx, dy, label, cls, w) {
    this.arrow(x, y, x + dx, y + dy, cls, w || 2);
    if (label) {
      var L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      this.text(x + dx + ux * 9, y + dy + uy * 13 + 4.5, label, ux > 0.3 ? 'start' : ux < -0.3 ? 'end' : 'middle', cls === 'acc' ? 'accl' : '');
    }
    return this;
  };
  /* a measured length between two points: a thin line with a head at each end; its label at (lx, ly) */
  P.dim = function (x1, y1, x2, y2, label, lx, ly, anchor, asked) {
    var mx = (x1 + x2) / 2, my = (y1 + y2) / 2, cls = asked ? 'acc' : 'guide2';
    this.arrow(mx, my, x1, y1, cls, 1.1).arrow(mx, my, x2, y2, cls, 1.1);
    if (label) this.text(lx, ly, label, anchor || 'middle', asked ? 'accl' : '');
    return this;
  };
  /* the angle at (x, y) between directions a0 and a1 (degrees anticlockwise from →), arc radius r; label at (lx, ly) */
  P.angle = function (x, y, r, a0, a1, label, lx, ly, anchor, cls) {
    var p = function (a) { return [x + r * Math.cos(a * Math.PI / 180), y - r * Math.sin(a * Math.PI / 180)]; }, s = p(a0), e = p(a1);
    this.add('<path d="M' + n1(s[0]) + ' ' + n1(s[1]) + 'A' + r + ' ' + r + ' 0 0 ' + (a1 > a0 ? 0 : 1) + ' ' + n1(e[0]) + ' ' + n1(e[1]) +
      '" fill="none" stroke-width="' + (cls ? 1.6 : 1.2) + '"' + (cls ? ' class="' + cls + '"' : '') + '/>');
    if (label) this.text(lx, ly, label, anchor || 'start', cls === 'acc' ? 'accl' : '');
    return this;
  };
  /* a charge or charged ball: red with + , blue with −, an outline when neutral or not yet known (sign '') */
  P.charge = function (x, y, r, sign) {
    this.add('<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="' + n1(r) + '" class="' + (sign === '+' ? 'qpos' : sign === '−' ? 'qneg' : 'pt') + '"/>');
    if (sign) this.add('<text x="' + n1(x) + '" y="' + n1(y + (r < 10 ? 4 : 5)) + '" text-anchor="middle" class="qsign"' +
      (r < 10 ? ' style="font-size:12px"' : '') + '>' + sign + '</text>');
    return this;
  };
  /* a metal plate seen edge-on: red when +, blue when −, plain when neutral */
  P.plate = function (x, y, w, h, sign) {
    return this.add('<rect x="' + n1(x) + '" y="' + n1(y) + '" width="' + n1(w) + '" height="' + n1(h) + '" class="' +
      (sign === '+' ? 'plpos' : sign === '−' ? 'plneg' : 'box') + '"/>');
  };
  /* a ray of light or a wave's direction from a to b, its head halfway along */
  P.ray = function (ax, ay, bx, by, cls, w) {
    this.line([[ax, ay], [bx, by]], cls, w || 2);
    return this.arrow(ax, ay, (ax + bx) / 2, (ay + by) / 2, cls, w || 2);
  };

  /* the dashed outline of one source: what is inside it is the battery, its edges are the terminals */
  P.box = function (x, y, w, h) {
    return this.add('<rect x="' + n1(x) + '" y="' + n1(y) + '" width="' + n1(w) + '" height="' + n1(h) + '" rx="4" class="guide dash" fill="none"/>');
  };

  function label(f, x, y, hz, p) {
    if (!p.lab && !p.val) return;
    var t = THICK[p.k] + (p.gap == null ? 6 : p.gap), side = p.side || 1, lines = p.stack && p.lab && p.val ? [p.lab, p.val]
      : [p.lab && p.val ? p.lab + ' = ' + p.val : (p.lab || p.val)];
    if (hz) {
      var y0 = side > 0 ? y + t + 10 : y - t - 4 - 17 * (lines.length - 1);
      lines.forEach(function (s, i) { f.text(x, y0 + 17 * i, s, 'middle', i ? '' : p.cls); });
    } else {
      var a = side > 0 ? 'start' : 'end', xx = side > 0 ? x + t : x - t, yy = y + 4 - 8.5 * (lines.length - 1);
      lines.forEach(function (s, i) { f.text(xx, yy + 17 * i, s, a, i ? '' : p.cls); });
    }
  }

  /* one part centred at (x, y) on a horizontal (hz) or vertical wire */
  function part(f, x, y, hz, p) {
    var k = p.k, h = LEN[k] / 2, w = THICK[k];
    if (k === 'R' || k === 'r') {
      f.add(hz ? '<rect x="' + n1(x - h) + '" y="' + n1(y - w) + '" width="' + 2 * h + '" height="' + 2 * w + '" rx="2" class="box"/>'
        : '<rect x="' + n1(x - w) + '" y="' + n1(y - h) + '" width="' + 2 * w + '" height="' + 2 * h + '" rx="2" class="box"/>');
      if (p.vary) f.arrow(x - 16, y + 14, x + 16, y - 14, '', 1.3);          // a resistance you can change
    } else if (k === 'cell' || k === 'cap') {
      /* plates across the wire, 8 apart; a cell's long thin plate is +, its short thick plate − */
      var plus = p.plus || (hz ? 'l' : 'u'), first = plus === 'l' || plus === 'u';
      var plate = function (o, long) {
        var len = k === 'cap' || long ? 11 : 6, sw = k === 'cap' || long ? 2.2 : 4;
        f.line(hz ? [[x + o, y - len], [x + o, y + len]] : [[x - len, y + o], [x + len, y + o]], '', sw);
      };
      plate(-4, k === 'cap' || first); plate(4, k === 'cap' || !first);
      if (k === 'cell') {                                                     // the + sign, on the side away from the label
        var o = first ? -4 : 4, s = -(p.side || 1);
        if (hz) f.text(x + o + (first ? -5 : 5), s > 0 ? y + 24 : y - 15, '+', 'middle');
        else f.text(s > 0 ? x + 20 : x - 20, y + o + (first ? -3 : 9), '+', 'middle');
      }
    } else if (k === 'sw') {
      f.add('<circle cx="' + n1(hz ? x - h : x) + '" cy="' + n1(hz ? y : y - h) + '" r="2.4" class="pt"/>');
      f.add('<circle cx="' + n1(hz ? x + h : x) + '" cy="' + n1(hz ? y : y + h) + '" r="2.4" class="pt"/>');
      f.line(hz ? [[x - h + 2, y - 1], [x + h - 2, y - 11]] : [[x + 1, y - h + 2], [x + 11, y + h - 2]], '', 1.6);
    } else if (k === 'V' || k === 'lamp') {
      f.add('<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="' + h + '" class="pt"/>');
      if (k === 'V') f.text(x, y + 4.5, 'V', 'middle', 'lab');
      else { var c = h * 0.7; f.line([[x - c, y - c], [x + c, y + c]], '', 1.3).line([[x - c, y + c], [x + c, y - c]], '', 1.3); }
    }
    label(f, x, y, hz, p);
  }

  /* a straight wire with parts on it; returns the centres of the parts, in order */
  P.seg = function (ax, ay, bx, by, parts) {
    var hz = ay === by, L = hz ? bx - ax : by - ay, sg = L < 0 ? -1 : 1, len = Math.abs(L), self = this, at = 0, centres = [];
    var pt = function (d) { return hz ? [ax + sg * d, ay] : [ax, ay + sg * d]; };
    (parts || []).forEach(function (p) {
      var c = p.at * len, h = LEN[p.k] / 2;
      if (c - h > at) self.line([pt(at), pt(c - h)]);
      var q = pt(c); part(self, q[0], q[1], hz, p); centres.push(q);
      at = c + h;
    });
    if (len > at) this.line([pt(at), pt(len)]);
    return centres;
  };

  /* the finished picture: viewBox x, y, width, height */
  P.svg = function (x, y, w, h) {
    return '<figure class="fig px-fig"><svg viewBox="' + [x, y, w, h].join(' ') + '" aria-hidden="true" focusable="false">' +
      this.out.join('') + '</svg></figure>';
  };

  return { make: function () { return new Fig(); }, rich: rich };
})();
