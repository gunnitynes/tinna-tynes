/* The code service for Baksviðs (tinnatynes.com/bak).
   Baksviðs' door is bak/lock.json: a short known text encrypted with her password, made in her browser.
   This service only puts a NEW lock.json on the website, and only with a 6-digit code from Gunnar's
   authenticator app. The password itself never comes here: the browser makes the lock and sends that.
   It can change bak/lock.json and nothing else. Secrets: GITHUB_TOKEN, TOTP_SECRET (base32).
   It also keeps MINNIÐ (/minni): every work, idea, board, diary day, picture and recording she makes,
   copied into a private repository (MEMORY_REPO), so nothing she writes can be lost with a phone or a
   computer. Git keeps every earlier copy too. Only a browser that knows her password gets in: it sends
   the key her password makes (never the password), and that key must open bak/lock.json. */
import { DurableObject } from 'cloudflare:workers';

const DAY = 86400e3, MIN = 60e3, FILE = 'bak/lock.json';
const enc = new TextEncoder();
async function hmac(key, data, hash) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function base32(s) {
  let bits = 0, v = 0;
  const out = [];
  for (const c of s.replace(/[\s=]/g, '').toUpperCase()) {
    const i = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c);
    if (i < 0) throw new Error('TOTP_SECRET is not base32');
    v = (v << 5 | i) & 0xffff; bits += 5;
    if (bits >= 8) { bits -= 8; out.push(v >> bits & 255); }
  }
  return new Uint8Array(out);
}
async function totp(secret, step) {
  const m = new DataView(new ArrayBuffer(8));
  m.setUint32(0, Math.floor(step / 2 ** 32)); m.setUint32(4, step >>> 0);
  const h = await hmac(base32(secret), m.buffer, 'SHA-1'), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0');
}

// ------------------------------------------------------------------ the codes: each once, few guesses
export class Door extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.line = Promise.resolve(); }
  // one at a time, so nobody gets extra guesses by sending many at once
  turn(fn) { const p = this.line.then(fn); this.line = p.catch(() => {}); return p; }
  // counts a try BEFORE it is checked. Returns 0, or the seconds to wait.
  async tryOnce(name, free, first, cap, forget) {
    const key = `f:${this.env.EPOCH || 1}:${name}`, now = Date.now();
    let f = await this.ctx.storage.get(key) || { n: 0, until: 0, at: now };
    if (now < f.until) return Math.ceil((f.until - now) / 1000);
    if (now - f.at > forget) f = { n: 0, until: 0, at: now };
    f.n++; f.at = now;
    if (f.n >= free) f.until = now + Math.min(cap, first * 2 ** Math.min(20, f.n - free));
    await this.ctx.storage.put(key, f);
    if (!await this.ctx.storage.getAlarm()) await this.ctx.storage.setAlarm(now + DAY);
    return 0;
  }
  /** a code from Gunnar's app: right, not used before, not run out. Then `then()` runs, still in turn. */
  useCode(code, then) {
    return this.turn(async () => {
      const wait = await this.tryOnce('code', 5, 15 * MIN, DAY, 30 * DAY);
      if (wait) return { wait };
      const now = Math.floor(Date.now() / 30e3), used = await this.ctx.storage.get('step') || 0;
      let step = 0;
      for (const s of [now - 1, now, now + 1]) if (same(await totp(this.env.TOTP_SECRET, s), code) && s > used) step = s;
      if (!step) return { error: 'Kóðinn er ekki réttur, eða hann hefur verið notaður eða er útrunninn. Biddu um nýjan.' };
      await this.ctx.storage.put('step', step);
      await this.ctx.storage.delete(`f:${this.env.EPOCH || 1}:code`);
      return { ok: true, ...(await then()) };
    });
  }
  async alarm() {
    const now = Date.now();
    for (const [k, f] of await this.ctx.storage.list({ prefix: 'f:' })) if (now - f.at > 30 * DAY) await this.ctx.storage.delete(k);
    if ((await this.ctx.storage.list({ prefix: 'f:', limit: 1 })).size) await this.ctx.storage.setAlarm(now + DAY);
  }
}

