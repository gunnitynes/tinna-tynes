/* Baksviðs — Glósur: notes during a run, for the actors.
   On a rehearsal day she opens the notes: the script (that day's scenes, or all of it) as a list of lines.
   A tap on a line opens a note under it: who it is for (the speaker is chosen already), and the note.
   Afterwards each actor gets a sheet with only their own notes, by the line, and a note on a line that
   also had a note on an earlier day is marked ↻, so it shows when the same thing keeps coming back.
   Kept on the script: sc.reh.notes = [{ id, day, line, snip, who:[NAME | '*'], text, done, at }] */
import * as F from './fountain.js?v=20261210n';
import { h, fill, L, LANG, dateLong, grow } from './ui.js?v=20261210n';
import { uid } from './store.js?v=20261210n';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const named = (nm, text) => new RegExp('(^|[^\\p{L}])' + reEsc(nm) + '([^\\p{L}]|$)', 'iu').test(text);
const dayName = day => day && day.date ? dateLong(new Date(day.date + 'T12:00')) : L('Æfing', 'Rehearsal');

/** the line a note belongs to now (the script may have changed since): the same line if it still says the same, otherwise the nearest that does */
export function lineOf(lines, n) {
  const want = n.snip || '';
  if (!want) return n.line;
  if (F.bare(lines[n.line] || '').startsWith(want)) return n.line;
  let best = -1;
  lines.forEach((l, i) => { if (F.bare(l).startsWith(want) && (best < 0 || Math.abs(i - n.line) < Math.abs(best - n.line))) best = i; });
  return best >= 0 ? best : n.line;
}
/** who is in a line: the speaker of a speech, or the characters named in a direction */
function whoOf(lines, types, names, i) {
  const t = types[i];
  if (t === 'dialogue' || t === 'paren' || t === 'lyric') { for (let k = i; k >= 0; k--) if (types[k] === 'character') return [F.nameOf(lines[k])]; }
  if (t === 'character') return [F.nameOf(lines[i])];
  return names.filter(nm => named(nm, lines[i]));
}

