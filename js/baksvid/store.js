/* Baksviðs — where the work is kept: the browser's own database on her computer (IndexedDB).
   Nothing goes to the website; nothing leaves the machine unless she exports it (or, later, syncs
   it to her own Google Drive — that will plug in here, behind the same few calls).
   scripts:  { id, title, text, meta:{title,author,draft,contact,…}, chars:{NAME:{desc}}, created, updated, trashed? }
   versions: { id, script, name, at, text } — named saves she can look back at and bring back */

const DB = 'baksvid', VER = 1;
let dbp = null;
function db() {
  return dbp || (dbp = new Promise((ok, no) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('scripts')) d.createObjectStore('scripts', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('versions')) d.createObjectStore('versions', { keyPath: 'id' }).createIndex('script', 'script');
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

/** ask the browser not to clear this when the disk runs low */
export const persist = () => (navigator.storage && navigator.storage.persist ? navigator.storage.persist().catch(() => false) : Promise.resolve(false));

/** everything in one file: her own backup */
export async function dump() {
  const [a, v] = await Promise.all([tx('scripts', 'readonly', s => req(s.getAll())), tx('versions', 'readonly', s => req(s.getAll()))]);
  return { app: 'baksvid', v: 1, at: new Date().toISOString(), scripts: a, versions: v };
}
/** from such a file: adds what is missing, keeps the newer of two copies, never deletes */
export async function restore(j) {
  if (!j || j.app !== 'baksvid' || !Array.isArray(j.scripts)) throw new Error('not a backup');
  const have = new Map((await tx('scripts', 'readonly', s => req(s.getAll()))).map(x => [x.id, x]));
  let n = 0;
  await tx('scripts', 'readwrite', s => Promise.all(j.scripts.filter(x => x && x.id && (!have.has(x.id) || have.get(x.id).updated < x.updated)).map(x => { n++; return req(s.put(x)); })));
  await tx('versions', 'readwrite', s => Promise.all((j.versions || []).filter(x => x && x.id).map(x => req(s.put(x)))));
  return n;
}
