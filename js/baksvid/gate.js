/* Baksviðs — the door. If a password is set (in /admin → Lykill → Baksviðs), bak/lock.json holds
   a short known text encrypted with it (PBKDF2-SHA256 600 000 → AES-256-GCM): the right password
   opens it, nothing is sent anywhere. Her work itself is never on the site: it lives in her browser
   and her Drive, so this door is about who can open the room on a computer, not about a server.
   Once open it stays open for this tab, or on this computer if she ticks "remember".
   A forgotten password, or a new one: a 6-digit code from Gunnar's phone (door.js, service/). */
import { h, L } from './ui.js?v=20261222c';
import * as DOOR from './door.js?v=20261222c';

const CHECK = 'baksvid:ok';
const b64u8 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function lockNow() {
  try {
    const r = await fetch('lock.json', { cache: 'no-store' });
    if (r.status === 404) { localStorage.removeItem('bs.lock'); return DOOR.pending(null); }
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    // a new password made a moment ago: the site takes about a minute to show it
    const nx = DOOR.pending(j && j.data ? j : null);
    if (nx) return nx;
    if (j && j.data) { localStorage.setItem('bs.lock', JSON.stringify(j)); return j; }
    localStorage.removeItem('bs.lock'); return null;
  } catch {
    // offline: the last door she knew
    try { return JSON.parse(localStorage.getItem('bs.lock') || 'null'); } catch { return null; }
  }
}
export async function opens(pw, lock) {
  try {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64u8(lock.salt), iterations: lock.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u8(lock.iv) }, key, b64u8(lock.data));
    const ok = new TextDecoder().decode(pt) === CHECK;
    if (ok) await DOOR.keepKey(key, lock.salt);
    return ok;
  } catch { return false; }
}
let LOCK = null;
export const locked = () => !!LOCK;
export const theLock = () => LOCK;
/** the key that lets this device into MINNIÐ: '' when there is no password, null when she must type it once */
export function memoryKey() {
  if (!LOCK) return '';
  try { const kk = JSON.parse(localStorage.getItem('bs.kk') || 'null'); return kk && kk.salt === LOCK.salt ? kk.k : null; } catch { return null; }
}

/** the form for a new password with a code from Gunnar. onDone(lock) once it is saved. */
export function codeForm({ onDone, cancel = null, fresh = false } = {}) {
  if (!DOOR.ready()) return h('div', { class: 'bs-code' },
    h('p', {}, L('Kóðaþjónustan er ekki komin upp enn, svo það er ekki hægt að skipta um lykilorð héðan. Láttu Gigga vita.', 'The code service is not set up yet, so the password can’t be changed from here. Let Giggi know.')),
    cancel ? h('button', { class: 'bs-btn', type: 'button', onclick: cancel }, L('Til baka', 'Back')) : null);
  const a = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': L('Nýtt lykilorð', 'New password'), placeholder: L('Nýtt lykilorð', 'New password') });
  const b = h('input', { type: 'password', autocomplete: 'new-password', 'aria-label': L('Nýja lykilorðið aftur', 'The new password again'), placeholder: L('Aftur, til öryggis', 'Again, to be sure') });
  const code = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, 'aria-label': L('Kóði frá Gigga', 'Code from Giggi'), placeholder: L('Kóði (6 tölur)', 'Code (6 digits)'), class: 'bs-code__n' });
  const see = h('input', { type: 'checkbox', onchange: () => { a.type = b.type = see.checked ? 'text' : 'password'; } });
  const keep = h('input', { type: 'checkbox', checked: true });
  const err = h('p', { class: 'bs-gate__err', 'aria-live': 'polite' });
  const btn = h('button', { class: 'bs-btn bs-btn--accent', type: 'submit' }, L('Vista nýja lykilorðið', 'Save the new password'));
  return h('form', { class: 'bs-code', onsubmit: async e => {
    e.preventDefault(); err.textContent = '';
    const c = code.value.replace(/\D/g, '');
    if (a.value.length < 6) return (err.textContent = L('Lykilorðið þarf að vera að minnsta kosti 6 stafir.', 'The password needs at least 6 characters.'));
    if (a.value !== b.value) return (err.textContent = L('Lykilorðin eru ekki eins. Hakaðu við „Sýna“ til að sjá hvað þú skrifaðir.', 'The passwords are not the same. Tick “Show” to see what you typed.'));
    if (c.length !== 6) return (err.textContent = L('Kóðinn er 6 tölur, frá Gigga.', 'The code is 6 digits, from Giggi.'));
    btn.disabled = true; btn.textContent = L('Vista …', 'Saving …');
    try {
      const lock = await DOOR.makeLock(a.value);
      await DOOR.sendLock(c, lock);
      sessionStorage.setItem('bs.open', lock.salt);
      if (keep.checked) localStorage.setItem('bs.open', lock.salt); else localStorage.removeItem('bs.open');
      LOCK = lock; localStorage.setItem('bs.lock', JSON.stringify(lock));
      onDone && onDone(lock);
    } catch (x) { err.textContent = (x && x.message) || L('Tókst ekki.', 'Did not work.'); btn.disabled = false; btn.textContent = L('Vista nýja lykilorðið', 'Save the new password'); }
  } },
    h('p', { class: 'bs-code__how' }, fresh ? L('Skrifaðu lykilorðið tvisvar. Biddu svo Gigga um kóða: hann fær 6 tölur í símann sinn sem gilda í um mínútu.', 'Type the password twice. Then ask Giggi for a code: his phone shows 6 digits that last about a minute.') : L('Skrifaðu nýja lykilorðið tvisvar. Biddu svo Gigga um kóða: hann fær 6 tölur í símann sinn sem gilda í um mínútu.', 'Type the new password twice. Then ask Giggi for a code: his phone shows 6 digits that last about a minute.')),
    a, b,
    h('label', { class: 'bs-gate__keep' }, see, h('span', {}, L('Sýna lykilorðin', 'Show the passwords'))),
    code,
    h('label', { class: 'bs-gate__keep' }, keep, h('span', {}, L('Muna á þessu tæki', 'Remember on this device'))),
    btn, err,
    cancel ? h('button', { class: 'bs-gate__back', type: 'button', onclick: cancel }, L('← Til baka', '← Back')) : null);
}
/** forget "remember on this computer" and close the door */
export function lockAgain() { localStorage.removeItem('bs.open'); sessionStorage.removeItem('bs.open'); location.reload(); }

