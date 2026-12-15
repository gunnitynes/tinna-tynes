// Runs the real service against a pretend GitHub:  npm test
import { spawn } from 'node:child_process'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createHmac, webcrypto } from 'node:crypto';
process.chdir(import.meta.dirname);
const PORT = 8788, GH = 8791, U = `http://127.0.0.1:${PORT}`, SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const sleep = ms => new Promise(r => setTimeout(r, ms));
// ---- pretend GitHub: one file, bak/lock.json
const repo = { file: null, sha: 0, log: [], bad: 0 };
http.createServer(async (q, s) => {
  let b = ''; for await (const c of q) b += c;
  const p = q.url.replace('/repos/gunnitynes/tinna-tynes', ''), out = (j, c = 200) => { s.writeHead(c); s.end(JSON.stringify(j)); };
  repo.log.push(q.method + ' ' + p);
  if (repo.bad || q.headers.authorization !== 'Bearer test-token') return out({ message: 'Bad credentials' }, 401);
  if (q.method === 'GET' && p.startsWith('/contents/bak/lock.json')) return repo.file == null ? out({ message: 'Not Found' }, 404) : out({ sha: 'sha' + repo.sha });
  if (q.method === 'PUT' && p === '/contents/bak/lock.json') {
    const j = JSON.parse(b);
    if (repo.file != null && j.sha !== 'sha' + repo.sha) return out({ message: 'sha mismatch' }, 409);
    repo.file = Buffer.from(j.content, 'base64').toString('utf8'); repo.sha++; repo.message = j.message; return out({ commit: { sha: 'c' + repo.sha } });
  }
  out({ message: 'Not Found' }, 404);
}).listen(GH, '127.0.0.1');
// ---- the service
const state = fs.mkdtempSync(path.join(os.tmpdir(), 'baksvid-'));
const vars = { GITHUB_TOKEN: 'test-token', TOTP_SECRET: SECRET, GITHUB_API: `http://127.0.0.1:${GH}` };
const w = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--persist-to', state, ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, detached: true });
let wl = ''; w.stdout.on('data', d => wl += d); w.stderr.on('data', d => wl += d);
for (let i = 0; i < 120; i++) { try { await fetch(U); break; } catch { await sleep(300); if (i === 119) { console.log(wl); stop(1); } } }
function stop(c = 0) { try { process.kill(-w.pid); } catch {} fs.rmSync(state, { recursive: true, force: true }); process.exit(c); }
function b32(s) { let v = 0n; for (const c of s) v = v << 5n | BigInt('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c)); return Buffer.from(v.toString(16).padStart(s.length * 5 / 4, '0'), 'hex'); }
const code = (off = 0) => { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30e3) + off)); const h = createHmac('sha1', b32(SECRET)).update(m).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };
const api = async (method, p, body, origin) => { const r = await fetch(U + p, { method, headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); return { s: r.status, h: r.headers, ...(await r.json().catch(() => ({}))) }; };
// the browser's own lock maker, and the door's opener (js/baksvid/door.js + gate.js)
globalThis.crypto ??= webcrypto;
const { makeLock } = await import('../js/baksvid/door.js');
const opens = async (pw, l) => { try { const b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)); const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']); const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b(l.salt), iterations: l.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b(l.iv) }, k, b(l.data))) === 'baksvid:ok'; } catch { return false; } };

let bad = 0; const ok = (n, v, x) => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + n, v ? '' : JSON.stringify(x)); };
const A = await makeLock('Ljósið í glugganum'), B = await makeLock('annað lykilorð');
let r = await api('GET', '/'); ok('ready', r.s === 200 && r.ready === true, r);
r = await api('POST', '/lock', { code: '000000', lock: A }); ok('wrong code refused, nothing written', r.s === 403 && repo.file == null, r);
for (const [n, l] of Object.entries({ 'not a lock': 'x', 'extra field': { ...A, x: 1 }, 'other text': { ...A, data: btoa('<script>alert(1)</script>xxxxxxxxxxxxxxxxxx') }, 'weak': { ...A, iter: 1000 }, 'short salt': { ...A, salt: btoa('x') } })) {
  r = await api('POST', '/lock', { code: code(), lock: l }); ok('refused: ' + n, r.s === 400 && repo.file == null, r);
}
r = await api('POST', '/lock', { code: '12345', lock: A }); ok('5 digits refused', r.s === 400, r);
const used = code(); r = await api('POST', '/lock', { code: used, lock: A }); ok('right code writes the lock', r.s === 200 && r.ok, r);
const saved = JSON.parse(repo.file); ok('the file is exactly the lock, and it opens with the password', JSON.stringify(saved) === JSON.stringify(A) && await opens('Ljósið í glugganum', saved) && !await opens('rangt', saved), saved);
ok('commit message', repo.message === 'Baksviðs: nýtt lykilorð (með kóða)', repo.message);
r = await api('POST', '/lock', { code: used, lock: B }); ok('the same code cannot be used twice', r.s === 403 && JSON.parse(repo.file).salt === A.salt, r);
r = await api('POST', '/lock', { code: code(1), lock: B }); ok('a fresh code changes it again (updates with sha)', r.s === 200 && JSON.parse(repo.file).salt === B.salt, r);
r = await api('POST', '/lock', { code: code(), lock: A }, 'https://evil.example'); ok('other websites refused', r.s === 403 && !r.h.get('access-control-allow-origin'), r);
r = await api('GET', '/', undefined, 'https://tinnatynes.com'); ok('tinnatynes.com allowed', r.h.get('access-control-allow-origin') === 'https://tinnatynes.com', r);
const cs = await Promise.all(Array.from({ length: 20 }, (_, i) => api('POST', '/lock', { code: String(100000 + i), lock: A }))); ok('20 code guesses: only 5 are looked at', cs.filter(x => x.s === 403).length === 5 && cs.filter(x => x.s === 429).length === 15, cs.map(x => x.s));
ok('nothing written by the guesses', JSON.parse(repo.file).salt === B.salt, 0);
console.log(bad ? bad + ' FAILED' : 'all fine'); stop(bad ? 1 : 0);
