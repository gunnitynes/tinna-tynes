/* Baksviðs — the small things every room uses: making elements, dates, dialogs, and the language.
   Icelandic is the room's own language; English is a choice kept in this browser (bs.lang).
   L('íslenska', 'English') gives the one she is reading in. */
let lang = 'is'; try { lang = localStorage.getItem('bs.lang') === 'en' ? 'en' : 'is'; } catch { }
export const LANG = lang, EN = lang === 'en', LOC = EN ? "en-GB" : "is-IS";
export const L = (is, en) => EN ? en : is;
export function setLang(l) { try { localStorage.setItem('bs.lang', l); } catch { } location.reload(); }
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false));
  return el;
};
export const fill = (box, ...kids) => box.replaceChildren(...kids.flat().filter(x => x != null && x !== false));
export const when = t => {
  const d = new Date(t), now = new Date(), day = 864e5;
  const hm = d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', hour12: false });
  if (now - d < day && d.getDate() === now.getDate()) return L('í dag ', 'today ') + hm;
  if (now - d < 2 * day && new Date(now - day).getDate() === d.getDate()) return L('í gær ', 'yesterday ') + hm;
  return d.toLocaleDateString(LOC, { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }) + ' ' + hm;
};
export const dayName = day => {
  const d = new Date(day + 'T12:00'), today = new Date().toISOString().slice(0, 10);
  if (day === today) return L('Í dag', 'Today');
  return d.toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }).replace(/^./, c => c.toUpperCase());
};
/** a date written out, the same in every browser: 9. desember 2026 / 9 December 2026 */
const MON = { is: ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
export const dateLong = (t = Date.now()) => { const d = new Date(t); return EN ? `${d.getDate()} ${MON.en[d.getMonth()]} ${d.getFullYear()}` : `${d.getDate()}. ${MON.is[d.getMonth()]} ${d.getFullYear()}`; };
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

export function dialog(title, body, actions = [], cls = '') {
  const d = h('dialog', { class: 'bs-dlg ' + cls },
    h('header', {}, h('h2', {}, title), h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Loka', 'Close'), onclick: () => d.close() }, '✕')),
    h('div', { class: 'bs-dlg__body' }, body),
    actions.length ? h('footer', {}, ...actions) : null);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal();
  return d;
}
/** a textarea that grows with what is in it */
export function grow(t) { const f = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }; t.addEventListener('input', f); requestAnimationFrame(f); return t; }
