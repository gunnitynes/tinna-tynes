/* Baksviðs — Þýðing: her own translation, scene by scene beside the original.
   She translates; nothing here translates for her. What it does is keep count:
   each piece of the play (the opening, every act heading, every scene) keeps her translation
   together with the original as it was when she translated it, so when the original changes
   afterwards the piece says "changed since" and shows exactly what changed.
   Kept on the script: sc.tr = { lang, title, parts: { key: { text, src, at } } } */
import * as F from './fountain.js?v=20261209r';
import { h, fill, L, LANG, dateLong, grow } from './ui.js?v=20261209r';
import { changedLines } from './production.js?v=20261209r';

/** the play in pieces: what comes before the first heading, then each act and scene */
export function piecesOf(lines, types) {
  const parts = F.outline(lines, types), seen = {}, out = [];
  const first = parts.length ? parts[0].line : lines.length;
  if (lines.slice(0, first).some(l => l.trim())) out.push({ key: '_opening', type: 'opening', title: L('Upphaf', 'Opening'), line: 0, end: first });
  for (const p of parts) {
    const t = p.type + ':' + (p.title || '').toLocaleLowerCase('is'); seen[t] = (seen[t] || 0) + 1;
    out.push({ key: t + '#' + seen[t], type: p.type, title: p.title, line: p.line, end: p.end });
  }
  return out.map(p => ({ ...p, text: lines.slice(p.line, p.end).join('\n').replace(/\n+$/, '') }));
}
/** where a piece stands: not yet, done, or the original has moved on since */
export const stateOf = (p, tr) => { const t = tr && tr.parts[p.key]; return !t || !t.text.trim() ? 'todo' : t.src === p.text ? 'done' : 'changed'; };
/** the whole play in her language: her pieces where she has them, the original where she has not */
export function translatedText(sc, types) {
  const lines = sc.text.split('\n'), tr = sc.tr || { parts: {} };
  return piecesOf(lines, types).map(p => { const t = tr.parts[p.key]; return t && t.text.trim() ? t.text.replace(/\n+$/, '') : p.text; }).join('\n\n');
}

