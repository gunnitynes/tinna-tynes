/* Baksviðs — Tinna's own room behind the site. Not linked, not indexed, nothing in it on the server:
   the work lives in this browser (store.js) until her Google Drive is connected.
   Three views of one script: Handrit (the page), Spjöld (scenes as index cards to move about),
   Persónur (who is in it, how much they say, a line on each for the cast list),
   Búningar (the costume plot: who is on in which scene, what they wear, where the changes are quick).
   Beside the script: the rooms (rooms.js) and the dramaturg who only asks (ask.js). */
import * as F from './fountain.js?v=20261209g';
import { scripts, versions, persist, dump, restore, uid } from './store.js?v=20261209g';
import { createEditor, LABEL } from './editor.js?v=20261209g';
import * as realDrive from './drive.js?v=20261209g';
// on this computer only (localhost?fakedrive): a pretend Drive for testing; never on the site
const drive = location.hostname === 'localhost' && new URLSearchParams(location.search).has('fakedrive') ? await import('./fakedrive.js') : realDrive;
import { createSync } from './sync.js?v=20261209g';
import { $, $$, h, fill, when, dialog } from './ui.js?v=20261209g';
import { items, media } from './store.js?v=20261209g';
import { createRooms, ROOMS, icon } from './rooms.js?v=20261209g';
import { createAsk } from './ask.js?v=20261209g';

const mins = m => m < 1 ? '< 1 mín' : m < 60 ? Math.round(m) + ' mín' : Math.floor(m / 60) + ' klst ' + Math.round(m % 60) + ' mín';
const pages = p => p < 1 ? '< 1 bls' : (Math.round(p * 10) / 10).toLocaleString('is-IS') + ' bls';

/* ── preferences (this browser) ── */
const PREF_KEY = 'bs.prefs';
const prefs = Object.assign({ room: 'handrit', font: 'ritvel', typewriter: false, view: 'script', last: null, side: true, dark: false, toldStore: false }, (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); } catch { return {}; } })());
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { } };

/* ── state ── */
let SC = null;           // the open script
let ALL = [];            // every script, newest first
let ED = null;           // the editor
let saveTimer = null, dirty = false;
let typeNow = 'direction', lineNow = 1;

const DEMO = `# Fyrsti þáttur

.ELDHÚSIÐ — SEINT UM KVÖLD
= Svona lítur handrit út hér. Þessi lína er lýsing á atriðinu: hún sést á spjöldunum en prentast ekki.

Eldhús. Eitt ljós yfir borðinu. ANNA situr og bíður. Klukkan tifar.

@Anna
(við sjálfa sig)
Hann kemur ekki.

@Jón
(í dyrunum)
Ég er hérna.

Þögn. Hún lítur ekki upp. [[Athugasemd: sést bara hér, aldrei á prenti]]

@Anna
Svona virkar þetta: ég skrifa nafn, ýti á *Enter* og skrifa replikuna. Enter aftur, og næsta nafn.

@Jón
Og Tab skiptir um gerð línunnar. Prófaðu.

> MYRKUR
`;