/** ctx: { touch(), print(html, title), back() } · d: { sc, lines, types, scenes, names } · personOf(name) → the actor */
export function renderNotes(box, ctx, d, day, personOf, S) {
  const reh = d.sc.reh, save = () => ctx.touch();
  reh.notes = reh.notes || [];
  const redraw = () => { const y = box.closest('.bs-desk')?.scrollTop; renderNotes(box, ctx, d, day, personOf, S); if (y != null) box.closest('.bs-desk').scrollTop = y; };
  const { lines, types, names } = d;
  const mine = () => reh.notes.filter(n => n.day === day.id);
  const earlier = i => reh.notes.filter(n => n.day !== day.id && lineOf(lines, n) === i).map(n => ({ ...n, dayObj: reh.days.find(x => x.id === n.day) })).filter(n => n.dayObj && (n.dayObj.date || '') <= (day.date || '9'));
  // the part of the script she is watching: that day's scenes, or all of it
  const ranges = S.all || !(day.scenes || []).length ? [[0, lines.length]] : d.scenes.filter(s => day.scenes.includes(s.key)).map(s => [s.line, s.end]);
  const shown = i => ranges.some(([a, z]) => i >= a && i < z);
  const who = w => w.includes('*') ? L('Öll', 'Everyone') : w.map(personOf).filter((x, k, a) => a.indexOf(x) === k).join(', ');

  function composer(i) {
    const pick = new Set(whoOf(lines, types, names, i));
    const ta = grow(h('textarea', { class: 'bs-nt__ta', rows: 2, spellcheck: 'true', lang: LANG, placeholder: L('Glósan (Enter vistar, Shift+Enter ný lína)', 'The note (Enter saves, Shift+Enter a new line)'),
      onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); add(); } if (e.key === 'Escape') { S.open = null; redraw(); } } }));
    const chips = h('div', { class: 'bs-chips' }, ...['*', ...names].map(nm => h('button', { class: 'bs-chip' + (pick.has(nm) ? ' is-on' : ''), type: 'button', onclick: e => { pick.has(nm) ? pick.delete(nm) : pick.add(nm); e.currentTarget.classList.toggle('is-on'); } }, nm === '*' ? L('Öll', 'Everyone') : (personOf(nm) !== nm ? `${nm} (${personOf(nm)})` : nm))));
    function add() {
      const text = ta.value.trim(); if (!text) return ta.focus();
      reh.notes.push({ id: uid(), day: day.id, line: i, snip: F.bare(lines[i]).slice(0, 40), who: pick.size ? [...pick] : ['*'], text, done: false, at: Date.now() });
      save(); S.open = null; redraw();
    }
    const before = earlier(i);
    const el = h('div', { class: 'bs-nt__new' },
      before.length ? h('p', { class: 'bs-nt__again mono' }, '↻ ' + L('Áður á þessari línu: ', 'Before on this line: ') + before.map(n => `${dayName(n.dayObj)} — „${n.text}“`).join(' · ')) : null,
      chips, ta,
      h('span', { class: 'bs-row' }, h('button', { class: 'bs-btn is-main', type: 'button', onclick: add }, L('Vista glósu', 'Save note')), h('button', { class: 'bs-link', type: 'button', onclick: () => { S.open = null; redraw(); } }, L('Hætta við', 'Cancel'))));
    requestAnimationFrame(() => ta.focus());
    return el;
  }
  const noteEl = n => h('div', { class: 'bs-nt__note' + (n.done ? ' is-done' : '') },
    h('label', { class: 'bs-fx__chk', title: L('Búið að fara yfir með leikaranum', 'Gone through with the actor') }, h('input', { type: 'checkbox', checked: n.done || null, onchange: e => { n.done = e.target.checked; save(); redraw(); } })),
    h('b', { class: 'mono' }, who(n.who)), h('span', {}, n.text),
    earlier(lineOf(lines, n)).length ? h('small', { class: 'bs-nt__re mono', title: L('Líka glósa á þessari línu á fyrri æfingu', 'Also a note on this line at an earlier rehearsal') }, '↻') : null,
    h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Eyða', 'Delete'), onclick: () => { reh.notes = reh.notes.filter(x => x !== n); save(); redraw(); } }, '✕'));

  // the script, line by line
  const rows = [];
  let speaker = '';
  types.forEach((t, i) => {
    if (!shown(i) || t === 'blank' || t === 'note' || t === 'boneyard' || t === 'synopsis' || t === 'pagebreak') return;
    if (t === 'character') { speaker = F.nameOf(lines[i]); return; }
    const text = F.bare(lines[i]); if (!text) return;
    const here = mine().filter(n => lineOf(lines, n) === i);
    const cls = t === 'scene' || t === 'act' ? 'is-head' : t === 'dialogue' || t === 'lyric' || t === 'paren' ? 'is-speech' : 'is-dir';
    rows.push(h('li', { class: 'bs-nt__line ' + cls + (S.open === i ? ' is-open' : '') },
      h('button', { class: 'bs-nt__tap', type: 'button', onclick: () => { S.open = S.open === i ? null : i; redraw(); } },
        cls === 'is-speech' && t !== 'paren' ? h('b', { class: 'mono' }, speaker) : null, h('span', {}, text), here.length ? h('i', { class: 'bs-nt__n mono' }, String(here.length)) : null),
      ...here.map(noteEl), S.open === i ? composer(i) : null));
  });

  // the notes of the day, by person
  const people = [...new Set(names.map(personOf))];
  const forP = p => mine().filter(n => n.who.includes('*') || n.who.some(w => personOf(w) === p));
  const open = mine().filter(n => !n.done).length;
  fill(box, h('div', { class: 'bs-nt' },
    h('header', { class: 'bs-nt__top' },
      h('button', { class: 'bs-link', type: 'button', onclick: () => ctx.back() }, L('← Æfingadagar', '← Rehearsal days')),
      h('h3', {}, L('Glósur — ', 'Notes — ') + dayName(day)),
      h('span', { class: 'bs-row' },
        (day.scenes || []).length ? h('label', { class: 'bs-fx__chk' }, h('input', { type: 'checkbox', checked: S.all || null, onchange: e => { S.all = e.target.checked; redraw(); } }), h('span', {}, L('Allt handritið', 'The whole script'))) : null,
        h('button', { class: 'bs-btn', type: 'button', disabled: !mine().length || null, onclick: () => ctx.print(notesHTML(d, day, personOf), L('Glósur ', 'Notes ') + (day.date || '')) }, L('Prenta glósur hvers og eins', 'Print each person’s notes')))),
    h('p', { class: 'bs-hint' }, L('Smelltu á línu þegar eitthvað gerist og skrifaðu glósu. Sá sem talar er valinn sjálfkrafa. ↻ merkir línu sem fékk líka glósu á fyrri æfingu.', 'Click a line when something happens and write a note. Whoever speaks is chosen already. ↻ marks a line that also had a note at an earlier rehearsal.')),
    h('div', { class: 'bs-nt__cols' },
      h('ol', { class: 'bs-nt__script' }, ...rows),
      h('aside', { class: 'bs-nt__side' },
        h('h4', { class: 'mono' }, L(`${mine().length} glósur · ${open} eftir`, `${mine().length} notes · ${open} to go`)),
        ...people.map(p => { const list = forP(p); return list.length ? h('section', {}, h('b', {}, p, h('small', { class: 'mono' }, ' ' + list.length)),
          h('ul', {}, ...list.map(n => h('li', { class: n.done ? 'is-done' : '' }, n.text)))) : null; })))));
}

