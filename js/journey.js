/* The opening journey, drawn with WebGL (three.js) so it stays fluid.
   A square corridor whose walls, floor and ceiling are lines of her words; her name hangs
   at the entrance, each word of her line hangs along the path, and a doorway with the
   first section's heading waits at the end. Real fog swallows the distance.

   Everything is painted once into textures; scrolling only moves the camera, and the camera
   glides toward the scroll position every frame, so motion never steps or flickers.

   Journey.build(root, {first, last, words:[{t, lean}], tags, gate:{cue, label}})
   → { set(p 0..1), look(x, y -1..1), size(), resize(), length, destroy() } */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const A = 300;            // half the corridor's width (world units)
const FAR = 2300;         // the fog is total this far ahead
const GAP = 400;          // distance between the words of her line
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// side (-1 left of the path, 1 right) and height; neighbours never share a side
const SPOTS = [[-1, -.3], [1, .28], [-1, .42], [1, -.4], [-1, .06], [1, .5], [-1, -.5], [1, -.06]];

let shared = null;        // one WebGL context for the page, reused across rebuilds (the admin preview rebuilds often)

function css() {
  const r = getComputedStyle(document.documentElement), b = getComputedStyle(document.body);
  const v = (n, d) => (b.getPropertyValue(n) || r.getPropertyValue(n) || d).trim();   // body wins: the font choice lives there
  return { ink: v('--ink', '#0c0a09'), paper: v('--paper', '#efe7dc'), accent: v('--accent', '#ff5a36'), display: v('--display', '"Instrument Serif", serif'), mono: v('--mono', 'monospace') };
}

