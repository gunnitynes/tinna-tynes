/* Baksviðs — the door. If a password is set (in /admin → Lykill → Baksviðs), bak/lock.json holds
   a short known text encrypted with it (PBKDF2-SHA256 600 000 → AES-256-GCM): the right password
   opens it, nothing is sent anywhere. Her work itself is never on the site: it lives in her browser
   and her Drive, so this door is about who can open the room on a computer, not about a server.
   Once open it stays open for this tab, or on this computer if she ticks "remember". */
import { h, L } from './ui.js?v=20261210zl';

const CHECK = 'baksvid:ok';
const b64u8 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function lockNow() {
  try {
    const r = await fetch('lock.json', { cache: 'no-store' });
    if (r.status === 404) { localStorage.removeItem('bs.lock'); return null; }
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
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
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64u8(lock.salt), iterations: lock.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u8(lock.iv) }, key, b64u8(lock.data));
    return new TextDecoder().decode(pt) === CHECK;
  } catch { return false; }
}
let LOCK = null;
export const locked = () => !!LOCK;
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
    const keep = h('input', { type: 'checkbox' });
    const err = h('p', { class: 'bs-gate__err', 'aria-live': 'polite' });
    const btn = h('button', { class: 'bs-btn bs-btn--accent', type: 'submit' }, L('Opna', 'Open'));
    const form = h('form', { class: 'bs-gate__box', onsubmit: async e => {
      e.preventDefault();
      if (!pw.value) return (err.textContent = L('Sláðu inn lykilorðið.', 'Type the password.'));
      btn.disabled = true; btn.textContent = '…'; err.textContent = '';
      const ok = await opens(pw.value, LOCK);
      btn.disabled = false; btn.textContent = L('Opna', 'Open');
      if (!ok) { err.textContent = L('Rangt lykilorð.', 'Wrong password.'); pw.select(); return; }
      sessionStorage.setItem('bs.open', LOCK.salt);
      if (keep.checked) localStorage.setItem('bs.open', LOCK.salt);
      wrap.remove(); document.body.classList.remove('is-gated'); done();
    } },
      h('p', { class: 'bs-gate__mark' }, 'Baksviðs'),
      pw,
      h('label', { class: 'bs-gate__keep' }, keep, h('span', {}, L('Muna á þessari tölvu', 'Remember on this computer'))),
      btn, err,
      h('a', { class: 'bs-gate__back', href: '../' }, L('← Á vefinn', '← To the website')));
    const wrap = h('div', { class: 'bs-gate', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Baksviðs' }, form);
    document.body.append(wrap);
    pw.focus();
  });
}
