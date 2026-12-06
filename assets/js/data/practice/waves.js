/* ════════════════ แบบฝึกหัดขั้นบันได · คลื่นและทัศนศาสตร์ (waves) ════════════════
   ระดับ 1 แนวคิด 7 ข้อ · ระดับ 2 คำนวณ (สุ่มตัวเลข) 7 ข้อ · ระดับ 3 ประยุกต์ 6 ข้อ
   topic/topics = id ของหัวข้อ <h2> ใน <template id="lec-waves">
   ห้ามเปลี่ยน id หลังเผยแพร่ (ใช้เป็นคีย์ความคืบหน้า)
   ข้อตกลงเลนส์/กระจกตามบทเรียน: ระยะภาพจริงเป็นบวก ระยะภาพเสมือนเป็นลบ, เลนส์นูน f > 0
   ความยาวคลื่นแสงแสดงเป็น nm หรือเขียน ×10⁻⁹ เอง (ห้ามส่งค่า < 1e-3 เข้า f() ภายใน \(…\)) */
(function () {
  'use strict';
  var PC = PracticeCore, f = PC.fmt, pick = PC.pick;
  var DEG = Math.PI / 180;

  /* ตัวเลขที่สุ่มในโจทย์ใช้ฟอนต์ .mono */
  function n(x) { return '<span class="mono">' + x + '</span>'; }
  /* วิธีทำเป็นขั้น ๆ; บรรทัดสุดท้ายเป็นคำตอบ (อยู่นอก MathJax เพื่อให้ f() ใช้ได้ทุกขนาด) */
  function steps(lines, ans, unit) {
    return '<ol>' + lines.map(function (l) { return '<li>' + l + '</li>'; }).join('') +
      '<li>ตอบ ≈ <b>' + f(ans) + '</b> ' + unit + '</li></ol>';
  }
  function sin(d) { return Math.sin(d * DEG); }
  function asin(x) { return Math.asin(x) / DEG; }

  /* ── รูปประกอบโจทย์ (PracticeFig): วาดจากตัวเลขชุดเดียวกับคำถาม สิ่งที่ให้มาเป็นสีหมึก สิ่งที่ถามเป็นสีเน้นพร้อม "?" ── */
  var PF = PracticeFig;
  function rad(d) { return d * DEG; }
  function wave(x0, x1, y0, A, lam, xc) {                       // y = y0 − A cos(2π(x − xc)/λ): crests at xc + kλ
    var pts = [];
    for (var x = x0; x <= x1 + 0.01; x += 3) pts.push([x, y0 - A * Math.cos(2 * Math.PI * (x - xc) / lam)]);
    return pts;
  }
  function loops(f, x0, x1, y0, A, k) {                          // a standing wave of k loops between fixed ends
    var up = [], dn = [];
    for (var i = 0; i <= 120; i++) {
      var x = x0 + (x1 - x0) * i / 120, s = A * Math.sin(Math.PI * k * i / 120);
      up.push([x, y0 - s]); dn.push([x, y0 + s]);
    }
    f.line([[x0, y0], [x1, y0]], 'guide', 1).line(up, '', 1.8).line(dn, 'guide dash', 1.4);
  }
  function lensAt(f, x, y0, h) {
    f.add('<path d="M' + x + ' ' + (y0 - h) + 'Q' + (x + 15) + ' ' + y0 + ' ' + x + ' ' + (y0 + h) + 'Q' + (x - 15) + ' ' + y0 + ' ' + x + ' ' + (y0 - h) + 'Z" class="box"/>');
  }
  function slitWall(f, x, y0, top, bottom, half) {                // a wall with two slits at y0 ± half
    f.line([[x, top], [x, y0 - half - 3]], '', 3).line([[x, y0 - half + 3], [x, y0 + half - 3]], '', 3).line([[x, y0 + half + 3], [x, bottom]], '', 3);
  }

  /* 2-01: ลูกบอลลอยขึ้นลงบนคลื่น ระยะระหว่างยอดคลื่นที่ติดกันคือความยาวคลื่น */
  function figBob(v) {
    var f = PF.make(), y0 = 118, A = 13, lam = 110, xc = 84, pts = wave(16, 330, y0, A, lam, xc);
    f.add('<path d="M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L') + 'L330 178L16 178Z" class="band"/>');
    f.line(pts, '', 1.8);
    f.line([[xc, y0 - A - 5], [xc, 70]], 'guide', 1).line([[xc + lam, y0 - A - 5], [xc + lam, 70]], 'guide', 1);
    f.dim(xc, 76, xc + lam, 76, v.lam + ' cm', xc + lam / 2, 68);
    var bx = 262, by = y0 - A * Math.cos(2 * Math.PI * (bx - xc) / lam) - 8;
    f.circle(bx, by, 8, 'pt');
    f.arrow(bx + 20, by, bx + 20, by - 18, '', 1.3).arrow(bx + 20, by, bx + 20, by + 18, '', 1.3);
    f.text(bx, by + 35, 'ขึ้นลง ' + v.N + ' รอบใน ' + v.t + ' s');   // under the ball, away from the crest guide
    f.vec(26, 168, 44, 0, '', 'acc'); f.text(80, 173, 'อัตราเร็วคลื่น = ?', 'start', 'accl');
    return f.svg(0, 36, 345, 146);
  }
  /* 2-03: เชือกตรึงปลายทั้งสอง เกิดคลื่นนิ่ง k ลูป */
  function figLoops(v) {
    var f = PF.make(), x0 = 44, x1 = 300, y0 = 84;
    loops(f, x0, x1, y0, 24, v.k);
    f.add('<rect x="' + (x0 - 12) + '" y="' + (y0 - 18) + '" width="12" height="36" rx="2" class="box"/><rect x="' + x1 + '" y="' + (y0 - 18) + '" width="12" height="36" rx="2" class="box"/>');
    f.dim(x0, y0 + 46, x1, y0 + 46, v.L + ' cm', (x0 + x1) / 2, y0 + 66);
    f.text((x0 + x1) / 2, 40, 'คลื่นในเชือก ' + v.v + ' m/s');
    return f.svg(0, 24, 345, 138);
  }
  /* 2-04: แสงจากอากาศตกกระทบผิวตัวกลาง มุมที่ให้วัดจาก "ผิว" ส่วนมุมหักเหวัดจากเส้นแนวฉาก (วาดตามมุมจริง)
     วิธีทำแสดงมุมตกกระทบ θ₁ ที่วัดจากเส้นแนวฉากคู่กับมุม 25° ที่วัดจากผิว */
  function figRefract(v, sol) {
    var f = PF.make(), M = MEDIA[v.md], ox = 172, oy = 100, th2 = asin(sin(90 - v.al) / M.n), L = 100;
    f.add('<rect x="14" y="' + oy + '" width="322" height="84" class="band"/>');
    f.line([[14, oy], [336, oy]], '', 1.6).line([[ox, oy - 88], [ox, oy + 84]], 'guide dash');
    var sx = ox - L * Math.cos(rad(v.al)), sy = oy - L * Math.sin(rad(v.al)), ex = ox + L * sin(th2), ey = oy + L * Math.cos(rad(th2));
    f.ray(sx, sy, ox, oy, 'comp').ray(ox, oy, ex, ey, 'comp');
    f.angle(ox, oy, 44, 180 - v.al, 180, v.al + '°', ox - 50, oy - 6, 'end');
    if (sol) f.angle(ox, oy, 28, 90, 180 - v.al, 'θ_1', ox - 18, oy - 36, 'end', 'acc');
    f.angle(ox, oy, 34, 270, 270 + th2, sol ? 'θ_2' : 'θ = ?', ox + 34 * sin(th2) + 13, oy + 34 * Math.cos(rad(th2)) + 10, 'start', 'acc');   // past the arc's end, clear of the ray
    f.text(330, oy - 12, 'อากาศ (n = 1.00)', 'end');
    f.text(20, oy + 72, M.name + ' (n = ' + M.n.toFixed(2) + ')', 'start');          // lower left: the refracted ray is on the right
    return f.svg(0, 6, 345, 182);
  }
  /* 2-05: แสงจากตัวกลางที่ n มากไปยังรอยต่อที่มุมวิกฤต แสงหักเหออกไปเลียดผิว (วาดตามมุมจริง) */
  function figCritical(v) {
    var f = PF.make(), A = PAIRS[v.p][0], B = PAIRS[v.p][1], tc = asin(B.n / A.n), ox = 150, oy = 78, L = 100;
    f.add('<rect x="14" y="' + oy + '" width="322" height="100" class="band"/>');
    f.line([[14, oy], [336, oy]], '', 1.6).line([[ox, oy - 62], [ox, oy + 100]], 'guide dash');
    f.ray(ox - L * Math.sin(rad(tc)), oy + L * Math.cos(rad(tc)), ox, oy, 'comp');
    f.ray(ox, oy - 3, ox + 150, oy - 3, 'comp');
    f.text(ox + 76, oy - 14, 'แสงหักเหเลียดผิว');
    f.angle(ox, oy, 36, 270 - tc, 270, 'θ_c = ?', ox + 8, oy + 58, 'start', 'acc');
    f.text(20, oy - 14, B.name + ' (n = ' + B.n.toFixed(2) + ')', 'start');
    f.text(330, oy + 88, A.name + ' (n = ' + A.n.toFixed(2) + ')', 'end');
    return f.svg(0, 12, 345, 172);
  }
  /* 2-06: สลิตคู่ แถบสว่างลำดับที่ k อยู่ห่างจากแถบกลาง y (รูปไม่ตามมาตราส่วน) */
  function figSlits(v) {
    var f = PF.make(), bx = 96, sx = 258, y0 = 112, k = v.k, g = 60 / k, yk = y0 - 60;   // fringe k always 60 below: room for three labels
    f.vec(14, y0, 64, 0, '', 'comp'); f.text(44, y0 - 10, v.lam + ' nm');
    slitWall(f, bx, y0, 40, 184, 9);
    f.line([[sx, 34], [sx, 190]], '', 3);
    var d = '';
    for (var j = -k; j <= k; j++) d += 'M' + (sx - 8) + ' ' + (y0 + j * g) + 'H' + sx;
    f.path(d, '', 1.6);
    f.line([[bx, y0 - 9], [sx - 8, yk]], 'guide dash').line([[bx, y0 + 9], [sx - 8, yk]], 'guide dash');
    f.dim(sx + 10, y0, sx + 10, yk, 'y = ?', sx + 20, (y0 + yk) / 2 + 5, 'start', true);      // beside the screen, away from the rays
    f.text(sx + 20, y0 + 5, 'แถบกลาง', 'start').text(sx + 20, yk + 5, 'ลำดับที่ ' + k, 'start');
    f.text(bx + 10, y0 + 32, 'สลิตห่างกัน ' + v.d + ' mm', 'start');
    f.dim(bx, 182, sx, 182, v.L + ' m', (bx + sx) / 2, 176);
    return f.svg(0, 24, 345, 176);
  }
  /* 2-07: วัตถุหน้าเลนส์นูน (ย่อส่วนตามจริง) ตำแหน่งภาพคือสิ่งที่ถาม จึงไม่วาดภาพ */
  function figLens(v) {
    var f = PF.make(), lx = 180, y0 = 100, s = 138 / Math.max(v.u, v.fo), F = v.fo * s, ux = lx - v.u * s;
    f.line([[14, y0], [336, y0]], 'guide', 1.2);
    lensAt(f, lx, y0, 62);
    f.dot(lx - F, y0, 'F', 0, 20).dot(lx + F, y0, 'F', 0, 20);
    f.arrow(ux, y0, ux, y0 - 42, 'comp', 2.4); f.text(ux, y0 - 50, 'วัตถุ');
    f.text(lx, 26, 'เลนส์นูน f = ' + v.fo + ' cm');
    f.dim(ux, y0 + 42, lx, y0 + 42, v.u + ' cm', Math.min((ux + lx) / 2, lx - 32), y0 + 62);   // clear of the lens tip when u is short
    f.text(lx + 40, y0 - 20, 'ภาพอยู่ที่ใด ?', 'start', 'accl');
    return f.svg(0, 10, 345, 166);
  }

  /* 3-01: สายกีตาร์สั่นด้วยความถี่มูลฐาน (หนึ่งลูป) */
  function figGuitar() {
    var f = PF.make(), x0 = 50, x1 = 262, y0 = 96;
    loops(f, x0, x1, y0, 22, 1);
    f.add('<path d="M' + (x0 - 9) + ' ' + (y0 + 14) + 'L' + x0 + ' ' + y0 + 'L' + (x0 + 9) + ' ' + (y0 + 14) + 'Z" class="box"/>');
    f.add('<path d="M' + (x1 - 9) + ' ' + (y0 + 14) + 'L' + x1 + ' ' + y0 + 'L' + (x1 + 9) + ' ' + (y0 + 14) + 'Z" class="box"/>');
    f.line([[x1, y0], [x1 + 8, y0]], '', 1.8);
    f.vec(x1 + 8, y0, 40, 0, '', 'acc'); f.text(x1 + 6, y0 - 14, 'แรงตึง = ?', 'start', 'accl');
    f.text(x0 - 10, 36, 'มวลต่อความยาว 4.0 g/m', 'start').text(x0 - 10, 56, 'ความถี่มูลฐาน 110 Hz', 'start');
    f.dim(x0, y0 + 40, x1, y0 + 40, '65 cm', (x0 + x1) / 2, y0 + 60);
    return f.svg(0, 18, 345, 150);
  }
  /* 3-02: ลำโพง A, B ห่างกัน 3.0 m ผู้ฟัง P อยู่หน้า A ห่าง 4.0 m (AP ตั้งฉาก AB); วิธีทำบอกระยะ BP */
  function figSpeakers(sol) {
    var f = PF.make(), s = 36, ax = 80, ay = 52, by = ay + 3 * s, px = ax + 4 * s;
    [ay, by].forEach(function (y) { f.add('<rect x="' + (ax - 22) + '" y="' + (y - 12) + '" width="16" height="24" rx="2" class="box"/>' +
      '<path d="M' + (ax - 6) + ' ' + (y - 6) + 'L' + ax + ' ' + (y - 11) + 'V' + (y + 11) + 'L' + (ax - 6) + ' ' + (y + 6) + 'Z" class="box"/>'); });
    f.text(ax - 30, ay + 5, 'A', 'end', 'lab').text(ax - 30, by + 5, 'B', 'end', 'lab');
    f.line([[ax, ay], [px, ay]], '', 1.6).line([[ax, by], [px, ay]], sol ? '' : 'guide dash', sol ? 1.6 : 1.4);
    f.path('M' + (ax + 10) + ' ' + ay + 'V' + (ay + 10) + 'H' + ax, 'guide', 1);
    f.dim(ax + 2, ay + 14, ax + 2, by - 14, '3.0 m', ax + 10, (ay + by) / 2 + 5, 'start');
    f.text((ax + px) / 2, ay - 10, '4.0 m');
    f.circle(px, ay, 5, 'pt'); f.text(px + 12, ay + 5, 'P (ผู้ฟัง)', 'start');
    if (sol) f.text((ax + px) / 2 + 22, (ay + by) / 2 + 22, 'BP = 5.0 m', 'start', 'accl');
    return f.svg(0, 22, 345, 176);
  }
  /* 3-03: สลิตคู่ทั้งชุดอยู่ในน้ำ แสงเลเซอร์เข้ามาจากอากาศ */
  function figWaterSlits() {
    var f = PF.make(), tx = 108, ty = 34, tw = 228, th = 154, bx = 134, sx = 300, y0 = 104, g = 18;
    f.add('<rect x="' + tx + '" y="' + ty + '" width="' + tw + '" height="' + th + '" rx="3" class="band"/>');
    f.add('<rect x="' + tx + '" y="' + ty + '" width="' + tw + '" height="' + th + '" rx="3" fill="none" stroke-width="1.2"/>');
    f.vec(14, y0, bx - 18, 0, '', 'comp'); f.text(56, y0 - 10, '633 nm').text(56, y0 + 22, '(ในอากาศ)');
    slitWall(f, bx, y0, ty + 6, ty + th - 6, 9);
    f.line([[sx, ty + 10], [sx, ty + th - 10]], '', 3);
    var d = '';
    for (var j = -3; j <= 3; j++) d += 'M' + (sx - 8) + ' ' + (y0 + j * g) + 'H' + sx;
    f.path(d, '', 1.6);
    f.dim(sx - 20, y0 - g, sx - 20, y0, 'Δy = ?', sx - 26, y0 - g / 2 + 5, 'end', true);
    f.text(bx + 10, y0 + 32, 'สลิตห่างกัน 0.25 mm', 'start');
    f.text(bx + 10, ty + 22, 'น้ำ (n = 1.33)', 'start');
    f.dim(bx, ty + th - 18, sx, ty + th - 18, '1.20 m', (bx + sx) / 2, ty + th - 25);
    return f.svg(0, 26, 345, 170);
  }
  /* 3-04: เกรตติงกับฉากโค้งที่รับแสงได้ทุกทิศ จำนวนจุดสว่างคือสิ่งที่ถาม จึงวาดไว้เฉพาะจุดกลาง */
  function figGrating() {
    var f = PF.make(), gx = 110, gy = 104, R = 96, d = '';
    f.vec(14, gy, gx - 20, 0, '', 'comp'); f.text(50, gy - 10, 'เลเซอร์');
    f.line([[gx, gy - 56], [gx, gy + 56]], '', 2);
    for (var y = gy - 52; y <= gy + 52; y += 6) d += 'M' + (gx - 6) + ' ' + y + 'H' + gx;
    f.path(d, '', 1);
    f.text(gx, gy + 78, '300 ช่อง/mm');
    f.path('M' + gx + ' ' + (gy - R) + 'A' + R + ' ' + R + ' 0 0 1 ' + gx + ' ' + (gy + R), '', 3);
    f.line([[gx, gy], [gx + R - 6, gy]], 'guide dash');
    f.add('<circle cx="' + (gx + R) + '" cy="' + gy + '" r="4.5" class="flowW"/>');
    f.text(gx + R + 10, gy + 5, 'จุดกลาง', 'start');
    f.text(gx + R * 0.74 + 6, gy - R * 0.74, 'ฉากโค้ง', 'start');
    f.text(336, gy + R - 4, 'จุดสว่างทั้งหมด = ?', 'end', 'accl');
    return f.svg(0, 0, 345, 208);
  }
  /* 3-05: เลนส์นูนฉายภาพคลื่นบนผิวน้ำลงบนฉาก (รูปไม่ตามมาตราส่วน) */
  function figTank() {
    var f = PF.make(), y0 = 104, ox = 58, lx = 160, sx = 300, d = '', e = '';
    f.line([[20, y0], [336, y0]], 'guide', 1);
    f.line([[ox, y0 - 40], [ox, y0 + 40]], '', 1.6);
    for (var j = -3; j <= 3; j++) d += 'M' + (ox - 7) + ' ' + (y0 + j * 12) + 'H' + (ox + 7);
    f.path(d, '', 1.6);
    f.text(ox, y0 - 50, 'ผิวน้ำ 15 Hz');
    lensAt(f, lx, y0, 58);
    f.text(lx, 34, 'f = 20 cm');
    f.dim(ox, y0 + 52, lx, y0 + 52, '25 cm', (ox + lx) / 2, y0 + 46);
    f.line([[sx, y0 - 64], [sx, y0 + 64]], '', 3);
    for (var i = -1; i <= 1; i++) e += 'M' + (sx - 9) + ' ' + (y0 + i * 40) + 'H' + sx;
    f.path(e, '', 1.6);
    f.dim(sx - 18, y0 - 40, sx - 18, y0, '6.0 cm', sx - 24, y0 - 15, 'end');
    f.text(sx, y0 + 82, 'ฉาก');
    f.text(ox - 30, y0 + 82, 'อัตราเร็วคลื่นจริง = ?', 'start', 'accl');
    return f.svg(0, 14, 345, 178);
  }
  /* 3-06: คลื่นน้ำจากน้ำลึกเข้าน้ำตื้น หน้าคลื่นตั้งฉากกับทิศการเคลื่อนที่ ในน้ำตื้นหน้าคลื่นชิดกันขึ้น */
  function figWaveRefract() {
    var f = PF.make(), ox = 172, oy = 104, t1 = 50, t2 = 35, l1 = 22, l2 = 22 * sin(t2) / sin(t1);
    var d1 = [sin(t1), Math.cos(rad(t1))], d2 = [sin(t2), Math.cos(rad(t2))], w = '';
    f.add('<rect x="14" y="' + oy + '" width="322" height="92" class="band"/>');
    f.line([[14, oy], [336, oy]], '', 1.6).line([[ox, oy - 94], [ox, oy + 92]], 'guide dash');
    f.ray(ox - 128 * d1[0], oy - 128 * d1[1], ox, oy, 'comp').ray(ox, oy, ox + 108 * d2[0], oy + 108 * d2[1], 'comp');
    [[d1, -70, -l1], [d2, 66, l2]].forEach(function (c) {             // three wavefronts on each side, one wavelength apart
      for (var i = 0; i < 3; i++) {
        var s = c[1] + i * c[2], px = ox + s * c[0][0], py = oy + s * c[0][1], qx = c[0][1] * 16, qy = -c[0][0] * 16;
        w += 'M' + (px - qx).toFixed(1) + ' ' + (py - qy).toFixed(1) + 'L' + (px + qx).toFixed(1) + ' ' + (py + qy).toFixed(1);
      }
    });
    f.path(w, '', 1.4);
    f.angle(ox, oy, 30, 90, 90 + t1, '50°', ox - 6, oy - 46, 'end').angle(ox, oy, 30, 270, 270 + t2, '35°', ox + 30 * sin(t2) + 13, oy + 30 * Math.cos(rad(t2)) + 10, 'start');   // past the arc's end, as in 2-04
    f.text(330, 32, 'น้ำลึก', 'end').text(330, 52, '12 Hz, λ = 2.0 cm', 'end');
    f.text(20, oy + 26, 'น้ำตื้น', 'start').text(20, oy + 46, 'อัตราเร็ว = ?', 'start', 'accl');
    return f.svg(0, 8, 345, 190);
  }

  /* ตัวกลางโปร่งใส (ดรรชนีหักเหที่ระบุในโจทย์) */
  var MEDIA = [
    { name: 'น้ำ', n: 1.33 },
    { name: 'อะคริลิก', n: 1.49 },
    { name: 'แก้ว', n: 1.52 },
    { name: 'แก้วฟลินต์', n: 1.66 }
  ];
  /* คู่ตัวกลาง (แสงอยู่ใน in แล้วไปพบรอยต่อกับ out) สำหรับมุมวิกฤต: n_in > n_out เสมอ */
  var AIR = { name: 'อากาศ', n: 1.00 }, WATER = { name: 'น้ำ', n: 1.33 }, GLASS = { name: 'แก้ว', n: 1.52 },
    ACRYL = { name: 'อะคริลิก', n: 1.49 }, FLINT = { name: 'แก้วฟลินต์', n: 1.66 }, DIAM = { name: 'เพชร', n: 2.42 };
  var PAIRS = [
    [WATER, AIR], [ACRYL, AIR], [GLASS, AIR], [FLINT, AIR], [DIAM, AIR],
    [GLASS, WATER], [FLINT, WATER], [DIAM, WATER]
  ];

  PRACTICE.waves = [

  /* ─────────────── ระดับ 1 · เข้าใจแนวคิด ─────────────── */
  { id: 'waves-1-01', level: 1, type: 'mcq', topic: 's1',
    q: 'ขึงเชือกยาวไว้ในแนวราบ ผูกริบบิ้นไว้ที่กลางเชือก แล้วสะบัดปลายเชือกขึ้นลงหนึ่งครั้ง เกิดคลื่นดล (คลื่นลูกเดียว) วิ่งผ่านริบบิ้นไปจนถึงปลายอีกด้าน ริบบิ้นเคลื่อนที่อย่างไร',
    options: [
      { t: 'ถูกพาไปตามเชือกพร้อมกับคลื่นจนถึงปลายอีกด้าน', why: 'คิดว่าคลื่นพาเนื้อตัวกลางไปด้วย คลื่นพาพลังงานและ “รูปร่างของการกระเพื่อม” ไปตามเชือก แต่เนื้อเชือกแต่ละส่วนสั่นอยู่รอบตำแหน่งเดิมเท่านั้น' },
      { t: 'ขยับไปข้างหน้าเล็กน้อยในทิศของคลื่น แล้วหยุดอยู่ที่ตำแหน่งใหม่', why: 'ในคลื่นตามขวาง เชือกสั่นในทิศตั้งฉากกับทิศของคลื่น ไม่ได้ถูกดันไปข้างหน้า และเมื่อคลื่นผ่านไปแล้ว เชือกกลับมาอยู่ที่เดิม ไม่มีการกระจัดสุทธิ' },
      { t: 'ขึ้นไปแล้วลงกลับมาที่ตำแหน่งเดิม ไม่ได้เคลื่อนไปตามเชือก', why: '' },
      { t: 'ไม่ขยับเลย เพราะคลื่นวิ่งผ่านไปเร็วมาก', why: 'คลื่นดลก็คือการที่เนื้อเชือกแต่ละจุดถูกยกขึ้นแล้วลงตามกัน ถ้าเชือกตรงริบบิ้นไม่ขยับ คลื่นก็ผ่านจุดนั้นไปไม่ได้' }
    ], a: 2,
    e: 'คลื่นพาพลังงานไปตามเชือก โดยเนื้อเชือกไม่ได้เดินทางไปด้วย เมื่อคลื่นดลมาถึง เชือกตรงริบบิ้นถูกยกขึ้นแล้วลงกลับที่เดิม ในทิศตั้งฉากกับทิศของคลื่น (คลื่นตามขวาง) เสียงก็เช่นกัน อากาศไม่ได้ไหลจากลำโพงมาถึงหู โมเลกุลอากาศเพียงสั่นไปมารอบตำแหน่งเดิมในแนวเดียวกับทิศของคลื่น (คลื่นตามยาว)' },

  { id: 'waves-1-02', level: 1, type: 'mcq', topic: 's1',
    q: 'ขึงเชือกเส้นหนึ่งไว้แล้วสะบัดปลายให้เกิดคลื่นวิ่งไปตามเชือก ถ้าต้องการให้คลื่นวิ่งไปถึงปลายอีกด้านเร็วขึ้น ควรทำอย่างไร',
    options: [
      { t: 'สะบัดแรงขึ้น ให้แอมพลิจูดมากขึ้น', why: String.raw`แอมพลิจูดไม่อยู่ในสูตร \(v = \sqrt{F_T/\mu}\) สะบัดแรงขึ้นทำให้คลื่นสูงขึ้นและพาพลังงานมากขึ้น แต่วิ่งเร็วเท่าเดิม` },
      { t: 'สะบัดถี่ขึ้น ให้ความถี่มากขึ้น', why: String.raw`ในเชือกเส้นเดิมที่ตึงเท่าเดิม อัตราเร็วคงที่ เพิ่มความถี่แล้วความยาวคลื่นจะสั้นลง ให้ \(f\lambda\) เท่าเดิม` },
      { t: 'ดึงเชือกให้ตึงขึ้น', why: '' },
      { t: 'เปลี่ยนไปใช้เชือกที่หนักกว่า (มวลต่อความยาวมากกว่า) โดยดึงด้วยแรงเท่าเดิม', why: String.raw`กลับทิศ: \(\mu\) อยู่ในตัวส่วนของ \(v = \sqrt{F_T/\mu}\) เชือกที่หนักกว่าตอบสนองช้ากว่า คลื่นจึงวิ่งช้าลง` }
    ], a: 2,
    e: String.raw`อัตราเร็วของคลื่นขึ้นกับ <b>ตัวกลาง</b> เท่านั้น สำหรับเชือก \(v = \sqrt{F_T/\mu}\) ดึงให้ตึงขึ้น (\(F_T\) มากขึ้น) คลื่นจึงวิ่งเร็วขึ้น ส่วนการสะบัดแรงขึ้นหรือถี่ขึ้นเปลี่ยนแอมพลิจูดหรือความถี่ของคลื่น ไม่ได้เปลี่ยนเชือก จึงไม่เปลี่ยนอัตราเร็ว` },

  { id: 'waves-1-03', level: 1, type: 'mcq', topic: 's2',
    q: 'ลำโพง A และ B ต่อกับเครื่องกำเนิดสัญญาณเครื่องเดียวกัน จึงปล่อยเสียงความถี่เดียวกันและเฟสตรงกัน เสียงนี้มีความยาวคลื่น 0.40 m ผู้ฟังยืนนิ่งที่จุด P ซึ่งห่างจากลำโพง A 3.0 m และห่างจากลำโพง B 3.6 m ที่จุด P ได้ยินเสียงเป็นอย่างไร',
    options: [
      { t: 'ดังมาก เพราะลำโพงทั้งสองมีเฟสตรงกัน คลื่นจึงเสริมกันทุกจุด', why: 'เฟสตรงกันที่ลำโพงเป็นเพียงจุดเริ่มต้น คลื่นจาก B เดินทางไกลกว่า 0.6 m จึงมาถึง P ช้ากว่า เฟสที่ P ขึ้นกับผลต่างระยะทาง ไม่ใช่เฟสที่ต้นทางอย่างเดียว' },
      { t: 'ดังมาก เพราะผลต่างระยะทาง 0.6 m มากกว่าความยาวคลื่น', why: String.raw`ที่สำคัญคือผลต่างระยะทางเป็นกี่เท่าของ \(\lambda\) ถ้าเป็นจำนวนเต็มเท่าจะเสริมกัน ถ้าเป็นจำนวนเต็มบวกครึ่งจะหักล้างกัน การ “มากกว่า λ” ไม่ได้บอกอะไร` },
      { t: 'ดังและเบาสลับกันไปตามเวลา เพราะคลื่นจากสองลำโพงไล่ทันกันเป็นช่วง ๆ', why: 'ลำโพงมีความถี่เท่ากันและเฟสคงที่ ผลการแทรกสอดที่จุดหนึ่งจึงไม่เปลี่ยนตามเวลา ความดังเปลี่ยนเมื่อผู้ฟังเดินไปจุดอื่นเท่านั้น' },
      { t: 'เบามาก (เกือบเงียบ) เพราะผลต่างระยะทาง 0.6 m เท่ากับ 1.5 เท่าของความยาวคลื่น', why: '' }
    ], a: 3,
    e: String.raw`ผลต่างระยะทาง \(|S_1P - S_2P| = 3.6 - 3.0 = 0.6\ \text{m}\) \(= 1.5\lambda = \left(1 + \tfrac12\right)\lambda\) คลื่นจากสองลำโพงมาถึง P ด้วยเฟสตรงข้ามกัน (ยอดพบท้อง) จึงหักล้างกัน P อยู่บนแนวบัพ ที่ไม่เงียบสนิท เพราะ P ห่างลำโพงทั้งสองไม่เท่ากัน แอมพลิจูดที่มาถึงจึงไม่เท่ากันพอดี` },

  { id: 'waves-1-04', level: 1, type: 'mcq', topic: 's3',
    q: 'ส่องแสงเลเซอร์สีแดง (ในอากาศมีความยาวคลื่น 650 nm) ลงไปในสระน้ำ (ดรรชนีหักเหของน้ำ n = 1.33) นักดำน้ำที่อยู่ในสระมองเห็นแสงนั้นเป็นสีอะไร และเพราะเหตุใด',
    options: [
      { t: 'สีน้ำเงินแกมเขียว เพราะความยาวคลื่นในน้ำสั้นลงเหลือราว 489 nm', why: 'ความยาวคลื่นในน้ำสั้นลงจริง แต่สีที่ตารับรู้ผูกกับความถี่ แสง 489 nm “ในอากาศ” จึงจะเป็นสีน้ำเงินแกมเขียว ส่วนแสงนี้ความถี่เท่าเดิม สีจึงเท่าเดิม' },
      { t: 'สีแดงเหมือนเดิม เพราะความถี่ไม่เปลี่ยน แม้ความยาวคลื่นในน้ำจะสั้นลงเหลือราว 489 nm', why: '' },
      { t: 'สีแดงเหมือนเดิม เพราะทั้งความยาวคลื่นและความถี่ไม่เปลี่ยน', why: String.raw`ผลถูกแต่เหตุผลผิด แสงช้าลงในน้ำ \(v = c/n\) และความยาวคลื่นสั้นลง \(\lambda_n = \lambda_0/n\) มีเพียงความถี่ที่คงเดิม` },
      { t: 'สีแดงเข้มขึ้น (ไปทางอินฟราเรด) เพราะแสงช้าลงในน้ำ ความถี่จึงลดลง', why: 'ความถี่ถูกกำหนดโดยแหล่งกำเนิด ยอดคลื่นที่เข้าสู่ผิวน้ำต่อวินาทีต้องเท่ากับที่ออกไปในน้ำต่อวินาที อัตราเร็วที่ลดลงจึงไปลดความยาวคลื่น ไม่ใช่ความถี่' }
    ], a: 1,
    e: String.raw`เมื่อคลื่นผ่านรอยต่อตัวกลาง ความถี่คงเดิม อัตราเร็วลดเป็น \(c/n\) และความยาวคลื่นลดเป็น \(\lambda_n = \lambda_0/n = 650/1.33 \approx 489\ \text{nm}\) สีที่ตารับรู้ผูกกับความถี่ นักดำน้ำจึงยังเห็นสีแดง` },

  { id: 'waves-1-05', level: 1, type: 'mcq', topic: 's3',
    q: 'ยืนอยู่หลังมุมตึก ได้ยินเสียงเพื่อนที่พูดอยู่อีกด้านของมุมตึก แต่มองไม่เห็นตัวเพื่อน ตามเรื่องการเลี้ยวเบนของคลื่น เหตุผลหลักคือข้อใด',
    options: [
      { t: 'แสงเร็วกว่าเสียงมาก จึงวิ่งเลยมุมตึกไปก่อนจะเลี้ยวอ้อมได้', why: 'การเลี้ยวเบนไม่ได้ขึ้นกับว่าคลื่นเร็วหรือช้า แต่ขึ้นกับความยาวคลื่นเทียบกับขนาดของช่องเปิดหรือสิ่งกีดขวาง' },
      { t: 'แสงเป็นคลื่นตามขวาง ซึ่งเลี้ยวเบนอ้อมสิ่งกีดขวางไม่ได้', why: 'คลื่นตามขวางก็เลี้ยวเบนได้ แสงที่ผ่านสลิตแคบ ๆ ในการทดลองของยังกระจายออกให้เห็นชัด เพียงแต่ต้องใช้ช่องที่แคบมากใกล้ความยาวคลื่นของแสง' },
      { t: 'เสียงเป็นคลื่นกล อากาศจึงพาเสียงไหลอ้อมมุมตึกไปได้', why: 'คลื่นไม่ได้พาตัวกลางไปด้วย อากาศไม่ได้ไหลอ้อมมุม สิ่งที่อ้อมมุมได้คือตัวคลื่นเอง เพราะการเลี้ยวเบน' },
      { t: 'ความยาวคลื่นของเสียงใกล้เคียงกับขนาดของประตูและมุมตึก แต่ของแสงสั้นกว่ามาก', why: '' }
    ], a: 3,
    e: String.raw`คลื่นเลี้ยวเบนได้ชัดเมื่อช่องเปิดหรือสิ่งกีดขวางมีขนาดใกล้เคียงความยาวคลื่น เสียงพูดความถี่ราว 100–3000 Hz มี \(\lambda = v/f\) ราว 0.1–3 m ใกล้ขนาดประตูและมุมตึก จึงอ้อมได้ ส่วนแสงมีความยาวคลื่นเพียงราว 400–700 nm สั้นกว่าขนาดเหล่านั้นเป็นล้านเท่า จึงแทบเดินเป็นเส้นตรง (เสียงที่สะท้อนผนังก็ช่วยด้วย แต่การเลี้ยวเบนเป็นเหตุที่เสียงกับแสงต่างกัน)` },

  { id: 'waves-1-06', level: 1, type: 'mcq', topic: 's4',
    q: 'ในการทดลองสลิตคู่ของยัง จุด Q บนฉากเป็นแถบมืด ถ้าเอาแผ่นทึบปิดสลิตไว้หนึ่งช่อง (อีกช่องยังเปิดอยู่) ความสว่างที่จุด Q จะเป็นอย่างไร',
    options: [
      { t: 'มืดเหมือนเดิม เพราะแสงจากสลิตช่องเดียวไปไม่ถึงจุด Q', why: 'สลิตแคบมาก แสงที่ผ่านจึงเลี้ยวเบนกระจายออกกว้างพอจะถึง Q' },
      { t: 'สว่างขึ้น เพราะไม่มีคลื่นจากอีกช่องมาหักล้าง', why: '' },
      { t: 'มืดลงกว่าเดิม เพราะแสงผ่านเข้ามาได้น้อยลงครึ่งหนึ่ง', why: 'แถบสว่างจะหรี่ลงจริง แต่ที่ Q เดิมแสงจากสองช่องหักล้างกันจนเกือบไม่มีแสงอยู่แล้ว ปิดช่องหนึ่งคือเอาคลื่นที่มาหักล้างออก Q จึงสว่างขึ้น' },
      { t: 'ฉากมืดทั้งฉาก เพราะต้องมีสองสลิตจึงจะเกิดแสงบนฉาก', why: 'สลิตช่องเดียวก็ให้แสงผ่าน ได้แถบแสงที่กระจายออก สิ่งที่หายไปคือลวดลายแถบสว่างสลับมืดจากการแทรกสอด' }
    ], a: 1,
    e: String.raw`Q มืดเพราะคลื่นจากสองสลิตมาถึงด้วยเฟสตรงข้ามกัน \(d\sin\theta = \left(n + \tfrac12\right)\lambda\) แล้วหักล้างกัน เมื่อปิดช่องหนึ่ง Q ได้แสงจากช่องเดียวซึ่งเลี้ยวเบนมาถึง จึงสว่างขึ้น “แสงบวกแสงได้ความมืด” เกิดได้กับคลื่นเท่านั้น นี่คือเหตุที่การทดลองนี้เป็นหลักฐานว่าแสงเป็นคลื่น` },

  { id: 'waves-1-07', level: 1, type: 'mcq', topic: 's5',
    q: String.raw`ใช้เลนส์นูนความยาวโฟกัส 10 cm ดูมดที่อยู่ห่างจากเลนส์ 6 cm คำนวณจาก \(\dfrac1f = \dfrac1u + \dfrac1v\) ได้ \(v = -15\ \text{cm}\) ตามข้อตกลงในบทนี้ (ระยะภาพจริงเป็นบวก ระยะภาพเสมือนเป็นลบ) ข้อใดบรรยายภาพได้ถูกต้อง`,
    options: [
      { t: 'ภาพจริง หัวกลับ อยู่อีกด้านของเลนส์ ห่างเลนส์ 15 cm', why: 'มองข้ามเครื่องหมาย ระยะภาพติดลบหมายถึงภาพเสมือน ภาพจริงต้องได้ระยะภาพเป็นบวก และวัตถุที่อยู่ใกล้กว่าความยาวโฟกัส (u < f) ให้ภาพเสมือนเสมอ' },
      { t: 'ภาพเสมือน หัวตั้ง ขนาด 2.5 เท่าของมด อยู่ด้านเดียวกับมด', why: '' },
      { t: 'ภาพเสมือน หัวตั้ง เล็กกว่ามด', why: String.raw`ภาพเสมือนที่เล็กกว่าวัตถุเป็นของเลนส์เว้า ที่นี่ขนาดภาพ \(|m| = |v|/u = 15/6 = 2.5\) จึงขยาย 2.5 เท่า แบบแว่นขยาย` },
      { t: 'คำนวณผิดแน่นอน เพราะระยะทางติดลบไม่ได้', why: 'ในสูตรเลนส์ เครื่องหมายบอกชนิดของภาพ ไม่ได้บอกว่าระยะทางติดลบ ภาพเสมือนอยู่ด้านเดียวกับวัตถุ จึงใช้ระยะเป็นลบตามข้อตกลง' }
    ], a: 1,
    e: String.raw`\(v\) ติดลบ = ภาพเสมือน อยู่ด้านเดียวกับวัตถุ รับด้วยฉากไม่ได้ ต้องมองผ่านเลนส์ ขนาดภาพ \(|m| = \dfrac{|v|}{u} = \dfrac{15}{6} = 2.5\) เท่า หัวตั้ง ตรงกับแถวสุดท้ายของตารางในบทเรียน (\(u < f\): ภาพเสมือน หัวตั้ง ขยาย = แว่นขยาย)` },

  /* ─────────────── ระดับ 2 · คำนวณ (ตัวเลขสุ่ม) ─────────────── */
  { id: 'waves-2-01', level: 2, type: 'num', topic: 's1', unit: 'm/s', range: [0.2, 2.1],
    gen: function (rng) {
      var N = pick(rng, 5, 12, 1), T = pick(rng, 0.4, 0.8, 0.1);
      return { lam: pick(rng, 20, 80, 5), N: N, t: Number((N * T).toFixed(1)) };
    },
    fig: function (v) { return figBob(v); },
    q: function (v) { return 'ลูกบอลลอยอยู่ในสระน้ำ เมื่อมีคลื่นผ่าน ลูกบอลขึ้นลงครบ ' + n(v.N) + ' รอบในเวลา ' + n(v.t) + ' s และยอดคลื่นที่อยู่ติดกันห่างกัน ' + n(v.lam) + ' cm คลื่นนี้มีอัตราเร็วกี่เมตรต่อวินาที'; },
    answer: function (v) { return (v.lam / 100) * v.N / v.t; },
    mistakes: [
      { value: function (v) { return v.lam * v.N / v.t; }, msg: 'ค่านี้ใหญ่ไป 100 เท่า: ใช้ความยาวคลื่นเป็นเซนติเมตร แต่ช่องคำตอบเป็น m/s ต้องแปลงเป็นเมตรก่อน (หาร 100)' },
      { value: function (v) { return (v.lam / 100) / v.t; }, msg: String.raw`ใช้เวลาทั้งหมดเป็นคาบ คาบคือเวลาของการสั่น “หนึ่งรอบ” \(T = t/N\) (หรือความถี่ \(f = N/t\))` },
      { value: function (v) { return (v.lam / 100) * v.t / v.N; }, msg: String.raw`ค่านี้คือ \(\lambda \times T\) อัตราเร็วคือ \(\lambda/T\) หรือ \(f\lambda\) โดย \(f = N/t\) (จำนวนรอบต่อวินาที) ไม่ใช่ \(t/N\)` }
    ],
    hints: [
      'ความถี่ = จำนวนรอบที่ลูกบอลขึ้นลงในหนึ่งวินาที ระยะระหว่างยอดคลื่นที่ติดกันคือความยาวคลื่น',
      String.raw`\(f = N/t\) แล้ว \(v = f\lambda\) โดยแปลง \(\lambda\) เป็นเมตร`
    ],
    solution: function (v) {
      var fr = v.N / v.t, lam = v.lam / 100;
      return steps([
        String.raw`ความถี่: \(f = \dfrac{N}{t} = \dfrac{${v.N}}{${v.t}} = ${f(fr, 4)}\ \text{Hz}\) (คาบ \(T = ${f(1 / fr, 3)}\ \text{s}\))`,
        String.raw`ความยาวคลื่น: \(\lambda = ${v.lam}\ \text{cm} = ${lam}\ \text{m}\)`,
        String.raw`\(v = f\lambda = ${f(fr, 4)} \times ${lam}\) ลูกบอลไม่ได้ไปกับคลื่น มันแค่ขึ้นลงอยู่กับที่ สิ่งที่วิ่งไปด้วยอัตราเร็วนี้คือยอดคลื่น`
      ], lam * fr, 'm/s');
    } },

  { id: 'waves-2-02', level: 2, type: 'num', topic: 's1', unit: 'm/s', range: [8, 130],
    gen: function (rng) { return { L: pick(rng, 2, 8, 0.5), m: pick(rng, 100, 600, 50), F: pick(rng, 20, 200, 10) }; },
    q: function (v) { return 'เชือกยาว ' + n(v.L) + ' m มีมวล ' + n(v.m) + ' g ขึงให้ตึงด้วยแรง ' + n(v.F) + ' N คลื่นในเชือกเส้นนี้มีอัตราเร็วกี่เมตรต่อวินาที'; },
    answer: function (v) { return Math.sqrt(v.F / (v.m / 1000 / v.L)); },
    mistakes: [
      { value: function (v) { return Math.sqrt(v.F / (v.m / v.L)); }, msg: String.raw`ใช้มวลเป็นกรัม \(\mu\) ต้องเป็น kg/m จึงต้องแปลงมวลเป็นกิโลกรัมก่อน (หาร 1000)` },
      { value: function (v) { return Math.sqrt(v.F / (v.m / 1000)); }, msg: String.raw`ใช้มวลทั้งเส้นแทนมวลต่อความยาว \(\mu = m/L\) (kg/m) ต้องหารมวลด้วยความยาวเชือกก่อน` },
      { value: function (v) { return v.F / (v.m / 1000 / v.L); }, msg: String.raw`ลืมถอดรากที่สอง ค่านี้คือ \(F_T/\mu = v^2\) (หน่วย m²/s²)` }
    ],
    hints: [
      String.raw`มวลต่อความยาว \(\mu = \dfrac{m}{L}\) โดยมวลเป็น kg`,
      String.raw`\(v = \sqrt{\dfrac{F_T}{\mu}}\)`
    ],
    solution: function (v) {
      var mk = v.m / 1000, mu = mk / v.L, v2 = v.F / mu;
      return steps([
        String.raw`มวลต่อความยาว: \(\mu = \dfrac{m}{L} = \dfrac{${mk}}{${v.L}}\) \(= ${f(mu, 4)}\ \text{kg/m}\)`,
        String.raw`\(v^2 = \dfrac{F_T}{\mu} = \dfrac{${v.F}}{${f(mu, 4)}}\) \(= ${f(v2, 4)}\ \text{m}^2/\text{s}^2\)`,
        String.raw`\(v = \sqrt{${f(v2, 4)}}\) ดึงให้ตึงขึ้นหรือใช้เชือกที่เบากว่า คลื่นจะวิ่งเร็วขึ้น`
      ], Math.sqrt(v2), 'm/s');
    } },

  { id: 'waves-2-03', level: 2, type: 'num', topic: 's2', unit: 'Hz', range: [13, 1260],
    gen: function (rng) { return { L: pick(rng, 40, 150, 10), k: pick(rng, 2, 5, 1), v: pick(rng, 20, 200, 10) }; },
    fig: function (v) { return figLoops(v); },
    q: function (v) { return 'เชือกยาว ' + n(v.L) + ' cm ตรึงปลายทั้งสองไว้ คลื่นในเชือกมีอัตราเร็ว ' + n(v.v) + ' m/s เมื่อสั่นเชือกด้วยความถี่หนึ่ง เกิดคลื่นนิ่งที่มองเห็นเป็น ' + n(v.k) + ' ลูป (มีปฏิบัพ ' + n(v.k) + ' ตำแหน่ง ส่วนปลายทั้งสองเป็นบัพ) ความถี่ที่ใช้สั่นเป็นกี่เฮิรตซ์'; },
    answer: function (v) { return v.k * v.v / (2 * v.L / 100); },
    mistakes: [
      { value: function (v) { return v.k * v.v / (v.L / 100); }, msg: String.raw`ลืมเลข 2: หนึ่งลูปยาวครึ่งความยาวคลื่น (บัพห่างกัน \(\lambda/2\)) จึงได้ \(L = k\lambda/2\) ไม่ใช่ \(L = k\lambda\)` },
      { value: function (v) { return v.v / (2 * v.L / 100); }, msg: String.raw`นี่คือความถี่มูลฐาน (1 ลูป) \(f_1 = v/2L\) แต่เชือกสั่นเป็น \(k\) ลูป ใช้ \(f_n = nv/2L\) กับ \(n\) = จำนวนลูป` },
      { value: function (v) { return v.k * v.v / (2 * v.L); }, msg: 'ใช้ความยาวเชือกเป็นเซนติเมตร อัตราเร็วเป็น m/s ความยาวจึงต้องเป็นเมตรด้วย (หาร 100)' },
      { value: function (v) { return (v.k + 1) * v.v / (2 * v.L / 100); }, msg: String.raw`นับบัพแทนปฏิบัพ: \(k\) ลูปมีบัพ \(k+1\) จุด (รวมปลายทั้งสอง) แต่ \(n\) ใน \(f_n = nv/2L\) คือจำนวนลูป` }
    ],
    hints: [
      String.raw`บัพที่ติดกันห่างกัน \(\lambda/2\) หนึ่งลูปจึงยาว \(\lambda/2\) เชือก \(k\) ลูป: \(L = k\,\dfrac{\lambda}{2}\)`,
      String.raw`หา \(\lambda\) แล้วใช้ \(f = v/\lambda\) (หรือ \(f_n = \dfrac{nv}{2L}\) โดย \(n = k\)) อย่าลืมแปลง L เป็นเมตร`
    ],
    solution: function (v) {
      var L = v.L / 100, lam = 2 * L / v.k;
      return steps([
        String.raw`แปลงหน่วย: \(L = ${v.L}\ \text{cm} = ${L}\ \text{m}\)`,
        String.raw`${v.k} ลูป ลูปละ \(\lambda/2\): \(L = ${v.k}\cdot\dfrac{\lambda}{2}\) จึงได้ \(\lambda = \dfrac{2L}{${v.k}}\) \(= \dfrac{2 \times ${L}}{${v.k}} = ${f(lam, 4)}\ \text{m}\)`,
        String.raw`\(f = \dfrac{v}{\lambda} = \dfrac{${v.v}}{${f(lam, 4)}}\) (เท่ากับ ${v.k} เท่าของความถี่มูลฐาน \(v/2L = ${f(v.v / (2 * L), 4)}\ \text{Hz}\))`
      ], v.v / lam, 'Hz');
    } },

  { id: 'waves-2-04', level: 2, type: 'num', topic: 's3', unit: '°', range: [27, 44],
    /* มุมกับผิว 25–40° (มุมตกกระทบ 50–65°): ไม่ใกล้ 45° ซึ่งทำให้ “ตอบมุมกับผิว” ชนกับคำตอบ */
    gen: function (rng) { return { md: pick(rng, 0, MEDIA.length - 1, 1), al: pick(rng, 25, 40, 5) }; },
    fig: function (v) { return figRefract(v); },
    solFig: function (v) { return figRefract(v, true); },
    q: function (v) { var M = MEDIA[v.md]; return 'แสงเดินทางในอากาศ (n = 1.00) ไปตกกระทบผิวเรียบของ' + M.name + ' (n = ' + n(M.n.toFixed(2)) + ') โดยลำแสงทำมุม ' + n(v.al + '°') + ' กับ<b>ผิว</b>' + M.name + ' แสงที่หักเหเข้าไปทำมุมกับเส้นแนวฉากกี่องศา'; },
    answer: function (v) { return asin(sin(90 - v.al) / MEDIA[v.md].n); },
    mistakes: [
      { value: function (v) { return asin(sin(v.al) / MEDIA[v.md].n); }, msg: String.raw`ใช้มุมกับผิวเป็นมุมตกกระทบ ในกฎของสเนลล์ทุกมุมวัดจาก <b>เส้นแนวฉาก</b> (เส้นตั้งฉากกับผิว) มุมตกกระทบจึงเป็น \(90^\circ -\) มุมกับผิว` },
      { value: function (v) { return (90 - v.al) / MEDIA[v.md].n; }, msg: String.raw`หารมุมด้วย \(n\) ตรง ๆ กฎของสเนลล์ใช้ค่า sin ของมุม: \(\sin\theta_2 = \dfrac{n_1\sin\theta_1}{n_2}\) แล้วจึงหามุมด้วย \(\sin^{-1}\)` },
      { value: function (v) { return 90 - asin(sin(90 - v.al) / MEDIA[v.md].n); }, msg: 'ค่านี้คือมุมระหว่างแสงหักเหกับผิว แต่โจทย์ถามมุมกับเส้นแนวฉาก (ลบออกจาก 90°)' }
    ],
    hints: [
      String.raw`มุมในกฎของสเนลล์วัดจากเส้นแนวฉาก: มุมตกกระทบ \(\theta_1 = 90^\circ -\) มุมกับผิว`,
      String.raw`\(n_1\sin\theta_1 = n_2\sin\theta_2\) จึงได้ \(\sin\theta_2 = \dfrac{1.00 \times \sin\theta_1}{n_2}\)`
    ],
    solution: function (v) {
      var M = MEDIA[v.md], th1 = 90 - v.al, s2 = sin(th1) / M.n;
      return steps([
        String.raw`มุมตกกระทบวัดจากเส้นแนวฉาก: \(\theta_1 = 90^\circ - ${v.al}^\circ = ${th1}^\circ\)`,
        String.raw`กฎของสเนลล์: \(1.00 \times \sin ${th1}^\circ = ${M.n.toFixed(2)}\sin\theta_2\) จึงได้ \(\sin\theta_2 = \dfrac{${f(sin(th1), 4)}}{${M.n.toFixed(2)}}\) \(= ${f(s2, 4)}\)`,
        String.raw`\(\theta_2 = \sin^{-1}(${f(s2, 4)})\) เล็กกว่ามุมตกกระทบ แสงเข้าสู่ตัวกลางที่ \(n\) มากกว่าจึงเบนเข้าหาเส้นแนวฉาก`
      ], asin(s2), '°');
    } },

  { id: 'waves-2-05', level: 2, type: 'num', topic: 's3', unit: '°', range: [24, 62],
    gen: function (rng) { return { p: pick(rng, 0, PAIRS.length - 1, 1) }; },
    fig: function (v) { return figCritical(v); },
    q: function (v) { var A = PAIRS[v.p][0], B = PAIRS[v.p][1]; return 'แสงเดินทางอยู่ใน' + A.name + ' (n = ' + n(A.n.toFixed(2)) + ') ไปตกกระทบรอยต่อกับ' + B.name + ' (n = ' + n(B.n.toFixed(2)) + ') มุมวิกฤตที่รอยต่อนี้เป็นกี่องศา (วัดจากเส้นแนวฉาก)'; },
    answer: function (v) { return asin(PAIRS[v.p][1].n / PAIRS[v.p][0].n); },
    mistakes: [
      { value: function (v) { return 90 - asin(PAIRS[v.p][1].n / PAIRS[v.p][0].n); }, msg: 'ค่านี้คือมุมระหว่างแสงกับรอยต่อ มุมวิกฤตวัดจากเส้นแนวฉากเหมือนมุมตกกระทบทั่วไป (ลบออกจาก 90°)' },
      { value: function (v) { return PAIRS[v.p][1].n / PAIRS[v.p][0].n; }, msg: String.raw`ค่านี้คือ \(\sin\theta_c\) ยังไม่ใช่มุม ต้องหามุมด้วย \(\theta_c = \sin^{-1}(n_2/n_1)\)` }
    ],
    hints: [
      String.raw`ที่มุมวิกฤต แสงหักเหออกไปเลียดรอยต่อพอดี (\(\theta_2 = 90^\circ\), \(\sin 90^\circ = 1\))`,
      String.raw`\(n_1\sin\theta_c = n_2 \times 1\) จึงได้ \(\sin\theta_c = \dfrac{n_2}{n_1}\) โดย \(n_1\) คือตัวกลางที่แสงอยู่ (n มากกว่า)`
    ],
    solution: function (v) {
      var A = PAIRS[v.p][0], B = PAIRS[v.p][1], s = B.n / A.n;
      return steps([
        String.raw`แสงไปจาก \(n\) มากไป \(n\) น้อย จึงมีมุมวิกฤต: \(n_1 = ${A.n.toFixed(2)}\), \(n_2 = ${B.n.toFixed(2)}\)`,
        String.raw`\(\sin\theta_c = \dfrac{n_2}{n_1} = \dfrac{${B.n.toFixed(2)}}{${A.n.toFixed(2)}}\) \(= ${f(s, 4)}\)`,
        String.raw`\(\theta_c = \sin^{-1}(${f(s, 4)})\) ถ้ามุมตกกระทบเกินค่านี้ แสงสะท้อนกลับหมด (ยิ่งอัตราส่วน \(n_2/n_1\) น้อย มุมวิกฤตยิ่งเล็ก เพชรในอากาศมีมุมวิกฤตเพียงราว 24° แสงจึงสะท้อนกลับหมดภายในบ่อยและดูแวววาว)`
      ], asin(s), '°');
    } },

  { id: 'waves-2-06', level: 2, type: 'num', topic: 's4', unit: 'mm', range: [0.8, 85],
    gen: function (rng) { return { lam: pick(rng, 400, 700, 10), d: pick(rng, 0.10, 0.50, 0.05), L: pick(rng, 0.5, 3, 0.25), k: pick(rng, 2, 4, 1) }; },
    fig: function (v) { return figSlits(v); },
    q: function (v) { return 'ฉายแสงความยาวคลื่น ' + n(v.lam) + ' nm ผ่านสลิตคู่ที่ห่างกัน ' + n(v.d) + ' mm ไปยังฉากที่ห่างจากสลิต ' + n(v.L) + ' m แถบสว่างลำดับที่ ' + n(v.k) + ' (นับแถบสว่างกลางเป็นลำดับที่ 0) อยู่ห่างจากกึ่งกลางแถบสว่างกลางกี่มิลลิเมตร'; },
    answer: function (v) { return v.k * v.lam * 1e-9 * v.L / (v.d * 1e-3) * 1000; },
    mistakes: [
      { value: function (v) { return v.lam * 1e-9 * v.L / (v.d * 1e-3) * 1000; }, msg: String.raw`นี่คือระยะระหว่างแถบสว่างที่ติดกัน \(\Delta y\) (ถึงแถบลำดับที่ 1) แถบลำดับที่ \(n\) อยู่ห่างจากกลาง \(n\,\Delta y\)` },
      { value: function (v) { return (v.k + 0.5) * v.lam * 1e-9 * v.L / (v.d * 1e-3) * 1000; }, msg: String.raw`ใช้ \(\left(n + \tfrac12\right)\) ซึ่งเป็นเงื่อนไขของแถบ <b>มืด</b> แถบสว่างใช้ \(d\sin\theta = n\lambda\)` },
      { value: function (v) { return v.k * v.lam * 1e-9 * v.L / (v.d * 1e-3); }, msg: 'ค่านี้เล็กไป 1000 เท่า: ตอบเป็นเมตร หรือใส่ระยะห่างสลิตเป็นมิลลิเมตรโดยไม่แปลงเป็นเมตร ช่องคำตอบเป็นมิลลิเมตร' }
    ],
    hints: [
      String.raw`แถบสว่าง: \(d\sin\theta = n\lambda\) มุมเล็กมาก \(\sin\theta \approx \tan\theta = y/L\) จึงได้ \(y_n = \dfrac{n\lambda L}{d} = n\,\Delta y\)`,
      String.raw`แปลงเป็นเมตรก่อน: \(\lambda\) (nm → \(\times10^{-9}\)), \(d\) (mm → \(\times10^{-3}\)) แล้วตอบเป็นมิลลิเมตร`
    ],
    solution: function (v) {
      var dy = v.lam * 1e-9 * v.L / (v.d * 1e-3) * 1000;
      return steps([
        String.raw`แปลงหน่วย: \(\lambda = ${v.lam}\times10^{-9}\ \text{m}\), \(d = ${v.d}\times10^{-3}\ \text{m}\), \(L = ${v.L}\ \text{m}\)`,
        String.raw`ระยะระหว่างแถบสว่างที่ติดกัน: \(\Delta y = \dfrac{\lambda L}{d}\) \(= \dfrac{(${v.lam}\times10^{-9})(${v.L})}{${v.d}\times10^{-3}}\ \text{m}\) \(= ${f(dy, 4)}\ \text{mm}\)`,
        String.raw`แถบสว่างลำดับที่ ${v.k}: \(y = ${v.k}\,\Delta y = ${v.k} \times ${f(dy, 4)}\ \text{mm}\)`
      ], v.k * dy, 'mm');
    } },

  { id: 'waves-2-07', level: 2, type: 'num', signed: true, topic: 's5', unit: 'cm', range: [-61, 88],
    /* วัตถุไม่ใกล้โฟกัส (u ≥ 1.3f หรือ u ≤ 0.75f) จึงไม่ได้ภาพไกลเกินจริง */
    gen: function (rng) {
      var fo = pick(rng, 5, 20, 1), real = rng() < 0.6;
      var u = real ? pick(rng, Math.ceil(1.3 * fo), 4 * fo, 1) : pick(rng, Math.ceil(0.3 * fo), Math.floor(0.75 * fo), 1);
      return { fo: fo, u: u };
    },
    fig: function (v) { return figLens(v); },
    q: function (v) { return 'วางวัตถุห่างจากเลนส์นูนความยาวโฟกัส ' + n(v.fo) + ' cm เป็นระยะ ' + n(v.u) + String.raw` cm ภาพอยู่ห่างจากเลนส์กี่เซนติเมตร ตอบตามข้อตกลงในบทนี้: เป็นบวกถ้าเป็นภาพจริง เป็นลบถ้าเป็นภาพเสมือน (\(\dfrac1f = \dfrac1u + \dfrac1v\), เลนส์นูนมี \(f\) เป็นบวก)`; },
    answer: function (v) { return v.fo * v.u / (v.u - v.fo); },
    mistakes: [
      { value: function (v) { return -v.fo * v.u / (v.u - v.fo); }, msg: 'ขนาดถูกแต่เครื่องหมายกลับ ตามข้อตกลงในบทนี้ ภาพจริง (อยู่อีกด้านของเลนส์) เป็นบวก ภาพเสมือน (ด้านเดียวกับวัตถุ) เป็นลบ วัตถุที่อยู่ไกลกว่า f ให้ภาพจริง ใกล้กว่า f ให้ภาพเสมือน' },
      { value: function (v) { return v.fo * v.u / (v.fo + v.u); }, msg: String.raw`ย้ายข้างผิด: จาก \(\dfrac1f = \dfrac1u + \dfrac1v\) จะได้ \(\dfrac1v = \dfrac1f - \dfrac1u\) (ลบ ไม่ใช่บวก)` },
      { value: function (v) { return 1 / v.fo - 1 / v.u; }, msg: String.raw`ค่านี้คือ \(\dfrac1v\) (หน่วย 1/cm) ยังต้องกลับเศษเป็นส่วนเพื่อหา \(v\)` }
    ],
    hints: [
      String.raw`\(\dfrac1v = \dfrac1f - \dfrac1u\) แล้วกลับเศษเป็นส่วน`,
      String.raw`ได้ \(v\) เป็นบวก = ภาพจริง (อีกด้านของเลนส์) เป็นลบ = ภาพเสมือน (ด้านเดียวกับวัตถุ) เช็กกับตาราง: \(u > f\) ให้ภาพจริง \(u < f\) ให้ภาพเสมือน`
    ],
    solution: function (v) {
      var ans = v.fo * v.u / (v.u - v.fo), m = Math.abs(ans) / v.u;
      var kind = ans > 0
        ? 'บวก = ภาพจริง หัวกลับ อยู่อีกด้านของเลนส์ (u > f) ขนาด ' + f(m) + ' เท่าของวัตถุ'
        : 'ลบ = ภาพเสมือน หัวตั้ง อยู่ด้านเดียวกับวัตถุ (u < f แบบแว่นขยาย) ขนาด ' + f(m) + ' เท่าของวัตถุ';
      return steps([
        String.raw`\(\dfrac1v = \dfrac1f - \dfrac1u = \dfrac1{${v.fo}} - \dfrac1{${v.u}}\) \(= \dfrac{${v.u} - ${v.fo}}{${v.fo} \times ${v.u}} = \dfrac{${v.u - v.fo}}{${v.fo * v.u}}\)`,
        String.raw`กลับเศษเป็นส่วน: \(v = \dfrac{${v.fo * v.u}}{${v.u - v.fo}}\ \text{cm}\)`,
        kind + String.raw` (\(|m| = |v|/u\))`
      ], ans, 'cm');
    } },

  /* ─────────────── ระดับ 3 · โจทย์ประยุกต์ (ตัวเลขตายตัว) ─────────────── */
  (function () {
    var mu = 4.0e-3, L = 0.65, fr = 110, v = 2 * L * fr, ans = mu * v * v;
    return { id: 'waves-3-01', level: 3, type: 'num', topics: ['s1', 's2'], unit: 'N',
      fig: figGuitar(),
      q: String.raw`สายกีตาร์เส้นหนึ่งมีมวลต่อความยาว 4.0 g/m ส่วนที่สั่นได้ยาว 65 cm (ตรึงที่ปลายทั้งสอง) ต้องการตั้งสายให้ความถี่มูลฐานเป็น 110 Hz (โน้ต A) ต้องขึงสายด้วยแรงตึงกี่นิวตัน`,
      answer: ans,
      mistakes: [
        { value: mu * (L * fr) * (L * fr), msg: String.raw`ใช้ \(\lambda = L\) แต่ความถี่มูลฐานมีลูปเดียว สายยาวครึ่งความยาวคลื่น \(\lambda = 2L\)` },
        { value: 4.0 * v * v, msg: String.raw`ใช้ \(\mu\) เป็น g/m ในสูตรต้องเป็น kg/m (4.0 g/m = \(4.0\times10^{-3}\) kg/m)` },
        { value: mu * v, msg: String.raw`ลืมยกกำลังสอง: จาก \(v = \sqrt{F_T/\mu}\) จะได้ \(F_T = \mu v^2\)` },
        { value: mu * v * v / 16, msg: String.raw`ใช้ \(\lambda = L/2\) ความถี่มูลฐานมีลูปเดียว ลูปหนึ่งยาว \(\lambda/2\) จึงได้ \(\lambda = 2L\)` }
      ],
      hints: [
        String.raw`ความถี่มูลฐานของสายที่ตรึงปลายทั้งสอง: สายยาวครึ่งความยาวคลื่น \(\lambda = 2L\) จึงได้ \(v = f\lambda = 2Lf\)`,
        String.raw`อัตราเร็วของคลื่นในสาย \(v = \sqrt{F_T/\mu}\) ยกกำลังสองทั้งสองข้าง: \(F_T = \mu v^2\)`,
        String.raw`แปลงหน่วย: \(L = 0.65\ \text{m}\), \(\mu = 4.0\times10^{-3}\ \text{kg/m}\)`
      ],
      solution: steps([
        String.raw`ความถี่มูลฐาน (1 ลูป): \(\lambda = 2L = 2 \times 0.65 = 1.30\ \text{m}\)`,
        String.raw`อัตราเร็วที่ต้องการ: \(v = f\lambda = 110 \times 1.30\) \(= ${f(v, 4)}\ \text{m/s}\)`,
        String.raw`จาก \(v = \sqrt{F_T/\mu}\): \(F_T = \mu v^2\) \(= (4.0\times10^{-3})(${f(v, 4)})^2\)`,
        String.raw`ขันลูกบิดให้ตึงขึ้น \(v\) และความถี่จะสูงขึ้น (ความถี่แปรผันกับ \(\sqrt{F_T}\): ตึงขึ้น 4 เท่า เสียงสูงขึ้น 2 เท่า)`
      ], ans, 'N') };
  })(),

  (function () {
    var vs = 343, AB = 3.0, PA = 4.0, PB = Math.sqrt(AB * AB + PA * PA), dr = PB - PA, ans = vs / (2 * dr);
    return { id: 'waves-3-02', level: 3, type: 'num', topics: ['s1', 's2'], unit: 'Hz',
      fig: figSpeakers(), solFig: figSpeakers(true),
      q: String.raw`ลำโพง A และ B วางห่างกัน 3.0 m ต่อกับเครื่องกำเนิดสัญญาณเดียวกันจึงปล่อยเสียงความถี่เดียวกันและเฟสตรงกัน ผู้ฟังยืนที่จุด P ซึ่งอยู่หน้าลำโพง A ห่าง 4.0 m โดยแนว AP ตั้งฉากกับแนว AB ค่อย ๆ ปรับความถี่ขึ้นจากความถี่ต่ำ ๆ ความถี่ต่ำสุดที่ทำให้ผู้ฟังที่ P ได้ยินเสียงเบาที่สุด (คลื่นหักล้างกัน) เป็นกี่เฮิรตซ์ (อัตราเร็วเสียงในอากาศ 343 m/s)`,
      answer: ans,
      mistakes: [
        { value: vs / dr, msg: String.raw`ใช้ \(|S_1P - S_2P| = \lambda\) ซึ่งเป็นเงื่อนไขของการ <b>เสริม</b> (\(n\lambda\), \(n = 1\)) จุดที่หักล้างต้องเป็น \(\left(n + \tfrac12\right)\lambda\)` },
        { value: vs / (2 * dr / 3), msg: String.raw`นี่คือการหักล้างที่ \(n = 1\) (\(1.5\lambda\)) ความถี่ต่ำสุดได้จาก \(n = 0\) ซึ่งผลต่างระยะทางเท่ากับครึ่งความยาวคลื่น` },
        { value: vs / (2 * AB), msg: 'ใช้ระยะห่างระหว่างลำโพง (3.0 m) เป็นผลต่างระยะทาง ต้องหาระยะ BP ด้วยทฤษฎีบทพีทาโกรัสก่อน แล้วลบด้วย AP' }
      ],
      hints: [
        String.raw`หาระยะจาก B ถึง P: สามเหลี่ยม ABP มีมุมฉากที่ A จึงได้ \(BP = \sqrt{AB^2 + AP^2}\)`,
        String.raw`หักล้างเมื่อ \(|BP - AP| = \left(n + \tfrac12\right)\lambda\) ความถี่ต่ำสุด = ความยาวคลื่นยาวที่สุด = \(n = 0\)`,
        String.raw`\(f = \dfrac{v}{\lambda}\)`
      ],
      solution: steps([
        String.raw`ระยะจาก B: \(BP = \sqrt{3.0^2 + 4.0^2} = 5.0\ \text{m}\) จึงได้ผลต่างระยะทาง \(\Delta r = 5.0 - 4.0 = 1.0\ \text{m}\)`,
        String.raw`หักล้างเมื่อ \(\Delta r = \left(n + \tfrac12\right)\lambda\) ความถี่ต่ำสุดคือ \(\lambda\) ยาวสุด: \(n = 0\) ได้ \(\tfrac12\lambda = 1.0\ \text{m}\) หรือ \(\lambda = 2.0\ \text{m}\)`,
        String.raw`\(f = \dfrac{v}{\lambda} = \dfrac{343}{2.0}\)`,
        String.raw`ถ้าเพิ่มความถี่ต่อเป็น 343 Hz (\(\Delta r = \lambda\)) จะกลับเป็นเสียงดัง และที่ 514.5 Hz (\(\Delta r = 1.5\lambda\)) จะเบาอีกครั้ง เสียงไม่เงียบสนิทเพราะ P ห่างลำโพงสองตัวไม่เท่ากัน`
      ], ans, 'Hz') };
  })(),

  (function () {
    var lam0 = 633e-9, d = 0.25e-3, L = 1.20, nw = 1.33, dyAir = lam0 * L / d * 1000, ans = dyAir / nw;
    return { id: 'waves-3-03', level: 3, type: 'num', topics: ['s3', 's4'], unit: 'mm',
      fig: figWaterSlits(),
      q: String.raw`ทำการทดลองสลิตคู่ของยังโดยจุ่มทั้งชุด (สลิตและฉาก) ไว้ในน้ำ (n = 1.33) ใช้แสงเลเซอร์ที่ในอากาศมีความยาวคลื่น 633 nm สลิตห่างกัน 0.25 mm ฉากอยู่ห่างจากสลิต 1.20 m แถบสว่างที่อยู่ติดกันบนฉากห่างกันกี่มิลลิเมตร`,
      answer: ans,
      mistakes: [
        { value: dyAir, msg: String.raw`นี่คือระยะแถบในอากาศ ในน้ำแสงช้าลงและความยาวคลื่นสั้นลง \(\lambda_n = \lambda_0/n\) (ความถี่เท่าเดิม) แถบจึงชิดกันขึ้น` },
        { value: dyAir * nw, msg: String.raw`คูณด้วย \(n\) แทนการหาร ในตัวกลางที่ \(n\) มากกว่า ความยาวคลื่นสั้นลง \(\lambda_n = \lambda_0/n\)` },
        { value: ans / 1000, msg: 'ค่านี้เล็กไป 1000 เท่า: ตอบเป็นเมตร ช่องคำตอบเป็นมิลลิเมตร' }
      ],
      hints: [
        String.raw`ในน้ำความถี่ของแสงไม่เปลี่ยน แต่ความยาวคลื่นสั้นลง: \(\lambda_n = \lambda_0/n\)`,
        String.raw`ระยะระหว่างแถบสว่างที่ติดกัน \(\Delta y = \dfrac{\lambda L}{d}\) ใช้ความยาวคลื่นในตัวกลางที่แสงเดินทางอยู่`,
        String.raw`แปลงหน่วยเป็นเมตร แล้วคูณ 1000 เป็นมิลลิเมตร`
      ],
      solution: steps([
        String.raw`ความยาวคลื่นในน้ำ: \(\lambda_n = \dfrac{\lambda_0}{n} = \dfrac{633\ \text{nm}}{1.33}\) \(= ${f(633 / nw, 4)}\ \text{nm}\)`,
        String.raw`\(\Delta y = \dfrac{\lambda_n L}{d}\) \(= \dfrac{(${f(633 / nw, 4)}\times10^{-9})(1.20)}{0.25\times10^{-3}}\ \text{m}\)`,
        String.raw`\(= ${f(ans / 1000, 4)}\ \text{m}\) หรือเท่ากับ \(\dfrac{1}{1.33}\) ของระยะในอากาศ (${f(dyAir)} mm)`,
        'แถบในน้ำชิดกันขึ้น 1.33 เท่า เป็นหลักฐานว่าความยาวคลื่นของแสงในน้ำสั้นลงจริง (แต่สีที่เห็นไม่เปลี่ยน เพราะความถี่เท่าเดิม)'
      ], ans, 'mm') };
  })(),

  (function () {
    var fr = 5.0e14, c = 3.0e8, lam = c / fr, d = 1e-3 / 300, ratio = d / lam, nmax = Math.floor(ratio), ans = 2 * nmax + 1;
    return { id: 'waves-3-04', level: 3, type: 'num', topics: ['s1', 's4'], unit: 'จุด',
      fig: figGrating(),
      q: String.raw`ฉายแสงเลเซอร์ความถี่ \(5.0\times10^{14}\ \text{Hz}\) ตั้งฉากกับเกรตติงที่มี 300 ช่องต่อมิลลิเมตร ด้านหลังเกรตติงมีฉากโค้งรับแสงได้ทุกทิศ จะเห็นจุดสว่าง (แถบสว่าง) บนฉากทั้งหมดกี่จุด นับจุดกลางและทั้งสองข้าง (\(c = 3.0\times10^8\ \text{m/s}\))`,
      answer: ans,
      mistakes: [
        { value: nmax, msg: 'นับเพียงข้างเดียว แถบสว่างเกิดทั้งสองข้างของจุดกลางอย่างสมมาตร และยังมีจุดกลาง (n = 0) อีกหนึ่งจุด' },
        { value: 2 * nmax, msg: String.raw`ลืมจุดกลาง: \(n = 0\) ก็เป็นแถบสว่าง (\(\theta = 0\)) รวมเป็น \(2n_{\max} + 1\)` },
        { value: 2 * (nmax + 1) + 1, msg: String.raw`ปัดขึ้น: \(d/\lambda = ${f(ratio)}\) แต่ \(n\) ต้องไม่เกินค่านี้ (\(\sin\theta \le 1\)) จึงต้องปัดลงเป็น ${nmax}` },
        { value: nmax + 1, msg: 'นับข้างเดียวและปัดขึ้น: n ต้องไม่ทำให้ sin θ เกิน 1 (ปัดลง) และแถบเกิดทั้งสองข้าง รวมจุดกลางด้วย' }
      ],
      hints: [
        String.raw`หาความยาวคลื่นจาก \(c = f\lambda\) และระยะระหว่างช่อง \(d = \dfrac{1}{300}\ \text{mm}\)`,
        String.raw`แถบสว่าง \(d\sin\theta = n\lambda\) และ \(\sin\theta\) มีค่าได้ไม่เกิน 1 จึงได้ \(n \le \dfrac{d}{\lambda}\) (ปัดลงเป็นจำนวนเต็ม)`,
        String.raw`แถบสว่างเกิดทั้งสองข้างของจุดกลาง: รวม \(2n_{\max} + 1\) จุด`
      ],
      solution: steps([
        String.raw`ความยาวคลื่น: \(\lambda = \dfrac{c}{f} = \dfrac{3.0\times10^8}{5.0\times10^{14}}\) \(= 6.0\times10^{-7}\ \text{m}\) (600 nm)`,
        String.raw`ระยะระหว่างช่อง: \(d = \dfrac{1}{300}\ \text{mm}\) \(= ${f(d * 1e6, 4)}\times10^{-6}\ \text{m}\)`,
        String.raw`\(\sin\theta = \dfrac{n\lambda}{d} \le 1\) จึงได้ \(n \le \dfrac{d}{\lambda} = ${f(ratio)}\) ลำดับสูงสุดคือ \(n = ${nmax}\) (ที่ \(\sin\theta = ${f(nmax / ratio)}\) หรือ ${f(asin(nmax / ratio))}°)`,
        String.raw`นับจุด: \(n = 0, \pm1, \dots, \pm${nmax}\) รวม \(2(${nmax}) + 1\)`
      ], ans, 'จุด') };
  })(),

  (function () {
    var fl = 20, u = 25, vi = 1 / (1 / fl - 1 / u), m = vi / u, sc = 6.0, fr = 15, lam = sc / m, ans = fr * lam;
    return { id: 'waves-3-05', level: 3, type: 'num', topics: ['s1', 's5'], unit: 'cm/s',
      fig: figTank(),
      q: String.raw`ในการทดลองถาดคลื่น ใช้เลนส์นูนความยาวโฟกัส 20 cm ฉายภาพคลื่นบนผิวน้ำลงบนฉาก ผิวน้ำอยู่ห่างจากเลนส์ 25 cm และปรับฉากจนได้ภาพคมชัด บนฉากวัดระยะระหว่างหน้าคลื่นที่อยู่ติดกันได้ 6.0 cm ตัวกำเนิดคลื่นสั่นด้วยความถี่ 15 Hz คลื่นน้ำจริงมีอัตราเร็วกี่เซนติเมตรต่อวินาที (\(\dfrac1f = \dfrac1u + \dfrac1v\), ขนาดภาพ = \(\dfrac{|v|}{u}\) เท่าของวัตถุ)`,
      answer: ans,
      mistakes: [
        { value: fr * sc, msg: 'ใช้ระยะบนฉากเป็นความยาวคลื่นจริง ภาพบนฉากถูกเลนส์ขยาย ต้องหารด้วยกำลังขยายก่อน' },
        { value: fr * sc * m, msg: String.raw`คูณกำลังขยายแทนการหาร: ภาพใหญ่กว่าของจริง \(|m|\) เท่า ความยาวคลื่นจริงจึงเท่ากับระยะบนฉาก <b>หาร</b> \(|m|\)` },
        { value: ans / 100, msg: 'ค่านี้เป็นเมตรต่อวินาที ช่องคำตอบเป็นเซนติเมตรต่อวินาที' }
      ],
      hints: [
        String.raw`หาตำแหน่งภาพ: \(\dfrac1v = \dfrac1f - \dfrac1u\) แล้วกำลังขยาย \(|m| = |v|/u\)`,
        String.raw`ระยะบนฉากเป็นภาพที่ถูกขยาย ความยาวคลื่นจริง = ระยะบนฉาก ÷ \(|m|\)`,
        String.raw`อัตราเร็วคลื่น \(v_{\text{wave}} = f\lambda\) (ความถี่ของคลื่นเท่ากับความถี่ของตัวกำเนิด)`
      ],
      solution: steps([
        String.raw`ตำแหน่งภาพ: \(\dfrac1v = \dfrac1{20} - \dfrac1{25} = \dfrac{5 - 4}{100}\) จึงได้ \(v = ${f(vi)}\ \text{cm}\) (บวก = ภาพจริงบนฉาก)`,
        String.raw`กำลังขยาย: \(|m| = \dfrac{|v|}{u} = \dfrac{${f(vi)}}{25} = ${f(m)}\) ภาพบนฉากใหญ่กว่าของจริง ${f(m)} เท่า`,
        String.raw`ความยาวคลื่นจริง: \(\lambda = \dfrac{6.0}{${f(m)}} = ${f(lam)}\ \text{cm}\)`,
        String.raw`\(v_{\text{wave}} = f\lambda = 15 \times ${f(lam)}\) สมเหตุสมผลกับคลื่นในถาดน้ำตื้น (ราวสิบถึงสามสิบเซนติเมตรต่อวินาที)`
      ], ans, 'cm/s') };
  })(),

  (function () {
    var lam1 = 2.0, fr = 12, v1 = fr * lam1, t1 = 50, t2 = 35, ans = v1 * sin(t2) / sin(t1);
    return { id: 'waves-3-06', level: 3, type: 'num', topics: ['s1', 's3'], unit: 'cm/s',
      fig: figWaveRefract(),
      q: String.raw`ในถาดคลื่น คลื่นน้ำความถี่ 12 Hz มีความยาวคลื่น 2.0 cm ในบริเวณน้ำลึก คลื่นเคลื่อนที่ไปพบรอยต่อกับบริเวณน้ำตื้นโดยมีมุมตกกระทบ 50° และมุมหักเห 35° (มุมระหว่างทิศการเคลื่อนที่ของคลื่นกับเส้นแนวฉากของรอยต่อ) ในบริเวณน้ำตื้นคลื่นมีอัตราเร็วกี่เซนติเมตรต่อวินาที`,
      answer: ans,
      mistakes: [
        { value: v1 * sin(t1) / sin(t2), msg: 'กลับอัตราส่วน: คลื่นเบนเข้าหาเส้นแนวฉาก (มุมเล็กลง) แสดงว่าคลื่นช้าลง อัตราเร็วในน้ำตื้นต้องน้อยกว่าในน้ำลึก' },
        { value: v1 * t2 / t1, msg: String.raw`ใช้อัตราส่วนของมุมตรง ๆ กฎการหักเหใช้อัตราส่วนของ \(\sin\) ของมุม: \(\dfrac{\sin\theta_1}{\sin\theta_2} = \dfrac{v_1}{v_2}\)` },
        { value: lam1 * sin(t2) / sin(t1), msg: String.raw`ค่านี้คือความยาวคลื่นในน้ำตื้น (cm) ยังต้องคูณความถี่ \(v_2 = f\lambda_2\) หรือเริ่มจากอัตราเร็วในน้ำลึก \(v_1 = f\lambda_1\)` },
        { value: v1, msg: 'นี่คืออัตราเร็วในน้ำลึก คลื่นเปลี่ยนทิศที่รอยต่อเพราะอัตราเร็วเปลี่ยน ใช้มุมทั้งสองหาอัตราเร็วใหม่' }
      ],
      hints: [
        String.raw`อัตราเร็วในน้ำลึก \(v_1 = f\lambda_1\) ความถี่คงเดิมเมื่อคลื่นผ่านรอยต่อ`,
        String.raw`การหักเหของคลื่นทุกชนิด (บทเรียนหัวข้อ 3): \(\dfrac{\sin\theta_1}{\sin\theta_2} = \dfrac{v_1}{v_2}\) มุมใหญ่อยู่ฝั่งที่คลื่นเร็วกว่า`,
        String.raw`\(v_2 = v_1 \times \dfrac{\sin\theta_2}{\sin\theta_1}\)`
      ],
      solution: steps([
        String.raw`อัตราเร็วในน้ำลึก: \(v_1 = f\lambda_1 = 12 \times 2.0 = 24\ \text{cm/s}\)`,
        String.raw`การหักเหของคลื่นทุกชนิด: \(\dfrac{\sin\theta_1}{\sin\theta_2} = \dfrac{v_1}{v_2}\) (หน้าคลื่นต่อกันที่รอยต่อ ความถี่เท่าเดิม)`,
        String.raw`\(v_2 = v_1\dfrac{\sin 35^\circ}{\sin 50^\circ}\) \(= 24 \times \dfrac{${f(sin(35), 4)}}{${f(sin(50), 4)}}\)`,
        String.raw`น้ำตื้นคลื่นช้าลงและเบนเข้าหาเส้นแนวฉาก ความถี่ยังเป็น 12 Hz ความยาวคลื่นในน้ำตื้นจึงสั้นลงเป็น \(${f(ans / fr)}\ \text{cm}\)`
      ], ans, 'cm/s') };
  })()

  ];
})();
