/* Baksviðs — Sýnisverkið: „Galdra-Loftur“ after Jóhann Sigurjónsson, cut down to four actors and set up as a production with
   something in every corner of Baksviðs. Made the first time Baksviðs opens on a computer (no works yet), so she starts
   in a full play, not an empty page. An older demo play on a computer is replaced by this one (app.js freshDemo).
   Everything it makes carries demo: true: it stays on that computer (never sent to Drive or to her Google Calendar),
   and putting the play in the bin takes its examples out of the rooms too.
   The words of the play are in loftur.js (from the 1915 edition, public domain), fetched only when the demo is made. Around them, all of it
   made up for the demo: 14 scenes with cards, turning points, light, sound and video cues (fades, level cues, a crossfade,
   sounds that go on until their OUT), costumes, props, ground plans with blocking, rehearsals with notes, calls and
   timings, detailed characters, locked pages and scene numbers (4A), a revision, a cut kept in the script and two in the scraps,
   a translation in every state, a programme and a pitch; and in the rooms beside it ideas, look boards, diary days,
   submissions in every state, a draft for the website and a sound bank.
   The sounds and the pictures are made here, in code, so nothing is fetched. The hymn the play asks for is played from
   Bach's setting (BWV 80). */
import * as F from './fountain.js?v=20261224f';
import * as LX from './layout.js?v=20261224f';
import { scripts, versions, items, media, uid } from './store.js?v=20261224f';
import { addImage } from './media.js?v=20261224f';
import { scenesOf } from './production.js?v=20261224f';
import { piecesOf } from './translation.js?v=20261224f';
import { readingOf } from './tableread.js?v=20261224f';
import { bbcSearch } from './sounds.js?v=20261224f';

/** which demo this is: an older one gives its place to it */
export const DEMO_V = 3;
const was = (s, a, b) => { if (!s.includes(a)) console.warn('demo: missing', a.slice(0, 60)); return s.replace(a, () => b); };

/* ── the sounds, made here ── */
const RATE = 22050, TAU = 2 * Math.PI;
function wav(secs, fn) {
  const n = Math.round(secs * RATE), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  const st = {};
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, fn(i / RATE, st))) * 32000, true);
  return new Blob([buf], { type: 'audio/wav' });
}
const sin = (f, t) => Math.sin(TAU * f * t);
const noise = () => Math.random() * 2 - 1;
const ends = (t, len, a = .4) => Math.min(1, t / a, (len - t) / a);
// the river under the first act: low water, never quite the same
const river = () => wav(9, (t, s) => { const x = noise(); s.a = (s.a || 0) * .97 + x * .03; s.b = (s.b || 0) * .75 + x * .25; return (s.a * 3 * (.8 + .2 * sin(.33, t)) + s.b * .1 * (.6 + .4 * sin(.78, t))) * .55 * ends(t, 9); });
// rain on the panes and a wind that rises and falls
const storm = () => wav(11, (t, s) => {
  const x = noise(), w = .5 + .5 * Math.sin(TAU * t / 11 * 2 - 1.2), f = .015 + .035 * w;
  s.a = (s.a || 0) + (x - (s.a || 0)) * f; s.c = (s.c || 0) + (s.a - (s.c || 0)) * f; s.b = (s.b || 0) * .55 + x * .45;
  s.d = Math.random() < .0016 ? 1 : (s.d || 0) * .99;
  return (s.c * 6 * (.35 + .65 * w) + s.b * .1 + s.d * s.b * .5) * .6 * ends(t, 11);
});
const gust = () => wav(4.5, (t, s) => { const e = Math.sin(Math.PI * t / 4.5) ** 2, f = .01 + .07 * e; s.a = (s.a || 0) + (noise() - (s.a || 0)) * f; s.b = (s.b || 0) + (s.a - (s.b || 0)) * f; return s.b * 3 * e; });
const steps = () => wav(4.2, (t, s) => { s.a = (s.a || 0) * .8 + noise() * .2; const u = t % .7, near = .3 + .7 * (t / 4.2); return (s.a * 1.5 * Math.exp(-u * 45) + sin(82, u) * .5 * Math.exp(-u * 26)) * .7 * near * Math.min(1, (4.2 - t) / .2); });
// a horse that comes up to the house and stops
const hooves = () => { const H = []; for (let t = .1, k = 0; t < 5.4; k++) { H.push([t, .25 + .75 * t / 5.4, k % 3]); t += k % 3 === 2 ? .24 : .11 + .02 * (t / 5); } return wav(6, (t, s) => { s.a = (s.a || 0) * .7 + noise() * .3; let v = 0; for (const [h, g, k] of H) { const u = t - h; if (u > 0 && u < .12) v += (sin(150 + 40 * k, u) * .7 + s.a) * Math.exp(-u * 60) * g; } return v * .7; }); };
// two bells, a little apart, as from a tower across the yard
const bells = () => { const P = [[1, 1], [2, .6], [2.4, .45], [3, .3], [4.1, .18], [.5, .7]]; return wav(12, t => { let v = 0; for (let k = 0; k < 6; k++) { const u = t - .1 - k * 1.55, f = k % 2 ? 233 : 277; if (u > 0) for (const [r, g] of P) v += sin(f * r, u) * g * Math.exp(-u * (.5 + r * .45)); } return v * .13 * Math.min(1, (12 - t) / 1.5); }); };
// a key, and a heavy door on old hinges
const door = () => wav(4.4, (t, s) => {
  s.a = (s.a || 0) * .5 + noise() * .5; let v = 0;
  for (const h of [.15, .38, .5]) { const u = t - h; if (u > 0) v += (s.a * .5 + sin(1900, u) * .2) * Math.exp(-u * 70); }
  const c = t - 1; if (c > 0 && c < 2.3) { s.p = (s.p || 0) + (95 + 70 * Math.sin(c * 1.9) + 22 * Math.sin(c * 11)) / RATE; const saw = (s.p % 1) * 2 - 1; s.q = (s.q || 0) * .7 + saw * .3; v += (saw - s.q) * .3 * Math.sin(Math.PI * c / 2.3); }
  const e = t - 3.4; if (e > 0) { s.b = (s.b || 0) * .92 + noise() * .08; v += (s.b * 3 + sin(54, e)) * .7 * Math.exp(-e * 6); }
  return v * .6;
});
const thunder = () => wav(7, (t, s) => { const x = noise(); s.a = (s.a || 0) * .985 + x * .015; s.b = (s.b || 0) * .6 + x * .4; const roll = .55 + .45 * Math.sin(t * 7 + 2 * Math.sin(t * 3.1)); return (s.b * 1.2 * Math.exp(-t * 9) + s.a * 8 * roll * Math.exp(-t * .55)) * .45 * Math.min(1, t / .004, (7 - t) / .8); });
// voices in the stone: low open fifths with breath in them; whole cycles, so it loops
const stone = () => wav(10, (t, s) => { s.a = (s.a || 0) * .9 + noise() * .1; let v = 0; [[55, 1], [55.2, .8], [82.5, .6], [110.1, .35], [164.8, .22], [233.1, .1]].forEach(([f, g], i) => { v += sin(f, t) * g * (.7 + .3 * sin(.1 * (i + 1), t)); }); return v * .2 + s.a * .28 * Math.max(0, sin(.4, t)) ** 3; });
const drone = () => wav(8, t => (sin(41.25, t) + .7 * sin(41.5, t) + .35 * sin(82.5, t) + .18 * sin(123.75, t)) * .3 * (.8 + .2 * sin(.25, t)));

