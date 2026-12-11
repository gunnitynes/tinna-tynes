/* Baksviðs — the ground plan's own things: about thirty top-down symbols drawn the same way every
   time (thin lines on a pale shape, like a stage manager's plan), and a first plan read from a scene
   without asking anyone: the props in {…} and the words in the stage directions (borð, stóll, dyr,
   gluggi …) become pieces; the characters in the scene stand where the text puts them, and move
   on the lines where a direction moves them. Gemini (ask.js stagePlan) can arrange the same pieces
   better; either way it is a suggestion she takes or leaves. */
import * as F from './fountain.js?v=20261211l';

/* each symbol: its name, the words that call for it, its size on the plan (1 unit ≈ 2 cm at 1:50),
   where it goes (wall: along the back; seat: around a table; big: the middle), and its lines.
   The lines are drawn in a box w×h centred on 0,0. */
const R = (x, y, w, h, rx = 0) => ['rect', { x, y, width: w, height: h, rx }];
const C = (cx, cy, r) => ['circle', { cx, cy, r }];
const P = d => ['path', { d }];
const L2 = (x1, y1, x2, y2) => P(`M${x1} ${y1}L${x2} ${y2}`);
export const SYMS = {
  table:    { is: 'Borð', en: 'Table', w: 200, h: 100, zone: 'big', words: ['borð', 'eldhúsborð', 'matarborð', 'table'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 4)] },
  round:    { is: 'Hringborð', en: 'Round table', w: 120, h: 120, zone: 'big', words: ['hringborð', 'kaffiborð', 'round table'], lines: (w) => [C(0, 0, w / 2)] },
  chair:    { is: 'Stóll', en: 'Chair', w: 54, h: 54, zone: 'seat', words: ['stól', 'stóll', 'stólinn', 'stólar', 'chair'], lines: (w, h) => [R(-w / 2, -h / 2 + 10, w, h - 10, 3), R(-w / 2, -h / 2, w, 10, 2)] },
  armchair: { is: 'Hægindastóll', en: 'Armchair', w: 90, h: 86, zone: 'seat', words: ['hægindastól', 'armchair'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 8), R(-w / 2 + 14, -h / 2 + 18, w - 28, h - 22, 4)] },
  sofa:     { is: 'Sófi', en: 'Sofa', w: 230, h: 90, zone: 'big', words: ['sófi', 'sófa', 'sófann', 'sófanum', 'sofa', 'couch'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 8), R(-w / 2 + 16, -h / 2 + 22, w - 32, h - 26, 4), L2(0, -h / 2 + 22, 0, h / 2 - 4)] },
  bed:      { is: 'Rúm', en: 'Bed', w: 160, h: 210, zone: 'big', words: ['rúm', 'rúmið', 'rúminu', 'bed'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 4), R(-w / 2 + 14, -h / 2 + 12, w / 2 - 22, 36, 6), R(w / 2 - w / 2 + 8, -h / 2 + 12, w / 2 - 22, 36, 6), L2(-w / 2, -h / 2 + 70, w / 2, -h / 2 + 70)] },
  night:    { is: 'Náttborð', en: 'Bedside table', w: 50, h: 50, zone: 'side', words: ['náttborð', 'nightstand'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 3), C(0, 0, 8)] },
  desk:     { is: 'Skrifborð', en: 'Desk', w: 160, h: 80, zone: 'big', words: ['skrifborð', 'desk'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 3), R(-w / 2 + 8, -h / 2 + 8, 40, h - 16, 2)] },
  bench:    { is: 'Bekkur', en: 'Bench', w: 200, h: 46, zone: 'big', words: ['bekk', 'bekkur', 'bekknum', 'bench'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 4), L2(-w / 2 + 20, 0, w / 2 - 20, 0)] },
  wardrobe: { is: 'Skápur', en: 'Cupboard', w: 140, h: 60, zone: 'wall', words: ['skáp', 'skápur', 'skápinn', 'fataskáp', 'cupboard', 'wardrobe'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 2), L2(-w / 2, -h / 2, w / 2, h / 2), L2(w / 2, -h / 2, -w / 2, h / 2)] },
  shelf:    { is: 'Bókahilla', en: 'Bookshelf', w: 180, h: 36, zone: 'wall', words: ['hill', 'bókahill', 'bækur', 'shelf', 'bookcase'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 2), ...[-.25, 0, .25].map(f => L2(w * f, -h / 2, w * f, h / 2))] },
  stove:    { is: 'Eldavél', en: 'Stove', w: 76, h: 66, zone: 'wall', words: ['eldavél', 'pott', 'stove', 'cooker'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 3), C(-17, -14, 10), C(17, -14, 10), C(-17, 16, 10), C(17, 16, 10)] },
  sink:     { is: 'Vaskur', en: 'Sink', w: 100, h: 60, zone: 'wall', words: ['vask', 'vaskur', 'vaskinn', 'sink'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 3), R(-w / 2 + 14, -h / 2 + 12, w - 28, h - 22, 14), C(0, -h / 2 + 7, 3)] },
  fridge:   { is: 'Ísskápur', en: 'Fridge', w: 72, h: 70, zone: 'wall', words: ['ísskáp', 'fridge'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 3), L2(-w / 2, h / 2 - 12, w / 2, h / 2 - 12)] },
  piano:    { is: 'Píanó', en: 'Piano', w: 150, h: 64, zone: 'wall', words: ['píanó', 'flygil', 'piano'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 3), ...Array.from({ length: 9 }, (_, i) => L2(-w / 2 + 12 + i * (w - 24) / 8, h / 2 - 18, -w / 2 + 12 + i * (w - 24) / 8, h / 2))] },
  fireplace:{ is: 'Arinn', en: 'Fireplace', w: 130, h: 50, zone: 'wall', words: ['arin', 'arinn', 'fireplace'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 2), P(`M${-w / 4} ${h / 2}L${-w / 4} 0Q0 ${-h / 2 + 6} ${w / 4} 0L${w / 4} ${h / 2}`)] },
  tv:       { is: 'Sjónvarp', en: 'Television', w: 110, h: 24, zone: 'wall', words: ['sjónvarp', 'skjá', 'television', 'tv'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 2), L2(-w / 2 + 8, h / 2 - 6, w / 2 - 8, h / 2 - 6)] },
  lamp:     { is: 'Lampi', en: 'Lamp', w: 44, h: 44, zone: 'side', words: ['lamp', 'lampi', 'standlamp', 'ljósið yfir', 'lamp'], lines: (w) => [C(0, 0, w / 2), L2(-w / 2 + 6, 0, w / 2 - 6, 0), L2(0, -w / 2 + 6, 0, w / 2 - 6)] },
  window:   { is: 'Gluggi', en: 'Window', w: 170, h: 20, zone: 'wall', words: ['glugg', 'window'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 0), L2(-w / 2, 0, w / 2, 0), L2(0, -h / 2, 0, h / 2)] },
  doorway:  { is: 'Dyr', en: 'Door', w: 90, h: 90, zone: 'edge', words: [], lines: (w, h) => [L2(-w / 2, h / 2, w / 2, h / 2), L2(-w / 2, h / 2, -w / 2, -h / 2), P(`M${-w / 2} ${-h / 2}A${w} ${h} 0 0 1 ${w / 2} ${h / 2}`)] },
  stairs:   { is: 'Stigi', en: 'Stairs', w: 90, h: 180, zone: 'edge', words: ['stig', 'tröpp', 'stairs', 'steps'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 2), ...Array.from({ length: 7 }, (_, i) => L2(-w / 2, -h / 2 + (i + 1) * h / 8, w / 2, -h / 2 + (i + 1) * h / 8)), P(`M0 ${h / 2 - 10}L0 ${-h / 2 + 14}M-8 ${-h / 2 + 24}L0 ${-h / 2 + 12}L8 ${-h / 2 + 24}`)] },
  platform: { is: 'Pallur', en: 'Platform', w: 260, h: 140, zone: 'big', words: ['pall', 'pallur', 'svið á sviðinu', 'platform', 'rostrum'], lines: (w, h) => [['rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 2, 'stroke-dasharray': '10 6' }]] },
  rug:      { is: 'Teppi', en: 'Rug', w: 220, h: 140, zone: 'floor', words: ['teppi', 'mott', 'rug', 'carpet'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 6), R(-w / 2 + 12, -h / 2 + 12, w - 24, h - 24, 4)] },
  box:      { is: 'Kassi', en: 'Box', w: 60, h: 60, zone: 'side', words: ['kass', 'koffort', 'ferðatösk', 'tösk', 'box', 'trunk', 'suitcase'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 2), L2(-w / 2, -h / 2, w / 2, h / 2)] },
  barrel:   { is: 'Tunna', en: 'Barrel', w: 56, h: 56, zone: 'side', words: ['tunn', 'barrel'], lines: (w) => [C(0, 0, w / 2), C(0, 0, w / 2 - 9)] },
  tree:     { is: 'Tré', en: 'Tree', w: 140, h: 140, zone: 'floor', words: ['tré', 'tréð', 'trjá', 'skóg', 'tree'], lines: (w) => [P(Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2, b = (i + 1) / 9 * Math.PI * 2, r = w / 2; return `${i ? '' : `M${Math.cos(a) * r} ${Math.sin(a) * r}`}Q${Math.cos((a + b) / 2) * r * 1.18} ${Math.sin((a + b) / 2) * r * 1.18} ${Math.cos(b) * r} ${Math.sin(b) * r}`; }).join('') + 'Z'), C(0, 0, 8)] },
  bush:     { is: 'Runni', en: 'Bush', w: 80, h: 70, zone: 'floor', words: ['runn', 'blóm', 'plant', 'bush', 'flower'], lines: (w, h) => [P(`M${-w / 2} 0Q${-w / 2} ${-h / 2} 0 ${-h / 2}Q${w / 2} ${-h / 2} ${w / 2} 0Q${w / 2} ${h / 2} 0 ${h / 2}Q${-w / 2} ${h / 2} ${-w / 2} 0Z`), C(-10, -6, 6), C(12, 6, 6)] },
  car:      { is: 'Bíll', en: 'Car', w: 200, h: 90, zone: 'big', words: ['bíl', 'bíll', 'car'], lines: (w, h) => [R(-w / 2, -h / 2, w, h, 26), R(-w / 2 + 50, -h / 2 + 10, 50, h - 20, 6), R(w / 2 - 70, -h / 2 + 10, 34, h - 20, 6)] },
  lamppost: { is: 'Ljósastaur', en: 'Street lamp', w: 40, h: 40, zone: 'side', words: ['ljósastaur', 'götuljós', 'street lamp', 'lamp post'], lines: (w) => [C(0, 0, w / 2), C(0, 0, 5)] },
  column:   { is: 'Súla', en: 'Column', w: 50, h: 50, zone: 'side', words: ['súl', 'column', 'pillar'], lines: (w) => [C(0, 0, w / 2), C(0, 0, w / 2 - 8)] },
  curtain:  { is: 'Tjald', en: 'Curtain', w: 300, h: 26, zone: 'wall', words: ['gluggatjöld', 'tjöldin', 'tjald', 'curtain'], lines: (w, h) => [P(Array.from({ length: 12 }, (_, i) => `${i ? '' : `M${-w / 2} 0`}Q${-w / 2 + (i + .5) * w / 12} ${i % 2 ? h / 2 : -h / 2} ${-w / 2 + (i + 1) * w / 12} 0`).join(''))] },
  clock:    { is: 'Klukka', en: 'Clock', w: 40, h: 40, zone: 'wall', words: ['klukk', 'clock'], lines: (w) => [C(0, 0, w / 2), L2(0, 0, 0, -w / 2 + 6), L2(0, 0, w / 2 - 8, 0)] },
};
export const symName = (k, EN) => SYMS[k] ? (EN ? SYMS[k].en : SYMS[k].is) : k;