/** one sheet per person: their notes in script order, with the line they belong to; ↻ where the line had a note before */
export function notesHTML(d, day, personOf) {
  const reh = d.sc.reh, lines = d.lines, all = reh.notes || [];
  const mine = all.filter(n => n.day === day.id);
  const people = [...new Set(d.names.map(personOf))];
  const before = n => all.some(x => x.day !== day.id && lineOf(lines, x) === lineOf(lines, n) && ((reh.days.find(y => y.id === x.day) || {}).date || '') < (day.date || '9'));
  return people.map(p => {
    const list = mine.filter(n => n.who.includes('*') || n.who.some(w => personOf(w) === p)).sort((a, b) => lineOf(lines, a) - lineOf(lines, b));
    if (!list.length) return '';
    const roles = d.names.filter(nm => personOf(nm) === p && nm !== p);
    return `<section class="pp-sheetpage"><header class="pp-dochead"><h1>${F.inline(d.sc.title || '')}</h1><p>${esc(L('Glósur til ', 'Notes for ') + p + (roles.length ? ' (' + roles.join(', ') + ')' : '') + ' · ' + dayName(day))}</p></header>
<table class="pp-sheet"><thead><tr><th>${L('Bls', 'Pg')}</th><th>${L('Línan', 'The line')}</th><th>${L('Glósan', 'The note')}</th></tr></thead><tbody>${list.map(n => { const i = lineOf(lines, n); return `<tr><td>${F.pageAt(lines, i, d.types)}</td><td><i>${esc(F.bare(lines[i] || '').slice(0, 90))}</i></td><td>${esc(n.text)}${before(n) ? ` <b>↻</b>` : ''}</td></tr>`; }).join('')}</tbody></table>
${list.some(before) ? `<p><small>↻ ${esc(L('Þessi lína fékk líka glósu á fyrri æfingu.', 'This line also had a note at an earlier rehearsal.'))}</small></p>` : ''}</section>`;
  }).join('');
}