/* „Vor guð er borg á bjargi traust“: Luther's tune over the bass of Bach's setting (BWV 80), the inner voices filled in here; its opening and its last lines */
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = n => 12 * (+n.at(-1) + 1) + N[n[0]] + (n[1] === '#' ? 1 : 0);
const part = str => { const a = str.split(/\s+/), out = []; let b = 0; for (let i = 0; i < a.length; i += 2) { const d = +a[i + 1]; if (a[i] !== '-') out.push([b, d, midi(a[i])]); b += d; } return { notes: out, beats: b }; };
const CHORALE = {
  s: part('D5 1 D5 1 D5 1 A4 .5 B4 .5 C#5 1 D5 .5 C#5 .5 B4 1 A4 2 D5 1 C#5 1 B4 1 A4 1 B4 .5 A4 .5 G4 .5 F#4 .5 E4 1 D4 3'),
  a: part('A4 1 A4 .5 G4 .5 F#4 .5 E4 .5 D4 1 E4 1 A3 .5 A4 1 G#4 .5 E4 2 B4 1 E4 .5 F#4 .5 G4 1 F#4 .5 E4 .5 D4 .5 C#4 .5 B3 1 C#4 1 A3 3'),
  t: part('F#4 .5 E4 .5 D4 .5 E4 .5 F#4 .5 G4 .5 A4 1 G4 1 F#4 1 B3 .5 E4 .5 C#4 2 F#3 .5 G#3 .5 A3 1 E4 .5 D4 .5 C#4 1 B3 .5 C#4 .5 D4 1 A3 .5 G3 .5 F#3 3'),
  b: part('D4 .5 C#4 .5 B3 1 A3 .5 G3 .5 F#3 .5 G3 .5 F#3 .5 E3 .5 D3 1 E3 1 A2 2 B2 1 C#3 .5 D3 .5 E3 1 F#3 1 G3 .5 A3 .5 B3 .5 G3 .5 A3 .5 A2 .5 D3 3'),
};
/** an organ: a few pipes per note; bright 0 = far off and soft, 1 = the full church; the tails are the room */
const organ = (bright, tempo = 62) => {
  const beat = 60 / tempo, V = [CHORALE.s, CHORALE.a, CHORALE.t, CHORALE.b], len = Math.max(...V.map(v => v.beats)) * beat + 2.6, n = Math.round(len * RATE), dry = new Float32Array(n);
  const stops = bright ? [[1, 1], [2, .5], [3, .16], [4, .22], [.5, .3]] : [[1, 1], [2, .22]];
  for (const v of V) for (const [b, d, m] of v.notes) {
    const f = 440 * 2 ** ((m - 69) / 12), i0 = Math.round(b * beat * RATE), hold = d * beat - .03, i1 = Math.min(n, i0 + Math.round((hold + .25) * RATE));
    for (const [k, g] of stops) { const w = TAU * f * k * (1 + (k - 1) * .0004) / RATE; for (let i = i0; i < i1; i++) { const u = (i - i0) / RATE; dry[i] += Math.sin(w * (i - i0)) * g * Math.min(1, u / .05) * (u > hold ? Math.max(0, 1 - (u - hold) / .25) : 1); } }
  }
  // the church: four combs of different length
  const wet = new Float32Array(n);
  for (const [ms, g] of [[71, .8], [89, .78], [103, .76], [127, .74]]) { const D = Math.round(ms * RATE / 1000), c = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { lp += ((i >= D ? c[i - D] : 0) - lp) * .45; c[i] = dry[i] + lp * g; wet[i] += c[i] * .25; } }
  return { secs: len, blob: wav(len, t => { const i = Math.min(n - 1, Math.round(t * RATE)); return (dry[i] * (bright ? .034 : .02) + wet[i] * (bright ? .024 : .045)) * Math.min(1, (len - t) / .6); }) };
};
// the tune hummed, as a voice memo would have it
const hummed = () => { const T = CHORALE.s.notes.slice(0, 9), bt = .62; let ph = 0, f = 220; const len = 10 * bt + .4; return { secs: len, blob: wav(len, t => { const b = t / bt, k = T.find(([s, d]) => b >= s && b < s + d); if (k) f += (440 * 2 ** ((k[2] - 81) / 12) - f) * .0018; ph += TAU * f * (1 + .006 * Math.sin(TAU * 5.2 * t)) / RATE; const on = k ? Math.min(1, (b - k[0]) / .12, (k[0] + k[1] - b) / .14) : 0; return (Math.sin(ph) + .4 * Math.sin(2 * ph) + .12 * Math.sin(3 * ph)) * .28 * on; }) }; };

