/* Baksviðs — MINNIÐ: a second safe place for everything she makes, so nothing can be lost.
   A little while after each change, whatever is new goes to a private GitHub repository through the
   code service (service/worker.js, /minni). Git keeps every earlier copy as well, so even a work she
   wrote over, or a device that sends an old copy, can be found again.
     handrit/<id>.json    a work, with its saved versions
     herbergi/<id>.json   an idea, a board, a diary day, a submission, a sound …
     myndir/<id>          a picture or recording as it is; myndir/<id>.json says what it is
   A copy there that is NEWER than this device's (another device was used since) is never covered.
   Nothing is ever deleted there. The sample play and its examples are not kept.
   The door: this device must have her key (gate.js memoryKey), made when she types her password. */
import { SERVICE } from './door.js?v=20261222c';
import { scripts, versions, items, media, mediaOf } from './store.js?v=20261222c';

const enc = new TextEncoder();
const MAX = 50e6;                        // a recording bigger than this stays in Drive and her own backups
const safe = id => String(id).replace(/[^\w-]/g, '_').slice(0, 64);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function gitSha(bytes) {
  const head = enc.encode(`blob ${bytes.length}\0`), all = new Uint8Array(head.length + bytes.length);
  all.set(head); all.set(bytes, head.length);
  return hex(await crypto.subtle.digest('SHA-1', all));
}
function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const stamp = o => (o && (o.script || o.item) && (o.script || o.item).updated) || 0;

/** key(): '' (no password), the key, or null (she must type the password once on this device).
    onState({at, err, msg, busy}) after every round. */
export function createMemory({ key, onState = () => { } }) {
  let busy = null, again = false, timer = null;
  const book = () => { try { return JSON.parse(localStorage.getItem('bs.mem') || '{}'); } catch { return {}; } };
  const mark = o => { const b = { ...book(), ...o }; localStorage.setItem('bs.mem', JSON.stringify(b)); onState({ ...b, busy: !!busy }); };

  async function call(path, opts = {}) {
    const k = key();
    if (k === null) throw Object.assign(new Error('pw'), { pw: true });
    if (!SERVICE) throw new Error('Þjónustan er ekki komin upp.');
    let r;
    try { r = await fetch(SERVICE + '/minni' + path, { method: opts.method || 'GET', headers: { ...(k ? { 'X-Kk': k } : {}), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }, body: opts.body }); }
    catch { throw Object.assign(new Error('offline'), { offline: true }); }
    if (opts.raw && r.ok) return r;
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) throw Object.assign(new Error(j.error || 'pw'), { pw: true });
    if (!r.ok) throw Object.assign(new Error(j.error || String(r.status)), { status: r.status });
    return j;
  }
  const raw = p => call('/raw?p=' + encodeURIComponent(p), { raw: true });
  const blob = async bytes => (await call('/blob', { method: 'POST', body: JSON.stringify({ content: b64(bytes), encoding: 'base64' }) })).sha;

  /** everything that should be there, newest work first */
  async function wanted() {
    const vs = await versions.all(), files = [];
    for (const s of (await scripts.all()).filter(x => !x.demo)) {
      const { _before, _dayCopy, ...script } = s;
      files.push({ path: `handrit/${safe(s.id)}.json`, updated: s.updated || 0, body: { app: 'baksvid', v: 1, script, versions: vs.filter(v => v.script === s.id).sort((a, b) => a.at - b.at) } });
    }
    const its = (await items.all()).filter(x => !x.demo);
    for (const it of its) files.push({ path: `herbergi/${safe(it.id)}.json`, updated: it.updated || 0, body: { app: 'baksvid', v: 1, item: it } });
    return { files, media: [...new Set(its.flatMap(mediaOf))] };
  }

  async function round() {
    const now = await call('');
    let head = now.head;
    const there = new Map(now.tree.map(x => [x.path, x.sha]));
    const { files, media: mids } = await wanted();
    let batch = [], sent = 0;
    const commit = async () => {
      if (!batch.length) return;
      head = (await call('/commit', { method: 'POST', body: JSON.stringify({ head, files: batch, note: `Minni · ${batch.length} ${batch.length === 1 ? 'skrá' : 'skrár'}` }) })).head;
      sent += batch.length; batch = [];
    };
    for (const f of files) {
      const bytes = enc.encode(JSON.stringify(f.body)), sha = await gitSha(bytes), was = there.get(f.path);
      if (was === sha) continue;
      // another device may have sent a newer copy since: that one stays on top
      if (was) { const o = await (await raw(f.path)).json().catch(() => null); if (stamp(o) > f.updated) continue; }
      batch.push({ path: f.path, sha: await blob(bytes) });
      if (batch.length >= 25) await commit();
    }
    await commit();                       // the words first, then the pictures and recordings
    for (const id of mids) {
      const p = `myndir/${safe(id)}`;
      if (there.has(p)) continue;         // a picture never changes: once there, it is there
      const m = await media.get(id);
      if (!m || !m.blob || m.blob.size > MAX) continue;
      const { blob: b, ...meta } = m;
      batch.push({ path: p, sha: await blob(new Uint8Array(await b.arrayBuffer())) });
      batch.push({ path: p + '.json', sha: await blob(enc.encode(JSON.stringify({ ...meta, mime: b.type }))) });
      if (batch.length >= 8) await commit();
    }
    await commit();
    return sent;
  }

  /** a round now (or right after the one that is running) */
  function now() {
    clearTimeout(timer);
    if (busy) { again = true; return busy; }
    if (!navigator.onLine) { mark({ err: 'offline' }); return Promise.resolve(); }
    busy = round()
      .then(() => mark({ at: Date.now(), err: '', msg: '' }))
      // 409: another device sent a copy at the same moment; try again in a little while
      .catch(e => mark({ err: e.pw ? 'pw' : e.offline ? 'offline' : e.status === 409 ? (again = true, '') : 'svc', msg: e.message }))
      .finally(() => { busy = null; onState({ ...book(), busy: false }); if (again) { again = false; soon(4e3); } });
    onState({ ...book(), busy: true });
    return busy;
  }
  /** after a change: wait until the writing settles a little */
  function soon(ms = 40e3) { clearTimeout(timer); timer = setTimeout(now, ms); }

  /** everything in the memory, in the shape of her own backup file (store.js restore() takes it) */
  async function fetchAll(progress = () => { }) {
    const t = await call('');
    const j = { app: 'baksvid', v: 2, scripts: [], versions: [], items: [], media: [] };
    const list = t.tree.filter(x => !/^myndir\/[\w-]+$/.test(x.path));
    let n = 0;
    for (const x of list) {
      progress(++n, list.length);
      const o = await (await raw(x.path)).json().catch(() => null);
      if (!o) continue;
      if (x.path.startsWith('handrit/') && o.script) { j.scripts.push(o.script); j.versions.push(...(o.versions || [])); }
      else if (x.path.startsWith('herbergi/') && o.item) j.items.push(o.item);
      else if (x.path.startsWith('myndir/') && o.id) {
        const b = await (await raw(x.path.slice(0, -5))).arrayBuffer();
        const { mime, ...meta } = o;
        j.media.push({ ...meta, data: URL.createObjectURL(new Blob([b], { type: mime || '' })) });
      }
    }
    return j;
  }
  /** how many works are kept there (for a device that has none yet) */
  async function count() { const t = await call(''); return t.tree.filter(x => x.path.startsWith('handrit/')).length; }

  return { now, soon, fetchAll, count, state: () => ({ ...book(), busy: !!busy }) };
}
