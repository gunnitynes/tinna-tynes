/* Baksviðs — pictures and recordings. A picture is made smaller once, when it comes in (long side
   1600 px, JPEG), so a board of forty photos from a phone stays light; its colours are read then too.
   A voice memo is recorded as sound and, where the browser can, written out as she speaks
   (the browser's own speech recognition, in Icelandic). */
import { media, uid } from './store.js?v=20261210zl';

const urls = new Map();
/** an address the page can show; made once per picture */
export async function url(id) {
  if (!id) return '';
  if (urls.has(id)) return urls.get(id);
  const m = await media.get(id);
  if (!m || !m.blob) return '';
  const u = URL.createObjectURL(m.blob); urls.set(id, u); return u;
}
export const meta = id => media.get(id).then(m => m && { ...m, blob: undefined });

/** a picture file → stored, smaller, with its colours */
export async function addImage(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); }
  catch { throw new Error(localStorage.getItem('bs.lang') === 'en' ? `This browser can’t open “${file.name || 'the picture'}”. Try JPEG or PNG.` : `Þessi vafri getur ekki opnað „${file.name || 'myndina'}“. Prófaðu JPEG eða PNG.`); }
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), hh = Math.round(bmp.height * k);
  const c = new OffscreenCanvas(w, hh), g = c.getContext('2d');
  g.drawImage(bmp, 0, 0, w, hh);
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality: .86 });
  const colors = palette(bmp);
  bmp.close && bmp.close();
  const m = { id: uid(), type: 'image/jpeg', blob, w, h: hh, colors, name: (file.name || 'mynd').replace(/\.[^.]+$/, '') + '.jpg', created: Date.now() };
  await media.put(m);
  return m;
}
export async function addAudio(blob, name) {
  const m = { id: uid(), type: blob.type || 'audio/webm', blob, name: name || 'upptaka', created: Date.now() };
  await media.put(m);
  return m;
}

/* the colours of a picture: a small copy, then k-means on its pixels (five, most-used first) */
export function palette(src, k = 5) {
  const S = 48, c = new OffscreenCanvas(S, S), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data, px = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]);
  return kmeans(px, k);
}
export function kmeans(px, k) {
  if (!px.length) return [];
  // start from points spread through the picture's own colours (darkest to lightest)
  const sorted = px.slice().sort((a, b) => lum(a) - lum(b));
  let cent = Array.from({ length: k }, (_, i) => sorted[Math.floor((i + .5) / k * sorted.length)].slice());
  let lab = new Uint8Array(px.length);
  for (let it = 0; it < 10; it++) {
    px.forEach((p, i) => { let b = 0, bd = 1e9; cent.forEach((c, j) => { const dd = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (dd < bd) { bd = dd; b = j; } }); lab[i] = b; });
    const sum = cent.map(() => [0, 0, 0, 0]);
    px.forEach((p, i) => { const s = sum[lab[i]]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
    cent = sum.map((s, j) => s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3], s[3]] : cent[j]);
  }
  const out = cent.filter(c => c[3]).sort((a, b) => b[3] - a[3]).map(hex);
  return [...new Set(out)];
}
const lum = p => .2126 * p[0] + .7152 * p[1] + .0722 * p[2];
export const hex = p => '#' + p.slice(0, 3).map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** the colours of a whole board: every picture's colours together, the closest merged */
export function boardPalette(lists, k = 7) {
  const px = []; lists.forEach(l => (l || []).forEach((c, i) => { for (let n = 0; n < 5 - i; n++) px.push(rgb(c)); }));
  return px.length ? kmeans(px, Math.min(k, px.length)) : [];
}

/* ── voice memo ── */
export const canRecord = () => !!(navigator.mediaDevices && window.MediaRecorder);
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
/** start recording; onText gets what has been heard so far (if the browser can listen in Icelandic) */
export async function record({ onText = () => { } } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : {});
  const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.start(1000);
  let heard = '', live = null, stopped = false;
  if (SR) {
    try {
      live = new SR(); live.lang = localStorage.getItem('bs.lang') === 'en' ? 'en-GB' : 'is-IS'; live.continuous = true; live.interimResults = true;
      live.onresult = e => {
        let fin = '', tmp = '';
        for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript + ' ') : (tmp += e.results[i][0].transcript));
        heard = (fin + tmp).replace(/\s+/g, ' ').trim(); onText(heard);
      };
      live.onend = () => { if (!stopped) try { live.start(); } catch { } };
      live.onerror = () => { };
      live.start();
    } catch { live = null; }
  }
  const t0 = Date.now();
  return {
    listening: !!live,
    seconds: () => Math.round((Date.now() - t0) / 1000),
    stop: () => new Promise(ok => {
      stopped = true; try { live && live.stop(); } catch { }
      rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); ok({ blob: new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' }), text: heard }); };
      rec.stop();
    }),
  };
}
