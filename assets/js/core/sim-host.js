/* ════════════════ simulation host ════════════════ */
function makeLabel(text, color = '#17191e', size = 1) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d'), fs = 64;
  const font = `600 ${fs}px Inter, "IBM Plex Sans Thai", sans-serif`;
  ctx.font = font; const w = Math.ceil(ctx.measureText(text).width) + 20;
  c.width = w; c.height = fs + 24; ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(text, 10, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(size * w / c.height, size, 1); return s;
}
/* a label that stays `px` CSS pixels tall however far away the camera is, in front of everything, with the stage's own colour around
   the letters so a line can run behind it. `fit(H, k)` sizes it for a stage H px high (k: the world's own scale); `paint(colour)` recolours */
function makeScreenLabel(text, color, px) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d'), q = Math.max(2, Math.min(3, window.devicePixelRatio || 1));
  const font = `600 ${px * q}px Inter, "IBM Plex Sans Thai", sans-serif`;
  ctx.font = font; c.width = Math.ceil(ctx.measureText(text).width + 8 * q); c.height = Math.ceil((px + 6) * q);
  const tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.premultiplyAlpha = true;   // no dark fringe round the letters
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  s.renderOrder = 6;
  s.paint = col => {
    if (col === s.col) return; s.col = col;
    ctx.clearRect(0, 0, c.width, c.height); ctx.font = font; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = isDark() ? '#0f1013' : '#fbfaf7'; ctx.lineWidth = 5 * q; ctx.strokeText(text, 4 * q, c.height / 2 + q);
    ctx.fillStyle = col; ctx.fillText(text, 4 * q, c.height / 2 + q); tex.needsUpdate = true;
  };
  s.w = c.width / q; s.h = c.height / q;
  s.fit = (H, k = 1) => { const u = 2 * Math.tan(Math.PI / 8) / H / q / k; s.scale.set(c.width * u, c.height * u, 1); };   // the camera's 45° from top to bottom
  s.paint(color); return s;
}

function makeHost(stage) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(isDark() ? 0x0f1013 : 0xfbfaf7, 1);
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 4000);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 1.5; controls.maxDistance = 600; controls.zoomSpeed = 0.9;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd2ccbf, 0.9));
  const dl = new THREE.DirectionalLight(0xffffff, 0.6); dl.position.set(6, 12, 8); scene.add(dl);
  const world = new THREE.Group(); scene.add(world);
  const home = { p: new THREE.Vector3(10, 10, 10), t: new THREE.Vector3() };
  function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize); ro.observe(stage); resize();
  let raf = 0, last = performance.now(), fn = () => {}, wasMoved = false, zoomText = null;
  const zt = stage.querySelector('.zoomtag');
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    fn(dt); controls.update(); renderer.render(scene, camera);
    // the scene carries only what applies: "back to the first view" once it has been moved, the zoom once it is not ×1
    const d0 = home.p.distanceTo(home.t), moved = !host.atHome();
    if (moved !== wasMoved) stage.classList.toggle('moved', wasMoved = moved);
    if (zt) {
      const z = (d0 / camera.position.distanceTo(controls.target)).toFixed(2), s = world.scale.x.toFixed(2);
      const t = [z !== '1.00' && 'ซูม ×' + z, s !== '1.00' && 'ขนาด ×' + s].filter(Boolean).join(' · ');
      if (t !== zoomText) { zt.textContent = zoomText = t; zt.hidden = !t; }
    }
  }
  raf = requestAnimationFrame(loop);
  const host = {
    scene, camera, controls, world, renderer,
    // follow = false: only "the first view" changes, the learner's own view stays where they turned it
    setHome(p, t, follow = true) { home.p.copy(p); home.t.copy(t); if (follow) { camera.position.copy(p); controls.target.copy(t); controls.update(); } },
    atHome() { return camera.position.distanceTo(home.p) + controls.target.distanceTo(home.t) <= 0.02 * home.p.distanceTo(home.t); },
    resetView() { camera.position.copy(home.p); controls.target.copy(home.t); controls.update(); },
    // the view without a mouse: turn it (radians round, radians up) or bring it closer (f < 1) and farther
    turn(round, up) {
      const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      s.theta += round; s.phi = Math.max(0.05, Math.min(Math.PI - 0.05, s.phi - up)); camera.position.setFromSpherical(s).add(controls.target);
    },
    zoom(f) { const o = camera.position.clone().sub(controls.target); camera.position.copy(controls.target).add(o.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, o.length() * f)))); },
    onUpdate(f) { fn = f; },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(mm => { if (mm.map) mm.map.dispose(); mm.dispose(); }); });
      renderer.dispose(); renderer.domElement.remove();
    }
  };
  return host;
}

/* the panel a learner meets first holds what the task in front of them needs: the controls it moves and the numbers it asks
   about. The rest is one tap away in two folds that renderSim puts at the foot of the panel: "ค่าอื่น ๆ" (`more`: other
   settings and numbers) and "มุมมองและขนาด" (`view`: how the picture is turned, sized and what it draws) */
