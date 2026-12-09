/* Baksviðs — where the work is kept: the browser's own database on her computer (IndexedDB).
   Nothing goes to the website; nothing leaves the machine unless she exports it (or, later, syncs
   it to her own Google Drive — that will plug in here, behind the same few calls).
   scripts:  { id, title, text, meta:{title,author,draft,contact,…}, chars:{NAME:{desc}}, created, updated, trashed? }
   versions: { id, script, name, at, text } — named saves she can look back at and bring back
   items:    the other rooms — { id, kind:'idea'|'board'|'diary', work?, created, updated, trashed?, … }
             idea:  { text, media:[id], audio?, pinned?, drawer? }
             board: { title, about, cards:[{ id, media?, url?, note?, color?, size }] }
             diary: { day:'2026-12-24', text, media:[id] }
   media:    { id, type, blob, w?, h?, colors?, name, created } — pictures and recordings, kept once */

const DB = 'baksvid', VER = 2;
let dbp = null;
function db() {
  return dbp || (dbp = new Promise((ok, no) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('scripts')) d.createObjectStore('scripts', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('versions')) d.createObjectStore('versions', { keyPath: 'id' }).createIndex('script', 'script');
      if (!d.objectStoreNames.contains('items')) d.createObjectStore('items', { keyPath: 'id' }).createIndex('kind', 'kind');
      if (!d.objectStoreNames.contains('media')) d.createObjectStore('media', { keyPath: 'id' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
}
const tx = async (store, mode, fn) => {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode), s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then(v => { out = v; });
    t.oncomplete = () => ok(out);
    t.onerror = t.onabort = () => no(t.error);
  });
};
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const scripts = {
  all: () => tx('scripts', 'readonly', s => req(s.getAll())).then(a => a.sort((x, y) => y.updated - x.updated)),
  get: id => tx('scripts', 'readonly', s => req(s.get(id))),
  put: sc => tx('scripts', 'readwrite', s => req(s.put(sc))),
  /** gone for good, with its saved versions: only from the bin, only after she says yes */
  destroy: async id => {
    await tx('scripts', 'readwrite', s => req(s.delete(id)));
    const vs = await versions.of(id);
    await tx('versions', 'readwrite', s => Promise.all(vs.map(v => req(s.delete(v.id)))));
  },
};

export const versions = {
  of: id => tx('versions', 'readonly', s => req(s.index('script').getAll(id))).then(a => a.sort((x, y) => y.at - x.at)),
  add: v => tx('versions', 'readwrite', s => req(s.put({ id: uid(), at: Date.now(), ...v }))),
  get: id => tx('versions', 'readonly', s => req(s.get(id))),
  all: () => tx('versions', 'readonly', s => req(s.getAll())),
  /** one that came from Drive, kept with its own id */
  put: v => tx('versions', 'readwrite', s => req(s.put(v))),
};

export const items = {
  all: kind => tx('items', 'readonly', s => req(kind ? s.index('kind').getAll(kind) : s.getAll())).then(a => a.sort((x, y) => y.updated - x.updated)),
  get: id => tx('items', 'readonly', s => req(s.get(id))),
  put: it => tx('items', 'readwrite', s => req(s.put(it))),
  /** gone for good (from the bin, after a yes); pictures nothing else uses go with it */
  destroy: async id => {
    const it = await items.get(id);
    await tx('items', 'readwrite', s => req(s.delete(id)));
    const used = new Set((await items.all()).flatMap(mediaOf));
    const gone = it ? mediaOf(it).filter(m => !used.has(m)) : [];
    await tx('media', 'readwrite', s => Promise.all(gone.map(m => req(s.delete(m)))));
    return gone;
  },
};
/** every picture or recording an item points to */
export const mediaOf = it => [...(it.media || []), ...(it.audio ? [it.audio] : []), ...((it.cards || []).map(c => c.media).filter(Boolean))];

export const media = {
  get: id => tx('media', 'readonly', s => req(s.get(id))),
  put: m => tx('media', 'readwrite', s => req(s.put(m))),
  keys: () => tx('media', 'readonly', s => req(s.getAllKeys())),
  all: () => tx('media', 'readonly', s => req(s.getAll())),
  destroy: id => tx('media', 'readwrite', s => req(s.delete(id))),
};

/** ask the browser not to clear this when the disk runs low */
export const persist = () => (navigator.storage && navigator.storage.persist ? navigator.storage.persist().catch(() => false) : Promise.resolve(false));

/** everything in one file: her own backup */
export async function dump() {
  const [a, v, it, md] = await Promise.all([tx('scripts', 'readonly', s => req(s.getAll())), tx('versions', 'readonly', s => req(s.getAll())), items.all(), media.all()]);
  const asData = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
  const m = await Promise.all(md.map(async x => ({ ...x, blob: undefined, data: await asData(x.blob) })));
  return { app: 'baksvid', v: 2, at: new Date().toISOString(), scripts: a, versions: v, items: it, media: m };
}
/** from such a file: adds what is missing, keeps the newer of two copies, never deletes */
export async function restore(j) {
  if (!j || j.app !== 'baksvid' || !Array.isArray(j.scripts)) throw new Error('not a backup');
  const have = new Map((await tx('scripts', 'readonly', s => req(s.getAll()))).map(x => [x.id, x]));
  let n = 0;
  await tx('scripts', 'readwrite', s => Promise.all(j.scripts.filter(x => x && x.id && (!have.has(x.id) || have.get(x.id).updated < x.updated)).map(x => { n++; return req(s.put(x)); })));
  await tx('versions', 'readwrite', s => Promise.all((j.versions || []).filter(x => x && x.id).map(x => req(s.put(x)))));
  const haveI = new Map((await items.all()).map(x => [x.id, x]));
  const newI = (j.items || []).filter(x => x && x.id && (!haveI.has(x.id) || haveI.get(x.id).updated < x.updated));
  await tx('items', 'readwrite', s => Promise.all(newI.map(x => req(s.put(x)))));
  const haveM = new Set(await media.keys());
  for (const x of j.media || []) if (x && x.id && x.data && !haveM.has(x.id)) { const { data, ...m } = x; await media.put({ ...m, blob: await (await fetch(data)).blob() }); }
  return n + newI.length;
}