/* ── the pictures, drawn here: light first, like quick sketches for a set ── */
async function draw(name, fn) {
  const W = 1200, H = 800, c = new OffscreenCanvas(W, H), g = c.getContext('2d');
  const box = (x, y, w, h, col, r = 0) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
  const glow = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); };
  const sky = (...cs) => { const q = g.createLinearGradient(0, 0, 0, H); cs.forEach((x, i) => q.addColorStop(i / (cs.length - 1), x)); g.fillStyle = q; g.fillRect(0, 0, W, H); };
  const ridge = (y, amp, seed, col) => poly([[0, H], ...Array.from({ length: 41 }, (_, i) => [i * 30, y - amp * (Math.sin(i * .37 + seed) * .5 + Math.sin(i * .91 + seed * 2.3) * .3 + Math.sin(i * 1.9 + seed) * .12)]), [W, H]], col);
  const soft = (px, f) => { g.save(); g.filter = `blur(${px}px)`; f(); g.restore(); };
  const figure = (x, y, h, col) => { const w = h * .2; g.fillStyle = col; g.beginPath(); g.arc(x, y - h * .9, h * .07, 0, TAU); g.fill(); poly([[x - w * .45, y - h * .8], [x + w * .45, y - h * .8], [x + w * .8, y], [x - w * .8, y]], col); };
  fn({ g, W, H, box, poly, glow, sky, ridge, soft, figure });
  // a little grain, so the flat colours do not look printed
  const d = g.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - .5) * 12; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0);
  return addImage(new File([await c.convertToBlob({ type: 'image/png' })], name + '.png', { type: 'image/png' }));
}
const PICS = {
  // the steward's room at dusk: two windows, the river, one candle
  stofa: p => {
    p.sky('#1c140f', '#2a1d15', '#120c09'); for (let y = 0; y < 560; y += 46) p.box(0, y, 1200, 2, 'rgba(0,0,0,.35)');
    for (const x of [250, 740]) { p.box(x - 14, 126, 238, 278, '#120c08'); p.g.save(); p.g.beginPath(); p.g.rect(x, 140, 210, 250); p.g.clip(); p.sky('#5f7488', '#c9a68c', '#e2b487', '#40443f'); p.ridge(300, 60, x / 100, '#46525c'); p.ridge(345, 24, 3, '#2f3a35'); p.poly([[x, 372], [x + 210, 356], [x + 210, 368], [x, 386]], '#b9c2c4'); p.g.restore(); p.box(x + 101, 140, 8, 250, '#120c08'); p.box(x, 258, 210, 8, '#120c08'); }
    p.poly([[0, 560], [1200, 560], [1200, 800], [0, 800]], '#1b120c'); for (let i = 0; i < 9; i++) p.poly([[i * 150 - 10, 560], [i * 150 - 6, 560], [i * 210 - 246, 800], [i * 210 - 254, 800]], '#0f0906');
    p.soft(18, () => { p.poly([[250, 575], [460, 575], [520, 720], [200, 720]], 'rgba(226,180,135,.28)'); p.poly([[740, 575], [950, 575], [1010, 720], [690, 720]], 'rgba(226,180,135,.28)'); });
    p.box(505, 300, 190, 262, '#3a2517', 4); p.box(518, 316, 164, 92, '#4d3220', 3); p.box(518, 420, 164, 60, '#442b1b', 3); p.box(518, 490, 164, 60, '#442b1b', 3); p.box(592, 268, 12, 34, '#efe6cf', 2); p.glow(598, 256, 330, 'rgba(255,190,96,.6)'); p.box(594, 250, 8, 18, '#fff3cf', 5);
    p.box(985, 440, 190, 124, '#4a2e1d', 5); p.box(1070, 474, 18, 22, '#b78d47', 3);
  },
  // the cathedral by moonlight: pillars, light through the windows on the floor
  kirkja: p => {
    p.sky('#070b13', '#0f1826', '#060910'); p.poly([[380, 60], [820, 60], [820, 560], [380, 560]], '#101a29');
    p.box(480, 420, 240, 90, '#1d2836'); p.box(470, 408, 260, 14, '#2b394a'); p.box(594, 190, 12, 190, '#53657a'); p.box(546, 238, 108, 12, '#53657a');
    p.poly([[0, 800], [380, 560], [820, 560], [1200, 800]], '#0d1420');
    p.soft(5, () => { for (let i = 0; i < 4; i++) { const x = 840 - i * 170, y = 590 + i * 44, w = 90 + i * 24; p.poly([[x, y], [x + w, y], [x + w - 90, y + 58 + i * 10], [x - 90, y + 58 + i * 10]], `rgba(170,200,232,${.5 - i * .07})`); } });
    for (const [x, w, h] of [[60, 90, 800], [220, 60, 680], [336, 40, 600]]) { p.box(x, 0, w, h, '#0a101a'); p.box(1200 - x - w, 0, w, h, '#0a101a'); }
    p.g.save(); p.g.globalCompositeOperation = 'lighter'; p.soft(22, () => { for (let i = 0; i < 3; i++) p.poly([[1160 - i * 130, 90], [1200 - i * 130, 190], [760 - i * 190, 680], [640 - i * 190, 640]], 'rgba(120,155,200,.13)'); }); p.g.restore();
    for (let i = 0; i < 5; i++) p.box(150 + i * 8, 610 + i * 38, 190 - i * 10, 20, '#070b12'); p.figure(610, 640, 120, '#04070c');
  },
  // the river the day of the storm
  ain: p => {
    p.sky('#39424a', '#5a646b', '#2b3337'); p.ridge(330, 120, 1.3, '#3d474d'); p.ridge(400, 60, 4, '#2c3436'); p.ridge(470, 24, 6, '#22292a');
    p.poly([[0, 560], [420, 500], [760, 520], [1200, 470], [1200, 800], [0, 800]], '#59666c');
    p.g.lineCap = 'round'; for (let i = 0; i < 260; i++) { const y = 520 + (i * 37) % 270, x = (i * 173) % 1200, l = 40 + (i * 29) % 130; p.g.strokeStyle = i % 4 ? 'rgba(24,32,36,.35)' : 'rgba(222,230,232,.4)'; p.g.lineWidth = 1 + (y - 500) / 90; p.g.beginPath(); p.g.moveTo(x, y); p.g.quadraticCurveTo(x + l / 2, y - 10, x + l, y + 3); p.g.stroke(); }
    p.g.strokeStyle = 'rgba(225,232,236,.22)'; p.g.lineWidth = 1.6; for (let i = 0; i < 420; i++) { const x = (i * 97) % 1300, y = (i * 61) % 800; p.g.beginPath(); p.g.moveTo(x, y); p.g.lineTo(x - 22, y + 60); p.g.stroke(); }
    p.poly([[0, 640], [240, 610], [330, 800], [0, 800]], '#1a201d'); p.poly([[120, 640], [215, 622], [250, 660], [190, 690], [130, 672]], '#a3392b');
  },
  // the voices and the man in the red cope
  gottskalk: p => {
    p.sky('#050407', '#110a10', '#050305'); p.glow(600, 330, 560, 'rgba(190,60,30,.5)');
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = 600 + s * (215 + i * 118), y = 640 + i * 34, h = 260 + i * 46; p.poly([[x - 46 - i * 6, y], [x - 30, y - h * .72], [x + 30, y - h * .72], [x + 46 + i * 6, y]], ['#2c1d3d', '#271a37', '#21162f', '#1a1126'][i]); p.box(x - 4, y - h * .66, 8, h * .5, 'rgba(203,161,82,.55)'); p.g.fillStyle = '#0c0810'; p.g.beginPath(); p.g.arc(x, y - h * .78, 21 + i * 2, 0, TAU); p.g.fill(); p.poly([[x - 24, y - h * .82], [x, y - h * 1.04], [x + 24, y - h * .82]], '#7d6a4b'); p.glow(x + s * 58, y - h * .5, 90, 'rgba(255,180,90,.35)'); }
    p.poly([[470, 660], [530, 300], [670, 300], [730, 660]], '#9c1f1c'); p.poly([[560, 300], [640, 300], [622, 660], [578, 660]], '#6d1111'); p.g.fillStyle = '#17100f'; p.g.beginPath(); p.g.arc(600, 262, 40, 0, TAU); p.g.fill(); p.poly([[556, 244], [600, 158], [644, 244]], '#c8a45a'); p.box(596, 178, 8, 58, '#7a1816');
    p.poly([[528, 408], [672, 408], [690, 474], [510, 474]], '#5c0f0f'); p.poly([[538, 414], [598, 420], [598, 464], [524, 464]], '#d9c49a'); p.poly([[602, 420], [662, 414], [676, 464], [602, 464]], '#cdb488');
    p.poly([[430, 650], [770, 650], [740, 800], [460, 800]], '#1d120e'); p.box(420, 636, 360, 22, '#33211a');
  },
  // glacier buttercups on black gravel: what he promises Dísa
  joklasoley: p => {
    p.sky('#a9bccb', '#d9dedd', '#8a8f8f'); p.ridge(330, 90, 2, '#e9eef0'); p.ridge(400, 40, 5, '#9aa7af'); p.box(0, 470, 1200, 330, '#2b2a2b'); for (let i = 0; i < 900; i++) { const y = 470 + (i * 53) % 330; p.box((i * 131) % 1200, y, 3 + (y - 460) / 26, 2 + (y - 460) / 40, ['#3b393a', '#1d1c1d', '#4a4648', '#565052'][i % 4], 3); }
    for (const [x, y, r] of [[460, 460, 92], [690, 530, 108]]) { p.g.strokeStyle = '#4d5a3c'; p.g.lineWidth = 9; p.g.beginPath(); p.g.moveTo(x, y); p.g.quadraticCurveTo(x + 14, y + 130, x - 8, y + 220); p.g.stroke(); for (let k = 0; k < 5; k++) { p.g.save(); p.g.translate(x, y); p.g.rotate(k / 5 * TAU + .3); const q = p.g.createLinearGradient(0, 0, 0, -r); q.addColorStop(0, '#f6ead9'); q.addColorStop(.55, '#eab5ad'); q.addColorStop(1, '#b4433f'); p.g.fillStyle = q; p.g.beginPath(); p.g.ellipse(0, -r * .56, r * .4, r * .52, 0, 0, TAU); p.g.fill(); p.g.restore(); } p.g.fillStyle = '#d9a832'; p.g.beginPath(); p.g.arc(x, y, r * .2, 0, TAU); p.g.fill(); }
  },
  // wool, linen and silver: Steinunn's two dresses, and the child's lace
  efni: p => {
    p.box(0, 0, 1200, 800, '#5b5148'); p.g.globalAlpha = .16; for (let i = 0; i < 1200; i += 5) p.box(i, 0, 2, 800, i % 3 ? '#000' : '#fff'); for (let i = 0; i < 800; i += 5) p.box(0, i, 1200, 2, i % 2 ? '#fff' : '#000'); p.g.globalAlpha = 1;
    p.poly([[620, 0], [1200, 0], [1200, 800], [540, 800]], '#16202f'); p.poly([[620, 0], [640, 0], [560, 800], [540, 800]], '#9a2f2a');
    for (let i = 0; i < 6; i++) { const y = 90 + i * 120; p.glow(800 - i * 12, y, 70, 'rgba(210,220,230,.25)'); p.g.strokeStyle = '#c4ccd4'; p.g.lineWidth = 7; p.g.beginPath(); p.g.arc(800 - i * 12, y, 30, 0, TAU); p.g.stroke(); p.g.fillStyle = '#e7ecf0'; for (let k = 0; k < 6; k++) { p.g.beginPath(); p.g.arc(800 - i * 12 + Math.cos(k / 6 * TAU) * 17, y + Math.sin(k / 6 * TAU) * 17, 6, 0, TAU); p.g.fill(); } }
    p.g.save(); p.g.translate(270, 560); p.g.rotate(-.14); p.box(-190, -120, 380, 250, '#e9e2d3', 4); for (let i = 0; i < 13; i++) { p.g.fillStyle = '#e9e2d3'; p.g.beginPath(); p.g.arc(-180 + i * 30, 132, 17, 0, TAU); p.g.fill(); p.g.fillStyle = '#5b5148'; p.g.beginPath(); p.g.arc(-180 + i * 30, 134, 7, 0, TAU); p.g.fill(); } p.g.restore();
  },
};

