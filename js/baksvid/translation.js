/* Baksviðs — Þýðing: her own translation, scene by scene beside the original.
   She translates. If she asks, Gemini makes a first draft of a piece (ask.js translatePiece) which
   stays marked "machine draft" until she has been over it: she types in it, or says it is checked.
   What it does besides is keep count:
   each piece of the play (the opening, every act heading, every scene) keeps her translation
   together with the original as it was when she translated it, so when the original changes
   afterwards the piece says "changed since" and shows exactly what changed.
   Kept on the script: sc.tr = { lang, title, parts: { key: { text, src, at, auto } } } */
import * as F from './fountain.js?v=20261211p';
import * as LX from './layout.js?v=20261211p';
import { h, fill, L, LANG, dateLong, grow, help } from './ui.js?v=20261211p';
import { changedLines } from './production.js?v=20261211p';
import { translatePiece, hasKey } from './ask.js?v=20261211p';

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
export const stateOf = (p, tr) => { const t = tr && tr.parts[p.key]; return !t || !t.text.trim() ? 'todo' : t.src !== p.text ? 'changed' : t.auto ? 'auto' : 'done'; };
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
  const badge = st => h('span', { class: 'bs-trbadge is-' + st }, { todo: L('Óþýtt', 'Not translated'), done: L('Þýtt', 'Translated'), auto: L('Vélþýtt: farðu yfir', 'Machine draft: go over it'), changed: L('Frumtextinn breyttist síðan', 'Original changed since') }[st]);
  const names = [...new Set(F.cast(lines, types).map(c => c.name))];
  const langOk = () => (tr.lang || '').trim();
  let busy = false;
  /** a machine draft of one piece, in the language she wrote at the top */
  async function auto(p) {
    const text = await translatePiece({ text: p.text, to: langOk(), play: sc.title, names });
    tr.parts[p.key] = { text, src: p.text, at: Date.now(), auto: true };
    ctx.touch();
  }
  const needLang = () => { if (langOk()) return false; alert(L('Skrifaðu fyrst á hvaða mál (efst, „Tungumál“).', 'First write which language (at the top, “Language”).')); box.querySelector('.bs-tr input')?.focus(); return true; };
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
        // the original is kept as it was when she started on the piece; "up to date" moves it on.
        // Her typing in a machine draft makes it hers.
        else tr.parts[p.key] = { text: v, src: (tr.parts[p.key] && tr.parts[p.key].src) || p.text, at: Date.now() };
        ctx.touch();
      }, onchange: () => {
        // only this piece's mark changes: the box she clicks into next stays where it is
        const ns = stateOf(p, tr), sec = ta.closest('section');
        sec.className = sec.className.replace(/is-(todo|done|changed)/, 'is-' + ns);
        sec.querySelector('.bs-trbadge').replaceWith(badge(ns));
        if (ns !== 'auto') sec.querySelector('.bs-tr__ok')?.remove();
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
        st === 'todo' ? h('button', { class: 'bs-link', type: 'button', title: L('Setur frumtextann í reitinn svo þú getir skrifað yfir hann línu fyrir línu', 'Puts the original in the box so you can write over it line by line'), onclick: () => { ta.value = p.text; ta.dispatchEvent(new Event('input')); ta.focus(); } }, L('Byrja með frumtextann', 'Start from the original')) : null,
        st === 'todo' && hasKey() ? h('button', { class: 'bs-link', type: 'button', title: L('Gemini gerir fyrstu drög að þýðingu sem þú ferð svo yfir og lagar', 'Gemini makes a first draft that you then go over and fix'), onclick: async e => {
          if (needLang() || busy) return;
          const b = e.currentTarget; b.disabled = true; b.textContent = L('Þýði …', 'Translating …');
          try { await auto(p); renderTranslation(box, ctx, filter); } catch (err) { b.disabled = false; b.textContent = L('Vélþýða', 'Machine-translate'); alert(err.message); }
        } }, L('Vélþýða', 'Machine-translate')) : null,
        st === 'auto' ? h('button', { class: 'bs-link bs-tr__ok', type: 'button', title: L('Þú hefur lesið hana yfir og hún stendur', 'You have read it through and it stands'), onclick: () => { delete tr.parts[p.key].auto; ctx.touch(); renderTranslation(box, ctx, filter); } }, L('Yfirfarið', 'Checked')) : null),
      h('div', { class: 'bs-tr__pair' }, original(p.text), h('div', {}, ta, diff)));
  };
  const shown = pieces.filter(p => filter === 'all' || stateOf(p, tr) === filter);
  const done = count('done');
  fill(box, h('div', { class: 'bs-tr' },
    h('div', { class: 'bs-cards__head' },
      help(L('Þín þýðing, atriði fyrir atriði við hlið frumtextans. Ef frumtextinn breytist eftir að þú þýddir atriði sést það hér, og nákvæmlega hvað breyttist.', 'Your translation, scene by scene beside the original. If the original changes after you translated a scene, it shows here, with exactly what changed.')),
      h('label', { class: 'bs-f bs-f--inline' }, h('span', {}, L('Tungumál', 'Language')), h('input', { type: 'text', value: tr.lang, placeholder: L('t.d. enska', 'e.g. Icelandic'), oninput: e => { tr.lang = e.target.value; ctx.touch(); } })),
      h('label', { class: 'bs-f bs-f--inline' }, h('span', {}, L('Titill á því máli', 'Title in that language')), h('input', { type: 'text', value: tr.title, oninput: e => { tr.title = e.target.value; ctx.touch(); } }))),
    h('div', { class: 'bs-tr__bar' },
      h('div', { class: 'bs-tr__progress', title: `${done}/${pieces.length}` }, h('i', { style: `width:${Math.round(done / pieces.length * 100)}%` })),
      h('div', { class: 'bs-chips' }, chip('all', L('Allt', 'All'), pieces.length), chip('todo', L('Óþýtt', 'Not translated'), count('todo')), count('auto') ? chip('auto', L('Vélþýtt', 'Machine draft'), count('auto')) : null, chip('changed', L('Breyttist síðan', 'Changed since'), count('changed')), chip('done', L('Þýtt', 'Translated'), done)),
      h('span', { class: 'bs-row' },
        count('todo') ? h('button', { class: 'bs-btn', type: 'button', disabled: !hasKey() || null, title: hasKey() ? L('Gemini gerir fyrstu drög að öllu óþýddu, atriði fyrir atriði. Þú ferð svo yfir og lagar.', 'Gemini drafts everything not yet translated, scene by scene. You then go over it and fix it.') : L('Þarf Gemini-lykilinn (Spyrja → Atriðið)', 'Needs the Gemini key (Ask → Scene)'), onclick: async e => {
          if (needLang() || busy) return;
          const todo = pieces.filter(p => stateOf(p, tr) === 'todo');
          if (!confirm(L(`Vélþýða ${todo.length} óþýdda hluta á ${langOk()}? Það tekur smá stund og kostar nokkur sent. Þýðingin sem þú hefur þegar gert er ekki snert.`, `Machine-translate ${todo.length} untranslated pieces into ${langOk()}? It takes a little while and costs a few cents. What you have already translated is not touched.`))) return;
          busy = true; const b = e.currentTarget; b.disabled = true;
          let n = 0, err = null;
          for (const p of todo) { b.textContent = L(`Þýði ${++n}/${todo.length} …`, `Translating ${n}/${todo.length} …`); try { await auto(p); } catch (x) { err = x; break; } }
          busy = false; renderTranslation(box, ctx, filter);
          if (err) alert(L('Stoppaði: ', 'Stopped: ') + err.message);
        } }, L(`Vélþýða allt óþýtt (${count('todo')})`, `Machine-translate the rest (${count('todo')})`)) : null,
        h('button', { class: 'bs-btn', type: 'button', onclick: () => { const t2 = translatedText(sc, types), d = LX.scriptDoc({ ...sc, text: t2, lock: null }, F.classify(t2.split('\n')), { meta: { ...(sc.meta || {}), title: tr.title || sc.title, draft: [tr.lang, dateLong()].filter(Boolean).join(' · ') }, words: /^(en|english|enska)/i.test(tr.lang || '') ? { more: 'MORE', cont: 'CONT’D' } : undefined, T: { by: /^(en|english|enska)/i.test(tr.lang || '') ? 'by' : L('eftir', 'by'), cast: '' } }); ctx.print(LX.pagesHTML(d.pages, { paper: d.paper }), tr.title || sc.title); } }, L('Prenta þýðinguna', 'Print the translation')),
        h('button', { class: 'bs-btn', type: 'button', onclick: () => ctx.download((tr.title || sc.title || 'thyding') + (tr.lang ? ' (' + tr.lang + ')' : '') + '.fountain', F.toFountain(translatedText(sc, types), { ...(sc.meta || {}), title: tr.title || sc.title })) }, '.fountain'))),
    count('todo') && done ? h('p', { class: 'bs-hint' }, L('Óþýddir hlutar prentast á frummálinu.', 'Untranslated pieces print in the original.')) : null,
    ...(shown.length ? shown.map(row) : [h('p', { class: 'bs-empty' }, L('Ekkert hér.', 'Nothing here.'))])));
}
