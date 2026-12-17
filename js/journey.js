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

   Each word of her line hangs in its own place along the path. The walk is ONE smooth path:
   the camera's pace eases down around the point where each word is read (more where a phrase
   ends, and at her name) and eases up between them, and it slows a long way into the landing.
   Scroll and camera never stop and start: only the pace changes, gently.

   Light haze hangs along the walls: soft clouds and motes of dust that swell and slip past the
   camera, so the eye feels the way forward. It is always drawn BEHIND the words, and thins out
   around the middle of the path where they hang.

   Journey.build(root, {first, last, words:[{t, lean}], tags, gate:{cue, label}, snap(), onLand(bool)})
   → { set(p 0..1), look(x, y -1..1), flip(bool), size(), resize(), screens, destroy() } */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const A = 300;            // half the corridor's width (world units)
const FAR = 2300;         // the fog is total this far ahead
const GAP = 440;          // distance between the words of her line
const READ = 330;         // a word is read at this distance
// the pace: around each reading point the scroll is spread wider (the camera goes slower) by this much,
// over about LINGER_W world units either side; the landing slows over its last LAND_W units
const LINGER = 1.4, LINGER_END = 2.4, LINGER_NAME = 2.4, LINGER_W = 160, LAND = 5, LAND_W = 1500;
const UNITS = 3000;       // world units of (weighted) walk per screen of scrolling
// side (-1 left of the path, 1 right) and height; neighbours never share a side
const SPOTS = [[-1, -.24], [1, .22], [-1, .34], [1, -.32], [-1, .05], [1, .4], [-1, -.4], [1, -.05]];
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