/** the symbol's lines, as SVG elements made with the plan's own el() */
export function symbolSVG(el, it) {
  const s = SYMS[it.sym]; if (!s) return [];
  const w = it.w || s.w, h = it.h || s.h;
  return [el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 6, class: 'pl-sym__bg', style: it.color ? `fill:${it.color}` : null }),
    ...s.lines(w, h).map(([tag, a]) => el(tag, { ...a, class: 'pl-sym__ln' }))];
}

const uid = () => Math.random().toString(36).slice(2, 9);
const low = s => String(s || '').toLocaleLowerCase('is');
/** which symbol a word or a prop calls for (the longest word that matches wins: hringborð before borð) */
export function symOf(text) {
  const t = ' ' + low(text).replace(/[^\p{L}\s]/gu, ' ') + ' ';
  let best = null, len = 0;
  for (const [k, s] of Object.entries(SYMS)) for (const w of s.words) if (t.includes(' ' + w) && w.length > len) { best = k; len = w.length; }
  return best;
}

/** the scene as it is told: its lines with who is speaking, for the plan and for Gemini */
export function sceneLines(scene, lines, types) {
  const out = []; let who = null;
  for (let i = scene.line + 1; i < scene.end; i++) {
    const t = types[i];
    if (t === 'character') { who = F.nameOf(lines[i]); continue; }
    if (t === 'blank') { who = null; continue; }
    if (t === 'direction' || t === 'dialogue' || t === 'paren' || t === 'centered') out.push({ i, t, who: t === 'direction' || t === 'centered' ? null : who, text: F.bare(lines[i]).trim(), raw: lines[i] });
  }
  return out;
}