/** resolves once she is in (at once when there is no password) */
export async function gate() {
  LOCK = await lockNow();
  if (!LOCK) return;
  if (sessionStorage.getItem('bs.open') === LOCK.salt || localStorage.getItem('bs.open') === LOCK.salt) return;
  document.body.classList.add('is-gated');
  return new Promise(done => {
    const pw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': L('Lykilorð', 'Password'), placeholder: L('Lykilorð', 'Password') });
    const see = h('input', { type: 'checkbox', onchange: () => { pw.type = see.checked ? 'text' : 'password'; } });
    const open = () => { wrap.remove(); document.body.classList.remove('is-gated'); done(); };
    const keep = h('input', { type: 'checkbox' });
    const err = h('p', { class: 'bs-gate__err', 'aria-live': 'polite' });
    const btn = h('button', { class: 'bs-btn bs-btn--accent', type: 'submit' }, L('Opna', 'Open'));
    const form = h('form', { class: 'bs-gate__box', onsubmit: async e => {
      e.preventDefault();
      if (!pw.value) return (err.textContent = L('Sláðu inn lykilorðið.', 'Type the password.'));
      btn.disabled = true; btn.textContent = '…'; err.textContent = '';
      const ok = await opens(pw.value, LOCK);
      btn.disabled = false; btn.textContent = L('Opna', 'Open');
      if (!ok) { err.textContent = L('Rangt lykilorð. Hakaðu við „Sýna“ til að sjá hvað þú skrifaðir.', 'Wrong password. Tick “Show” to see what you typed.'); pw.select(); return; }
      sessionStorage.setItem('bs.open', LOCK.salt);
      if (keep.checked) localStorage.setItem('bs.open', LOCK.salt);
      open();
    } },
      h('p', { class: 'bs-gate__mark' }, 'Baksviðs'),
      pw,
      h('div', { class: 'bs-gate__ticks' },
        h('label', { class: 'bs-gate__keep' }, see, h('span', {}, L('Sýna', 'Show'))),
        h('label', { class: 'bs-gate__keep' }, keep, h('span', {}, L('Muna á þessu tæki', 'Remember on this device')))),
      btn, err,
      h('button', { class: 'bs-gate__forgot', type: 'button', onclick: () => {
        const back = () => { box.replaceChildren(form); pw.focus(); };
        box.replaceChildren(h('div', { class: 'bs-gate__box' }, h('p', { class: 'bs-gate__mark' }, 'Baksviðs'), h('h2', { class: 'bs-code__t' }, L('Nýtt lykilorð', 'A new password')), codeForm({ onDone: open, cancel: back })));
        box.querySelector('input').focus();
      } }, L('Gleymt lykilorð? Nýtt með kóða frá Gigga', 'Forgot the password? A new one with a code from Giggi')),
      h('a', { class: 'bs-gate__back', href: '../' }, L('← Á vefinn', '← To the website')));
    const box = h('div', { class: 'bs-gate__outer' }, form);
    const wrap = h('div', { class: 'bs-gate', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Baksviðs' }, box);
    document.body.append(wrap);
    pw.focus();
  });
}