function build(root, o) {
  if (!shared) {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch { return null; }
    shared = { renderer };
  }
  const { renderer } = shared;
  const canvas = renderer.domElement;
  canvas.className = 'j-canvas';
  root.innerHTML = ''; root.append(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(72, 1, 1, FAR + 1200);
  const tube = new THREE.Group(), path = new THREE.Group();
  scene.add(tube, path);

  let C, D = 0, items = [], disposables = [];
  let target = 0, cur = 0, lx = 0, ly = 0, tx = 0, ty = 0, last = 0, raf = 0, alive = true, dirty = true;

  const tex = (cv, repeat) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    disposables.push(t);
    return t;
  };
  const mat = (map, extra = {}) => { const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: true, ...extra }); disposables.push(m); return m; };
  const plane = (w, h) => { const g = new THREE.PlaneGeometry(w, h); disposables.push(g); return g; };

  // one line of tags, measured so it can be drawn and tiled
  function runOf(ctx, tags, k, fs) {
    const t = tags.slice(k % tags.length).concat(tags.slice(0, k % tags.length));
    const parts = t.map((w, i) => ({ w, it: (i + k) % 3 === 1 }));
    let width = 0;
    parts.forEach(p => { ctx.font = `${p.it ? 'italic ' : ''}400 ${fs}px ${C.display}`; p.tw = ctx.measureText(p.w).width; width += p.tw + fs * 1.05; });
    return { parts, width };
  }
  function drawRun(ctx, run, x, y, fs, color) {
    for (const p of run.parts) {
      ctx.font = `${p.it ? 'italic ' : ''}400 ${fs}px ${C.display}`;
      ctx.fillStyle = color; ctx.fillText(p.w, x, y);
      x += p.tw + fs * .38;
      ctx.fillStyle = C.accent; ctx.font = `400 ${fs * .3}px ${C.display}`; ctx.fillText('✦', x, y - fs * .22);
      x += fs * .67;
    }
  }
  // colours with alpha, computed in JS (canvas does not understand color-mix everywhere)
  const rgba = (hex, a) => { const c = new THREE.Color(hex); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; };

  function layout() {
    C = css();
    while (tube.children.length) tube.remove(tube.children[0]);
    while (path.children.length) path.remove(path.children[0]);
    disposables.forEach(d => d.dispose()); disposables = []; items = [];
    // canvas colours are sRGB strings; three converts the background the same way
    scene.background = new THREE.Color(C.ink);
    scene.fog = new THREE.Fog(C.ink, 260, FAR);

    // ---- where things hang -------------------------------------------------
    let d = 430;
    const spots = [];
    spots.push({ t: o.first, x: -.36 * A, y: .2 * A, d, h: 150, align: 'left' });
    spots.push({ t: o.last, x: .36 * A, y: -.24 * A, d: d + 40, h: 150, align: 'right', lean: true });
    d += 900;
    o.words.forEach((w, i) => {
      const [side, y] = SPOTS[i % SPOTS.length];
      spots.push({ t: w.t, lean: w.lean, x: side * 14, y: y * A, d, h: w.lean ? 112 : 88, align: side < 0 ? 'right' : 'left' });
      d += GAP;
    });
    d += 420;
    const gateD = d;
    D = gateD + 140;
    const Lw = D + FAR + 600;                // walls reach past the end into the fog

    // ---- walls: one texture of rows per wall, repeated along the length ----
    const ROWS = 6, RH = 128;
    const sideCanvas = s => {
      const fs = 92;
      const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
      const runs = [];
      for (let r = 0; r < ROWS; r++) runs.push(runOf(ctx, o.tags, r + s * 2, fs));
      cv.width = Math.ceil(runs[0].width); cv.height = ROWS * RH;   // every row holds the same tags = same width = seamless
      runs.forEach((run, r) => drawRun(ctx, run, 0, r * RH + RH * .74, fs, (r + s) % 4 === 2 ? rgba(C.accent, .8) : rgba(C.paper, .34)));
      return cv;
    };
    const flatCanvas = s => {
      const fs = 84, n = o.tags.length;
      const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
      cv.width = 1024; cv.height = n * RH;
      for (let r = 0; r < n; r++) {
        const run = runOf(ctx, o.tags, r + s, fs);
        drawRun(ctx, run, 512 - run.width / 2 + (r % 2 ? 70 : -70), r * RH + RH * .74, fs, (r + s) % 5 === 3 ? rgba(C.accent, .7) : rgba(C.paper, .22));
      }
      return cv;
    };
    const unit = (2 * A) / (ROWS * RH);          // world units per canvas pixel on the side walls
    const left = sideCanvas(0), right = sideCanvas(1), floor = flatCanvas(0), ceil = flatCanvas(2);
    const wall = (cv, w, h, rep, place) => {
      const t = tex(cv, true); t.repeat.set(rep[0], rep[1]);
      const m = new THREE.Mesh(plane(w, h), mat(t)); place(m); tube.add(m);
    };
    wall(left, Lw, 2 * A, [Lw / (left.width * unit), 1], m => { m.rotation.y = Math.PI / 2; m.position.set(-A, 0, -Lw / 2 + 200); });
    wall(right, Lw, 2 * A, [Lw / (right.width * unit), 1], m => { m.rotation.y = -Math.PI / 2; m.position.set(A, 0, -Lw / 2 + 200); });
    const flatLen = floor.height * (2 * A / floor.width);   // letters keep their shape on floor and ceiling
    wall(floor, 2 * A, Lw, [1, Lw / flatLen], m => { m.rotation.x = -Math.PI / 2; m.position.set(0, -A, -Lw / 2 + 200); });
    wall(ceil, 2 * A, Lw, [1, Lw / flatLen], m => { m.rotation.x = Math.PI / 2; m.position.set(0, A, -Lw / 2 + 200); });

    // ---- warm light far ahead ---------------------------------------------
    const glow = document.createElement('canvas'); glow.width = glow.height = 256;
    const g = glow.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, rgba(C.accent, .5)); gr.addColorStop(.35, rgba(C.accent, .14)); gr.addColorStop(1, rgba(C.accent, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const light = new THREE.Mesh(plane(1600, 1600), mat(tex(glow), { fog: false, blending: THREE.AdditiveBlending }));
    light.renderOrder = -1;
    path.add(light);
    items.push({ m: light, light: true });

    // ---- words in the air ---------------------------------------------------
    for (const s of spots) {
      if (!s.t) continue;
      const fs = 220, pad = fs * .25;
      const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
      const font = `${s.lean ? 'italic ' : ''}400 ${fs}px ${C.display}`;
      ctx.font = font;
      cv.width = Math.max(4, Math.ceil(ctx.measureText(s.t).width + pad * 2)); cv.height = Math.ceil(fs * 1.25);
      ctx.font = font; ctx.textBaseline = 'middle';
      ctx.fillStyle = s.lean ? C.accent : C.paper;
      ctx.fillText(s.t, pad, cv.height * .52);
      const ww = s.h * (cv.width / cv.height);
      const m = new THREE.Mesh(plane(ww, s.h), mat(tex(cv)));
      m.position.set(s.align === 'left' ? s.x + ww / 2 - pad * s.h / cv.height : s.x - ww / 2 + pad * s.h / cv.height, s.y, -s.d);
      path.add(m);
      items.push({ m, d: s.d });
    }

    // ---- the doorway --------------------------------------------------------
    const gc = document.createElement('canvas'), gx = gc.getContext('2d');
    gc.width = 1200; gc.height = 860;
    gx.fillStyle = rgba(C.accent, .07); gx.fillRect(0, 0, 1200, 860);
    gx.shadowColor = C.accent; gx.shadowBlur = 40; gx.strokeStyle = C.accent; gx.lineWidth = 8;
    gx.strokeRect(40, 40, 1120, 780); gx.strokeRect(40, 40, 1120, 780);
    gx.shadowBlur = 0; gx.textAlign = 'center'; gx.textBaseline = 'middle';
    gx.fillStyle = C.accent; gx.font = `500 44px ${C.mono}`; gx.fillText((o.gate.cue || '').split('').join(' '), 600, 320);
    gx.fillStyle = C.paper; gx.font = `400 210px ${C.display}`; gx.fillText(o.gate.label || '', 600, 490);
    const gate = new THREE.Mesh(plane(2 * A * .9, 2 * A * .9 * 860 / 1200), mat(tex(gc)));
    gate.position.set(0, 0, -gateD);
    path.add(gate);
    items.push({ m: gate, d: gateD, gate: true });

    size();
    apply(cur);
    dirty = true; kick();
  }

  function size() {
    const W = root.clientWidth || innerWidth, H = root.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, W < 700 ? 1.6 : 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W / H < .8 ? 84 : 72;              // tall phones: a slightly wider lens keeps the corridor
    camera.updateProjectionMatrix();
    dirty = true; kick();
  }

  function apply(p) {
    const z = -p * D;
    camera.position.set(0, 0, z);
    camera.rotation.set(-ly * .07, -lx * .09, 0);
    tube.rotation.z = p * -.66;                     // the corridor turns as you travel
    for (const it of items) {
      if (it.light) { it.m.position.set(0, 0, z - 2700); continue; }
      const dist = it.d + z;                        // how far ahead of the camera
      // fade out just before it reaches us, so nothing ever slices through the lens
      const near = clamp((dist - (it.gate ? 10 : 40)) / (it.gate ? 90 : 170));
      const far = it.gate ? 1 : clamp((1650 - dist) / 650);   // words wait in the dark until they are next
      const o = near * far;
      it.m.material.opacity = o;
      it.m.visible = o > .002;
    }
  }

  function frame(now) {
    raf = 0;
    if (!alive) return;
    const dt = Math.min(.05, last ? (now - last) / 1000 : .016); last = now;
    const k = 1 - Math.exp(-dt * 7.5);              // glide toward the scroll position
    const kl = 1 - Math.exp(-dt * 4);
    const dp = target - cur, dlx = tx - lx, dly = ty - ly;
    cur += dp * k; lx += dlx * kl; ly += dly * kl;
    const moving = Math.abs(dp) > 1e-5 || Math.abs(dlx) + Math.abs(dly) > 1e-4;
    if (moving || dirty) { apply(cur); renderer.render(scene, camera); dirty = false; }
    if (moving) kick(); else last = 0;
  }
  function kick() { if (!raf && alive) raf = requestAnimationFrame(frame); }

  layout();
  return {
    set(p) { target = clamp(p); kick(); },
    look(x, y) { tx = x; ty = y; kick(); },
    size: layout,
    resize: size,
    get length() { return D; },
    destroy() { alive = false; cancelAnimationFrame(raf); disposables.forEach(d => d.dispose()); disposables = []; },
  };
}

window.Journey = { build };