// ------------------------------------------------------------------ GitHub: bak/lock.json only
class Say extends Error { constructor(status, message) { super(message); this.status = status; } }
function ghRaw(env, path, opts = {}) {
  return fetch((env.GITHUB_API || 'https://api.github.com') + '/repos/' + (opts.repo || env.REPO) + path, {
    method: opts.method || 'GET',
    headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, 'User-Agent': 'baksvid-door', 'X-GitHub-Api-Version': '2022-11-28', Accept: opts.accept || 'application/vnd.github+json', ...(opts.body || opts.stream ? { 'Content-Type': 'application/json' } : {}) },
    body: opts.stream || (opts.body ? JSON.stringify(opts.body) : undefined)
  });
}
async function gh(env, path, opts = {}) {
  const r = await ghRaw(env, path, opts);
  if (r.ok) return r.json();
  if (r.status === 404 && opts.missing) return null;
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Say(502, 'GitHub-lykill þjónustunnar er útrunninn. Láttu Gigga vita.');
  throw new Say(502, 'GitHub: ' + (j.message || r.status) + '. Láttu Gigga vita.');
}
const b64len = (s, n) => { try { return typeof s === 'string' && s.length < 200 && atob(s).length === n; } catch { return false; } };
/** exactly what Baksviðs makes, nothing else (so this can never be used to put other text on the website) */
function checkLock(l) {
  if (!l || typeof l !== 'object' || Array.isArray(l)) return false;
  const keys = Object.keys(l).sort().join(',');
  return keys === 'data,iter,iv,kdf,salt,v' && l.v === 1 && l.kdf === 'PBKDF2-SHA256' && l.iter === 600000
    && b64len(l.salt, 16) && b64len(l.iv, 12) && b64len(l.data, 26);   // 'baksvid:ok' (10) + the 16-byte tag
}
async function writeLock(env, lock) {
  const text = JSON.stringify({ v: lock.v, kdf: lock.kdf, iter: lock.iter, salt: lock.salt, iv: lock.iv, data: lock.data }, null, 2) + '\n';
  for (let attempt = 1; ; attempt++) {
    const now = await gh(env, `/contents/${FILE}?ref=${env.BRANCH}`, { missing: true });
    try {
      const r = await gh(env, `/contents/${FILE}`, { method: 'PUT', body: { message: 'Baksviðs: nýtt lykilorð (með kóða)', content: btoa(text), branch: env.BRANCH, ...(now ? { sha: now.sha } : {}) } });
      return { commit: r.commit && r.commit.sha };
    } catch (e) { if (attempt === 3) throw e; }
  }
}

