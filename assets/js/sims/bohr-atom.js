/* ─────────── Sim 3 : Bohr hydrogen atom ───────────
   Test hook: window.__atom.orbits(), each orbit's name and nearest point in pixels from the middle of the stage (y up). */
function simAtom(host, U) {
  const { world, camera, renderer } = host, canvas = renderer.domElement, dark = isDark();
  const c0 = 299792458;
  const RS = 0.7, NMAX = 6, R = n => RS * n * n, En = n => -13.6 / (n * n);
  const SERIES = { 1: 'ไลมาน', 2: 'บาลเมอร์', 3: 'พาสเชน', 4: 'แบรคเกตต์', 5: 'ฟุนด์' };
  const INK = { ring: dark ? 0x6d7080 : 0xa39c90, on: dark ? 0xab92ff : 0x6a4cd6, text: dark ? '#b6b9c4' : '#5b5f69', textOn: dark ? '#c3b2ff' : '#5636c4' };
  const st = { n: 1, r: R(1), phi: 0, play: true, busy: false, ion: false, out: 0, top: 1, hover: 0 };
  const photons = [], anims = [];

  const nuc = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 16), new THREE.MeshStandardMaterial({ color: 0xd94a3a, roughness: 0.4 })); world.add(nuc);
  const LPX = canvas.clientHeight > 500 ? 15 : 13, pl = makeScreenLabel('p⁺', dark ? '#ff8d7f' : '#b93221', LPX); world.add(pl);

  // an orbit: a hairline (still seen edge-on) and a flat band whose width is set in screen pixels, heavier for the orbit the electron is on
  const SEG = 160, rings = [];
  for (let n = 1; n <= NMAX; n++) {
    const pts = [], pos = new Float32Array((SEG + 1) * 6), idx = [];
    for (let k = 0; k <= SEG; k++) {
      const a = k / SEG * Math.PI * 2; pts.push(new THREE.Vector3(R(n) * Math.cos(a), 0, R(n) * Math.sin(a)));
      if (k < SEG) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: INK.ring }));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    const band = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: INK.ring, side: THREE.DoubleSide })); band.frustumCulled = false;
    const lb = makeScreenLabel('n = ' + n, INK.text, LPX);
    world.add(line, band, lb); rings.push({ n, line, band, lb, w: 0, at: [0, 0] });
  }
  function setBand(r, w) {
    if (Math.abs(w - r.w) < 0.02 * w) return; r.w = w;
    const p = r.band.geometry.attributes.position;
    for (let k = 0; k <= SEG; k++) {
      const a = k / SEG * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), i = R(r.n) - w / 2, o = R(r.n) + w / 2;
      p.setXYZ(2 * k, i * c, 0, i * s); p.setXYZ(2 * k + 1, o * c, 0, o * s);
    }
    p.needsUpdate = true;
  }
  const elec = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 12), new THREE.MeshStandardMaterial({ color: dark ? 0x6f8dff : 0x3a5bd9, emissive: 0x1d2f80, emissiveIntensity: 0.35, roughness: 0.3 })); world.add(elec);
  function hlRing() {
    rings.forEach(r => {
      const on = !st.ion && r.n === st.n, c = on || r.n === st.hover ? INK.on : INK.ring;
      r.line.material.color.setHex(c); r.band.material.color.setHex(c); r.lb.paint(on || r.n === st.hover ? INK.textOn : INK.text);
    });
  }
  hlRing();

  // ── the view: the first four orbits fill the stage; it steps back for n = 5, 6 and ∞ and comes in again afterwards.
  // A learner who has turned or zoomed the view keeps it: then only "มุมมองเริ่มต้น" learns the new distance.
  const DIR = new THREE.Vector3(0, 0.62, 0.785), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vw = { r: R(4), goal: R(4), shown: 0, aspect: 0 };
  function frame(dt) {
    const want = R(Math.max(4, st.ion ? NMAX : st.n, st.top));
    if (want > vw.goal || (!st.busy && !photons.length)) vw.goal = want;
    vw.r = calm || Math.abs(vw.goal - vw.r) < 0.02 ? vw.goal : vw.r + (vw.goal - vw.r) * (1 - Math.exp(-dt * 3.2));
    if (vw.r === vw.shown && Math.abs(camera.aspect - vw.aspect) < 0.005) return;
    const follow = !vw.shown || host.atHome(); vw.shown = vw.r; vw.aspect = camera.aspect;
    // how far back a circle of radius 1 fits: by height on a wide stage, by width on a narrow one
    const d = Math.max(2.28, Math.sqrt(Math.pow(2.6 / camera.aspect, 2) + 0.616) - 0.084) * vw.r, t = new THREE.Vector3(0, 0, 0.107 * vw.r);
    host.setHome(DIR.clone().multiplyScalar(d).add(t), t, follow);
  }
  // names and line widths in screen pixels: each name hangs just outside its orbit on the side nearest the viewer (a little to the
  // right, clear of the gesture hint), and steps out of the way when the next orbit is too close to leave it room. An orbit seen so
  // flat that the nucleus and the electron would cover a name hung under it (n = 1) is named at its right instead, past the electron
  const v3 = new THREE.Vector3(), size = new THREE.Vector2(); let core = [0, 0, 0];   // the nucleus on screen, and the electron's radius
  const onScreen = (W, H, k, n, ang) => { v3.set(R(n) * k * Math.cos(ang), 0, R(n) * k * Math.sin(ang)).project(camera); return [v3.x * W / 2, v3.y * H / 2]; };
  function dress() {
    const W = renderer.getSize(size).x, H = size.y, k = world.scale.x, ppu = H / (2 * Math.tan(Math.PI / 8) * camera.position.length()) * k;
    const az = Math.atan2(camera.position.z, camera.position.x), a = az - 0.35, right = az - Math.PI / 2, below = camera.position.y >= 0;
    const es = Math.max(1, 5 / (0.34 * ppu)), eR = 0.34 * ppu * es, gap = eR + 5;             // the electron's radius on screen, and room past it
    const at = rings.map(r => onScreen(W, H, k, r.n, a)), side = rings.map(r => onScreen(W, H, k, r.n, right));
    v3.set(0, 0, 0).project(camera); const mid = v3.y * H / 2; core = [v3.x * W / 2, mid, eR];
    rings.forEach((r, i) => {
      const on = !st.ion && r.n === st.n;
      setBand(r, (on ? 2.6 : r.n === st.hover ? 2.2 : 1.3) / ppu);
      r.lb.fit(H, k); r.aside = Math.abs(at[i][1] - mid) < eR + 3;
      if (r.aside) {      // its halo keeps it readable where it crosses the next orbit's line
        r.lb.position.set(R(r.n) * Math.cos(right), 0, R(r.n) * Math.sin(right)); r.lb.center.set(-gap / r.lb.w, 0.5);
        r.at = [side[i][0] + gap + r.lb.w / 2, side[i][1]];
      } else {
        r.lb.position.set(R(r.n) * Math.cos(a), 0, R(r.n) * Math.sin(a)); r.lb.center.set(0.5, below ? 1.02 : -0.02);
        r.lb.visible = i === NMAX - 1 || Math.abs(at[i + 1][1] - at[i][1]) > LPX + 1;
        r.at = [at[i][0], at[i][1] + (below ? -0.52 : 0.52) * r.lb.h];     // where the name's middle is, from the middle of the stage
      }
      r.near = at[i];
    });
    const clash = (p, q) => Math.abs(p.at[0] - q.at[0]) < (p.lb.w + q.lb.w) / 2 && Math.abs(p.at[1] - q.at[1]) < (p.lb.h + q.lb.h) / 2;
    rings.forEach(r => { if (r.aside) r.lb.visible = !rings.some(q => q !== r && !q.aside && q.lb.visible && clash(r, q)); });
    pl.center.set(0.5, below ? -0.35 : 1.35); pl.fit(H, k); pl.visible = R(2) * ppu > 30;
    elec.scale.setScalar(es); nuc.scale.setScalar(Math.max(1, 3.5 / (0.3 * ppu)));   // a ball, not a speck, when the view steps back
  }

  // ── photons: a thick short wave in its own colour, edged so that a pale colour shows on a pale stage; grey when no eye could see it
  const GREY = dark ? 0xa0a4b0 : 0x7d818c, ball = new THREE.SphereGeometry(1, 10, 8), NP = 76, m4 = new THREE.Matrix4();
  function makePhoton(nm, from, dir, mode, onArrive, time) {
    const rgb = wl2rgb(nm), col = rgb ? new THREE.Color(...rgb) : new THREE.Color(GREY), edge = col.clone().lerp(new THREE.Color(dark ? 0xffffff : 0x000000), 0.45);
    const body = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ color: col }), NP + 1);
    const rim = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial({ color: edge, side: THREE.BackSide }), NP + 1);
    const g = new THREE.Group(); body.frustumCulled = rim.frustumCulled = false; g.add(rim, body); world.add(g);
    const k = vw.goal / R(4);                                        // as big on screen when the view has stepped back
    photons.push({ g, body, rim, k, pos: from.clone(), dir: dir.clone().normalize(), life: 0, mode, onArrive, wl: Math.min(1.7, Math.max(0.75, nm / 410)) * k, len: 4.4 * k, amp: Math.min(0.6, Math.max(0.75, nm / 410) * 0.38) * k, phase: 0, v: time ? from.distanceTo(elec.position) / time : 5.6 * k });
  }
  function updPhoton(p, dt) {
    const LIFE = 3.4;
    p.life += dt; p.phase += dt * 9;
    let fade = 1;
    if (p.mode === 'in') {
      const d = elec.position.clone().sub(p.pos), dist = d.length(), step = p.v * dt; p.dir.copy(d.normalize());
      if (dist <= step + 0.3) { p.done = true; if (p.onArrive) p.onArrive(); } else p.pos.addScaledVector(p.dir, step);
    } else { p.pos.addScaledVector(p.dir, p.v * dt); if (p.life > LIFE) p.done = true; fade = Math.max(0, Math.min(1, (LIFE - p.life) / 0.8)); }
    // the wave trails behind the head, swinging in the plane of the orbits
    const side = new THREE.Vector3().crossVectors(p.dir, Math.abs(p.dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    const born = p.mode === 'out' ? p.life * p.v : Infinity;         // an emitted wave comes out of the electron, not from behind it
    for (let i = 0; i <= NP; i++) {
      const u = i / NP, s = u * p.len, w = p.amp * Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * s / p.wl - p.phase);
      const r = s > born ? 0 : (i ? 0.115 : 0.27) * p.k * fade;
      [[p.body, r], [p.rim, r ? r + 0.05 * p.k * fade : 0]].forEach(([mesh, q]) => {
        m4.makeScale(q, q, q).setPosition(p.pos.x - p.dir.x * s + side.x * w, p.pos.y - p.dir.y * s + side.y * w, p.pos.z - p.dir.z * s + side.z * w);
        mesh.setMatrixAt(i, m4);
      });
    }
    p.body.instanceMatrix.needsUpdate = p.rim.instanceMatrix.needsUpdate = true;
  }
  function killPhoton(p) { world.remove(p.g); p.body.material.dispose(); p.rim.material.dispose(); p.body.dispose(); p.rim.dispose(); }

  function jump(to, dur = 0.7) {
    const r0 = st.r, r1 = R(to); let t = 0;
    anims.push(dt => { t += dt; const u = Math.min(1, t / dur), k = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; st.r = r0 + (r1 - r0) * k; if (u >= 1) { st.n = to; st.busy = false; st.top = 1; hlRing(); showLevel(); setBtns(); return true; } return false; });
  }
  function radialDir() { const d = elec.position.clone(); d.y = 0; if (d.lengthSq() < 1e-6) d.set(1, 0, 0); d.normalize(); d.y = (Math.random() - 0.5) * 0.5; return d.normalize(); }

  const lines = []; // emitted λ
  function transition(target) {
    if (st.busy || st.ion || target === st.n) return;
    const ni = st.n, inf = target === Infinity;
    st.busy = true; st.top = inf ? NMAX : Math.max(ni, target); setBtns();
    vw.goal = Math.max(vw.goal, R(Math.max(4, st.top)));
    const Ei = En(ni), Ef = inf ? 0 : En(target), dE = Math.abs(Ef - Ei), nm = 1239.84 / dE;
    showTrans(ni, target, Ei, Ef, dE, nm);
    if (!inf && target < ni) {
      makePhoton(nm, elec.position.clone(), radialDir(), 'out');
      addLine(nm, ni, target); jump(target);
    } else {
      const d = radialDir(), from = elec.position.clone().addScaledVector(d, Math.max(4, 1.35 * vw.goal - st.r));   // from just outside the picture
      makePhoton(nm, from, d.clone().negate(), 'in', () => {
        if (inf) { st.ion = true; st.out = 0; anims.push(dt => { st.out += dt * 9 * (1 + st.out * 0.08); if (st.out > 45) { elec.visible = false; st.busy = false; hlRing(); showLevel(); setBtns(); return true; } return false; }); }
        else jump(target);
      }, 1.5);
    }
  }
  function resetAtom() {
    anims.length = 0;                                  // cancel pending jumps / ionisation fly-away
    photons.forEach(killPhoton); photons.length = 0;   // in-flight photons (and their onArrive) go too
    st.ion = false; st.out = 0; st.n = 1; st.top = 1; st.r = R(1); st.busy = false;
    elec.visible = true; hlRing(); showLevel(); setBtns();
  }

  // ── tap an orbit in the scene (a tap, not a drag): its name, or the orbit itself, each owning the ground half-way to its neighbours
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function orbitAt(e) {
    const b = canvas.getBoundingClientRect();
    ndc.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
    const x = ndc.x * b.width / 2, y = ndc.y * b.height / 2, named = rings.filter(r => r.lb.visible && Math.abs(x - r.at[0]) < r.lb.w / 2 + 4 && Math.abs(y - r.at[1]) < r.lb.h / 2 + 4)
      .sort((p, q) => Math.abs(y - p.at[1]) - Math.abs(y - q.at[1]))[0];
    if (named) return named.n;
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(flat, v3)) return 0;
    const rho = Math.hypot(v3.x, v3.z) / world.scale.x;
    for (let n = 1; n < NMAX; n++) if (rho < (R(n) + R(n + 1)) / 2) return n;
    return rho < 1.15 * R(NMAX) ? NMAX : 0;
  }
  const hover = n => { if (n !== st.hover) { st.hover = n; canvas.style.cursor = n ? 'pointer' : ''; hlRing(); } };
  let down = null;
  const onDown = e => { down = e.isPrimary ? [e.clientX, e.clientY] : null; };      // a second finger makes it a pinch
  const onMove = e => { if (e.pointerType === 'mouse') { const n = e.buttons || st.busy || st.ion ? 0 : orbitAt(e); hover(n === st.n ? 0 : n); } };
  const onUp = e => {
    const tap = down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 6; down = null;
    const n = tap && e.button === 0 ? orbitAt(e) : 0;
    hover(0); if (n) transition(n);
  };
  const onLeave = () => hover(0);
  const on = { pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointerleave: onLeave };
  Object.keys(on).forEach(k => canvas.addEventListener(k, on[k]));

  // ── panel
  U.head('อะตอมไฮโดรเจนตามแบบจำลองโบร์', 'ลูกสีน้ำเงินคืออิเล็กตรอน แตะวงโคจรในภาพหรือระดับด้านล่างเพื่อให้มันเปลี่ยนระดับ');
  U.group('แผนภาพระดับพลังงาน (ระยะห่างไม่ตามสเกล)');
  const lvBox = U.html(`<div class="levels">${['inf', 6, 5, 4, 3, 2, 1].map(n => `<button class="lv" data-n="${n}"><span>${n === 'inf' ? 'n = ∞ (หลุดออก)' : 'n = ' + n}</span><span class="mono">${n === 'inf' ? ' 0.00' : fx(En(n), 2)} eV</span></button>`).join('')}</div>`);
  lvBox.onclick = ev => { const b = ev.target.closest('.lv'); if (!b) return; const v = b.dataset.n; transition(v === 'inf' ? Infinity : +v); };
  const rb = U.html('<button class="btn btn-ghost btn-sm" style="margin-top:10px">↺ รีเซ็ตอะตอมกลับสู่สถานะพื้น</button>');
  rb.onclick = resetAtom;
  function setBtns() { lvBox.querySelectorAll('.lv').forEach(b => { const v = b.dataset.n; b.classList.toggle('on', !st.ion && String(st.n) === v); b.disabled = st.busy || st.ion; }); }
  U.group('เส้นสเปกตรัมการปล่อยที่สะสม (ส่วนที่ตามองเห็น)');   // the scale under it gives 380–750 nm (a group title is in capitals)
  const strip = U.html('<div><div class="vstrip"></div><div class="vscale mono"><span>380</span><span>500</span><span>600</span><span>750 nm</span></div><div class="linelist"></div></div>');
  const cl = U.html('<button class="tool" style="margin-top:8px">ล้างเส้นสเปกตรัม</button>');
  cl.onclick = () => { lines.length = 0; drawLines(); };
  const TR = U.readouts('การเปลี่ยนระดับล่าสุด', [['tr', 'n เริ่ม → n ปลาย'], ['kind', 'ชนิด'], ['dE', 'ΔE = |E<sub>i</sub> − E<sub>f</sub>|'], ['lam', 'λ = hc/ΔE'], ['ser', 'อนุกรม'], ['f', 'ความถี่ f', 'more'], ['reg', 'ช่วงคลื่น', 'more']], [['tr', 'n'], ['dE', 'ΔE'], ['lam', 'λ']]);
  const LV = U.readouts('สถานะปัจจุบัน', [['n', 'ระดับ n'], ['E', 'พลังงาน E<sub>n</sub> = −13.6/n²'], ['r', 'รัศมี r<sub>n</sub> = 0.0529 n²', 'more'], ['v', 'อัตราเร็ว v<sub>n</sub>', 'more'], ['L', 'โมเมนตัมเชิงมุม L', 'more'], ['xy', 'ตำแหน่ง (x, z)', 'more']]);
  U.note('ภาพนี้วาดรัศมีวงตามสัดส่วนจริง r ∝ n² แต่ความเร็วการหมุนในภาพลดลงมาก ลองทำ 3→2, 4→2, 5→2, 6→2 แล้วดูเส้นบาลเมอร์ทั้งสี่สีปรากฏ');

  // the colour itself beside the wavelength: a dot and its name, a hollow dot for light no eye can see
  const swatch = nm => { const c = wl2rgb(nm); return `<i class="sw${c ? '' : ' none'}"${c ? ` style="background:${rgbCss(c)}"` : ''}></i>`; };
  const colourName = nm => nm < 380 ? 'UV มองไม่เห็น' : nm > 750 ? 'IR มองไม่เห็น' : nm < 425 ? 'ม่วง' : nm < 450 ? 'น้ำเงินม่วง' : nm < 510 ? 'ฟ้าเขียว' : 'แดง';   // the lines hydrogen has
  function showTrans(ni, nf, Ei, Ef, dE, nm) {
    const inf = nf === Infinity, lo = Math.min(ni, inf ? Infinity : nf);
    TR.tr.textContent = `${ni} → ${inf ? '∞' : nf}`;
    TR.kind.textContent = inf ? 'ไอออไนเซชัน' : nf < ni ? 'ปล่อยโฟตอน' : 'ดูดกลืนโฟตอน';
    TR.dE.textContent = dE.toFixed(dE < 1 ? 3 : 2) + ' eV';
    TR.lam.innerHTML = `${nm.toFixed(nm < 1000 ? 1 : 0)} nm${swatch(nm)}${colourName(nm)}`;
    TR.f.textContent = sci(c0 / (nm * 1e-9), 3) + ' Hz';
    TR.ser.textContent = inf ? '— (ขีดจำกัดอนุกรม)' : (SERIES[lo] || '—');
    TR.reg.textContent = nm < 380 ? 'อัลตราไวโอเลต (UV)' : nm <= 750 ? 'แสงที่ตามองเห็น' : 'อินฟราเรด (IR)';
  }
  function addLine(nm, a, b) { if (!lines.find(l => l.a === a && l.b === b)) lines.push({ nm, a, b }); drawLines(); }
  function drawLines() {
    const vs = strip.querySelector('.vstrip'), ll = strip.querySelector('.linelist');
    vs.innerHTML = lines.filter(l => l.nm >= 380 && l.nm <= 750).map(l => { const c = rgbCss(wl2rgb(l.nm)); return `<i style="left:${(l.nm - 380) / 370 * 100}%;background:${c};color:${c}"></i>`; }).join('');
    ll.innerHTML = lines.length ? lines.slice().sort((p, q) => p.nm - q.nm).map(l => `<span class="mono">${swatch(l.nm)}${l.a}→${l.b}: ${l.nm.toFixed(1)} nm</span>`).join('') : '<span>ยังไม่มีเส้น ลองให้อิเล็กตรอนลงระดับ</span>';
  }
  function showLevel() {
    if (st.ion) { LV.n.textContent = '∞ (ไอออน H⁺)'; LV.E.textContent = '0.00 eV'; LV.r.textContent = '—'; LV.v.textContent = '—'; LV.L.textContent = '—'; return; }
    const n = st.n;
    LV.n.textContent = String(n);
    LV.E.textContent = fx(En(n), 3) + ' eV';
    LV.r.textContent = (0.0529 * n * n).toFixed(4) + ' nm';
    LV.v.textContent = sci(2.19e6 / n, 3) + ' m/s';
    LV.L.textContent = n + 'ħ = ' + sci(n * 1.054571817e-34, 3) + ' J·s';
  }
  drawLines(); showLevel(); setBtns();
  TR.tr.textContent = '—'; ['kind', 'dE', 'lam', 'f', 'ser', 'reg'].forEach(k => TR[k].textContent = '—');
  frame(0);

  let acc = 1;
  host.onUpdate(dt => {
    if (st.play) {
      for (let i = anims.length - 1; i >= 0; i--) if (anims[i](dt)) anims.splice(i, 1);
      const nEff = Math.sqrt(st.r / RS); st.phi += dt * 2.4 / Math.pow(nEff, 1.5);
      for (let i = photons.length - 1; i >= 0; i--) { updPhoton(photons[i], dt); if (photons[i].done) { killPhoton(photons[i]); photons.splice(i, 1); } }
    }
    const rr = st.ion ? st.r + st.out : st.r;
    elec.position.set(rr * Math.cos(st.phi), 0, rr * Math.sin(st.phi));
    frame(dt); dress();
    acc += dt;
    if (acc > 0.08 && !st.ion) { acc = 0; const rn = 0.0529 * st.n * st.n; LV.xy.textContent = `(${fx(rn * Math.cos(st.phi), 4)}, ${fx(rn * Math.sin(st.phi), 4)}) nm`; }
    else if (st.ion) LV.xy.textContent = '—';
  });
  const hook = window.__atom = { orbits: () => rings.map(r => ({ n: r.n, named: r.lb.visible, name: r.at, w: r.lb.w, h: r.lb.h, near: r.near })), core: () => core,
    path: n => { const W = renderer.getSize(size).x, H = size.y, k = world.scale.x; return Array.from({ length: 72 }, (_, i) => onScreen(W, H, k, n, i * Math.PI / 36)); } };   // where the electron runs on orbit n
  return {
    toggle() { st.play = !st.play; return st.play; },
    dispose() { Object.keys(on).forEach(k => canvas.removeEventListener(k, on[k])); photons.forEach(killPhoton); ball.dispose(); if (window.__atom === hook) delete window.__atom; }
  };
}