/**
 * a first plan for a scene, from its words alone → { items, moves }
 * S: the stage box { x, y, w, h }; names: who is in the scene
 */
export function autoPlan(scene, lines, types, names, S) {
  const L = sceneLines(scene, lines, types), dirs = L.filter(x => x.t === 'direction' || x.t === 'centered');
  const props = F.tags(lines.slice(0, scene.end), types.slice(0, scene.end)).filter(g => g.kind === 'prop' && g.line > scene.line);
  // what is in the room: symbols named by a prop or a word in a direction, each once (chairs counted)
  const want = new Map();
  const add = (k, label) => { if (!k) return; const w = want.get(k); if (w) { if (k === 'chair' || k === 'armchair') w.n = Math.min(4, w.n + 1); return; } want.set(k, { n: 1, label }); };
  props.forEach(p => add(symOf(p.name), p.name.replace(/^./, c => c.toLocaleUpperCase('is'))));
  dirs.forEach(d => { for (const word of low(d.text).split(/[^\p{L}]+/u)) add(symOf(word)); add(symOf(d.text)); });
  if (/\bstól(ar|ana|unum)\b/u.test(low(dirs.map(d => d.text).join(' '))) && want.get('chair')) want.get('chair').n = Math.max(2, want.get('chair').n);
  const seated = /\bsitja|situr|sest|setjast|við borðið/u.test(low(dirs.map(d => d.text).join(' ')));
  if ((want.has('table') || want.has('round') || want.has('desk')) && !want.has('chair') && (seated || names.length > 1)) want.set('chair', { n: Math.min(4, Math.max(2, names.length)) });
  // where things go: along the back wall, the middle, at the sides, the floor
  const items = [], wall = [], mid = S.x + S.w / 2, my = S.y + S.h * .52;
  const piece = (k, x, y, extra = {}) => { const s = SYMS[k]; const it = { id: uid(), t: 'piece', sym: k, x: Math.round(x), y: Math.round(y), w: s.w, h: s.h, label: extra.label ?? s.is, ...extra }; items.push(it); return it; };
  for (const [k, v] of want) if (SYMS[k].zone === 'wall') wall.push([k, v]);
  wall.forEach(([k, v], j) => piece(k, S.x + S.w * (j + 1) / (wall.length + 1), S.y + SYMS[k].h / 2 + 8, { label: v.label ?? SYMS[k].is }));
  const big = [...want].filter(([k]) => SYMS[k].zone === 'big');
  const bigs = big.map(([k, v], j) => piece(k, mid + (j - (big.length - 1) / 2) * 300, my, { label: v.label ?? SYMS[k].is }));
  const floor = [...want].filter(([k]) => SYMS[k].zone === 'floor');
  floor.forEach(([k, v], j) => piece(k, S.x + 120 + j * 180, S.y + S.h - 110, { label: v.label ?? SYMS[k].is }));
  // chairs around the first table (or along the front if there is none)
  const table = bigs.find(b => ['table', 'round', 'desk'].includes(b.sym));
  const seats = [];
  for (const k of ['chair', 'armchair']) {
    const v = want.get(k); if (!v) continue;
    for (let n = 0; n < v.n; n++) {
      const slot = table ? [[-1, 0], [1, 0], [0, 1], [0, -1]][n] : [[n - (v.n - 1) / 2, 0]][0];
      const x = table ? table.x + slot[0] * (table.w / 2 + 40) : mid + slot[0] * 120, y = table ? table.y + slot[1] * (table.h / 2 + 40) : my + 120;
      seats.push(piece(k, x, y, { label: n ? '' : v.label ?? SYMS[k].is, rot: table ? [90, -90, 180, 0][n] : 0 }));
    }
  }
  const side = [...want].filter(([k]) => SYMS[k].zone === 'side');
  side.forEach(([k, v], j) => { const near = bigs[j % Math.max(1, bigs.length)]; piece(k, near ? near.x + near.w / 2 + 50 : S.x + 80 + j * 90, near ? near.y - near.h / 2 - 20 : my, { label: v.label ?? SYMS[k].is }); });
  // the way in: a door at the side the text implies (stairs, if there are stairs, opposite it)
  const door = { id: uid(), t: 'door', x: S.x + 70, y: S.y + 14, w: 80, label: /garð|úti|götu|street|garden/u.test(low(scene.title)) ? '' : 'Inn' };
  items.push(door);
  const edge = [...want].filter(([k]) => SYMS[k].zone === 'edge');
  edge.forEach(([k, v]) => piece(k, S.x + S.w - SYMS[k].w / 2 - 10, S.y + SYMS[k].h / 2 + 10, { label: v.label ?? SYMS[k].is }));

  // the characters: where the text first puts them; entering → at the door; sitting → on a seat
  const reIn = /kemur(?! ekki)|kemur inn|birtist|í dyrunum|bankar|enter|comes in|appears/u, reSit = /situr|sest|sitja|sits|sat/u, reOut = /fer út|fer burt|gengur út|hverfur|leaves|exits|goes out/u, reUp = /stendur upp|rís upp|stands up|gets up/u;
  const nameIn = (n, s) => new RegExp('(^|[^\\p{L}])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\p{L}]|$)', 'iu').test(s);
  const people = {}, firstSpeak = {};
  L.forEach(x => { if (x.who && !(x.who in firstSpeak)) firstSpeak[x.who] = x.i; });
  let free = 0, seat = 0, ins = 0;
  const spot = () => { const k = free++; return { x: mid + ((k % 4) - 1.5) * 150, y: S.y + S.h - 70 - Math.floor(k / 4) * 70 }; };
  for (const n of names) {
    const d = dirs.find(x => nameIn(n, x.text) && (firstSpeak[n] == null || x.i <= firstSpeak[n]));
    let at;
    if (d && reIn.test(low(d.text))) { const k = ins++; at = { x: door.x + 40 + (k % 3) * 62, y: door.y + 60 + Math.floor(k / 3) * 62, enter: d }; }
    else if (d && reSit.test(low(d.text)) && seats[seat]) { const s = seats[seat++]; at = { x: s.x, y: s.y }; }
    else at = spot();
    people[n] = { id: uid(), t: 'person', x: Math.round(at.x), y: Math.round(at.y), label: n, enter: at.enter };
    items.push(people[n]);
  }
  // their moves: a direction that names them and says they go somewhere
  const moves = [];
  const near = (it, from) => ({ x: Math.round(it.x + (from.x < it.x ? -1 : 1) * ((it.w || 60) / 2 + 36)), y: Math.round(it.y + (it.h || 60) / 2 + 30) });
  const cur = Object.fromEntries(names.map(n => [n, { x: people[n].x, y: people[n].y }]));
  for (const d of dirs) {
    const pos = {};
    for (const n of names) {
      if (!nameIn(n, d.text) || (people[n].enter && people[n].enter === d)) continue;
      const tl = low(d.text), target = items.find(it => it.sym && symOf(tl.slice(tl.indexOf(low(n)))) === it.sym && it.t === 'piece' && !['chair', 'armchair'].includes(it.sym));
      let to = null;
      if (reOut.test(tl)) to = { x: door.x + 30, y: door.y + 40 };
      else if (reSit.test(tl) && seats.length) { const s = seats.find(s => !Object.values(cur).some(c => Math.abs(c.x - s.x) < 5 && Math.abs(c.y - s.y) < 5)) || seats[0]; to = { x: s.x, y: s.y }; }
      else if (reUp.test(tl)) to = { x: cur[n].x, y: cur[n].y + 70 };
      else if (target && /fer|gengur|að|til|goes|walks|to/u.test(tl)) to = near(target, cur[n]);
      else if (reIn.test(tl)) to = { x: mid, y: my + 140 };
      if (to) { pos[people[n].id] = to; cur[n] = to; }
    }
    if (Object.keys(pos).length) moves.push({ id: uid(), off: d.i - scene.line, snip: lines[d.i].slice(0, 30), pos });
  }
  items.forEach(it => delete it.enter);
  return { items, moves };
}

