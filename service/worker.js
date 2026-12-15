/* The code service for Baksviðs (tinnatynes.com/bak).
   Baksviðs' door is bak/lock.json: a short known text encrypted with her password, made in her browser.
   This service only puts a NEW lock.json on the website, and only with a 6-digit code from Gunnar's
   authenticator app. The password itself never comes here: the browser makes the lock and sends that.
   It can change bak/lock.json and nothing else. Secrets: GITHUB_TOKEN, TOTP_SECRET (base32). */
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
async function gh(env, path, opts = {}) {
  const r = await fetch((env.GITHUB_API || 'https://api.github.com') + '/repos/' + env.REPO + path, {
    method: opts.method || 'GET',
    headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, 'User-Agent': 'baksvid-door', 'X-GitHub-Api-Version': '2022-11-28', Accept: 'application/vnd.github+json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  if (r.ok) return r.json();
  if (r.status === 404 && opts.missing) return null;
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Say(502, 'GitHub-lykill þjónustunnar er útrunninn. Láttu Gunnar vita.');
  throw new Say(502, 'GitHub: ' + (j.message || r.status) + '. Láttu Gunnar vita.');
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
  const what = req.method + ' ' + new URL(req.url).pathname;
  const ready = !!(env.GITHUB_TOKEN && env.TOTP_SECRET);
  if (what === 'GET /') return { ready };
  if (!ready) throw new Say(503, 'Kóðaþjónustan er ekki tilbúin. Láttu Gunnar vita.');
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
    if (ok) Object.assign(head, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
    if (origin && !ok) return Response.json({ error: 'Not from here.' }, { status: 403, headers: head });
    try { return Response.json(await route(req, env), { headers: head }); }
    catch (e) {
      if (!(e instanceof Say)) console.error(e.message);
      return Response.json({ error: e instanceof Say ? e.message : 'Eitthvað fór úrskeiðis. Reyndu aftur eftir mínútu.' }, { status: e.status || 500, headers: head });
    }
  }
};