/* ── saving ── */
function status(t, cls) { const s = $('#bsSaved'); s.textContent = t; s.className = 'bs-saved ' + (cls || ''); }
function touch() {
  dirty = true; status('Vista…', 'is-busy');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 600);
}
async function save() {
  if (!SC || !dirty) return;
  dirty = false;
  SC.updated = Date.now();
  // once a day, the first change keeps a copy of what was there before
  if (SC._dayCopy !== new Date().toDateString() && SC._before != null && SC._before !== SC.text) {
    await versions.add({ script: SC.id, name: 'Sjálfvirkt afrit', auto: true, text: SC._before });
    SC._dayCopy = new Date().toDateString();
  }
  const { _before, ...keep } = SC;
  try { await scripts.put(keep); status('Vistað', 'is-ok'); if (SYNC && drive.signedIn()) SYNC.soon(); }
  catch (e) { status('Tókst ekki að vista!', 'is-bad'); console.error(e); }
  renderList();
}
addEventListener('beforeunload', e => { if (dirty) { save(); e.preventDefault(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

/* ── scripts ── */
async function newScript(text = '', meta = {}) {
  const sc = { id: uid(), title: meta.title || 'Nýtt verk', text, meta: { credit: 'eftir', author: 'Tinna Tynes', ...meta }, chars: {}, created: Date.now(), updated: Date.now() };
  await scripts.put(sc);
  ALL = await scripts.all();
  return open(sc.id);
}
async function open(id) {
  await save();
  const sc = await scripts.get(id);
  if (!sc) return;
  SC = { ...sc, _before: sc.text, _dayCopy: sc._dayCopy };
  prefs.last = id; savePrefs();
  ED.load(SC.text);
  $('#bsTitle').value = SC.title || '';
  status('Vistað', 'is-ok');
  refresh();
  renderList();
  if (prefs.view === 'script') ED.view.focus();
}

/* ── the left side: her works, and the shape of the open one ── */
function renderList() {
  const box = $('#bsWorks'); if (!box) return;
  const live = ALL.filter(s => !s.trashed), bin = ALL.filter(s => s.trashed);
  fill(box, ...[
    ...live.map(s => h('button', { class: 'bs-work' + (SC && s.id === SC.id ? ' is-on' : ''), type: 'button', onclick: () => open(s.id) },
      h('span', {}, s.id === SC?.id ? (SC.title || 'Án titils') : (s.title || 'Án titils')), h('small', { class: 'mono' }, when(s.id === SC?.id ? SC.updated : s.updated)))),
    bin.length ? h('details', { class: 'bs-bin' }, h('summary', { class: 'mono' }, `Ruslafata (${bin.length})`),
      ...bin.map(s => h('div', { class: 'bs-bin__row' }, h('span', {}, s.title || 'Án titils'),
        h('button', { class: 'bs-link', type: 'button', onclick: async () => { s.trashed = false; await scripts.put(s); ALL = await scripts.all(); renderList(); } }, 'Sækja'),
        h('button', { class: 'bs-link is-bad', type: 'button', onclick: async () => {
          if (!confirm(`Eyða „${s.title}“ fyrir fullt og allt, með öllum vistuðum útgáfum? Það er ekki hægt að afturkalla.`)) return;
          await scripts.destroy(s.id); if (SYNC) { SYNC.forget(s.id); if (drive.signedIn()) SYNC.soon(500); } ALL = await scripts.all(); renderList();
        } }, 'Eyða alveg')))) : null].filter(Boolean));
}
function renderOutline() {
  const box = $('#bsOutline'); if (!box || !SC) return;
  const lines = SC.text.split('\n'), types = ED.types(), parts = F.outline(lines, types);
  if (!parts.length) { fill(box, h('p', { class: 'bs-hint' }, 'Atriðin birtast hér um leið og þú skrifar þau (Tab → Atriði).')); return; }
  let scene = 0;
  const here = parts.filter(p => p.line < lineNow).pop();
  fill(box, ...parts.map(p => h('button', {
    class: 'bs-ol bs-ol--' + p.type + (p === here ? ' is-on' : ''), type: 'button', onclick: () => { show('script'); ED.goto(p.line + 1); },
  }, p.type === 'scene' ? h('span', { class: 'mono bs-ol__n' }, String(++scene)) : null, h('span', { class: 'bs-ol__t' }, p.title || (p.type === 'act' ? 'Þáttur' : 'Atriði')), h('span', { class: 'mono bs-ol__p' }, String(F.pageAt(lines, p.line, types))))));
}
function renderStats() {
  if (!SC) return;
  const m = F.measure(SC.text.split('\n'), ED.types());
  $('#bsStats').textContent = `${m.words.toLocaleString('is-IS')} orð · ${pages(m.pages)} · ~${mins(m.minutes)}`;
  $('#bsStats').title = `Áætlað: ${pages(m.pages)} á A4 og um ${mins(m.minutes)} á sviði (talað orð ~130 á mínútu, sviðslýsingar hægar).`;
}
function renderType() {
  $('#bsType').textContent = LABEL[typeNow] || 'Sviðslýsing';
  $$('.bs-el [data-t]').forEach(b => b.classList.toggle('is-on', b.dataset.t === typeNow || (typeNow === 'blank' && b.dataset.t === 'direction')));
}
let outlineTimer = null;
function refresh() {
  renderType(); renderStats();
  clearTimeout(outlineTimer); outlineTimer = setTimeout(renderOutline, 120);
  if (prefs.view === 'cards') renderCards();
  if (prefs.view === 'cast') renderCast();
  if (prefs.view === 'plot') renderPlot();
  if (ASK) ASK.refresh();
}

/* ── Spjöld: scenes as cards ── */
function renderCards() {
  const box = $('#bsCards');
  const { head, items } = F.blocks(SC.text);
  const lines = SC.text.split('\n'), types = ED.types();
  let n = 0, drag = null;
  const commit = list => { const t = F.joinBlocks(head, list); ED.replaceAll(t); };
  fill(box, 
    h('div', { class: 'bs-cards__head' }, h('p', { class: 'bs-hint' }, 'Dragðu spjöld til að raða atriðunum upp á nýtt; handritið fylgir. Smelltu á heitið til að fara í atriðið.'),
      h('button', { class: 'bs-btn', type: 'button', onclick: () => { ED.replaceAll(SC.text.replace(/\s*$/, '') + '\n\n.NÝTT ATRIÐI\n= \n'); renderCards(); } }, '+ Nýtt atriði')),
    items.length ? null : h('p', { class: 'bs-empty' }, 'Engin atriði enn. Skrifaðu línu sem byrjar á punkti (.ELDHÚSIÐ) eða ýttu á Tab þar til línan verður „Atriði“.'),
    h('div', { class: 'bs-cards__grid' }, ...items.map((it, i) => {
      const isAct = it.type === 'act';
      const card = h('article', { class: 'bs-card' + (isAct ? ' bs-card--act' : ''), draggable: 'true' },
        h('header', {}, isAct ? null : h('span', { class: 'mono bs-card__n' }, String(++n)),
          h('button', { class: 'bs-card__t', type: 'button', onclick: () => { show('script'); ED.goto(it.line + 1); } }, it.title || (isAct ? 'Þáttur' : 'Atriði')),
          h('span', { class: 'mono bs-card__p' }, 'bls ' + F.pageAt(lines, it.line, types))),
        isAct ? null : h('textarea', {
          class: 'bs-card__syn', rows: 3, placeholder: 'Hvað gerist? Hvað breytist?', spellcheck: 'true', lang: 'is',
          onchange: e => {
            const v = e.target.value.replace(/\s*\n\s*/g, ' ').trim();
            const L = it.text.split('\n'), at = L.findIndex(l => /^\s*=/.test(l) && !/^={3,}/.test(l.trim()));
            if (at >= 0) { if (v) L[at] = '= ' + v; else L.splice(at, 1); } else if (v) L.splice(1, 0, '= ' + v);
            items[i] = { ...it, text: L.join('\n') }; commit(items);
          },
        }, it.synopsis),
        isAct ? null : h('footer', { class: 'mono' }, it.speakers.length ? it.speakers.join(' · ') : 'enginn talar', ` · ${it.words} orð`));
      card.addEventListener('dragstart', e => { drag = i; card.classList.add('is-drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); });
      card.addEventListener('dragend', () => card.classList.remove('is-drag'));
      card.addEventListener('dragover', e => { e.preventDefault(); card.classList.add('is-over'); });
      card.addEventListener('dragleave', () => card.classList.remove('is-over'));
      card.addEventListener('drop', e => {
        e.preventDefault(); card.classList.remove('is-over');
        if (drag == null || drag === i) return;
        const list = items.slice(); const [x] = list.splice(drag, 1); list.splice(i, 0, x);
        commit(list); renderCards();
      });
      return card;
    })));
}

/* ── Persónur: the cast ── */
function renderCast() {
  const box = $('#bsCast');
  const lines = SC.text.split('\n'), c = F.cast(lines, ED.types());
  SC.chars = SC.chars || {};
  const names = [...new Set([...c.map(x => x.name), ...Object.keys(SC.chars)])];
  const total = c.reduce((a, x) => a + x.words, 0) || 1;
  const by = Object.fromEntries(c.map(x => [x.name, x]));
  fill(box, 
    h('div', { class: 'bs-cards__head' },
      h('p', { class: 'bs-hint' }, 'Allir sem tala í handritinu, sá sem talar mest efst. Lýsingin fer á persónulistann fremst í prentuðu handriti.'),
      h('label', { class: 'bs-check' }, h('input', { type: 'checkbox', checked: SC.printCast !== false, onchange: e => { SC.printCast = e.target.checked; touch(); } }), 'Persónulisti í prentun'),
      h('button', { class: 'bs-btn', type: 'button', onclick: () => { const n = (prompt('Nafn persónunnar:') || '').trim().toLocaleUpperCase('is'); if (n) { SC.chars[n] = SC.chars[n] || { desc: '' }; touch(); renderCast(); } } }, '+ Persóna')),
    names.length ? null : h('p', { class: 'bs-empty' }, 'Engar persónur enn. Þær birtast hér um leið og einhver fær línu.'),
    h('div', { class: 'bs-cast' }, ...names.map(nm => {
      const x = by[nm] || { speeches: 0, words: 0, scenes: 0 }, d = SC.chars[nm] || {};
      return h('article', { class: 'bs-person' },
        h('header', {}, h('b', {}, nm), h('span', { class: 'mono' }, x.speeches ? `${x.speeches} replikur · ${x.words} orð · ${x.scenes} atriði` : 'segir ekkert enn')),
        h('div', { class: 'bs-person__bar' }, h('i', { style: `width:${Math.round(x.words / total * 100)}%` })),
        h('textarea', { rows: 2, placeholder: 'Hver er hún/hann? (fer á persónulistann)', spellcheck: 'true', lang: 'is', oninput: e => { SC.chars[nm] = { ...d, desc: e.target.value }; touch(); } }, d.desc || ''),
        x.speeches ? h('button', { class: 'bs-link', type: 'button', onclick: () => { show('script'); ED.goto(x.first + 1); } }, 'Fyrsta lína →') : null,
        !x.speeches ? h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => { delete SC.chars[nm]; touch(); renderCast(); } }, 'Fjarlægja') : null);
    })));
}

/* ── Búningar: the costume plot ── */
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function renderPlot() {
  const box = $('#bsPlot');
  const lines = SC.text.split('\n'), types = ED.types();
  const scenes = F.outline(lines, types).filter(p => p.type === 'scene');
  const c = F.cast(lines, types);
  const names = [...new Set([...c.map(x => x.name), ...Object.keys(SC.chars || {})])];
  SC.plot = SC.plot || {};
  // each scene keeps its costumes under its heading (and which time that heading comes, if it repeats)
  const seen = {}; const keyOf = p => { const t = (p.title || 'atriði').toLocaleLowerCase('is'); seen[t] = (seen[t] || 0) + 1; return t + '#' + seen[t]; };
  const keys = scenes.map(keyOf);
  // on stage: speaks in the scene, or is named in its stage directions
  const on = names.map(nm => {
    const re = new RegExp('(^|[^\\p{L}])' + reEsc(nm) + '([^\\p{L}]|$)', 'iu');
    return scenes.map(p => p.speakers.includes(nm) || lines.slice(p.line, p.end).some((l, k) => types[p.line + k] === 'direction' && re.test(l)));
  });
  if (!scenes.length || !names.length) return fill(box, h('p', { class: 'bs-empty' }, 'Búningaplanið verður til úr handritinu: atriðin eru dálkarnir, persónurnar línurnar. Það þarf að minnsta kosti eitt atriði og eina persónu.'));
  const quick = (ni, si) => {
    // a change straight from the scene before: no scene off in between to change in
    if (si === 0 || !on[ni][si] || !on[ni][si - 1]) return false;
    const a = ((SC.plot[names[ni]] || {})[keys[si]] || '').trim(), b = ((SC.plot[names[ni]] || {})[keys[si - 1]] || '').trim();
    return a && b && a !== b;
  };
  const cell = (nm, ni, si) => {
    const v = (SC.plot[nm] || {})[keys[si]] || '';
    const ta = h('textarea', { rows: 2, spellcheck: 'true', lang: 'is', placeholder: on[ni][si] ? '…' : '', 'aria-label': nm + ', atriði ' + (si + 1),
      oninput: e => { SC.plot[nm] = { ...(SC.plot[nm] || {}), [keys[si]]: e.target.value }; if (!e.target.value) delete SC.plot[nm][keys[si]]; touch(); },
      onchange: mark }, v);
    return (tds[ni] = tds[ni] || [])[si] = h('td', { class: on[ni][si] ? 'is-on' : 'is-off' }, ta);
  };
  const tds = [];
  // the quick-change marks, redrawn in place (so Tab from cell to cell keeps going)
  function mark() { tds.forEach((row, ni) => row.forEach((td, si) => { const q = quick(ni, si); td.classList.toggle('is-quick', !!q); td.title = q ? 'Hröð skipting: í atriðinu á undan, í öðru' : ''; })); }
  fill(box,
    h('div', { class: 'bs-cards__head' },
      h('p', { class: 'bs-hint' }, 'Hver er á sviðinu í hvaða atriði (litaðir reitir: talar, eða er nefnd í sviðslýsingu) og í hverju. ', h('span', { class: 'bs-plot__key' }, '↻'), ' merkir hraða skiptingu: annar búningur beint úr atriðinu á undan.')),
    h('div', { class: 'bs-plot' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', { class: 'bs-plot__corner mono' }, 'Persóna / atriði'),
        ...scenes.map((p, i) => h('th', {}, h('button', { type: 'button', onclick: () => { show('script'); ED.goto(p.line + 1); }, title: p.title }, h('span', { class: 'mono' }, String(i + 1)), h('small', {}, p.title || 'Atriði')))))),
      h('tbody', {}, ...names.map((nm, ni) => h('tr', {}, h('th', {}, nm, h('small', { class: 'mono' }, on[ni].filter(Boolean).length + ' atr.')), ...scenes.map((p, si) => cell(nm, ni, si))))))));
  mark();
}

/* ── views ── */
function show(v) {
  prefs.view = v; savePrefs();
  $$('.bs-views [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  $('#bsPaper').hidden = v !== 'script';
  $('#bsCards').hidden = v !== 'cards';
  $('#bsCast').hidden = v !== 'cast';
  $('#bsPlot').hidden = v !== 'plot';
  document.body.dataset.view = v;
  if (v === 'cards') renderCards();
  if (v === 'cast') renderCast();
  if (v === 'plot') renderPlot();
  if (v === 'script') requestAnimationFrame(() => ED.view.focus());
}

/* ── dialogs ── */
async function versionsDlg() {
  await save();
  const list = await versions.of(SC.id);
  const name = h('input', { type: 'text', placeholder: 't.d. „Uppkast 2, eftir leiklestur“', spellcheck: 'true', lang: 'is' });
  const d = dialog('Útgáfur', [
    h('div', { class: 'bs-row' }, name, h('button', { class: 'bs-btn is-main', type: 'button', onclick: async () => {
      await versions.add({ script: SC.id, name: name.value.trim() || 'Útgáfa ' + when(Date.now()), text: SC.text });
      d.close(); versionsDlg();
    } }, 'Vista útgáfu')),
    h('p', { class: 'bs-hint' }, 'Útgáfa geymir handritið eins og það er núna. Þú getur alltaf skoðað hana, borið saman eða sótt hana aftur. Fyrsta breyting hvers dags geymir líka sjálfvirkt afrit.'),
    list.length ? h('ol', { class: 'bs-versions' }, ...list.map(v => h('li', { class: v.auto ? 'is-auto' : '' },
      h('div', {}, h('b', {}, v.name), h('small', { class: 'mono' }, when(v.at) + ' · ' + F.measure(v.text.split('\n')).words + ' orð')),
      h('button', { class: 'bs-link', type: 'button', onclick: () => compareDlg(v) }, 'Bera saman'),
      h('button', { class: 'bs-link', type: 'button', onclick: async () => {
        if (!confirm(`Sækja „${v.name}“? Handritið eins og það er núna verður geymt sem útgáfa fyrst, svo ekkert tapast.`)) return;
        await versions.add({ script: SC.id, name: 'Áður en „' + v.name + '“ var sótt', text: SC.text });
        ED.replaceAll(v.text); d.close();
      } }, 'Sækja')))) : h('p', { class: 'bs-empty' }, 'Engar útgáfur enn.'),
  ]);
  name.focus();
}

/* line by line: what is new since then, and what is gone */
function diff(a, b) {
  const A = a.split('\n'), B = b.split('\n');
  let s = 0; while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let e = 0; while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
  const a2 = A.slice(s, A.length - e), b2 = B.slice(s, B.length - e);
  const out = A.slice(0, s).map(l => [' ', l]);
  if (a2.length * b2.length > 4e6) { a2.forEach(l => out.push(['-', l])); b2.forEach(l => out.push(['+', l])); }
  else {
    const n = a2.length, m = b2.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a2[i] === b2[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) { if (a2[i] === b2[j]) { out.push([' ', a2[i]]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push(['-', a2[i++]]); else out.push(['+', b2[j++]]); }
    while (i < n) out.push(['-', a2[i++]]); while (j < m) out.push(['+', b2[j++]]);
  }
  A.slice(A.length - e).forEach(l => out.push([' ', l]));
  return out;
}
function compareDlg(v) {
  const rows = diff(v.text, SC.text);
  const changed = rows.filter(r => r[0] !== ' ').length;
  // only the changes, with three lines around each
  const keep = new Set(); rows.forEach((r, i) => { if (r[0] !== ' ') for (let k = i - 3; k <= i + 3; k++) keep.add(k); });
  const out = []; let gap = false;
  rows.forEach((r, i) => { if (keep.has(i)) { out.push(h('div', { class: 'bs-diff__' + (r[0] === '+' ? 'add' : r[0] === '-' ? 'del' : 'same') }, r[1] || ' ')); gap = false; } else if (!gap) { out.push(h('div', { class: 'bs-diff__gap mono' }, '⋯')); gap = true; } });
  dialog(`„${v.name}“ og núna`, [
    h('p', { class: 'bs-hint' }, changed ? 'Grænt er nýtt síðan þá, rautt er farið.' : 'Engin breyting.'),
    h('div', { class: 'bs-diff' }, ...out),
  ]);
}

function titleDlg() {
  const m = SC.meta = SC.meta || {};
  const f = (k, label, o = {}) => h('label', { class: 'bs-f' }, h('span', {}, label), o.area
    ? h('textarea', { rows: 3, oninput: e => { m[k] = e.target.value; if (k === 'title') { SC.title = e.target.value; $('#bsTitle').value = SC.title; } touch(); } }, m[k] || '')
    : h('input', { type: 'text', value: m[k] || '', placeholder: o.ph || '', oninput: e => { m[k] = e.target.value; if (k === 'title') { SC.title = e.target.value; $('#bsTitle').value = SC.title; } touch(); } }));
  if (!m.title) m.title = SC.title;
  dialog('Titilsíða', [
    h('p', { class: 'bs-hint' }, 'Fremsta síðan í prentuðu handriti og í .fountain-skránni.'),
    f('title', 'Titill'), f('credit', 'Undir titli', { ph: 'eftir' }), f('author', 'Höfundur'), f('source', 'Byggt á (valfrjálst)'),
    f('draft', 'Útgáfa / dagsetning', { ph: 'Uppkast 1 — desember 2026' }), f('contact', 'Samband', { area: true }),
  ]);
}

function helpDlg() {
  const k = (keys, what) => h('div', { class: 'bs-key' }, h('span', { class: 'mono' }, keys), h('span', {}, what));
  dialog('Svona virkar þetta', [
    h('div', { class: 'bs-keys' },
      k('Enter', 'næsta lína: eftir nafn kemur replika, eftir repliku kemur næsta nafn'),
      k('Enter á tómu nafni', 'verður sviðslýsing'),
      k('⇧ Enter', 'ný lína innan sömu gerðar'),
      k('Tab', 'skiptir um gerð: persóna → sviðslýsing → atriði → þáttur → skipting'),
      k('Tab í repliku', '(innskot) og til baka'),
      k('⌘⌥ 1–8', 'atriði · sviðslýsing · persóna · replika · innskot · skipting · þáttur · lýsing'),
      k('⌘I  ⌘B  ⌘U', 'skáletur · feitletur · undirstrikun'),
      k("⌘'", '[[athugasemd]] sem prentast aldrei'),
      k('⌘F', 'leita og skipta út'),
      k('⌘Z  ⇧⌘Z', 'afturkalla · endurgera')),
    h('p', { class: 'bs-hint' }, 'Handritið er geymt sem Fountain, sama snið og Highland, Final Draft og fleiri forrit opna. Línur sem byrja á „/*“ og enda á „*/“ eru geymdar en prentast ekki — góður staður fyrir það sem þú tímir ekki að henda.'),
  ]);
}

/* ── out and in ── */
const fileName = ext => (SC.title || 'handrit').replace(/[\\/:*?"<>|]+/g, '').trim() + ext;
function download(name, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function printScript() {
  save();
  const castList = SC.printCast === false ? [] : (() => {
    const c = F.cast(SC.text.split('\n'));
    const names = [...new Set([...c.map(x => x.name), ...Object.keys(SC.chars || {})])];
    return names.map(n => ({ name: n, desc: (SC.chars?.[n] || {}).desc || '' }));
  })();
  $('#bsPrint').innerHTML = F.toHTML(SC.text, { ...(SC.meta || {}), title: SC.meta?.title || SC.title }, { castList });
  $('#bsPrint').dataset.font = prefs.font;
  document.title = SC.title || 'Handrit';
  print();
  document.title = 'Baksviðs';
}
function moreMenu(btn) {
  const close = () => { m.remove(); removeEventListener('pointerdown', out, true); };
  const out = e => { if (!m.contains(e.target) && e.target !== btn) close(); };
  const item = (label, fn, sub) => h('button', { type: 'button', role: 'menuitem', onclick: () => { close(); fn(); } }, h('span', {}, label), sub ? h('small', {}, sub) : null);
  const m = h('div', { class: 'bs-menu', role: 'menu' },
    item('Titilsíða…', titleDlg),
    item('Prenta / vista sem PDF', printScript, '⌘P'),
    h('hr'),
    item('Sækja sem .fountain', () => download(fileName('.fountain'), F.toFountain(SC.text, { ...(SC.meta || {}), title: SC.meta?.title || SC.title })), 'opnast í Highland, Final Draft …'),
    item('Opna .fountain-skrá…', () => $('#bsFile').click(), 'verður nýtt verk'),
    h('hr'),
    ...(SYNC ? [
      drive.signedIn() || localStorage.getItem('bs.driveOn')
        ? item('Opna möppuna í Google Drive', () => { const r = SYNC.book().root; r ? window.open(drive.folderUrl(r), '_blank', 'noopener') : connect(); }, 'Baksviðs-mappan þín')
        : item('Tengja Google Drive', connect, 'allt geymt líka í Drive-inu þínu'),
      localStorage.getItem('bs.driveOn') ? item('Aftengja Google Drive', () => {
        if (!confirm('Aftengja Drive á þessari tölvu? Ekkert er tekið úr Drive og ekkert af þessari tölvu; það hættir bara að samstilla hér þar til þú tengir aftur.')) return;
        drive.signOut(); localStorage.removeItem('bs.driveOn'); driveState('off');
      }) : null,
      h('hr')] : []),
    item('Taka afrit af öllu', async () => download('baksvid-afrit-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(await dump()), 'application/json'), 'ein skrá með öllum verkum og útgáfum'),
    item('Setja inn afrit…', () => $('#bsBackup').click()),
    h('hr'),
    item('Letur: ' + { ritvel: 'Ritvél', bok: 'Bók', hreint: 'Hreint' }[prefs.font], () => { prefs.font = { ritvel: 'bok', bok: 'hreint', hreint: 'ritvel' }[prefs.font]; savePrefs(); applyPrefs(); }),
    item((prefs.typewriter ? '✓ ' : '') + 'Ritvélarskrun', () => { prefs.typewriter = !prefs.typewriter; savePrefs(); ED.typewriter(prefs.typewriter); }, 'línan sem þú skrifar er alltaf í miðjunni'),
    item((prefs.dark ? '✓ ' : '') + 'Dökk síða', () => { prefs.dark = !prefs.dark; savePrefs(); applyPrefs(); }),
    h('hr'),
    item('Henda þessu verki', async () => {
      if (!confirm(`Setja „${SC.title}“ í ruslafötuna? Þú getur sótt það þangað aftur.`)) return;
      await save(); const s = await scripts.get(SC.id); s.trashed = true; await scripts.put(s);
      ALL = await scripts.all(); const next = ALL.find(x => !x.trashed);
      next ? open(next.id) : newScript();
    }),
    item('Flýtilyklar og hjálp', helpDlg, '?'));
  const r = btn.getBoundingClientRect();
  m.style.top = r.bottom + 6 + 'px'; m.style.right = Math.max(8, innerWidth - r.right) + 'px';
  document.body.append(m);
  addEventListener('pointerdown', out, true);
}
/* ── Google Drive: this computer writes, Drive keeps (drive.js, sync.js) ── */
let SYNC = null, DSTATE = 'off';
function driveState(st, err) {
  DSTATE = st;
  const b = $('#bsDrive'); if (!b) return;
  const was = !!localStorage.getItem('bs.driveOn');
  const last = SYNC && SYNC.book().last;
  const T = {
    off: ['Drive', 'Tengja Google Drive: allt geymt líka í Drive-inu þínu'],
    auth: ['Drive · tengja', 'Tengingin rennur út eftir klukkutíma. Smelltu til að tengja aftur; á meðan er allt vistað hér.'],
    busy: ['Drive …', 'Samstilli við Google Drive'],
    ok: ['Í Drive', 'Allt komið í Drive' + (last ? ' — síðast kl. ' + new Date(last).toLocaleTimeString('is-IS', { hour: '2-digit', minute: '2-digit', hour12: false }) : '')],
    error: ['Drive · villa', 'Tókst ekki að samstilla: ' + ((err && err.message) || 'óþekkt villa') + '. Allt er samt vistað á þessari tölvu.'],
  }[st === 'off' && was ? 'auth' : st];
  b.querySelector('.bs-drive__t').textContent = T[0]; b.title = T[1]; b.dataset.state = st === 'off' && was ? 'auth' : st;
}
async function connect() {
  try {
    await drive.signIn({ again: !!localStorage.getItem('bs.driveOn') });
    localStorage.setItem('bs.driveOn', '1');
    await SYNC.now();
  } catch (e) { if (e && e.name !== 'AuthError') { driveState(drive.signedIn() ? 'error' : 'off', e); console.warn(e); } }
}
async function fromDrive(ids) {
  ALL = await scripts.all(); renderList();
  if (ROOMSX && ids.some(id => !ALL.find(s => s.id === id))) ROOMSX.reload();
  if (!SC || !ids.includes(SC.id)) return;
  const fresh = await scripts.get(SC.id);
  if (!fresh) return;
  if (fresh.trashed) { const next = ALL.find(x => !x.trashed); return next ? open(next.id) : newScript(); }
  if (dirty) return;   // her own typing is newer: it goes out on the next round
  SC = { ...fresh, _before: SC._before, _dayCopy: SC._dayCopy };
  ED.setQuietly(SC.text || '');
  if ($('#bsTitle') !== document.activeElement) $('#bsTitle').value = SC.title || '';
  refresh();
}
function setupDrive() {
  if (!drive.configured()) return;
  SYNC = createSync({
    api: drive, store: { scripts, versions, items, media },
    book: { get: () => { try { return JSON.parse(localStorage.getItem('bs.sync') || 'null'); } catch { return null; } }, set: b => localStorage.setItem('bs.sync', JSON.stringify(b)) },
    onChange: ids => fromDrive(ids),
    onState: (st, e) => { driveState(st, e); if (st === 'error') console.warn('Drive', e); },
  });
  const b = h('button', { class: 'bs-drive mono', id: 'bsDrive', type: 'button', onclick: () => drive.signedIn() ? SYNC.now().catch(() => { }) : connect() },
    h('i', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.2 4.5 4.5 0 0 0 7 18z"/></svg>' }), h('span', { class: 'bs-drive__t' }, 'Drive'));
  $('#bsVersions').before(b);
  driveState('off');
  drive.prepare();
  // the rhythm: at the start, when she comes back to the window, and every minute while it is open
  const tick = () => { if (drive.signedIn() && !document.hidden) SYNC.now().catch(() => { }); else if (localStorage.getItem('bs.driveOn') && !drive.signedIn()) driveState('auth'); };
  if (drive.signedIn()) setTimeout(tick, 400);
  addEventListener('focus', tick);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  setInterval(tick, 60e3);
}

/* ── the rooms ── */
let ROOMSX = null, ASK = null;
function setRoom(r) {
  if (!ROOMS[r]) r = 'handrit';
  if (r !== 'handrit') save();
  prefs.room = r; savePrefs();
  document.body.dataset.room = r;
  $$('.bs-rooms [data-room]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.room === r)));
  $$('.bs-side [data-for="handrit"]').forEach(x => { x.hidden = r !== 'handrit'; });
  $('#bsRoomSide').hidden = r === 'handrit';
  $('#bsRoom').hidden = r === 'handrit';
  $('#bsRoomName').textContent = r === 'handrit' ? '' : ROOMS[r];
  if (r !== 'handrit') ['#bsPaper', '#bsCards', '#bsCast', '#bsPlot'].forEach(x => { $(x).hidden = true; });
  if (ASK) ASK.toggle(false);
  if (r === 'handrit') show(prefs.view || 'script');
  ROOMSX.show(r);
  $('.bs-desk').scrollTop = 0;
}

const NARROW = matchMedia('(max-width: 820px)');
function applyPrefs() {
  document.body.dataset.font = prefs.font;
  document.body.classList.toggle('is-darkpaper', !!prefs.dark);
  document.body.classList.toggle('is-noside', !prefs.side && !NARROW.matches);
}
// on a phone the side is a drawer: it opens on the button and closes when she picks something
const drawer = open => document.body.classList.toggle('is-sideopen', open);

/* ── start ── */
async function boot() {
  applyPrefs();
  $('#bsBoot').remove();
  ED = createEditor({
    parent: $('#bsEditor'),
    names: () => [...F.cast(SC ? SC.text.split('\n') : []).map(c => c.name), ...Object.keys(SC?.chars || {})],
    onChange: text => { if (!SC) return; SC.text = text; touch(); refresh(); },
    onMove: (t, line) => { typeNow = t; lineNow = line; renderType(); clearTimeout(outlineTimer); outlineTimer = setTimeout(renderOutline, 200); },
  });
  ED.typewriter(prefs.typewriter);

  $('#bsTitle').addEventListener('input', e => { if (!SC) return; SC.title = e.target.value; SC.meta = { ...(SC.meta || {}), title: e.target.value }; touch(); });
  $('#bsNew').addEventListener('click', () => newScript());
  $('#bsMore').addEventListener('click', e => moreMenu(e.currentTarget));
  $('#bsVersions').addEventListener('click', versionsDlg);
  $('#bsSide').addEventListener('click', () => { if (NARROW.matches) return drawer(!document.body.classList.contains('is-sideopen')); prefs.side = !prefs.side; savePrefs(); applyPrefs(); });
  $('.bs-side').addEventListener('click', e => { if (NARROW.matches && e.target.closest('.bs-work, .bs-ol, #bsNew, .bs-filter, .bs-tag')) drawer(false); });
  $('.bs-desk').addEventListener('pointerdown', () => drawer(false));
  NARROW.addEventListener('change', applyPrefs);
  $('#bsFocus').addEventListener('click', () => { document.body.classList.toggle('is-focus'); if (document.body.classList.contains('is-focus')) ED.view.focus(); });
  $$('.bs-views [data-v]').forEach(b => b.addEventListener('click', () => show(b.dataset.v)));
  $$('.bs-el [data-t]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); ED.setType(b.dataset.t); }));
  $('#bsType').addEventListener('click', () => $('.bs-el').classList.toggle('is-open'));
  $('#bsFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const { text, meta } = F.fromFountain(await f.text());
    newScript(text, { ...meta, title: meta.title || f.name.replace(/\.(fountain|txt|spmd)$/i, '') });
  });
  $('#bsBackup').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const n = await restore(JSON.parse(await f.text())); ALL = await scripts.all(); renderList(); alert(n ? `${n} verk sett inn.` : 'Ekkert nýtt í afritinu: allt var þegar hér, jafn nýtt eða nýrra.'); }
    catch { alert('Þetta er ekki afrit úr Baksviðs.'); }
  });
  addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); }
    if ((e.metaKey || e.ctrlKey) && e.key === 'p') { e.preventDefault(); printScript(); }
    if (e.key === 'Escape' && document.body.classList.contains('is-asking') && !document.querySelector('dialog[open]')) ASK.toggle(false);
    if (e.key === 'Escape' && document.body.classList.contains('is-focus') && !document.querySelector('dialog[open]')) document.body.classList.remove('is-focus');
    if (e.key === '?' && !e.target.closest('input, textarea, .cm-content, dialog')) helpDlg();
  });

  ROOMSX = createRooms({
    works: () => ALL.filter(s => !s.trashed).map(s => ({ id: s.id, title: s.id === SC?.id ? SC.title : s.title })),
    current: () => SC && SC.id,
    changed: () => { if (SYNC && drive.signedIn()) SYNC.soon(); },
    forget: (id, gone) => { if (SYNC) { SYNC.forgetItem(id, gone); if (drive.signedIn()) SYNC.soon(500); } },
  });
  ASK = createAsk({
    play: () => SC.title || 'Án titils',
    text: () => SC.text,
    cast: () => [...new Set([...F.cast(SC.text.split('\n'), ED.types()).map(c => c.name), ...Object.keys(SC.chars || {})])],
    work: () => SC.id,
    keep: (t, w) => ROOMSX.keepIdea(t, w),
    scene: () => {
      const lines = SC.text.split('\n'), types = ED.types();
      const sc = F.outline(lines, types).filter(p => p.type === 'scene');
      const p = sc.filter(x => x.line < lineNow).pop() || sc[0];
      if (!p) return lines.length > 3 ? { title: 'Allt verkið', text: SC.text.slice(0, 20000) } : null;
      return { title: p.title, text: lines.slice(p.line, p.end).join('\n') };
    },
  });
  $('#bsAskBtn').addEventListener('click', () => ASK.toggle());
  $$('.bs-rooms [data-room]').forEach(b => b.addEventListener('click', () => { setRoom(b.dataset.room); if (NARROW.matches) drawer(false); }));
  setupDrive();
  ALL = await scripts.all();
  if (!ALL.length) await newScript(DEMO, { title: 'Prufa — svona virkar þetta' });
  else await open((ALL.find(s => s.id === prefs.last && !s.trashed) || ALL.find(s => !s.trashed) || ALL[0]).id);
  show(prefs.view || 'script');
  setRoom(prefs.room || 'handrit');
  persist();
  // the site's keeper of copies, so this room opens and works without a connection too
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js').catch(() => { });
  if (!prefs.toldStore) {
    prefs.toldStore = true; savePrefs();
    dialog('Velkomin baksviðs', [
      h('p', {}, 'Þetta herbergi er bara fyrir þig. Það er hvergi tengt af vefnum og ekkert sem þú skrifar hér fer á netið.'),
      h('p', {}, 'Til vinstri eru herbergin: Handrit, Hugmyndir (líka úr símanum: texti, myndir, rödd), Útlit (borð fyrir leikmynd, búninga og ljós) og Dagbók. „Spyrja“ efst er dramatúrginn: hann spyr spurninga og skrifar aldrei neitt fyrir þig.'),
      h('p', {}, 'Allt er geymt í þessum vafra. Smelltu á „Drive“ efst og þá er allt líka geymt í Google Drive-inu þínu, og bíður þín á hinum tölvunum og í símanum.'),
      h('p', { class: 'bs-hint' }, 'Ýttu á ? hvenær sem er til að sjá flýtilyklana.'),
    ], [h('button', { class: 'bs-btn is-main', type: 'button', onclick: e => e.target.closest('dialog').close() }, 'Byrjum')]);
  }
  document.body.classList.add('is-ready');
}
boot().catch(e => { console.error(e); ($('#bsBoot') || $('#bsEditor')).textContent = 'Tókst ekki að opna: ' + (e && e.message || e); });