// ------------------------------------------------------------------ MINNIÐ: the private copy of everything
const MPATH = /^(handrit\/[\w-]{1,64}\.json|herbergi\/[\w-]{1,64}\.json|myndir\/[\w-]{1,64}(\.json)?)$/;
const b64u8 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let lockSeen = { at: 0, lock: null };
async function doorLock(env, fresh) {
  if (env.TEST_LOCK !== undefined) return env.TEST_LOCK ? JSON.parse(env.TEST_LOCK) : null;
  if (!fresh && Date.now() - lockSeen.at < 60e3) return lockSeen.lock;
  const f = await gh(env, `/contents/${FILE}?ref=${env.BRANCH}`, { missing: true });
  let lock = null; try { lock = f ? JSON.parse(new TextDecoder().decode(b64u8(f.content.replace(/\s/g, '')))) : null; } catch { }
  lockSeen = { at: Date.now(), lock: lock && lock.data ? lock : null };
  return lockSeen.lock;
}
async function opensWith(k, lock) {
  try {
    const key = await crypto.subtle.importKey('raw', b64u8(k), 'AES-GCM', false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u8(lock.iv) }, key, b64u8(lock.data));
    return new TextDecoder().decode(pt) === 'baksvid:ok';
  } catch { return false; }
}
/** her key must open the door (no password set: the door is open, so the memory is too) */
async function letIn(req, env) {
  const k = req.headers.get('X-Kk') || '';
  let lock = await doorLock(env);
  if (!lock || (k && await opensWith(k, lock))) return;
  lock = await doorLock(env, true);            // the password may have changed a moment ago
  if (!lock || (k && await opensWith(k, lock))) return;
  throw new Say(401, 'Sláðu inn lykilorðið einu sinni á þessu tæki, svo minnið taki við aftur.');
}
const mem = env => ({ repo: env.MEMORY_REPO });
async function memory(req, env, what, url) {
  if (!env.MEMORY_REPO) throw new Say(503, 'Minnið er ekki komið upp. Láttu Gigga vita.');
  await letIn(req, env);
  // what is there now: the newest copy and its list of files
  if (what === 'GET /minni') {
    const ref = await gh(env, '/git/ref/heads/main', { ...mem(env), missing: true });
    if (!ref) return { head: null, tree: [] };
    const c = await gh(env, '/git/commits/' + ref.object.sha, mem(env));
    const t = await gh(env, '/git/trees/' + c.tree.sha + '?recursive=1', mem(env));
    return { head: ref.object.sha, at: c.committer && c.committer.date, tree: t.tree.filter(x => x.type === 'blob' && MPATH.test(x.path)).map(x => ({ path: x.path, sha: x.sha, size: x.size })) };
  }
  // one file, as it is
  if (what === 'GET /minni/raw') {
    const p = url.searchParams.get('p') || '';
    if (!MPATH.test(p)) throw new Say(400, 'Ekki skrá úr minninu.');
    const r = await ghRaw(env, '/contents/' + p + '?ref=main', { ...mem(env), accept: 'application/vnd.github.raw+json' });
    if (!r.ok) throw new Say(r.status === 404 ? 404 : 502, 'Skráin fannst ekki í minninu.');
    return new Response(r.body, { headers: { 'Content-Type': 'application/octet-stream' } });
  }
  // one file's content ({content, encoding:'base64'}), passed straight on to GitHub
  if (what === 'POST /minni/blob') {
    if (+(req.headers.get('Content-Length') || 0) > 75e6) throw new Say(413, 'Of stórt fyrir minnið.');
    const r = await ghRaw(env, '/git/blobs', { ...mem(env), method: 'POST', stream: req.body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Say(502, 'GitHub: ' + (j.message || r.status));
    return { sha: j.sha };
  }
  // the files sent this round become one new copy on top of the last one
  if (what === 'POST /minni/commit') {
    const b = await json(req, 400e3), files = Array.isArray(b.files) ? b.files : [];
    if (!files.length || files.length > 500 || !files.every(f => f && MPATH.test(f.path) && /^[0-9a-f]{40}$/.test(f.sha))) throw new Say(400, 'Þetta kom ekki heilt.');
    const ref = await gh(env, '/git/ref/heads/main', { ...mem(env), missing: true });
    const head = ref ? ref.object.sha : null;
    if ((b.head || null) !== head) throw new Say(409, 'Annað tæki var á undan. Reyni aftur.');
    const base = head ? (await gh(env, '/git/commits/' + head, mem(env))).tree.sha : undefined;
    const tree = await gh(env, '/git/trees', { ...mem(env), method: 'POST', body: { ...(base ? { base_tree: base } : {}), tree: files.map(f => ({ path: f.path, mode: '100644', type: 'blob', sha: f.sha })) } });
    const msg = String(b.note || 'Minni').replace(/[^\p{L}\p{N} .,:·()\-]/gu, '').slice(0, 80) || 'Minni';
    const c = await gh(env, '/git/commits', { ...mem(env), method: 'POST', body: { message: msg, tree: tree.sha, parents: head ? [head] : [] } });
    const r = head
      ? await ghRaw(env, '/git/refs/heads/main', { ...mem(env), method: 'PATCH', body: { sha: c.sha, force: false } })
      : await ghRaw(env, '/git/refs', { ...mem(env), method: 'POST', body: { ref: 'refs/heads/main', sha: c.sha } });
    if (!r.ok) throw new Say(409, 'Annað tæki var á undan. Reyni aftur.');
    return { head: c.sha };
  }
  throw new Say(404, 'Not found.');
}

// ------------------------------------------------------------------ the front
async function json(req, max) {
  const t = await req.text();
  if (t.length > max) throw new Say(413, 'Of stórt.');
  let v; try { v = JSON.parse(t); } catch { }
  if (!v || typeof v !== 'object') throw new Say(400, 'Þetta kom ekki heilt. Reyndu aftur.');
  return v;
}
function answer(r) {
  if (r.wait) { const m = Math.ceil(r.wait / 60); throw new Say(429, `Of margar tilraunir. Bíddu ${m < 90 ? m + ' mín.' : Math.ceil(m / 60) + ' klst.'} og reyndu aftur.`); }
  if (r.error) throw new Say(403, r.error);
  return r;
}
async function route(req, env) {
  const url = new URL(req.url), what = req.method + ' ' + url.pathname;
  const ready = !!(env.GITHUB_TOKEN && env.TOTP_SECRET);
  if (what === 'GET /') return { ready, memory: !!env.MEMORY_REPO };
  if (url.pathname.startsWith('/minni')) {
    if (!env.GITHUB_TOKEN) throw new Say(503, 'Minnið er ekki komið upp. Láttu Gigga vita.');
    return memory(req, env, what, url);
  }
  if (!ready) throw new Say(503, 'Kóðaþjónustan er ekki tilbúin. Láttu Gigga vita.');
  if (what === 'POST /lock') {
    const b = await json(req, 2000), code = String(b.code || '').replace(/\D/g, '');
    if (code.length !== 6) throw new Say(400, 'Kóðinn er 6 tölustafir.');
    if (!checkLock(b.lock)) throw new Say(400, 'Lásinn kom ekki heill. Reyndu aftur.');
    const door = env.DOOR.get(env.DOOR.idFromName('door'));
    // the code first; the lock is written only after a right one (and the code is spent even if GitHub fails)
    const r = answer(await door.useCode(code, async () => ({ checked: true })));
    if (r.checked) return { ok: true, ...(await writeLock(env, b.lock)) };
  }
  throw new Say(404, 'Not found.');
}
export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '', ok = env.ORIGINS.split(' ').includes(origin);
    const head = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    if (ok) Object.assign(head, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type, X-Kk', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
    if (origin && !ok) return Response.json({ error: 'Not from here.' }, { status: 403, headers: head });
    try {
      const out = await route(req, env);
      if (out instanceof Response) { for (const [k, v] of Object.entries(head)) out.headers.set(k, v); return out; }
      return Response.json(out, { headers: head });
    }
    catch (e) {
      if (!(e instanceof Say)) console.error(e.message);
      return Response.json({ error: e instanceof Say ? e.message : 'Eitthvað fór úrskeiðis. Reyndu aftur eftir mínútu.' }, { status: e.status || 500, headers: head });
    }
  }
};