function makeUI(panel) {
  let uid = 0; const nid = () => 'u' + (++uid) + Math.random().toString(36).slice(2, 6);
  const fold = (cls, t) => panel.querySelector(':scope > .' + cls)
    || (panel.insertAdjacentHTML('beforeend', `<details class="${cls}"><summary>${t}</summary></details>`), panel.lastElementChild);
  const place = (h, where) => {
    const box = where === 'more' ? U.more() : where === 'view' ? U.view() : panel;
    box.insertAdjacentHTML('beforeend', h); return box.lastElementChild;
  };
  const U = {
    more() { return fold('p-more', 'ค่าอื่น ๆ'); },
    view() { return fold('viewfold', 'มุมมองและขนาด'); },
    head(t, s) { panel.insertAdjacentHTML('beforeend', `<h1 class="p-title">${t}</h1>${s ? `<div class="p-sub">${s}</div>` : ''}`); },
    group(t) { panel.insertAdjacentHTML('beforeend', `<h2 class="p-group">${t}</h2>`); },
    html(h, where) { return place(h, where); },
    // note(h, more): h is always shown; optional `more` (details a learner may skip) folds behind "อ่านต่อ"
    note(h, more) {
      panel.insertAdjacentHTML('beforeend', more
        ? `<div class="note">${h}<details class="note-more"><summary>อ่านต่อ</summary>${more}</details></div>`
        : `<div class="note">${h}</div>`);
      return panel.lastElementChild;
    },
    slider(o, cb) {   // o.more: in "ค่าอื่น ๆ"
      const id = nid();
      place(`<div class="ctl"><div class="ctl-row"><label for="${id}">${o.label}</label><span class="mono ctl-val" id="${id}v"></span></div><input type="range" id="${id}" min="${o.min}" max="${o.max}" step="${o.step}" value="${o.value}"></div>`, o.more && 'more');
      const el = document.getElementById(id), v = document.getElementById(id + 'v');
      el.show = t => { v.textContent = t; el.setAttribute('aria-valuetext', t); };   // what is heard is what is shown: "530 nm", not −6.275
      const upd = () => { const x = parseFloat(el.value); el.show(o.fmt ? o.fmt(x) : x); cb(x); };
      el.addEventListener('input', upd); upd();
      el.setValue = x => { el.value = x; upd(); };
      return el;
    },
    seg(o, cb) {
      const id = nid();
      const g = [...panel.querySelectorAll('.p-group')].pop();       // without a label of its own, the heading above names it
      place(`<div class="ctl">${o.label ? `<div class="ctl-row"><label>${o.label}</label></div>` : ''}<div class="seg" id="${id}" role="group" aria-label="${o.label || (g ? g.textContent : '')}">${o.options.map(([v, t]) => `<button data-v="${v}" class="${v === o.value ? 'on' : ''}">${t}</button>`).join('')}</div></div>`, o.more && 'more');
      const box = document.getElementById(id);
      box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); cb(b.dataset.v); });
      cb(o.value); return box;
    },
    check(label, val, cb) {   // a switch for what the picture draws: it lives with the view
      const id = nid();
      place(`<label class="chk"><input type="checkbox" id="${id}" ${val ? 'checked' : ''}><span>${label}</span></label>`, 'view');
      const el = document.getElementById(id); el.addEventListener('change', () => cb(el.checked)); cb(val); return el;
    },
    // readouts(title, items, strip): items are [key, label] or [key, label, 'more'] (that row waits in "ค่าอื่น ๆ", under the
    // same title). The first box in view (.ro-key) holds the sim's key numbers. `strip` ([[key, short label], …]) mirrors a
    // few of them into a bar that stays in view (heading the panel on desktop, under the sticky scene on phones), so the box
    // itself scrolls with the panel instead of covering it; a sim without a strip keeps a sticky box instead
    readouts(title, items, strip) {
      const rows = list => list.map(([k, l]) => `<div class="ro"><span>${l}</span><span class="mono" data-k="${k}">—</span></div>`).join('');
      const shown = items.filter(it => it[2] !== 'more'), extra = items.filter(it => it[2] === 'more'), map = {};
      const key = shown.length > 0 && !panel.querySelector('.ro-key');
      const box = shown.length ? place(`<div class="ro-box${key ? ' ro-key' : ''}"><h2 class="ro-title">${title}</h2>${rows(shown)}</div>`) : null;
      const rest = extra.length ? place(`<div class="ro-box"><h2 class="ro-title">${title}</h2>${rows(extra)}</div>`, 'more') : null;
      items.forEach(([k]) => map[k] = (box && box.querySelector(`[data-k="${k}"]`)) || rest.querySelector(`[data-k="${k}"]`));
      if (key && strip && this.strip(map, strip)) box.classList.add('has-strip');
      return map;
    },
    // strip(map, items): fill the always-visible bar from one readout box; a lecture task calls it again to watch other numbers
    strip(map, strip) {
      const bar = panel.parentElement && panel.parentElement.querySelector('.sim-strip');
      if (bar) {
        const box = map[strip[0][0]].closest('.ro-box');
        if (bar.mirror) bar.mirror.disconnect();          // the numbers may sit in more than one box (one of them folded)
        bar.innerHTML = strip.map(([k, s]) => `<span class="ss"><span class="ss-k">${s}</span><span class="mono ss-v" data-k="${k}">—</span></span>`).join('');
        const vals = strip.map(([k]) => [map[k], bar.querySelector(`[data-k="${k}"]`)]);
        const sync = () => vals.forEach(([src, dst]) => { if (dst.innerHTML !== src.innerHTML) dst.innerHTML = src.innerHTML; });
        bar.mirror = new MutationObserver(sync);
        new Set(strip.map(([k]) => map[k].closest('.ro-box'))).forEach(b => bar.mirror.observe(b, { subtree: true, childList: true, characterData: true }));
        bar.onclick = () => {   // bring the full box into view (opening its fold): inside the panel on desktop, the page on phones
          const fd = box.closest('details'); if (fd) fd.open = true;
          const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
          if (getComputedStyle(panel).overflowY !== 'visible' && panel.scrollHeight > panel.clientHeight + 1)
            panel.scrollTo({ top: panel.scrollTop + box.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12, behavior });
          else window.scrollTo({ top: scrollY + box.getBoundingClientRect().top - bar.getBoundingClientRect().bottom - 12, behavior });
        };
        bar.hidden = false; sync();
      }
      return !!bar;
    }
  };
  return U;
}