/** Gemini's answer (stage in 0–100 both ways, 100 = the edge where the audience sits) → { items, moves } */
export function fromGemini(j, scene, lines, types, names, S) {
  const X = v => Math.round(S.x + Math.max(0, Math.min(100, +v || 0)) / 100 * S.w), Y = v => Math.round(S.y + Math.max(0, Math.min(100, +v || 0)) / 100 * S.h);
  const items = [];
  for (const p of (j.pieces || []).slice(0, 40)) {
    if (p.sym === 'door' || p.sym === 'entrance') { items.push({ id: uid(), t: 'door', x: X(p.x), y: Y(p.y), w: 80, rot: +p.rot || 0, label: String(p.label || '').slice(0, 24) }); continue; }
    const s = SYMS[p.sym]; if (!s) continue;
    items.push({ id: uid(), t: 'piece', sym: p.sym, x: X(p.x), y: Y(p.y), w: s.w, h: s.h, rot: Math.round((+p.rot || 0) / 15) * 15, label: String(p.label ?? s.is).slice(0, 24) });
  }
  const people = {};
  for (const p of (j.people || [])) { const n = names.find(x => low(x) === low(p.name)); if (!n || people[n]) continue; people[n] = { id: uid(), t: 'person', x: X(p.x), y: Y(p.y), label: n }; items.push(people[n]); }
  names.forEach(n => { if (!people[n]) { people[n] = { id: uid(), t: 'person', x: S.x + S.w / 2, y: S.y + S.h - 60, label: n }; items.push(people[n]); } });
  const L = sceneLines(scene, lines, types), byLine = new Map();
  for (const m of (j.moves || [])) {
    const n = names.find(x => low(x) === low(m.name)); if (!n) continue;
    const q = low(m.line).replace(/\s+/g, ' ').trim().slice(0, 40); if (!q) continue;
    const hit = L.find(x => low(x.text).replace(/\s+/g, ' ').startsWith(q.slice(0, 24))) || L.find(x => low(x.text).includes(q.slice(0, 18)));
    if (!hit) continue;
    const mv = byLine.get(hit.i) || { id: uid(), off: hit.i - scene.line, snip: lines[hit.i].slice(0, 30), pos: {} };
    mv.pos[people[n].id] = { x: X(m.x), y: Y(m.y) }; byLine.set(hit.i, mv);
  }
  return { items, moves: [...byLine.values()].sort((a, b) => a.off - b.off) };
}
