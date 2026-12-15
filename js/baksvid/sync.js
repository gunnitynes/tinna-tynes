/* Baksviðs — keeping this computer and her Drive the same.
   This computer is where she writes; Drive is where it is safe and where her other computers find it.
   Each work carries `updated` (when it last changed, on whatever computer). This computer remembers,
   per work, the last `updated` it sent (pushed) and the last it saw in Drive (remote):
     changed here only          → send it
     changed in Drive only      → take it
     changed in both places     → keep this one, and keep the Drive one as a saved version
                                  ("Úr annarri tölvu") — so nothing is ever lost
     only in Drive              → bring it here
     gone from Drive, untouched → it was deleted on another computer: into the bin here (not deleted)
   Saved versions are written once and never change, so they are simply copied both ways.
   The other rooms (ideas, boards, diary) go to Baksviðs/Minnisbók as one small file each, by the same
   rule — except that when both sides changed, the newer one wins (a note, not a play). Pictures and
   recordings go to Baksviðs/Myndir as real image/sound files she can open in Drive; they never change,
   so they are only copied where they are missing.
   decide() is the rule on its own, so it can be tested; createSync() runs it against Drive. */
import { toFountain } from './fountain.js?v=20261215c';

export function decide(local, remote, book) {
  const known = book || {};
  if (local && !remote) {
    if (!known.d) return 'create';
    return local.updated > (known.pushed || 0) ? 'create' : 'gone';
  }
  if (!local && remote) return 'insert';
  if (!local && !remote) return 'none';
  const here = local.updated > (known.pushed || 0) && local.updated !== remote.updated;
  const there = remote.updated > (known.remote || 0) && remote.updated !== local.updated;
  if (here && there) return 'conflict';
  if (here) return 'push';
  if (there) return 'pull';
  return 'none';
}