const REVEAL = 1700;      // ms: how long the walls and the haze take to come up around her name
const ALIVE = matchMedia('(hover: hover) and (pointer: fine)').matches;   // a computer: the haze drifts by itself (a phone saves its battery)
// the same haze every time
const seeded = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* three clouds, painted once: folded noise inside a soft round edge, white on nothing (the material gives the colour) */
let CLOUDS = null;
function clouds() {
  if (CLOUDS) return CLOUDS;
  const S = 192, rnd = seeded(7), N = 64, g = Float32Array.from({ length: N * N }, rnd);
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi), at = (i, j) => g[((j % N + N) % N) * N + (i % N + N) % N];
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  };
  const fbm = (x, y) => noise(x, y) * .5 + noise(x * 2.1, y * 2.1) * .27 + noise(x * 4.3, y * 4.3) * .15 + noise(x * 8.9, y * 8.9) * .08;
  CLOUDS = [0, 1, 2].map(n => {
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d'), im = c.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = i / S * 2 - 1, y = j / S * 2 - 1, ox = n * 17.3, w = fbm(x * 1.6 + ox, y * 1.6 + 5);
      const f = fbm(x * 1.5 + ox + w * 2.4, y * 2.1 + w * 1.8 + 9), edge = smooth(clamp(1 - Math.hypot(x, y)));
      const k = (j * S + i) * 4;
      im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = 255 * edge * smooth(clamp((f - .3) / .42));
    }
    c.putImageData(im, 0, 0); return cv;
  });
  return CLOUDS;
}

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

  let stations = [], WT = null, C, D = 0, items = [], disposables = [], gateD = 0, gateH = 0, fill = 0, gateParts = [];
  let haze = [], dust = null, born = -1e9, held = false, drawn = 0;   // born: when the walls began to come up; held: the camera waits
  let bare = false, flying = false;   // a fly-through: the tunnel only, her line's words left out
  let flipped = false, target = 0, cur = 0, lx = 0, ly = 0, tx = 0, ty = 0, last = 0, raf = 0, alive = true, dirty = true, landed = false, heat = 0;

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
    disposables.forEach(d => d.dispose()); disposables = []; items = []; haze = []; dust = null;
    // canvas colours are sRGB strings; three converts the background the same way
    scene.background = new THREE.Color(C.ink);
    scene.fog = new THREE.Fog(C.ink, 260, FAR);

    // ---- where things hang -------------------------------------------------
    let d = 430;
    const spots = [];
    spots.push({ t: o.first, x: -.36 * A, y: .2 * A, d, h: 150, align: 'left' });
    spots.push({ t: o.last, x: .36 * A, y: -.24 * A, d: d + 40, h: 150, align: 'right', lean: true });
    stations = [{ c: 0, n: 0 }];
    d += 1000;   // room after her name: the first word comes out of the dark slowly
    const W0 = root.clientWidth || innerWidth, H0 = root.clientHeight || innerHeight, asp = W0 / H0;
    const visH = 2 * READ * Math.tan(THREE.MathUtils.degToRad(fovOf(asp) / 2)), visW = visH * asp;
    const ends = new Set(); let k = 0;
    phrasesOf(o.words).forEach(ph => { k += ph.length; ends.add(k - 1); });   // the last word of each phrase
    o.words.forEach((w, i) => {
      const [side, y] = SPOTS[i % SPOTS.length];
      spots.push({ t: w.t, lean: w.lean, x: side * 14, y: y * A, d, h: w.lean ? 94 : 76, align: side < 0 ? 'right' : 'left', word: true, visW, first: i === 0 });
      stations.push({ c: d - READ, end: ends.has(i) });
      d += GAP;
    });
    d += 600;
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

    // ---- haze: clouds of light along the walls, and dust in the air ---------
    {
      const rnd = seeded(23), maps = clouds().map(c => tex(c)), small = W0 < 700;
      const paper = new THREE.Color(C.paper), accent = new THREE.Color(C.accent), warm = accent.clone().lerp(paper, .45);
      const tones = [accent, warm, paper, accent, warm];
      let a = .6;
      for (let z = 340, i = 0; z < wallEnd - 120; z += (small ? 230 : 165) * (.7 + rnd() * .6), i++) {
        a += 2.4 + rnd() * .9;                                  // around the path, never two in a row on one side
        const far = A * (.66 + rnd() * .3), w = A * (1.05 + rnd() * .9), tone = tones[i % tones.length];
        const m = new THREE.Mesh(plane(w, w * (.6 + rnd() * .35)), mat(maps[i % 3], { fog: false, blending: THREE.AdditiveBlending, color: tone }));
        m.renderOrder = .5;
        tube.add(m);
        haze.push({ m, d: z, x: Math.cos(a) * far, y: Math.sin(a) * far, o: (tone === paper ? .2 : .34) * (.75 + rnd() * .5), r: rnd() * 6.3, s: (rnd() - .5) * .07, ph: rnd() * 6.3 });
      }
      const n = Math.round(Lw / (small ? 22 : 12)), pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const t = rnd() * 6.3, q = A * (.3 + .66 * Math.sqrt(rnd()));
        pos[i * 3] = Math.cos(t) * q; pos[i * 3 + 1] = Math.sin(t) * q; pos[i * 3 + 2] = -(200 + rnd() * (wallEnd - 320));
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); disposables.push(geo);
      const dot = document.createElement('canvas'); dot.width = dot.height = 32;
      const dx = dot.getContext('2d'), dg = dx.createRadialGradient(16, 16, 0, 16, 16, 16);
      dg.addColorStop(0, 'rgba(255,255,255,1)'); dg.addColorStop(.3, 'rgba(255,255,255,.55)'); dg.addColorStop(1, 'rgba(255,255,255,0)');
      dx.fillStyle = dg; dx.fillRect(0, 0, 32, 32);
      const pm = new THREE.PointsMaterial({ map: tex(dot), color: warm, size: 4.2, sizeAttenuation: true, transparent: true, depthWrite: false, fog: true, blending: THREE.AdditiveBlending });
      disposables.push(pm);
      dust = new THREE.Points(geo, pm); dust.renderOrder = .5; dust.frustumCulled = false; tube.add(dust);
    }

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
    // how much two words cover each other on the screen, summed over the stretch where both show:
    // a is the nearer word, b the next; seen from the camera with a from 420 down to 100 units away
    let prevWord = null;
    const overlap = (a, b) => {
      let sum = 0;
      for (const da of [420, 340, 260, 190, 130, 90]) {
        const db = da + (b.d - a.d);
        if (db > 860) continue;                     // the next word is still in the dark
        const air = .05;                            // a little air between them (about 3% of the screen)
        const ox = Math.min(a.x1 / da, b.x1 / db) - Math.max(a.x0 / da, b.x0 / db) + air;
        const oy = Math.min(a.y1 / da, b.y1 / db) - Math.max(a.y0 / da, b.y0 / db) + air;
        if (ox > 0 && oy > 0) sum += ox * oy;
      }
      return sum;
    };
    for (const s of spots) {
      if (!s.t) continue;
      const fs = 220, pad = fs * .25;
      const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
      const font = `${s.lean ? 'italic ' : ''}400 ${fs}px ${C.display}`;
      ctx.font = font;
      cv.width = Math.max(4, Math.ceil(ctx.measureText(s.t).width + pad * 2)); cv.height = Math.ceil(fs * 1.25);
      ctx.font = font; ctx.textBaseline = 'middle';
      ctx.fillStyle = s.lean ? C.accent : C.paper;
      if (s.word) { ctx.shadowColor = C.ink; ctx.shadowBlur = fs * .1; }   // a thin dark edge keeps it off the lettered walls
      ctx.fillText(s.t, pad, cv.height * .52);
      let h = s.h, ww = h * (cv.width / cv.height);
      if (s.word) {
        // a narrow screen: a word too long for its side of the path moves to the middle, and shrinks if it must
        const inked = ww * (1 - 2 * pad / cv.width);
        if (inked > s.visW / 2 - 24) { s.align = 'center'; s.x = 0; }
        const fit = Math.min(1, s.visW * .88 / inked); h *= fit; ww *= fit;
      }
      const m = new THREE.Mesh(plane(ww, h), mat(tex(cv)));
      const off = pad * h / cv.height;
      const cx = s.align === 'left' ? s.x + ww / 2 - off : s.align === 'right' ? s.x - ww / 2 + off : 0;
      if (s.word) {
        // a word must never sit behind the one before it: look at the two as the camera does while
        // the first one passes, and if they would cover each other move this one to a free height
        const box = y => ({ x0: cx - ww / 2 + off, x1: cx + ww / 2 - off, y0: y - h * .34, y1: y + h * .34, d: s.d });
        const tries = [s.y, -s.y, .4 * A, -.4 * A, .28 * A, -.28 * A, .14 * A, -.14 * A, 0];
        if (prevWord) {
          let best = s.y, least = Infinity;
          for (const y of tries) { const o = overlap(prevWord, box(y)); if (o < least) { least = o; best = y; } if (o === 0) break; }
          s.y = best;
        }
        prevWord = box(s.y);
      }
      m.position.set(cx, s.y, -s.d); m.renderOrder = 1;   // over the haze, always
      path.add(m);
      const it = { m, d: s.d, word: !!s.word, far: s.first ? [1350, 950] : [880, 470] };   // where a word starts to surface, and over how long
      if (!s.word) {
        // her name: the same letters in each other's colour, for the moment the walk is started
        const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height;
        const x2 = c2.getContext('2d'); x2.font = font; x2.textBaseline = 'middle';
        x2.fillStyle = s.lean ? C.paper : C.accent; x2.fillText(s.t, pad, c2.height * .52);
        it.maps = [m.material.map, tex(c2)];
        if (flipped) m.material.map = it.maps[1];
      }
      items.push(it);
    }

    // the page at the end is built in size(): its shape follows the screen

    size(true);
    apply(cur);
    dirty = true; kick();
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
    // the pace along the whole walk: scroll needed per unit of distance = 1 + a smooth bump at
    // each reading point + a long rise into the landing. Its running sum maps scroll to distance.
    const N = 2000, reads = stations.map(st => ({ x: st.c, k: st.c === 0 ? LINGER_NAME : st.end ? LINGER_END : LINGER }));
    const L0 = D - LAND_W;
    WT = new Float32Array(N + 1);
    for (let k = 1; k <= N; k++) {
      const x = (k - .5) / N * D;
      let w = 1;
      for (const r of reads) { const u = (x - r.x) / LINGER_W; if (u > -4 && u < 4) w += r.k * Math.exp(-u * u); }
      if (x > L0) { const u = (x - L0) / LAND_W; w += LAND * u * u * (3 - 2 * u); }
      WT[k] = WT[k - 1] + w * D / N;
    }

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

  // where the camera is for a scroll position: invert the running sum of the pace
  function walk(p) {
    if (!WT) return { z: p * D, land: 0 };
    const N = WT.length - 1, want = clamp(p) * WT[N];
    let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (WT[m] < want) lo = m; else hi = m; }
    const z = (lo + (want - WT[lo]) / Math.max(1e-6, WT[hi] - WT[lo])) / N * D;
    return { z, land: clamp((z - (D - LAND_W)) / LAND_W) };
  }
  function apply(p) { applyW(walk(p)); }
  function applyW(w) {
    const z = -w.z;
    const still = 1 - smooth(w.land);
    camera.position.set(0, 0, z);
    camera.rotation.set(-ly * .07 * still, -lx * .09 * still, 0);   // the gaze settles straight ahead to land
    tube.rotation.z = (w.z / Math.max(1, D)) * -Math.PI / 2;      // the corridor turns a full quarter as you travel: walls become floor and ceiling
    const now = performance.now(), up = smooth(clamp((now - born) / REVEAL)), t = now / 1000;
    for (const m of tube.children) if (!m.isPoints && m.renderOrder === 0) m.material.opacity = up;
    const air = up * smooth(clamp((w.z - 4) / 380));   // no haze at all at the opening: it gathers as the way in begins
    if (dust) { dust.material.opacity = .62 * air; dust.visible = air > .003; }
    for (const c of haze) {
      const ahead = c.d + z;   // comes out of the dark, swells, and lets go before it touches the lens
      const op = c.o * air * smooth(clamp((ahead - 50) / 260)) * smooth(clamp((1900 - ahead) / 1100));
      c.m.visible = op > .003; if (!c.m.visible) continue;
      c.m.material.opacity = op;
      c.m.position.set(c.x + Math.sin(t * .11 + c.ph) * 16, c.y + Math.cos(t * .09 + c.ph) * 12, -c.d);
      c.m.rotation.z = c.r + t * c.s;
    }
    const gd = gateD + z;                           // how far the page is
    // the page grows slowly out of the dark over the whole end of the corridor, and the light sinks as it comes
    const sn = clamp((2600 - gd) / Math.max(1, 2600 - fill - 60)), seen = sn * sn * (3 - 2 * sn);
    const lo = clamp((gd - fill - 40) / Math.max(1, 1700 - fill)), lightOut = lo * lo * (3 - 2 * lo);   // full until ~1700 away, out just before the page fills the screen
    for (const it of items) {
      if (it.light) {
        it.m.position.set(0, 0, Math.max(z - 2700, -gateD - 900)); it.m.material.opacity = lightOut * clamp((-z - 180) / 440); it.m.visible = it.m.material.opacity > .002;
        it.m.scale.setScalar(1 + heat * .8); it.m.material.color.setScalar(1 + heat * 1.8);   // show night: the light burns hotter as curtain time comes
        continue;
      }   // the light only comes up once her name has passed
      if (it.frame) { it.m.visible = false; continue; }   // no frame around the page
      if (it.gate) { it.m.material.opacity = seen; it.m.visible = seen > .002; continue; }
      if (bare && it.word) { it.m.visible = false; continue; }
      const dist = it.d + z;                        // how far ahead of the camera
      // fade out just before it reaches us, so nothing ever slices through the lens
      const near = clamp((dist - (it.gate ? 10 : 40)) / (it.gate ? 90 : 170));
      // words wait in the dark until they are next: a word only surfaces as the one before it is passing
      const [f0, fl] = it.far || [880, 470], fr = clamp((f0 - dist) / fl), far = it.gate ? 1 : fr * fr * (3 - 2 * fr);
      const o = near * far;
      it.m.material.opacity = o;
      it.m.visible = o > .002;
    }
  }

  function frame(now) {
    raf = 0;
    if (!alive || flying) return;   // a fly-through draws its own frames
    const dt = Math.min(.05, last ? (now - last) / 1000 : .016); last = now;
    const k = held ? 0 : 1 - Math.exp(-dt * 7.5);   // glide toward the scroll position
    const kl = held ? 0 : 1 - Math.exp(-dt * 4);
    const dp = target - cur, dlx = tx - lx, dly = ty - ly;
    cur += dp * k; lx += dlx * kl; ly += dly * kl;
    const moving = Math.abs(dp) > 1e-5 || Math.abs(dlx) + Math.abs(dly) > 1e-4;
    const l = cur > .9995, coming = now - born < REVEAL + 100, drift = ALIVE && !l && walk(cur).z > 4;
    // at rest the haze still drifts, at half the pace of the screen
    if (moving || dirty || coming || (drift && now - drawn > 30)) { apply(cur); renderer.render(scene, camera); dirty = false; drawn = now; }
    if (moving || coming || drift) kick(); else last = 0;
    if (l !== landed) { landed = l; o.onLand && o.onLand(l); }
  }
  function kick() { if (!raf && alive) raf = requestAnimationFrame(frame); }

  layout();
  return {
    // the first moment: only her name, the camera straight ahead and still, exactly like the name the page drew.
    // release() lets the camera follow the mouse and the scroll, and the walls and the haze come up around her
    arrive() { held = true; born = Infinity; lx = ly = 0; cur = 0; apply(0); renderer.render(scene, camera); },
    release() { if (!held) return; held = false; born = performance.now(); last = 0; kick(); },
    set(p) { target = clamp(p); kick(); },
    look(x, y) { tx = x; ty = y; kick(); },
    heat(h) { h = clamp(h); if (Math.abs(h - heat) < .002) return; heat = h; dirty = true; kick(); },
    size: layout,
    resize: size,
    snap() { size(true); },                      // the page changed: copy it again
    get screens() { return WT ? Math.max(4.5, WT[WT.length - 1] / UNITS) : 6; },   // the walk, in screens of scrolling
    flip(on) { on = !!on; if (on === flipped) return; flipped = on; for (const it of items) if (it.maps) { it.m.material.map = it.maps[on ? 1 : 0]; it.m.material.needsUpdate = true; } dirty = true; kick(); },
    jump(p) { cur = target = clamp(p); apply(cur); renderer.render(scene, camera); const l = cur > .9995; if (l !== landed) { landed = l; o.onLand && o.onLand(l); } },   // be at p at once, no glide
    // fly the tunnel by itself, at an even pace in distance (no lingering: the words are not shown),
    // gathering speed at the start and settling onto the page at the end; done() once landed
    fly(dur, done) {
      if (flying) return;
      const z0 = walk(cur).z, t0 = performance.now();
      const a = .14, b = .34, v = 1 / (1 - a / 2 - b / 2);
      const ease = t => (t < a ? v * t * t / (2 * a) : t < 1 - b ? v * (t - a / 2) : 1 - v * (1 - t) * (1 - t) / (2 * b));
      bare = true; flying = true;
      const end = () => {
        if (!flying) return; flying = false; bare = false;
        cur = target = 1; apply(1); renderer.render(scene, camera);
        if (!landed) { landed = true; o.onLand && o.onLand(true); }
        done && done();
      };
      const step = now => {
        if (!alive || !flying) return;
        const t = clamp((now - t0) / (dur * 1000)), z = z0 + (D - z0) * ease(t);
        applyW({ z, land: clamp((z - (D - LAND_W)) / LAND_W) }); renderer.render(scene, camera);
        if (t < 1) requestAnimationFrame(step); else end();
      };
      requestAnimationFrame(step);
      setTimeout(end, (dur + 2.5) * 1000);   // never left hanging if frames stop
    },
    get flying() { return flying; },
    finish() { cur = target = 1; apply(1); renderer.render(scene, camera); if (!landed) { landed = true; o.onLand && o.onLand(true); } },   // scrolled past the end: be there at once
    destroy() { alive = false; cancelAnimationFrame(raf); disposables.forEach(d => d.dispose()); disposables = []; },
  };
}

window.Journey = { build };