/** makes the demo play and everything around it → the new script's id */
export async function makeDemo() {
  const { NOW, CHANGES, SCRAPS, EN_WISH, EN_CHURCH, EN_END } = await import('./loftur.js?v=20261224f');
  // the copy that went to the company, before yesterday's changes: so the revision marks have something to show
  const OLD = CHANGES.reduce((s, [a, b]) => was(s, a, b), NOW);
  const now = Date.now(), day = 864e5, iso = t => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const lines = NOW.split('\n'), types = F.classify(lines), scenes = scenesOf(lines, types), K = scenes.map(s => s.key);
  const at = (txt, from = 0) => { const i = lines.findIndex((l, i) => i >= from && l.startsWith(txt)); if (i < 0) console.warn('demo: no line', txt); return i; };
  const id = uid(), I = () => uid();
  const put = it => items.put({ created: now, updated: now, work: id, demo: true, ...it });

  // the sounds first: the cues and the soundboard ask for them by id
  const snd = async (blob, title, secs, tags) => {
    const m = { id: I(), type: 'audio/wav', blob, name: title + '.wav', created: now };
    await media.put(m);
    const it = { id: I(), kind: 'sound', src: 'own', title, by: 'Baksviðs', license: 'own', media: [m.id], secs: Math.round(secs), note: '', tags: ['sýnisverk', ...tags], work: id, demo: true, created: now, updated: now };
    await items.put(it); return it.id;
  };
  const far = organ(0, 58), full = organ(1, 62);
  const S = {
    river: await snd(river(), 'Áin', 9, ['stemning']), storm: await snd(storm(), 'Regn og rok', 11, ['stemning', 'veður']), stone: await snd(stone(), 'Raddirnar í steininum', 10, ['stemning', 'kirkjan']), drone: await snd(drone(), 'Lágur dynur', 8, ['stemning']),
    bells: await snd(bells(), 'Kirkjuklukkur', 12, ['brella', 'kirkjan']), steps: await snd(steps(), 'Fótatak', 4, ['brella']), hooves: await snd(hooves(), 'Hófadynur', 6, ['brella']), door: await snd(door(), 'Lykill og þung hurð', 4, ['brella', 'kirkjan']), gust: await snd(gust(), 'Vindhviða', 5, ['brella', 'veður']), thunder: await snd(thunder(), 'Þruma', 7, ['brella', 'veður']),
    far: await snd(far.blob, 'Orgelið, úr fjarlægð', far.secs, ['tónlist', 'kirkjan']), hymn: await snd(full.blob, 'Vor guð er borg á bjargi traust', full.secs, ['tónlist', 'kirkjan']),
  };
  // a link into the BBC's archive: listened to there, kept here as a reminder
  await put({ id: I(), kind: 'sound', src: 'bbc', title: 'Vindur í gömlu húsi (leit hjá BBC)', by: 'BBC', license: 'bbc', page: bbcSearch('wind old house'), media: [], note: 'Bara til að hlusta á: svona má rokið hljóma inni í stofunni.', tags: ['sýnisverk'], nc: true });
  const pic = {}; for (const k of Object.keys(PICS)) pic[k] = await draw(k, PICS[k]);

  // the look boards (the plans take their floor colour from one)
  const img = (p, size = 1, note = '') => ({ id: I(), media: p.id, a: +(p.w / p.h).toFixed(3), colors: p.colors, size, ...(note ? { note } : {}) });
  const col = (color, note) => ({ id: I(), color, ...(note ? { note } : {}) }), txt = note => ({ id: I(), note });
  const bRoom = I(), bChurch = I();
  await put({ id: bRoom, kind: 'board', title: 'Stofa ráðsmannsins', about: 'Leikmynd', for: '1. og 2. þáttur', cards: [
    img(pic.stofa, 2, 'Tveir gluggar og skatolið á milli. Allt annað hverfur þegar dimmir.'), img(pic.ain, 1, 'Áin sést alltaf. Fyrst er hún falleg.'),
    txt('Sama stofan í tveimur þáttum. Ekkert hreyfist nema veðrið og ábreiðan.'), col('#e2b487', 'kvöldið'), col('#3a2517', 'viðurinn'), col('#59666c', 'dagurinn eftir'),
    { id: I(), url: 'https://is.wikipedia.org/wiki/Hólar_í_Hjaltadal', title: 'Hólar í Hjaltadal' }] });
  await put({ id: bChurch, kind: 'board', title: 'Hólakirkja', about: 'Leikmynd', for: '3. þáttur', cards: [
    img(pic.kirkja, 2, 'Tunglsljósið er leikmyndin. Súlurnar mega vera sömu bjálkar og í stofunni.'), img(pic.gottskalk, 1, 'Rauði hökullinn er eini sterki liturinn alla sýninguna'), col('#0f1826'), col('#aac8e8', 'tunglið'), col('#9c1f1c', 'hökullinn'), txt('Hurðin sést aldrei, bara heyrist. Prédikunarstóllinn skyggir á hana.')] });
  await put({ id: I(), kind: 'board', title: 'Steinunn og Dísa', about: 'Búningar', for: 'STEINUNN', cards: [
    img(pic.efni, 2, 'Vaðmál hversdags, dökkblátt og silfurmillur á sunnudegi, kniplingar á kjól telpunnar'), col('#5b5148', 'hversdags'), col('#16202f', 'sparifötin'), col('#c4ccd4', 'millurnar'), txt('„Einu sinni sagðir þú mér, að þessar silfurmillur væru lifandi.“ Þær verða að hreyfast þegar hún andar.')] });
  await put({ id: I(), kind: 'board', title: 'Ljósin ellefu', about: 'Ljós', cards: [
    col('#e2b487', 'LJÓS 1: rökkur'), col('#ffbe60', 'LJÓS 2: kertið'), col('#d9806a', 'LJÓS 3: kvöldroðinn'), col('#f4f8ff', 'LJÓS 4: óskasteinninn'), col('#7f8c92', 'LJÓS 5: dagurinn eftir'), col('#aac8e8', 'LJÓS 7: tunglið'), img(pic.joklasoley, 1, 'Birtan sem hann lofar henni. Hún kemur aldrei.'), txt('LJÓS 11 er morgunninn. Hann á að koma of seint.')] });
  await put({ id: I(), kind: 'board', title: 'Rauðskinna', about: 'Leikmunir', cards: [img(pic.gottskalk, 1), txt('Hún þarf að vera stærri en maður býst við, og létt. Loftur nær aldrei í hana.')] });

  // the ground plans, with the characters moving on their lines
  const P = (t, x, y, more = {}) => ({ id: I(), t, x, y, ...more });
  const who = (label, x, y) => P('person', x, y, { label });
  const mv = (n, start, pos) => { const s = scenes[n], i = at(start, s.line); if (i >= s.end) console.warn('demo: move outside its scene', start); return { id: I(), off: i - s.line, snip: (lines[i] || '').slice(0, 30), pos }; };
  const room = () => [
    P('piece', 330, 48, { w: 170, h: 20, label: 'Gluggi', sym: 'window' }), P('piece', 670, 48, { w: 170, h: 20, label: 'Gluggi', sym: 'window' }), P('piece', 500, 74, { w: 130, h: 60, label: 'Skatol', sym: 'desk', color: '#6a4830' }), P('piece', 596, 78, { w: 44, h: 40, label: 'Skrín', sym: 'box' }),
    P('piece', 890, 140, { w: 130, h: 200, label: 'Lokrekkja', sym: 'bed' }), P('piece', 915, 330, { w: 130, h: 56, label: 'Dragkista', sym: 'wardrobe', rot: 90 }), P('piece', 150, 74, { w: 170, h: 36, label: 'Bókahilla', sym: 'shelf' }),
    P('piece', 330, 270, { w: 180, h: 90, label: 'Borð', sym: 'table' }), P('piece', 330, 350, { w: 200, h: 44, label: 'Bekkur', sym: 'bench' }), P('piece', 210, 270, { w: 50, h: 50, label: '', sym: 'chair', rot: 90 }), P('door', 900, 490, { w: 90, label: 'Göngin' }), P('door', 70, 290, { w: 80, label: 'Herbergi Lofts', rot: 90 })];
  const church = () => [
    P('piece', 500, 60, { w: 220, h: 70, label: 'Altari', sym: 'table' }), P('piece', 500, 150, { w: 380, h: 26, label: 'Grátur og þrep', sym: 'platform' }), P('piece', 200, 150, { w: 90, h: 90, label: 'Prédikunarstóll', sym: 'round', color: '#5a3a26' }), P('piece', 120, 60, { w: 80, h: 40, label: 'Dyr (sjást ekki)', sym: 'doorway' }),
    P('piece', 930, 180, { w: 170, h: 20, label: 'Gluggi', sym: 'window', rot: 90 }), P('piece', 930, 400, { w: 170, h: 20, label: 'Gluggi', sym: 'window', rot: 90 }), P('piece', 160, 330, { w: 220, h: 40, label: 'Stólar', sym: 'bench' }), P('piece', 160, 420, { w: 220, h: 40, label: '', sym: 'bench' }),
    P('piece', 760, 110, { w: 46, h: 46, label: '', sym: 'column' }), P('piece', 760, 440, { w: 46, h: 46, label: '', sym: 'column' }), P('text', 620, 320, { label: 'legsteinar í gólfinu, tunglsljós' })];
  const A = {
    s1: { l: who('LOFTUR', 330, 110), o: who('ÓLAFUR', 890, 470) }, s6: { l: who('LOFTUR', 500, 145), o: who('ÓLAFUR', 890, 470) },
    s3: { l: who('LOFTUR', 820, 330), s: who('STEINUNN', 890, 470) }, s4: { l: who('LOFTUR', 400, 390), o: who('ÓLAFUR', 890, 470), s: who('STEINUNN', 470, 390) },
    s5: { l: who('LOFTUR', 700, 370), o: who('ÓLAFUR', 610, 410), d: who('DÍSA', 890, 470) }, s5a: { rug: P('piece', 560, 200, { w: 220, h: 130, label: 'Ábreiðan', sym: 'rug', color: '#8a4a3a' }), l: who('LOFTUR', 640, 330), d: who('DÍSA', 740, 330) },
    s8: { l: who('LOFTUR', 620, 250), d: who('DÍSA', 850, 440), s: who('STEINUNN', 780, 420), f: P('piece', 740, 460, { w: 34, h: 34, label: 'Fata', sym: 'barrel' }) }, s9: { s: who('STEINUNN', 330, 380), o: who('ÓLAFUR', 890, 470) }, s10: { l: who('LOFTUR', 890, 470) },
    s11: { d: who('DÍSA', 300, 120), l: who('LOFTUR', 230, 210) }, s13: { l: who('LOFTUR', 300, 200), g: who('STEINUNN', 200, 140), v1: who('ÓLAFUR', 330, 330), v2: who('DÍSA', 330, 430) }, s14: { l: who('LOFTUR', 470, 240), d: who('DÍSA', 260, 210), o: who('ÓLAFUR', 190, 260) },
  };
  const plan = (n, base, cast, moves, board) => [K[n], { board, items: [...base, ...Object.values(cast)], moves }];
  const plans = Object.fromEntries([
    plan(0, room(), A.s1, [mv(0, '(leysir utan af', { [A.s1.o.id]: { x: 420, y: 330 }, [A.s1.l.id]: { x: 370, y: 190 } }), mv(0, '(leggur bókina frá sér', { [A.s1.l.id]: { x: 290, y: 350 }, [A.s1.o.id]: { x: 460, y: 290 } }), mv(0, '(á leið til dyranna', { [A.s1.o.id]: { x: 860, y: 450 } })], bRoom),
    plan(1, room(), A.s3, [mv(1, 'STEINUNN gengur þegjandi', { [A.s3.s.id]: { x: 670, y: 100 } }), mv(1, '(gengur á eftir henni', { [A.s3.l.id]: { x: 640, y: 160 } }), mv(1, 'Þú varst búin að vera', { [A.s3.l.id]: { x: 290, y: 385 }, [A.s3.s.id]: { x: 370, y: 385 } })], bRoom),
    plan(2, room(), A.s4, [mv(2, 'STEINUNN fer', { [A.s4.s.id]: { x: 940, y: 520 }, [A.s4.o.id]: { x: 700, y: 400 } }), mv(2, 'ÓLAFUR brýtur spjaldbindið', { [A.s4.o.id]: { x: 440, y: 330 }, [A.s4.l.id]: { x: 400, y: 280 } })], bRoom),
    plan(3, room(), A.s5, [mv(3, 'ÓLAFUR fer', { [A.s5.o.id]: { x: 940, y: 520 }, [A.s5.d.id]: { x: 720, y: 300 } }), mv(3, 'Já, þaðan kom hann', { [A.s5.d.id]: { x: 670, y: 90 } })], bRoom),
    plan(4, room(), A.s5a, [mv(4, 'Þau taka', { [A.s5a.rug.id]: { x: 610, y: 410 }, [A.s5a.l.id]: { x: 560, y: 350 }, [A.s5a.d.id]: { x: 690, y: 350 } }), mv(4, 'DÍSA gengur til hans', { [A.s5a.l.id]: { x: 585, y: 410 }, [A.s5a.d.id]: { x: 640, y: 410 } })], bRoom),
    plan(5, room(), A.s6, [mv(5, 'ÓLAFUR dregur út', { [A.s6.o.id]: { x: 600, y: 150 } }), mv(5, 'Það er saga', { [A.s6.o.id]: { x: 370, y: 385 } }), mv(5, 'ÓLAFUR fer', { [A.s6.o.id]: { x: 930, y: 520 } })], bRoom),
    plan(7, room(), A.s8, [mv(7, 'DÍSA fer', { [A.s8.d.id]: { x: 940, y: 520 }, [A.s8.l.id]: { x: 330, y: 100 } }), mv(7, 'Ég vildi óska að þú værir dauð', { [A.s8.l.id]: { x: 860, y: 430 }, [A.s8.s.id]: { x: 890, y: 480 } }), mv(7, 'STEINUNN krýpur', { [A.s8.s.id]: { x: 420, y: 420 }, [A.s8.l.id]: { x: 290, y: 385 } })], bRoom),
    plan(8, room(), A.s9, [mv(8, 'STEINUNN tekur lengi', { [A.s9.s.id]: { x: 850, y: 440 }, [A.s9.o.id]: { x: 790, y: 420 } })], bRoom),
    plan(9, room(), A.s10, [mv(9, 'Nei!', { [A.s10.l.id]: { x: 560, y: 380 } }), mv(9, '{HLJÓÐ 12 ÚT}', { [A.s10.l.id]: { x: 330, y: 330 } })], bRoom),
    plan(10, church(), A.s11, [mv(10, 'LOFTUR gengur nokkur skref', { [A.s11.d.id]: { x: 420, y: 500 }, [A.s11.l.id]: { x: 500, y: 300 } }), mv(10, '(Kemur í flýti', { [A.s11.d.id]: { x: 560, y: 300 } })], bChurch),
    plan(12, church(), A.s13, [mv(12, 'LOFTUR steypist fram', { [A.s13.l.id]: { x: 470, y: 240 } })], bChurch),
    plan(13, church(), A.s14, [mv(13, 'DÍSA hleypur til Lofts', { [A.s14.d.id]: { x: 510, y: 270 }, [A.s14.o.id]: { x: 380, y: 290 } })], bChurch),
  ]);

  // rehearsals: two behind us with notes, three ahead
  const C = { l: 'Kári Snær', s: 'Guðrún Ósk', d: 'Embla Rós', o: 'Bjarni Freyr' };
  const D = (off, from, to, place, sc, note, free = {}) => ({ id: I(), date: iso(now + off * day), from, to, place, free, scenes: sc.map(n => K[n]), note });
  const dA = D(-4, '10:00', '14:00', 'Æfingasalurinn', [1, 2], 'Bara stofan. Bækurnar komnar, líka sú sem má brjóta.'), dB = D(-1, '10:00', '15:00', 'Æfingasalurinn', [0, 1, 2, 3, 4], 'Fyrsta rennsli á fyrsta þætti.');
  const days = [dA, dB, D(3, '10:00', '14:00', 'Æfingasalurinn', [7, 8, 9], 'Annar þáttur, bara þrjú inni. Rólegur dagur, enginn annar í salnum.', { [C.d]: 'n' }), D(5, '13:00', '18:00', 'Stóra sviðið', [10, 11, 12, 13], 'Kirkjan með hljóði. Hökullinn á Steinunni blautur í fyrsta sinn.', { [C.o]: 'm' }), D(8, '16:00', '22:00', 'Stóra sviðið', scenes.map((_, i) => i), 'Rennsli á öllu verkinu með ljósum og hljóði.')];
  const note = (d, start, whoN, text, done = false) => { const i = at(start); return { id: I(), day: d.id, line: i, snip: F.bare(lines[i] || '').slice(0, 40), who: whoN, text, done, at: now - (d === dA ? 4 : 1) * day }; };

  // what the actor playing LOFTUR already knows by heart: the first act
  const act2 = at('# ANNAR'), mine = readingOf(NOW, types, { directions: true }).filter(t => t.who === 'LOFTUR' && t.line < act2);
  const learn = { LOFTUR: Object.fromEntries(mine.map(t => [t.line + ':' + t.text.slice(0, 24), 1])) };

  const pads = [['fx', S.bells, .7], ['fx', S.hooves, .8], ['fx', S.steps, .8], ['fx', S.door, .9], ['fx', S.gust, .8], ['fx', S.thunder, 1], ['mood', S.river, .5], ['mood', S.storm, .6], ['mood', S.stone, .7], ['mood', S.drone, .6], ['music', S.far, .5], ['music', S.hymn, .8]]
    .map(([kind, sound, vol]) => ({ id: I(), sound, kind, vol, loop: kind === 'mood', fade: { fx: 0, mood: 3, music: 2 }[kind] }));
  // timings: the table read a little quicker than the page says, the run a little slower
  const secs = f => Object.fromEntries(scenes.map((s, i) => [s.key, Math.round(F.measure(lines.slice(s.line, s.end), types.slice(s.line, s.end)).minutes * 60 * (f + ((i * 7) % 5) * .03))]));
  const read = secs(.92), run = secs(1.08), sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const ran = Object.fromEntries(K.slice(0, 5).map(k => [k, run[k]]));

  const sc = {
    id, title: 'Galdra-Loftur (sýnisverk)', text: NOW, created: now, updated: now, demo: true, demoV: DEMO_V,
    meta: { title: 'Galdra-Loftur', credit: 'Leikrit í þremur þáttum, byggt á verki eftir', author: 'Jóhann Sigurjónsson', draft: '2. æfingahandrit', contact: 'nafn@example.com', source: 'Frumútgáfan er frá 1915 (Wikiheimild)\nHér stytt og umskrifað fyrir fjóra leikara' },
    sceneNums: true, print: { paper: 'a4', title: true, cast: true, wm: 'ÆFINGAHANDRIT' },
    chars: {
      'LOFTUR': { desc: "Skólapiltur á Hólum, rúmlega tvítugur, einkasonur ráðsmannsins. Missti móður sína ungur og ólst upp við að allir vissu hvað yrði úr honum nema hann sjálfur.\n\nVILL: Vald sem enginn getur tekið af honum. Fyrst úr bókum, svo með óskinni einni, og að lokum úr Rauðskinnu sjálfri. Undir því öllu vill hann að einhver segi honum að hann megi hætta.\n\nFELUR: Að hann er hræddur við föður sinn. Hann segir Steinunni það aldrei, heldur kallar hana óþolinmóða.\n\nTALAR: Í heilum setningum og fallegum myndum þegar hann er að forðast eitthvað. Stutt þegar hann segir satt. Spyr spurninga og svarar þeim sjálfur.\n\nHIN: Steinunni elskaði hann á meðan það var leyndarmál. Í Dísu sér hann sjálfan sig eins og hann hefði getað orðið. Ólaf tekur hann sem sjálfsagðan hlut, alveg fram í kirkjuna.\n\nÁ SVIÐI: Hendurnar eru aldrei kyrrar. Þegar þær stöðvast á áhorfandinn að verða hræddur." },
      'STEINUNN': { desc: "Vinnukona á staðnum, 23 ára, frænka Ólafs. Kom til Hóla í sumar og réði sig í eitt ár. Kann að lesa en segir engum frá því. Gengur með barn Lofts.\n\nVILL: Að hann segi það upphátt, fyrir framan einhvern. Ekki giftingu fyrst og fremst, heldur að vera ekki leyndarmál lengur.\n\nFELUR: Barninu, lengur en hún ætti. Hún vill að hann velji hana áður en hann þarf þess.\n\nTALAR: Beint. Segir hlutina einu sinni og bíður svo. Verður hljóðlátari eftir því sem hún reiðist meira.\n\nHIN: Lofti treystir hún þvert gegn betri vitund. Dísu öfundar hún af því hvað hún þarf lítið að hugsa sig um. Ólafi segir hún næstum því allt, og það er hennar síðasta tækifæri.\n\nÁ SVIÐI: Hún vinnur á meðan hún talar: þurrkar, brýtur saman, ber. Í síðasta þætti stendur hún kyrr í fyrsta sinn, í rauðum hökli með ána í hárinu." },
      'ÓLAFUR': { desc: "Æskuvinur Lofts, 24 ára, sér um hestana á staðnum. Ólst upp hjá móður sem trúði honum fyrir öllu of snemma, og hefur síðan verið sá sem fólk segir hluti.\n\nVILL: Að vera valinn, bara einu sinni. Hann hefur elskað Steinunni árum saman og kom henni sjálfur í vist á Hólum.\n\nFELUR: Þessu, með því að bjóðast til að vera bróðir hennar. Hann felur líka reiðina, þangað til hann brýtur bókina.\n\nTALAR: Hægt og þurrt. Segir sögur þegar hann ætti að segja nei. Fyndnastur þegar honum líður verst og tekur aldrei eftir því sjálfur.\n\nHIN: Lofti fyrirgefur hann í hvert sinn, og í hvert sinn aðeins of seint. Steinunni skilur hann daginn eftir. Dísu þarf hann að segja sannleikann, og gerir það verr en hann ætlaði sér.\n\nÁ SVIÐI: Alltaf á leiðinni inn eða út, með eitthvað í höndunum sem annar á. Hann á síðustu orðin í verkinu." },
      'DÍSA': { desc: "Dóttir biskupsins, 19 ára, nýkomin heim eftir ár í burtu. Var send til að læra að vera fullorðin og lærði að sakna.\n\nVILL: Að allt sé eins og það var, nema að nú sé hún spurð. Hún vill Loft úr barnæskunni og fær annan mann með sama andlit.\n\nFELUR: Að hún tók strax eftir því að eitthvað var að. Hún segir það sem brandara, og enginn svarar.\n\nTALAR: Hratt og í krókum, eins og hún sé að hlaupa niður brekku. Biður um sögur. Þegar hún hættir að tala er hún búin að skilja.\n\nHIN: Loft elskar hún eins og hann er þegar hann er hjá henni, og það er líka raunverulegur maður. Ólaf lítur hún á sem hluta af heimilinu. Steinunni hittir hún varla, og það situr í henni á eftir.\n\nÁ SVIÐI: Hún kemur með birtuna inn. Hún stelur kirkjulyklinum og spilar sálminn sjálf, með einni vitlausri nótu." },
    },
    plot: {
      LOFTUR: { [K[0]]: 'Svört skólatreyja, hvítur kragi', [K[3]]: 'Sama, kraginn fráhnepptur', [K[5]]: 'Hrein skyrta: hann vissi að faðir hans myndi senda einhvern', [K[10]]: 'Sama skyrtan, þremur dögum síðar', [K[12]]: 'Treyjan slitin upp (tvítak með frönskum rennilás)' },
      STEINUNN: { [K[1]]: 'Sparifötin: dökkblátt, silfurmillur á bolnum', [K[2]]: 'Sama', [K[7]]: 'Hversdagsföt úr vaðmáli. Bolurinn þarf að rifna af í einu, hvítur serkur undir', [K[8]]: 'Fer aftur í bolinn á sviðinu', [K[12]]: 'Rauði hökullinn yfir serknum. Hvort tveggja rennblautt (vatnið á að vera volgt!)' },
      'DÍSA': { [K[3]]: 'Reiðföt, fer úr þeim á meðan hún talar', [K[4]]: 'Ljós kjóll undir reiðfötunum', [K[6]]: 'Sami ljósi kjóllinn', [K[10]]: 'Dökk kápa yfir náttserk', [K[12]]: 'Sama, hettan uppi', [K[13]]: 'Sama, hettan niðri' },
      'ÓLAFUR': { [K[0]]: 'Vinnuföt, reiðstígvél', [K[2]]: 'Kirkjuföt sem passa honum ekki', [K[5]]: 'Vinnufötin, holdvot', [K[8]]: 'Sama, hálfþurrt', [K[11]]: 'Sama, sjal Steinunnar undir hendinni', [K[12]]: 'Sama. Sjalið um hálsinn' },
    },
    props: {
      'galdrabókin': { note: 'Þrjú eintök: spjaldbindið brotnar á hverri sýningu', source: 'Búið til' }, 'böggull': { note: 'Utan um bókina, snæri sem leysist strax', source: 'Búið til' },
      silfurskildingur: { note: 'Ólafur tekur aldrei við honum', source: 'Leikmunadeild' }, 'lykill að dragkistunni': { note: 'Alltaf í vasa Lofts', source: 'Leikmunadeild' }, 'flugábreiðan': { note: 'Liggur á gólfinu frá byrjun og enginn tekur eftir henni', source: 'Leikmyndin' },
      'reikningsbók': { source: 'Leikmunadeild' }, 'lykill að skríninu': { source: 'Leikmunadeild' }, 'peningapoki': { note: 'Þungur. Hljóðið þegar hann lendir í kistunni skiptir máli.', source: 'Leikmunadeild' },
      fata: { note: 'Vatn í henni', source: 'Húsið á hana' }, 'gólfþvaga': { source: 'Húsið á hana' }, 'odysseifskviða': { note: 'Opnast alltaf á sama stað', source: 'Bókasafnið' },
      kirkjulykillinn: { note: 'Stór, svo hann sjáist frá aftasta bekk', source: 'Leikmunadeild' }, lyng: { note: 'Nýtt á hverri sýningu', source: 'Sviðsmaður' }, 'rauðskinna': { note: 'Stærri en maður býst við, og létt. Loftur snertir hana aldrei.', source: 'Búið til' },
    },
    cuefx: {
      SQ1: { sound: S.river, vol: .35, loop: true, fade: 4, out: 6, carry: true }, SQ2: { sound: S.bells, vol: .6, fade: 0 }, SQ3: { sound: S.bells, vol: .6, fade: 0 }, SQ4: { sound: S.steps, vol: .8, fade: 0 }, SQ5: { sound: S.hooves, vol: .7, fade: 0 },
      SQ6: { sound: S.far, vol: .3, fade: 2, dip: .5 }, SQ7: { sound: S.far, vol: .6, fade: 3 }, SQ8: { sound: S.storm, vol: .55, loop: true, fade: 3, stop: true, carry: true }, SQ9: { dip: .3, dipOf: 'SQ8', fade: 4 }, SQ10: { dip: 1, dipOf: 'SQ8', fade: 2 },
      SQ11: { sound: S.gust, vol: .8, fade: 0 }, SQ12: { sound: S.drone, vol: .7, loop: true, fade: 5, out: 3 }, SQ13: { sound: S.door, vol: .9, fade: 0, stop: true }, SQ14: { sound: S.hymn, vol: .6, loop: true, fade: 1, out: 4 }, SQ15: { sound: S.steps, vol: .8, fade: 0 }, SQ16: { sound: S.door, vol: 1, fade: 0 },
      SQ17: { sound: S.thunder, vol: 1, fade: 0 }, SQ18: { sound: S.stone, vol: .7, loop: true, fade: 3, out: .3 },
      LX1: { color: '#e2b487', level: .45, fade: 5 }, LX2: { color: '#ffbe60', level: .35, fade: 3 }, LX3: { color: '#d9806a', level: .6, fade: 60 }, LX4: { color: '#f4f8ff', level: .85, fade: 4 }, LX5: { color: '#7f8c92', level: .5, fade: 2 }, LX6: { color: '#8f7a5a', level: .15, fade: 6 },
      LX7: { color: '#aac8e8', level: .3, fade: 5 }, LX8: { color: '#0a0e18', level: .03, fade: 3 }, LX9: { color: '#ffb45a', level: .8, fade: 0 }, LX10: { color: '#aac8e8', level: .25, fade: 0 }, LX11: { color: '#f0e6d2', level: .6, fade: 20 },
    },
    board: { pads, master: .9, fade: 2 },
    plans, learn,
    reh: {
      cast: { LOFTUR: C.l, STEINUNN: C.s, 'DÍSA': C.d, 'ÓLAFUR': C.o }, factor: 3, days,
      mail: { [C.l]: 'kari@example.com', [C.s]: 'gudrun@example.com', [C.d]: 'embla@example.com', [C.o]: 'bjarni@example.com' },
      notes: [
        note(dA, 'Líkaminn hefur sitt minni.', ['STEINUNN'], 'Ekki ásökun. Hún er bara að segja honum hvernig þetta er.'),
        note(dA, 'Hvað eru kossar?', ['LOFTUR'], 'Of grimmt. Honum finnst þetta í alvöru áhugaverð spurning.', true),
        note(dB, 'Hvað eru kossar?', ['LOFTUR'], 'Aftur: spurðu hana, ekki salinn.'),
        note(dB, 'Dauðir menn vita enga leyndardóma.', ['ÓLAFUR'], 'Fínt svona þurrt. Halda þessu.', true),
        note(dB, 'Hana! — segðu það!', ['DÍSA'], 'Hún vill heyra lygasögu. Þess vegna kom hún heim.'),
        note(dB, 'LOFTUR þegir, rjálar við', ['LOFTUR', 'STEINUNN'], 'Lengri þögn. Áin heyrist, og ekkert annað.'),
        note(dB, 'Þau taka', ['*'], 'Öll: ábreiðan fer of hægt fram á gólfið. Takið hana upp áður en setningin er búin.'),
      ],
    },
    reads: [{ at: now - 9 * day, total: sum(read), scenes: read, rate: 1, whole: true }],
    runs: [{ id: I(), at: now - day, scenes: ran }],
    scraps: [
      { id: I(), at: now - day, scene: 'PENINGARNIR', text: SCRAPS[0] },
      { id: I(), at: now - day, scene: 'BÓKIN', text: SCRAPS[1] },
    ],
    pitch: {
      logline: 'Skólapiltur á Hólum óskar sér svo heitt að einhver deyr, og fer í kirkjuna um miðja nótt til að sækja valdið sem gæti bætt fyrir það.',
      synopsis: 'Loftur er sonur ráðsmannsins á Hólum og lærðari en allir í kringum hann. Hann les bækur sem enginn má vita af og trúir því að óskin ein geti breytt heiminum.\n\nSteinunn vinnukona elskar hann og ber barn hans undir belti. Dísa biskupsdóttir kemur heim eftir ár í burtu, og með henni sér Loftur líf sem hann gæti átt í staðinn. Hann segir óskina upphátt. Daginn eftir er Steinunn drukknuð í ánni.\n\nÍ síðasta þætti stendur hann í kirkjunni í tunglsljósi og kallar Gottskálk biskup grimma upp úr gröfinni til að ná af honum Rauðskinnu, bók máttarins. Það er ekki biskupinn sem svarar.',
      needs: 'Tvö leikrými, eitt sem er alltaf eins og eitt sem er bara ljós. Fjórir leikarar. Orgel eða góð upptaka af því.',
    },
    prog: {
      sub: 'Stofa, kirkja og ein ósk', venue: 'Stóra sviðið (dæmi)', dates: 'Frumsýning 14. mars 2027 (dæmi)',
      about: 'Jóhann Sigurjónsson (1880–1919) sótti efnið í þjóðsöguna um Galdra-Loft, skólapilt á Hólum sem vildi ná Rauðskinnu af Gottskálki biskupi grimma. Leikritið kom út árið 1915.\n\nHér er það stytt og umskrifað fyrir fjóra leikara. Þetta er sýnisverk, sett upp eins og sýning í æfingu, til að sýna hvað Baksviðs getur. Leikhópurinn, dagarnir og athugasemdirnar eru tilbúningur.',
      crew: 'Leikstjórn: [nafn]\nLeikmynd: [nafn]\nBúningar: [nafn]\nLýsing: [nafn]\nHljóðmynd: Baksviðs\nSýningarstjórn: [nafn]', thanks: 'Þakkir fær Wikiheimild, þar sem frumútgáfan er geymd og lesin yfir.', scenes: true, sounds: true,
    },
  };
  // the pages were locked when the copy went to the company: what has come since makes a page 12A, and "4A" among the scenes
  { const base = LX.printOpts({ ...sc, text: OLD, lock: null }, F.classify(OLD.split('\n'))); sc.lock = { text: OLD, starts: LX.pageStarts(LX.layout(OLD, base)), paper: base.paper, at: now - 5 * day }; }

  // the translation, with a piece in each state: by hand, a machine draft, done before the original changed, not yet
  const pieces = piecesOf(lines, types), oldPieces = piecesOf(OLD.split('\n'), F.classify(OLD.split('\n'))), tr = sc.tr = { lang: 'English', title: 'Loftur the Sorcerer', parts: {} };
  const piece = (start, text, more = {}) => { const p = pieces.find(p => p.text.trimStart().startsWith(start)); if (!p) return console.warn('demo: no piece', start); tr.parts[p.key] = { text, src: p.text, at: now - 2 * day, auto: false, ...more }; };
  piece('# FYRSTI', '# ACT ONE'); piece('# ANNAR', '# ACT TWO'); piece('# ÞRIÐJI', '# ACT THREE');
  piece('.RAUÐSKINNA', EN_CHURCH); piece('.DÍSA FINNUR', EN_END, { auto: true });
  piece('.ÓSKIN', EN_WISH, { src: oldPieces.find(p => p.text.startsWith('.ÓSKIN'))?.text || '' });

  // the versions: the bare text, the one that went to the cast, and the revision marked from it
  const bareText = CHANGES.slice(0, -1).reduce((s, [a, b]) => was(s, a, b), NOW).replace(/\{([^{}\n]+)\} ?/g, (m, x) => { const g = F.tagOf(x); return g.kind === 'cue' ? '' : m.endsWith(' ') ? g.word + ' ' : g.word; }).split('\n').filter(l => !/^(=(?!==)|\[\[)/.test(l)).join('\n').replace(/\n{3,}/g, '\n\n');
  await versions.add({ script: id, name: 'Textinn einn, án merkja', text: bareText, at: now - 30 * day });
  const vOld = await versions.add({ script: id, name: 'Til leikhópsins', text: OLD, at: now - 5 * day });
  sc.rev = { base: vOld, name: 'Til leikhópsins', colour: 1, since: now - 5 * day };
  await scripts.put(sc);

  // Hugmyndir: pinned, tagged, with a picture, a hummed tune, loose, in the drawer, in the bin
  const hum = hummed(), tune = { id: I(), type: 'audio/wav', blob: hum.blob, name: 'raul.wav', created: now }; await media.put(tune);
  const idea = (text, ago, more = {}) => put({ id: I(), kind: 'idea', text, media: [], created: now - ago * 36e5, updated: now - ago * 36e5, ...more });
  await idea('Hvað ef áin heyrist strax þegar fólk sest? Þá er hún búin að vera með allan tímann þegar Steinunn fer út. #hljóð #upphaf', 2, { pinned: true });
  await idea('Sálmurinn, raulaður í símann. Dísa má alveg spila eina vitlausa nótu. #tónlist', 20, { audio: tune.id });
  await idea('Áin í dag, eftir rigninguna. Þetta er liturinn á öðrum þætti. #leikmynd #litir', 26, { media: [pic.ain.id] });
  await idea('Steinunn í hökli Gottskálks. Hann biður um vald og fær hana. #persónur', 50);
  await idea('Ólafur segir það sem Loftur þarf að heyra, strax í fyrsta atriði: „Þegar ég lét af að óska, fékk ég loksins frið í sálina.“ #persónur', 58);
  await idea('Heyrt í strætó: „Ég er ekki týnd, ég er bara ekki komin.“ #setningar', 75, { work: null });
  await idea('Annað leikrit: Steinunn segir söguna sjálf. Hún á síðasta orðið. #næst', 120, { drawer: true });
  await idea('Alvöru hestur á sviðinu. (Nei.)', 160, { trashed: true });

  // Dagbók: the work's own pages, and one general
  const diary = (ago, text, more = {}) => put({ id: I(), kind: 'diary', day: iso(now - ago * day), text, media: [], created: now - ago * day, ...more });
  await diary(0, 'Strikaði út vegabæturnar og tvær replikur eftir æfinguna í gær, og setti máríerluungann aftur inn. Dísa þarf hann. Breytingarnar eru merktar á spássíunni, svo leikhópurinn sjái þær strax, og það sem fór er í Afgöngum ef ég vil það aftur.');
  await diary(1, 'Fyrsta rennsli á fyrsta þætti. Flugábreiðan virkar um leið og enginn reynir að gera hana fallega. Þau standa bara á gömlu teppi og loka augunum.\n\nMuna: kvöldroðinn þarf heila mínútu. Það má enginn sjá hann byrja.', { media: [pic.stofa.id] });
  await diary(4, 'Bara Loftur, Steinunn og Ólafur í dag. „Líkaminn hefur sitt minni.“ Allt varð hljótt í salnum.');
  await diary(9, 'Samlestur á öllu verkinu. Lengra en mig minnti og fyndnara en mig minnti, sérstaklega Dísa.');
  await diary(2, 'Þetta er almenna dagbókin, fyrir allt sem tilheyrir engu verki. Dagbók sýnisverksins er í listanum til hliðar.\n\nSá leiksýningu í kvöld þar sem allt gerðist í einum stiga. Hugsaði alla leiðina heim um hvað einn hlutur getur borið mikið.', { work: null, media: [pic.joklasoley.id] });

  // Umsóknir: something in every state
  const sub = more => put({ id: I(), kind: 'sub', ...more });
  await sub({ type: 'Leikhús', to: 'Leikhúsið við höfnina (dæmi)', what: 'Handrit og stutt lýsing', deadline: iso(now + 6 * day), status: 'Í vinnslu', note: 'Senda 2. æfingahandrit, ekki 1.', link: 'https://example.com',
    pack: { parts: { logline: true, synopsis: true, facts: true, chars: true, sample: true, bio: true, needs: true }, scenes: [K[4]] } });
  await sub({ type: 'Keppni', to: 'Samkeppni um leikmynd (dæmi)', what: 'Ein hugmynd, fimm myndir', deadline: iso(now + 40 * day), status: 'Hugmynd' });
  await sub({ type: 'Styrkur', to: 'Sviðslistasjóður (dæmi)', what: 'Umsókn um styrk', deadline: iso(now - 10 * day), sent: iso(now - 12 * day), answerBy: iso(now + 20 * day), status: 'Send', amount: '1.500.000 kr.' });
  await sub({ type: 'Hátíð', to: 'Leiklistarhátíð að vori (dæmi)', what: 'Leiklestur á þriðja þætti', sent: iso(now - 45 * day), status: 'Já', note: 'Leiklestur í kirkju, með orgeli.' });
  await sub({ type: 'Leikhús', to: 'Kjallaraleikhúsið (dæmi)', what: 'Handrit', sent: iso(now - 60 * day), status: 'Biðlisti' });
  await sub({ type: 'Styrkur', to: 'Ferðastyrkur (dæmi)', what: 'Viku á Hólum', sent: iso(now - 70 * day), status: 'Nei', amount: '200.000 kr.' });

  // a draft for the website, waiting in /admin: nothing is published from here
  await put({ id: I(), kind: 'post', status: 'draft', title: 'Hvað kostar ein ósk? (sýnisdæmi)', text: 'Í gær renndum við fyrsta þætti af *Galdra-Lofti* í fyrsta sinn. Orgelið var ekki komið, svo við rauluðum sálminn.\n\nÞað var næstum betra.' });
  return id;
}
