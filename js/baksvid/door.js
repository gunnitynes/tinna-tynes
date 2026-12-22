/* Baksviðs' password, changed with a code from Gunnar (service/worker.js on Cloudflare).
   The new password never leaves this browser: the lock is made here (the same way gate.js opens it,
   PBKDF2-SHA256 600 000 → AES-256-GCM of 'baksvid:ok'), and only the lock goes to the service, with
   the 6-digit code from Gunnar's authenticator app. The service writes it to bak/lock.json.
   GitHub Pages takes about a minute to show the new file, so the new lock is kept here meanwhile
   (bs.lockNext) and gate.js uses it until the site has caught up. */
// filled in by service/setup.mjs; empty = the code service is not set up yet
export const SERVICE = 'https://tinna-baksvid.gunnitynes.workers.dev';
export const ready = () => !!SERVICE;

const CHECK = 'baksvid:ok', ITER = 600000;
const u8b64 = u => { let s = ''; u.forEach(c => { s += String.fromCharCode(c); }); return btoa(s); };
/* The key her password makes is also what lets this device into MINNIÐ (memory.js): it is kept here
   (bs.kk, with the lock it belongs to), never the password. It cannot open the door without the password. */
export const keepKey = async (key, salt) => { try { localStorage.setItem('bs.kk', JSON.stringify({ salt, k: u8b64(new Uint8Array(await crypto.subtle.exportKey('raw', key))) })); } catch { } };
let made = null;
export async function makeLock(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  made = { key, salt: u8b64(salt) };
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(CHECK));
  return { v: 1, kdf: 'PBKDF2-SHA256', iter: ITER, salt: u8b64(salt), iv: u8b64(iv), data: u8b64(new Uint8Array(ct)) };
}
/** sends the lock with the code; throws with the service's own words when it says no */
export async function sendLock(code, lock, base = SERVICE) {
  let r;
  try { r = await fetch(base + '/lock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, lock }) }); }
  catch { throw new Error('Náði ekki sambandi. Athugaðu nettenginguna.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Tókst ekki (' + r.status + ').');
  localStorage.setItem('bs.lockNext', JSON.stringify({ lock, at: Date.now() }));
  if (made && made.salt === lock.salt) await keepKey(made.key, made.salt);
  return j;
}
/** the lock just made here, while the website has not caught up yet (null when there is none, or the site has it) */
export function pending(fromSite) {
  let nx = null; try { nx = JSON.parse(localStorage.getItem('bs.lockNext') || 'null'); } catch { }
  if (!nx || !nx.lock) return null;
  if ((fromSite && fromSite.salt === nx.lock.salt) || Date.now() - nx.at > 20 * 60e3) { localStorage.removeItem('bs.lockNext'); return null; }
  return nx.lock;
}
