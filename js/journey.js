/* The opening journey, drawn with WebGL (three.js) so it stays fluid.
   A square corridor whose walls, floor and ceiling are lines of her words; her name hangs
   at the entrance, each word of her line hangs along the path, and a doorway with the
   first section's heading waits at the end. Real fog swallows the distance.

   Everything is painted once into textures; scrolling only moves the camera, and the camera
   glides toward the scroll position every frame, so motion never steps or flickers.

   The corridor ends, the dark opens, and far ahead hangs a lit page: a copy of the first
   section's top (cue + heading), drawn from the real page (o.snap). The camera slows and
   lands on it until it fills the screen exactly, then hands over: o.onLand(true) tells the
   page to hide the scene, and the real section is waiting underneath, pixel for pixel.

   Her line is not read word by word in passing: it is cut into short phrases, and the walk is
   a row of STATIONS. At each one the camera rests (drifting a little) in front of one phrase,
   large and centred, with the next one still in the dark; between them it glides.

   Journey.build(root, {first, last, words:[{t, lean}], tags, gate:{cue, label}, snap(), onLand(bool)})
   → { set(p 0..1), look(x, y -1..1), size(), resize(), screens, stops(), destroy() } */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const A = 300;            // half the corridor's width (world units)
const FAR = 2300;         // the fog is total this far ahead
const PGAP = 760;         // distance between two phrases: the next is still in the dark while one is read
const READ = 330;         // a phrase is read at this distance
// the walk in screens of scrolling: a rest at the start, a glide and a rest per phrase, the landing
const W_START = .35, W_GLIDE = .45, W_REST = .32, W_WORD = .075, W_LAND = .85, DRIFT = 26;
const fovOf = aspect => (aspect < .8 ? 84 : 72);   // tall phones: a slightly wider lens keeps the corridor
// her line in short phrases: a break after punctuation, or before "og/sem/en…" once a phrase is long enough
const JOIN = /^(og|sem|en|eða|að|þar|því|þegar|ef|til|með|um)$/i;
function phrasesOf(words) {
  const out = []; let cur = [];
  words.forEach((w, i) => {
    const next = words[i + 1];
    cur.push(w);
    const n = cur.length, punct = /[,.;:!?—–]$/.test(w.t);
    if (!next || (punct && n >= 2) || (n >= 4 && JOIN.test(next.t)) || n >= 6) { out.push(cur); cur = []; }
  });
  if (out.length > 1 && out[out.length - 1].length === 1) out[out.length - 2].push(...out.pop());
  return out;
}
const smooth = u => u * u * (3 - 2 * u);
const sine = u => .5 - Math.cos(Math.PI * u) / 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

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

  let stations = [], SEG = [], TOTAL = 1, C, D = 0, items = [], disposables = [], gateD = 0, gateH = 0, fill = 0, gateParts = [];
  let target = 0, cur = 0, lx = 0, ly = 0, tx = 0, ty = 0, last = 0, raf = 0, alive = true, dirty = true, landed = false, heat = 0;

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
    stations = [{ c: 0, n: 0 }];
    d += 720;
    const W0 = root.clientWidth || innerWidth, H0 = root.clientHeight || innerHeight, asp = W0 / H0;
    const visH = 2 * READ * Math.tan(THREE.MathUtils.degToRad(fovOf(asp) / 2)), visW = visH * asp;
    const lineW = visH * (asp < .8 ? .072 : .112);          // one line of a phrase, in world units
    const phrases = phrasesOf(o.words);
    phrases.forEach((ph, i) => {
      spots.push({ phrase: ph, d, lineW, maxW: visW * (asp < .8 ? .86 : .8), y: (i % 2 ? -1 : 1) * visH * .03 });
      stations.push({ c: d - READ, n: ph.length });
      d += PGAP;
    });
    d -= PGAP - 600;
    const wallEnd = d + 500;                 // the corridor ends here and opens into the dark
    gateD = wallEnd + 700;                   // the page hangs just past the mouth, larger than it
    const Lw = wallEnd + 200;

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
      if (s.phrase) { items.push(phrasePlane(s)); continue; }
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

    // the page at the end is built in size(): its shape follows the screen

    size(true);
    apply(cur);
    dirty = true; kick();
  }

  // a phrase: its words in her type, wrapped to fit the screen, centred, italic accent for *lean* words
  function phrasePlane(s) {
    const fs = 180, LH = fs * 1.22, pad = fs * .9;
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    const fontOf = w => `${w.lean ? 'italic ' : ''}400 ${fs}px ${C.display}`;
    ctx.font = fontOf({}); const space = ctx.measureText(' ').width;
    const wd = s.phrase.map(w => { ctx.font = fontOf(w); return ctx.measureText(w.t).width; });
    const maxPx = s.maxW / s.lineW * LH;
    const lines = [[]]; let lw = 0;
    s.phrase.forEach((w, i) => {
      const add = (lines[lines.length - 1].length ? space : 0) + wd[i];
      if (lines[lines.length - 1].length && lw + add > maxPx) { lines.push([]); lw = 0; }
      lines[lines.length - 1].push(i); lw += (lines[lines.length - 1].length > 1 ? space : 0) + wd[i];
    });
    const widths = lines.map(l => l.reduce((a, i, k) => a + wd[i] + (k ? space : 0), 0));
    const maxLine = Math.max(...widths);
    cv.width = Math.ceil(maxLine + pad * 2); cv.height = Math.ceil(lines.length * LH + pad * 2);
    ctx.textBaseline = 'middle';
    // a soft pool of dark behind the words, so the lettered walls never read through them
    const halo = ctx.createRadialGradient(cv.width / 2, cv.height / 2, 0, cv.width / 2, cv.height / 2, cv.width / 2);
    halo.addColorStop(0, rgba(C.ink, .8)); halo.addColorStop(.72, rgba(C.ink, .6)); halo.addColorStop(1, rgba(C.ink, 0));
    ctx.save(); ctx.setTransform(1, 0, 0, cv.height / cv.width, 0, 0); ctx.fillStyle = halo; ctx.fillRect(0, 0, cv.width, cv.width); ctx.restore();   // an ellipse filling the canvas
    ctx.shadowColor = C.ink; ctx.shadowBlur = fs * .35;
    lines.forEach((l, r) => {
      let x = (cv.width - widths[r]) / 2;
      const y = pad + LH * (r + .54);
      l.forEach(i => { const w = s.phrase[i]; ctx.font = fontOf(w); ctx.fillStyle = w.lean ? C.accent : C.paper; ctx.fillText(w.t, x, y); x += wd[i] + space; });
    });
    ctx.shadowBlur = 0;
    let h = s.lineW * cv.height / LH, ww = h * cv.width / cv.height;
    const fit = Math.min(1, s.maxW / (ww * (maxLine / cv.width)));   // one long word on a narrow screen: smaller
    h *= fit; ww *= fit;
    const m = new THREE.Mesh(plane(ww, h), mat(tex(cv)));
    m.position.set(0, s.y, -s.d);
    path.add(m);
    return { m, d: s.d };
  }

  let gW = 0, gH = 0, gT = 0;
  function size(now) {
    const W = root.clientWidth || innerWidth, H = root.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, W < 700 ? 1.6 : 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const wasTall = camera.fov === 84;
    camera.fov = fovOf(W / H);
    camera.updateProjectionMatrix();
    if (now !== true && gW && wasTall !== (camera.fov === 84)) { layout(); return; }   // turned between portrait and landscape: the phrases wrap anew
    // the page copy is a screen-sized texture: rebuild it at once on layout, and once a resize settles
    clearTimeout(gT);
    if (now === true) { gW = W; gH = H; buildGate(W, H); }
    else if (W !== gW || H !== gH) gT = setTimeout(() => { gW = W; gH = H; buildGate(W, H); dirty = true; kick(); }, 160);
    dirty = true; kick();
  }

  // ---- the page at the end ---------------------------------------------------
  // drawn at screen resolution from the real section (o.snap), so the last frame IS the page
  function buildGate(W, H) {
    gateParts.forEach(m => { path.remove(m); m.geometry.dispose(); m.material.map && m.material.map.dispose(); m.material.dispose(); });
    items = items.filter(it => !it.gate && !it.frame); gateParts = [];
    const aspect = W / H;
    gateH = 2 * A * 1.25;
    fill = (gateH / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));   // distance at which it fills the screen
    D = gateD - fill;
    // the walk: rest at the start, then for each phrase a glide and a rest in front of it, then the landing
    SEG = []; let at = 0;
    const seg = (kind, w, a, b) => { SEG.push({ kind, w, a, b, p0: at }); at += w; };
    seg('rest', W_START, 0, DRIFT);
    let c = DRIFT;
    stations.slice(1).forEach(st => {
      seg('glide', W_GLIDE, c, st.c - DRIFT);
      seg('rest', W_REST + W_WORD * st.n, st.c - DRIFT, st.c + DRIFT);
      c = st.c + DRIFT;
    });
    seg('land', W_LAND, c, D);
    TOTAL = at;
    SEG.forEach(s => { s.p0 /= TOTAL; s.p1 = s.p0 + s.w / TOTAL; });

    const maxT = renderer.capabilities.maxTextureSize || 4096;
    const r = Math.min(Math.min(devicePixelRatio || 1, 2), maxT / W, maxT / H);
    const cv = document.createElement('canvas'), x = cv.getContext('2d');
    cv.width = Math.round(W * r); cv.height = Math.round(H * r);
    x.scale(cv.width / W, cv.height / H);
    const S = o.snap ? o.snap() : null;
    x.fillStyle = (S && S.bg) || C.ink; x.fillRect(0, 0, W, H);
    if (S) {
      for (const l of S.rules) { x.fillStyle = l.color; x.fillRect(l.x1, l.y, l.x2 - l.x1, l.h); }
      for (const t of S.text) {
        x.font = t.font; x.fillStyle = t.color;
        if ('letterSpacing' in x) x.letterSpacing = t.ls;
        const m = x.measureText(t.t);
        const asc = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent, desc = m.fontBoundingBoxDescent || m.actualBoundingBoxDescent;
        x.fillText(t.t, t.x, t.y + (t.h - (asc + desc)) / 2 + asc);
      }
    } else {                                     // before the page exists: the old doorway lettering
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = C.accent; x.font = `500 ${Math.round(H * .03)}px ${C.mono}`; x.fillText((o.gate.cue || '').split('').join(' '), W / 2, H * .4);
      x.fillStyle = C.paper; x.font = `400 ${Math.round(Math.min(W * .16, H * .2))}px ${C.display}`; x.fillText(o.gate.label || '', W / 2, H * .55);
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const gate = new THREE.Mesh(new THREE.PlaneGeometry(gateH * aspect, gateH), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
    gate.position.set(0, 0, -gateD); gate.renderOrder = 2;
    path.add(gate); gateParts.push(gate); items.push({ m: gate, gate: true });

    // a glowing edge that marks the page while it is far away, and lets go as you land
    const fw = 1280, fh = Math.round(fw / aspect * (1200 / 1280) + 80), fc = document.createElement('canvas'), f = fc.getContext('2d');
    fc.width = fw; fc.height = fh;
    f.shadowColor = C.accent; f.shadowBlur = 36; f.strokeStyle = C.accent; f.lineWidth = 5;
    f.strokeRect(40, 40, fw - 80, fh - 80); f.strokeRect(40, 40, fw - 80, fh - 80);
    const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(gateH * aspect * fw / (fw - 80), gateH * fh / (fh - 80)), new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    frame.position.set(0, 0, -gateD + 1); frame.renderOrder = 3;
    path.add(frame); gateParts.push(frame); items.push({ m: frame, frame: true });
  }

  // where the camera is for a scroll position: rests drift evenly, glides ease in and out,
  // the landing starts gently and slows a long way into the page
  function walk(p) {
    const s = SEG.find(x => p <= x.p1) || SEG[SEG.length - 1];
    if (!s) return { z: p * D, land: 0 };
    const u = clamp((p - s.p0) / Math.max(1e-6, s.p1 - s.p0));
    const f = s.kind === 'rest' ? u : s.kind === 'glide' ? sine(u) : 1 - (1 - Math.pow(u, 1.5)) ** 3;
    return { z: s.a + (s.b - s.a) * f, land: s.kind === 'land' ? u : 0 };
  }
  function apply(p) {
    const w = walk(p), z = -w.z;
    const still = 1 - smooth(w.land);
    camera.position.set(0, 0, z);
    camera.rotation.set(-ly * .07 * still, -lx * .09 * still, 0);   // the gaze settles straight ahead to land
    tube.rotation.z = (w.z / Math.max(1, D)) * -Math.PI / 2;      // the corridor turns a full quarter as you travel: walls become floor and ceiling
    const gd = gateD + z;                           // how far the page is
    // the page grows slowly out of the dark over the whole end of the corridor, and the light sinks as it comes
    const sn = clamp((2600 - gd) / Math.max(1, 2600 - fill - 60)), seen = sn * sn * (3 - 2 * sn);
    const lo = clamp((gd - fill - 80) / Math.max(1, 2500 - fill)), lightOut = lo * lo * (3 - 2 * lo);
    for (const it of items) {
      if (it.light) {
        it.m.position.set(0, 0, Math.max(z - 2700, -gateD - 900)); it.m.material.opacity = lightOut * clamp((-z - 180) / 440); it.m.visible = it.m.material.opacity > .002;
        it.m.scale.setScalar(1 + heat * .8); it.m.material.color.setScalar(1 + heat * 1.8);   // show night: the light burns hotter as curtain time comes
        continue;
      }   // the light only comes up once her name has passed
      if (it.frame) { it.m.visible = false; continue; }   // no frame around the page
      if (it.gate) { it.m.material.opacity = seen; it.m.visible = seen > .002; continue; }
      const dist = it.d + z;                        // how far ahead of the camera
      // fade out just before it reaches us, so nothing ever slices through the lens
      const near = clamp((dist - (it.gate ? 10 : 40)) / (it.gate ? 90 : 170));
      // words wait in the dark until they are next: a word only surfaces as the one before it is passing
      const fr = clamp((880 - dist) / 470), far = it.gate ? 1 : fr * fr * (3 - 2 * fr);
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
    const l = cur > .9995;
    if (l !== landed) { landed = l; o.onLand && o.onLand(l); }
  }
  function kick() { if (!raf && alive) raf = requestAnimationFrame(frame); }

  layout();
  return {
    set(p) { target = clamp(p); kick(); },
    look(x, y) { tx = x; ty = y; kick(); },
    heat(h) { h = clamp(h); if (Math.abs(h - heat) < .002) return; heat = h; dirty = true; kick(); },
    size: layout,
    resize: size,
    snap() { size(true); },                      // the page changed: copy it again
    get screens() { return TOTAL; },              // the walk, in screens of scrolling
    stops() { return SEG.map(s => ({ kind: s.kind, p0: s.p0, p1: s.p1 })); },   // rests, glides and the landing, as shares of the walk
    finish() { cur = target = 1; apply(1); renderer.render(scene, camera); if (!landed) { landed = true; o.onLand && o.onLand(true); } },   // scrolled past the end: be there at once
    destroy() { alive = false; cancelAnimationFrame(raf); disposables.forEach(d => d.dispose()); disposables = []; },
  };
}

window.Journey = { build };