/** ctx: { sc(), types(), touch(), goto(line), print(html, title), download(name, text) } */
export function renderTranslation(box, ctx, only) {
  const sc = ctx.sc(), lines = sc.text.split('\n'), types = ctx.types();
  const tr = sc.tr = sc.tr || { lang: '', title: '', parts: {} };
  const pieces = piecesOf(lines, types);
  if (!pieces.length) return fill(box, h('p', { class: 'bs-empty' }, L('Þýðingin fylgir verkinu, atriði fyrir atriði. Hún birtist um leið og verkið hefur texta.', 'The translation follows the play, scene by scene. It appears as soon as the play has text.')));
  const count = s => pieces.filter(p => stateOf(p, tr) === s).length;
  const filter = only || 'all';
  const chip = (k, label, n) => h('button', { class: 'bs-chip' + (filter === k ? ' is-on' : ''), type: 'button', onclick: () => renderTranslation(box, ctx, k) }, label, n != null ? h('small', {}, ' ' + n) : null);
  const badge = st => h('span', { class: 'bs-trbadge is-' + st }, { todo: L('Óþýtt', 'Not translated'), done: L('Þýtt', 'Translated'), changed: L('Frumtextinn breyttist síðan', 'Original changed since') }[st]);
  const original = text => {
    const ls = text.split('\n'), ts = F.classify(ls);
    return h('div', { class: 'bs-tr__src' }, ...ls.map((l, i) => h('p', { class: 'tr-l tr-' + ts[i] }, F.bare(l.slice(F.prefixOf(l, ts[i]).length)) || ' ')));
  };
  const row = p => {
    const st = stateOf(p, tr), t = tr.parts[p.key];
    const ta = grow(h('textarea', { class: 'bs-tr__in', rows: Math.max(3, p.text.split('\n').length), spellcheck: 'true', lang: tr.lang && /^(en|english|enska)/i.test(tr.lang) ? 'en' : '',
      placeholder: L('Þín þýðing … (sama snið og handritið: @NAFN, .ATRIÐI, (innskot))', 'Your translation … (same form as the script: @NAME, .SCENE, (parenthetical))'),
      oninput: e => {
        const v = e.target.value;
        if (!v.trim()) delete tr.parts[p.key];
        // the original is kept as it was when she started on the piece; "up to date" moves it on
        else tr.parts[p.key] = { text: v, src: (tr.parts[p.key] && tr.parts[p.key].src) || p.text, at: Date.now() };
        ctx.touch();
      }, onchange: () => {
        // only this piece's mark changes: the box she clicks into next stays where it is
        const ns = stateOf(p, tr), sec = ta.closest('section');
        sec.className = sec.className.replace(/is-(todo|done|changed)/, 'is-' + ns);
        sec.querySelector('.bs-trbadge').replaceWith(badge(ns));
      } }, t ? t.text : ''));
    const diff = st === 'changed' ? (() => {
      const now = changedLines(t.src, p.text), ls = p.text.split('\n');
      const old = t.src.split('\n').filter(l => !p.text.split('\n').includes(l));
      return h('div', { class: 'bs-tr__diff' },
        h('p', { class: 'mono' }, L('Breytingar á frumtextanum síðan þú þýddir:', 'Changes to the original since you translated:')),
        ...[...now].sort((a, b) => a - b).map(i => h('div', { class: 'bs-diff__add' }, ls[i] || ' ')),
        ...old.filter(l => l.trim()).map(l => h('div', { class: 'bs-diff__del' }, l)),
        h('button', { class: 'bs-btn', type: 'button', onclick: () => { tr.parts[p.key].src = p.text; ctx.touch(); renderTranslation(box, ctx, filter); } }, L('Þýðingin er uppfærð', 'The translation is up to date')));
    })() : null;
    return h('section', { class: 'bs-tr__row is-' + st + ' bs-tr__row--' + p.type, id: 'tr-' + p.key },
      h('header', { class: 'bs-tr__head' },
        h('button', { class: 'bs-link', type: 'button', onclick: () => ctx.goto(p.line + 1) }, p.title || L('Upphaf', 'Opening')), badge(st),
        st === 'todo' ? h('button', { class: 'bs-link', type: 'button', title: L('Setur frumtextann í reitinn svo þú getir skrifað yfir hann línu fyrir línu', 'Puts the original in the box so you can write over it line by line'), onclick: () => { ta.value = p.text; ta.dispatchEvent(new Event('input')); ta.focus(); } }, L('Byrja með frumtextann', 'Start from the original')) : null),
      h('div', { class: 'bs-tr__pair' }, original(p.text), h('div', {}, ta, diff)));
  };
  const shown = pieces.filter(p => filter === 'all' || stateOf(p, tr) === filter);
  const done = count('done');
  fill(box, h('div', { class: 'bs-tr' },
    h('div', { class: 'bs-cards__head' },
      h('p', { class: 'bs-hint' }, L('Þín þýðing, atriði fyrir atriði við hlið frumtextans. Ef frumtextinn breytist eftir að þú þýddir atriði sést það hér, og nákvæmlega hvað breyttist.', 'Your translation, scene by scene beside the original. If the original changes after you translated a scene, it shows here, with exactly what changed.')),
      h('label', { class: 'bs-f bs-f--inline' }, h('span', {}, L('Tungumál', 'Language')), h('input', { type: 'text', value: tr.lang, placeholder: L('t.d. enska', 'e.g. Icelandic'), oninput: e => { tr.lang = e.target.value; ctx.touch(); } })),
      h('label', { class: 'bs-f bs-f--inline' }, h('span', {}, L('Titill á því máli', 'Title in that language')), h('input', { type: 'text', value: tr.title, oninput: e => { tr.title = e.target.value; ctx.touch(); } }))),
    h('div', { class: 'bs-tr__bar' },
      h('div', { class: 'bs-tr__progress', title: `${done}/${pieces.length}` }, h('i', { style: `width:${Math.round(done / pieces.length * 100)}%` })),
      h('div', { class: 'bs-chips' }, chip('all', L('Allt', 'All'), pieces.length), chip('todo', L('Óþýtt', 'Not translated'), count('todo')), chip('changed', L('Breyttist síðan', 'Changed since'), count('changed')), chip('done', L('Þýtt', 'Translated'), done)),
      h('span', { class: 'bs-row' },
        h('button', { class: 'bs-btn', type: 'button', onclick: () => ctx.print(F.toHTML(translatedText(sc, types), { ...(sc.meta || {}), title: tr.title || sc.title, draft: [tr.lang, dateLong()].filter(Boolean).join(' · ') }), tr.title || sc.title) }, L('Prenta þýðinguna', 'Print the translation')),
        h('button', { class: 'bs-btn', type: 'button', onclick: () => ctx.download((tr.title || sc.title || 'thyding') + (tr.lang ? ' (' + tr.lang + ')' : '') + '.fountain', F.toFountain(translatedText(sc, types), { ...(sc.meta || {}), title: tr.title || sc.title })) }, '.fountain'))),
    count('todo') && done ? h('p', { class: 'bs-hint' }, L('Óþýddir hlutar prentast á frummálinu.', 'Untranslated pieces print in the original.')) : null,
    ...(shown.length ? shown.map(row) : [h('p', { class: 'bs-empty' }, L('Ekkert hér.', 'Nothing here.'))])));
}