const clean = sc => { const { _before, _dayCopy, ...k } = sc; return k; };
const safeName = s => (String(s || 'Án titils').replace(/[\\/:*?"<>|\n]+/g, ' ').trim() || 'Án titils').slice(0, 120);

/** api: drive.js (or a stand-in for tests); store: store.js; book: this computer's memory of what went where */
export function createSync({ api, store, book, onChange = () => { }, onState = () => { } }) {
  let running = null, again = false, timer = null;
  const B = () => { const b = book.get() || {}; b.s = b.s || {}; b.v = b.v || {}; return b; };

  async function folders(b) {
    const was = b.root;
    b.root = await api.folder('Baksviðs');
    // a different folder than last time (the old one renamed, moved to the bin …): what this computer
    // remembers no longer applies — send everything again rather than read the empty folder as "deleted"
    if (was && was !== b.root) { b.s = {}; b.v = {}; }
    b.vf = await api.folder('Útgáfur', b.root);
    return b;
  }
  async function pushOne(b, sc, dId, fId) {
    const body = JSON.stringify({ app: 'baksvid', v: 1, script: clean(sc) });
    const props = { bs: 'script', bsId: sc.id, updated: String(sc.updated) };
    const r = await api.write({ id: dId, name: safeName(sc.title) + '.baksvid.json', parent: b.root, props, body });
    const text = toFountain(sc.text || '', { ...(sc.meta || {}), title: (sc.meta && sc.meta.title) || sc.title });
    const f = await api.write({ id: fId, name: safeName(sc.title) + '.fountain', parent: b.root, mime: 'text/plain', props: { bs: 'fountain', bsId: sc.id }, body: text });
    b.s[sc.id] = { d: r.id, f: f.id, pushed: sc.updated, remote: sc.updated };
  }
  async function pullOne(b, file, fountainId) {
    const j = JSON.parse(await api.read(file.id));
    if (!j || j.app !== 'baksvid' || !j.script || !j.script.id) return null;
    return { sc: j.script, book: { d: file.id, f: fountainId, pushed: j.script.updated, remote: j.script.updated } };
  }

  async function run() {
    const b = await folders(B());
    let files = await api.list(b.root);
    // works she deleted for good on this computer (perhaps while Drive was not connected): their files go to Drive's bin
    const del = new Set(b.del || []);
    if (del.size) {
      for (const f of files) if (del.has((f.appProperties || {}).bsId)) await api.trash(f.id);
      for (const f of await api.list(b.vf)) if (del.has((f.appProperties || {}).bsId)) await api.trash(f.id);
      files = files.filter(f => !del.has((f.appProperties || {}).bsId));
      for (const id of del) delete b.s[id];
      b.del = [];
    }
    const remote = new Map(), fountains = new Map();
    for (const f of files) {
      const p = f.appProperties || {};
      if (p.bs === 'script' && p.bsId) remote.set(p.bsId, { id: f.id, updated: Number(p.updated) || 0 });
      if (p.bs === 'fountain' && p.bsId) fountains.set(p.bsId, f.id);
    }
    // the demo play (demo: true) lives on each computer by itself and never goes to Drive
    const locals = new Map((await store.scripts.all()).filter(s => !s.demo).map(s => [s.id, s]));
    const changed = [];
    for (const id of new Set([...locals.keys(), ...remote.keys()])) {
      const L = locals.get(id), R = remote.get(id), k = b.s[id] || {};
      const dId = R ? R.id : undefined, fId = fountains.get(id);
      const what = decide(L, R, k);
      if (what === 'create' || what === 'push') { await pushOne(b, L, dId, fId); }
      else if (what === 'insert' || what === 'pull') {
        const got = await pullOne(b, R, fountains.get(id));
        if (!got) continue;
        const now = await store.scripts.get(id);   // she may have typed while this was on its way
        if (now && L && now.updated !== L.updated) {
          await store.versions.add({ script: id, name: 'Úr annarri tölvu', text: got.sc.text || '', at: got.sc.updated });
          await pushOne(b, now, dId, fId);
        } else {
          await store.scripts.put(got.sc); b.s[id] = got.book; changed.push(id);
        }
      } else if (what === 'conflict') {
        const got = await pullOne(b, R, fountains.get(id));
        if (got) await store.versions.add({ script: id, name: 'Úr annarri tölvu', text: got.sc.text || '', at: got.sc.updated });
        await pushOne(b, L, dId, fId);
        changed.push(id);
      } else if (what === 'gone') {
        if (!L.trashed) { await store.scripts.put({ ...L, trashed: true, updated: L.updated }); changed.push(id); }
        delete b.s[id];
      } else if (R) { b.s[id] = { ...k, d: R.id, f: fountains.get(id) || k.f, remote: Math.max(k.remote || 0, R.updated) }; }
    }
    // saved versions: copy whatever is missing on either side
    const vfiles = await api.list(b.vf), there = new Map();
    for (const f of vfiles) { const p = f.appProperties || {}; if (p.bs === 'version' && p.vId) there.set(p.vId, f.id); }
    const titles = new Map([...(await store.scripts.all())].map(s => [s.id, s.title]));
    const demos = new Set((await store.scripts.all()).filter(s => s.demo).map(s => s.id));
    for (const v of await store.versions.all()) {
      if (demos.has(v.script)) continue;
      if (there.has(v.id)) { b.v[v.id] = there.get(v.id); continue; }
      if (b.v[v.id]) continue;   // sent before, and deleted in Drive since: leave it so
      const r = await api.write({ name: safeName(titles.get(v.script)) + ' — ' + safeName(v.name) + '.json', parent: b.vf, props: { bs: 'version', vId: v.id, bsId: v.script }, body: JSON.stringify({ app: 'baksvid', v: 1, version: v }) });
      b.v[v.id] = r.id;
    }
    const haveV = new Set((await store.versions.all()).map(v => v.id));
    for (const [vId, fid] of there) {
      if (haveV.has(vId)) continue;
      const j = JSON.parse(await api.read(fid));
      if (j && j.version && j.version.id === vId) { await store.versions.put(j.version); b.v[vId] = fid; }
    }
    if (store.items) await rooms(b, changed);
    b.last = Date.now();
    book.set(b);
    if (changed.length) onChange(changed);
  }

  const label = it => it.kind === 'board' ? 'Borð — ' + (it.title || 'Án titils')
    : it.kind === 'diary' ? 'Dagbók — ' + (it.day || '')
    : it.kind === 'post' ? 'Drög — ' + (it.title || 'án fyrirsagnar')
    : it.kind === 'sound' ? 'Hljóð — ' + (it.title || 'án nafns')
    : it.kind === 'sub' ? 'Umsókn — ' + (it.to || 'án nafns') + (it.deadline ? ' (' + it.deadline + ')' : '')
    : 'Hugmynd — ' + (String(it.text || '').split('\n')[0].slice(0, 50) || new Date(it.created || 0).toISOString().slice(0, 10));
  async function rooms(b, changed) {
    b.i = b.i || {}; b.m = b.m || {};
    b.nf = await api.folder('Minnisbók', b.root);
    b.mf = await api.folder('Myndir', b.root);
    let files = await api.list(b.nf);
    const idel = new Set(b.idel || []);
    if (idel.size) {
      for (const f of files) if (idel.has((f.appProperties || {}).bsId)) await api.trash(f.id);
      files = files.filter(f => !idel.has((f.appProperties || {}).bsId));
      for (const id of idel) delete b.i[id];
      b.idel = [];
    }
    const remote = new Map();
    for (const f of files) { const p = f.appProperties || {}; if (p.bs === 'item' && p.bsId) remote.set(p.bsId, { id: f.id, updated: Number(p.updated) || 0 }); }
    const locals = new Map((await store.items.all()).filter(x => !x.demo).map(x => [x.id, x]));
    const push = async (it, dId) => {
      const r = await api.write({ id: dId, name: safeName(label(it)) + '.json', parent: b.nf, props: { bs: 'item', bsId: it.id, kind: it.kind, updated: String(it.updated) }, body: JSON.stringify({ app: 'baksvid', v: 2, item: it }) });
      b.i[it.id] = { d: r.id, pushed: it.updated, remote: it.updated };
    };
    const pull = async R => {
      const j = JSON.parse(await api.read(R.id));
      if (!j || !j.item || !j.item.id) return;
      await store.items.put(j.item); b.i[j.item.id] = { d: R.id, pushed: j.item.updated, remote: j.item.updated }; changed.push(j.item.id);
    };
    for (const id of new Set([...locals.keys(), ...remote.keys()])) {
      const L = locals.get(id), R = remote.get(id), k = b.i[id] || {};
      const what = decide(L, R, k);
      if (what === 'create' || what === 'push') await push(L, R && R.id);
      else if (what === 'insert' || what === 'pull') await pull(R);
      else if (what === 'conflict') { if (R.updated > L.updated) await pull(R); else await push(L, R.id); }
      else if (what === 'gone') { if (!L.trashed) { await store.items.put({ ...L, trashed: true }); changed.push(id); } delete b.i[id]; }
      else if (R) b.i[id] = { ...k, d: R.id, remote: Math.max(k.remote || 0, R.updated) };
    }
    // pictures and recordings
    let mfiles = await api.list(b.mf);
    const mdel = new Set(b.mdel || []);
    if (mdel.size) {
      for (const f of mfiles) if (mdel.has((f.appProperties || {}).mId)) await api.trash(f.id);
      mfiles = mfiles.filter(f => !mdel.has((f.appProperties || {}).mId));
      for (const id of mdel) delete b.m[id];
      b.mdel = [];
    }
    const there = new Map();
    for (const f of mfiles) { const p = f.appProperties || {}; if (p.bs === 'media' && p.mId) there.set(p.mId, { id: f.id, p, name: f.name }); }
    const here = new Set(await store.media.keys());
    // only what a note, board or diary page uses (a picture picked and then let go stays behind)
    const used = new Set((await store.items.all()).filter(it => !it.demo).flatMap(it => [...(it.media || []), ...(it.audio ? [it.audio] : []), ...(it.cards || []).map(c => c.media)]).filter(Boolean));
    for (const id of here) {
      if (there.has(id)) { b.m[id] = there.get(id).id; continue; }
      if (b.m[id] || !used.has(id)) continue;   // sent before (and deleted in Drive since), or used by nothing
      const m = await store.media.get(id);
      if (!m || !m.blob) continue;
      const props = { bs: 'media', mId: id, t: m.type || '', ...(m.w ? { w: String(m.w), h: String(m.h) } : {}), ...(m.colors ? { c: m.colors.join(',') } : {}) };
      const r = await api.writeBlob({ name: safeName(m.name || id), parent: b.mf, mime: (m.type || 'application/octet-stream').split(';')[0], props, blob: m.blob });
      b.m[id] = r.id;
    }
    let got = false;
    for (const [id, f] of there) {
      if (here.has(id)) continue;
      const blob = await api.readBlob(f.id);
      await store.media.put({ id, type: f.p.t || blob.type, blob, name: f.name, ...(f.p.w ? { w: +f.p.w, h: +f.p.h } : {}), ...(f.p.c ? { colors: f.p.c.split(',') } : {}), created: Date.now() });
      b.m[id] = f.id; got = true;
    }
    if (got) changed.push('media');
  }

  /** one round; a call during a round asks for another one after it */
  function now() {
    if (running) { again = true; return running; }
    onState('busy');
    running = run().then(() => onState('ok'), e => { onState(e && e.name === 'AuthError' || (e && /expired/.test(e.message)) ? 'auth' : 'error', e); throw e; })
      .finally(() => { running = null; if (again) { again = false; now().catch(() => { }); } });
    return running;
  }
  return {
    now,
    /** after a change: wait for the typing to settle, then send */
    soon: (ms = 4000) => { clearTimeout(timer); timer = setTimeout(() => now().catch(() => { }), ms); },
    /** a work deleted for good here: its files go to Drive's bin too */
    forget: id => { const b = B(); b.del = [...new Set([...(b.del || []), id])]; book.set(b); },
    /** a note or board deleted for good here, with the pictures nothing else used */
    forgetItem: (id, mediaIds = []) => { const b = B(); b.idel = [...new Set([...(b.idel || []), id])]; b.mdel = [...new Set([...(b.mdel || []), ...mediaIds])]; book.set(b); },
    book: B,
  };
}
