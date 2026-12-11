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
/* dates and numbers written out here, the same in every browser (some have no Icelandic of their own and fall back to English) */
const MON = { is: ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
const MON_S = { is: ['jan.', 'feb.', 'mar.', 'apr.', 'maí', 'jún.', 'júl.', 'ágú.', 'sep.', 'okt.', 'nóv.', 'des.'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
const WEEK = { is: ['sunnudagur', 'mánudagur', 'þriðjudagur', 'miðvikudagur', 'fimmtudagur', 'föstudagur', 'laugardagur'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] };
const two = n => String(n).padStart(2, '0');
/** 1.157 / 1,157 (and 2,5 / 2.5) */
export const num = (n, dec = 0) => {
  const v = Number(n) || 0, f = Math.abs(v).toFixed(dec), [a, b] = f.split('.');
  const g = a.replace(/\B(?=(\d{3})+(?!\d))/g, EN ? ',' : '.');
  return (v < 0 ? '−' : '') + g + (b ? (EN ? '.' : ',') + b : '');
};
export const when = t => {
  const d = new Date(t), now = new Date(), day = 864e5;
  const hm = two(d.getHours()) + ':' + two(d.getMinutes());
  if (now - d < day && d.getDate() === now.getDate()) return L('í dag ', 'today ') + hm;
  if (now - d < 2 * day && new Date(now - day).getDate() === d.getDate()) return L('í gær ', 'yesterday ') + hm;
  const y = d.getFullYear() === now.getFullYear() ? '' : ' ' + d.getFullYear();
  return (EN ? `${d.getDate()} ${MON_S.en[d.getMonth()]}${y}` : `${d.getDate()}. ${MON_S.is[d.getMonth()]}${y}`) + ' ' + hm;
};
export const dayName = day => {
  const d = new Date(day + 'T12:00'), today = new Date().toISOString().slice(0, 10);
  if (day === today) return L('Í dag', 'Today');
  const y = d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear();
  const s = EN ? `${WEEK.en[d.getDay()]} ${d.getDate()} ${MON.en[d.getMonth()]}${y}` : `${WEEK.is[d.getDay()]} ${d.getDate()}. ${MON.is[d.getMonth()]}${y}`;
  return s.replace(/^./, c => c.toUpperCase());
};
/** a date written out, the same in every browser: 9. desember 2026 / 9 December 2026 */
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
/** a small "?" that opens the explanation in a bubble beside it (instead of text on the page); strings become paragraphs */
export function help(...kids) {
  const body = kids.flat().filter(x => x != null && x !== false).map(k => typeof k === 'string' ? h('p', {}, k) : k);
  const btn = h('button', { class: 'bs-help', type: 'button', 'aria-label': L('Útskýring', 'Explanation'), 'aria-expanded': 'false' }, '?');
  let pop = null;
  const close = () => { if (!pop) return; pop.remove(); pop = null; btn.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', out, true); removeEventListener('keydown', esc, true); removeEventListener('scroll', close, true); removeEventListener('resize', close); };
  const out = e => { if (pop && !pop.contains(e.target) && e.target !== btn) close(); };
  const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); btn.focus(); } };
  btn.addEventListener('click', () => {
    if (pop) return close();
    pop = h('div', { class: 'bs-help__pop', role: 'note' }, h('div', { class: 'bs-help__body' }, ...body.map(n => n.cloneNode(true))));
    document.body.append(pop);
    const r = btn.getBoundingClientRect(), w = Math.min(380, innerWidth - 24);
    pop.style.width = w + 'px';
    pop.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
    const below = r.bottom + 8, hgt = pop.offsetHeight;
    pop.style.top = (below + hgt > innerHeight - 12 && r.top - hgt - 8 > 12 ? r.top - hgt - 8 : below) + 'px';
    btn.setAttribute('aria-expanded', 'true');
    addEventListener('pointerdown', out, true); addEventListener('keydown', esc, true); addEventListener('scroll', close, true); addEventListener('resize', close);
  });
  return btn;
}
/** a textarea that grows with what is in it */
export function grow(t) { const f = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }; t.addEventListener('input', f); requestAnimationFrame(f); return t; }
