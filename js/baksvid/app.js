/* Baksviðs — Tinna's own room behind the site. Not linked, not indexed, nothing in it on the server:
   the work lives in this browser (store.js) until her Google Drive is connected.
   Three views of one script: Handrit (the page), Spjöld (scenes as index cards to move about),
   Persónur (who is in it, how much they say, a line on each for the cast list),
   Kort (the whole evening in one strip), Sviðið (costumes, props, cues, ground plans: production.js).
   Beside the script: the rooms (rooms.js) and the dramaturg who only asks (ask.js). */
import * as F from './fountain.js?v=20261224f';
import { scripts, versions, persist, dump, restore, uid } from './store.js?v=20261224f';
import { createEditor, LABEL } from './editor.js?v=20261224f';
import * as realDrive from './drive.js?v=20261224f';
// on this computer only (localhost?fakedrive): a pretend Drive for testing; never on the site
const drive = location.hostname === 'localhost' && new URLSearchParams(location.search).has('fakedrive') ? await import('./fakedrive.js') : realDrive;
import { createSync } from './sync.js?v=20261224f';
import { $, $$, h, fill, when, dialog, grow, L, EN, LANG, LOC, setLang, dateLong, help, num, sortable } from './ui.js?v=20261224f';
import { items, media } from './store.js?v=20261224f';
import { createRooms, ROOMS, icon } from './rooms.js?v=20261224f';
import { createAsk, dayQuestion, drawQuestion, hasKey } from './ask.js?v=20261224f';
import { renderTranslation } from './translation.js?v=20261224f';
import { openTableRead } from './tableread.js?v=20261224f';
import { gate, locked, lockAgain, codeForm, memoryKey, opens, theLock } from './gate.js?v=20261224f';
import { createMemory } from './memory.js?v=20261224f';
import { createSoundRoom, pickSound, bank } from './sounds.js?v=20261224f';
import { createBoard } from './board.js?v=20261224f';
import { programmeDlg, packageDlg } from './pages.js?v=20261224f';
import { runTour } from './tour.js?v=20261224f';
import * as LX from './layout.js?v=20261224f';
import { toFDX, fromFDX } from './fdx.js?v=20261224f';
import { createStage, renderMap, sidesHTML, sidesKeep, cueSheetHTML, propsHTML, plotHTML, scenesOf, changedLines, REV_COLOURS, presence, namesOf } from './production.js?v=20261224f';
import { openLearn } from './learn.js?v=20261224f';
import * as GC from './gcal.js?v=20261224f';
import { actorLink } from './linkshare.js?v=20261224f';
import { daySchedule } from './spaces.js?v=20261224f';
import { makeDemo, DEMO_V } from './demo.js?v=20261224f';
import * as GD from './gdoc.js?v=20261224f';

const mins = m => m < 1 ? L('< 1 mín', '< 1 min') : m < 60 ? Math.round(m) + L(' mín', ' min') : Math.floor(m / 60) + L(' klst ', ' h ') + Math.round(m % 60) + L(' mín', ' min');
const pages = p => p < 1 ? L('< 1 bls', '< 1 page') : num(Math.round(p * 10) / 10, p % 1 ? 1 : 0) + L(' bls', ' pp');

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


/* ── saving ── */
function status(t, cls) { const s = $('#bsSaved'); s.textContent = t; s.title = t; s.className = 'bs-saved ' + (cls || ''); }
function touch() {
  dirty = true; status(L('Vista…', 'Saving…'), 'is-busy');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 600);
}
async function save() {
  if (!SC || !dirty) return;
  dirty = false;
  SC.updated = Date.now();
  // once a day, the first change keeps a copy of what was there before
  if (SC._dayCopy !== new Date().toDateString() && SC._before != null && SC._before !== SC.text) {
    await versions.add({ script: SC.id, name: L('Sjálfvirkt afrit', 'Automatic copy'), auto: true, text: SC._before });
    SC._dayCopy = new Date().toDateString();
  }
  const { _before, ...keep } = SC;
  try { await scripts.put(keep); status(L('Vistað', 'Saved'), 'is-ok'); changed(); }
  catch (e) { status(L('Tókst ekki að vista!', 'Could not save!'), 'is-bad'); console.error(e); }
  renderList();
}
addEventListener('beforeunload', e => { if (dirty) { save(); e.preventDefault(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

/* ── scripts ── */
async function newScript(text = '', meta = {}) {
  const sc = { id: uid(), title: meta.title || L('Nýtt verk', 'New work'), text, meta: { credit: L('Höfundur', 'by'), author: 'Tinna Tynes', ...meta }, chars: {}, created: Date.now(), updated: Date.now() };
  await scripts.put(sc);
  ALL = await scripts.all();
  return open(sc.id);
}
async function open(id) {
  await save();
  const sc = await scripts.get(id);
  if (!sc) return;
  SC = { ...sc, _before: sc.text, _dayCopy: sc._dayCopy };
  // the line under the title used to say "eftir"; it says "Höfundur" now
  if (SC.meta && /^eftir$/i.test(String(SC.meta.credit || '').trim())) SC.meta.credit = 'Höfundur';
  prefs.last = id; savePrefs();
  ED.load(SC.text);
  $('#bsTitle').value = SC.title || '';
  status(L('Vistað', 'Saved'), 'is-ok');
  REVBASE = null; applyRev(true);
  if (BOARD) BOARD.switched();
  cueLabels();
  refresh();
  renderList();
  // not on a phone: the keyboard would count as open and hide the buttons at the bottom
  if (prefs.view === 'script' && !PHONE()) ED.view.focus();
}

/* ── the left side: her works, and the shape of the open one ── */
function renderList() {
  const box = $('#bsWorks'); if (!box) return;
  const live = ALL.filter(s => !s.trashed), bin = ALL.filter(s => s.trashed);
  fill(box, ...[
    ...live.map(s => { const on = SC && s.id === SC.id, title = (on ? SC.title : s.title) || L('Án titils', 'Untitled');
      return h('div', { class: 'bs-workrow' + (on ? ' is-on' : '') },
        h('button', { class: 'bs-work' + (on ? ' is-on' : ''), type: 'button', onclick: () => open(s.id) },
          h('span', {}, title), h('small', { class: 'mono' }, when(on ? SC.updated : s.updated))),
        h('button', { class: 'bs-work__bin', type: 'button', title: L(`Henda „${title}“ (í ruslafötuna)`, `Throw “${title}” away (into the bin)`), 'aria-label': L(`Henda „${title}“`, `Throw “${title}” away`), onclick: () => trashWork(s.id) },
          h('span', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>' }))); }),
    bin.length ? h('details', { class: 'bs-bin' }, h('summary', { class: 'mono' }, L(`Ruslafata (${bin.length})`, `Bin (${bin.length})`)),
      ...bin.map(s => h('div', { class: 'bs-bin__row' }, h('span', {}, s.title || L('Án titils', 'Untitled')),
        h('button', { class: 'bs-link', type: 'button', onclick: async () => { s.trashed = false; await scripts.put(s); ALL = await scripts.all(); renderList(); } }, L('Sækja', 'Restore')),
        h('button', { class: 'bs-link is-bad', type: 'button', onclick: async () => {
          if (!confirm(L(`Eyða „${s.title}“ fyrir fullt og allt, með öllum vistuðum útgáfum? Það er ekki hægt að afturkalla.`, `Delete “${s.title}” for good, with all its saved versions? This cannot be undone.`))) return;
          await scripts.destroy(s.id); if (SYNC) { SYNC.forget(s.id); changed(500); } ALL = await scripts.all(); renderList();
        } }, L('Eyða alveg', 'Delete forever'))))) : null].filter(Boolean));
}
/** the demo's ideas, boards, diary days, submissions, drafts and sounds (they never left this computer) */
async function clearDemoItems() {
  for (const it of (await items.all()).filter(x => x.demo)) { for (const m of it.media || []) await media.destroy(m).catch(() => { }); await items.destroy(it.id); }
}
/** a demo play from before the latest one gives its place to the new one. The old one goes to the bin, not away, and so does
    any of its examples she has changed; the rest are made again. Nothing happens if she has put the demo in the bin herself. */
async function freshDemo() {
  const old = ALL.filter(s => s.demo && !s.trashed && s.demoV !== DEMO_V);
  if (!old.length) return false;
  const made = Math.max(...old.map(s => s.created || 0)) + 60e3;
  const examples = (await items.all()).filter(x => x.demo);
  const id = await makeDemo();
  for (const s of old) await scripts.put({ ...s, trashed: true });
  for (const it of examples) {
    if ((it.updated || 0) > made) { if (!it.trashed) await items.put({ ...it, trashed: true }); continue; }
    await items.destroy(it.id);
  }
  ALL = await scripts.all();
  if (old.some(s => s.id === prefs.last)) { prefs.last = id; savePrefs(); }
  return true;
}
/** a work into the bin (never deleted here: the bin, under the list, brings it back or deletes it for good) */
async function trashWork(id) {
  const title = (id === SC?.id ? SC.title : ALL.find(x => x.id === id)?.title) || L('Án titils', 'Untitled');
  const isDemo = (id === SC?.id ? SC : ALL.find(x => x.id === id))?.demo;
  if (!confirm(isDemo ? L(`Setja sýnisverkið í ruslafötuna? Dæmin sem fylgja því í Hugmyndum, Útliti, Hljóðum, Dagbók og Umsóknum hverfa líka.`, `Put the demo play in the bin? The examples that came with it in Ideas, Looks, Sounds, Diary and Submissions go too.`)
    : L(`Setja „${title}“ í ruslafötuna? Þú getur sótt það þangað aftur.`, `Put “${title}” in the bin? You can bring it back from there.`))) return;
  if (id === SC?.id) await save();
  const s = await scripts.get(id); s.trashed = true; s.updated = Date.now(); await scripts.put(s);
  if (s.demo) { await clearDemoItems(); if (ROOMSX && ROOMSX.reload) ROOMSX.reload(); }
  ALL = await scripts.all();
  if (id === SC?.id) { const next = ALL.find(x => !x.trashed); next ? await open(next.id) : await newScript(); }
  renderList(); changed(500);
  status(L(`„${title}“ er í ruslafötunni neðst í listanum`, `“${title}” is in the bin at the bottom of the list`));
}
function renderOutline() {
  const box = $('#bsOutline'); if (!box || !SC) return;
  const lines = SC.text.split('\n'), types = ED.types(), parts = F.outline(lines, types);
  if (!parts.length) { fill(box, h('p', { class: 'bs-hint' }, L('Atriðin birtast hér um leið og þú skrifar þau (Tab → Atriði).', 'Scenes appear here as soon as you write them (Tab → Scene).'))); return; }
  const nums = F.sceneNumbers(lines, types), lay = LAY();
  const here = parts.filter(p => p.line < lineNow).pop();
  fill(box, ...parts.map(p => h('button', {
    class: 'bs-ol bs-ol--' + p.type + (p === here ? ' is-on' : ''), type: 'button', onclick: () => { show('script'); ED.goto(p.line + 1); },
  }, p.type === 'scene' ? h('span', { class: 'mono bs-ol__n' }, nums.get(p.line) || '') : null, h('span', { class: 'bs-ol__t' }, p.title || (p.type === 'act' ? L('Þáttur', 'Act') : L('Atriði', 'Scene'))), h('span', { class: 'mono bs-ol__p' }, lay.labelAt(p.line)))));
}
function renderStats() {
  if (!SC) return;
  const m = F.measure(SC.text.split('\n'), ED.types()), n = LAY().pages.length; m.pages = n;
  $('#bsStats').textContent = `${num(m.words)} ${L('orð', 'words')} · ${n} ${L('bls', n === 1 ? 'page' : 'pp')} · ~${mins(m.minutes)}`;
  $('#bsStats').title = L(`${n} ${n % 10 === 1 && n % 100 !== 11 ? 'síða' : 'síður'} eins og handritið prentast (${PR().paper === 'letter' ? 'US Letter' : 'A4'}): smelltu til að skoða þær. Um ${mins(m.minutes)} á sviði (talað orð ~130 á mínútu, sviðslýsingar hægar).`, `${n} ${n === 1 ? 'page' : 'pages'} as the script prints (${PR().paper === 'letter' ? 'US Letter' : 'A4'}): click to see them. About ${mins(m.minutes)} on stage (speech ~130 words a minute, directions slower).`);
}
function renderType() {
  $('#bsType').textContent = LABEL[typeNow] || L('Sviðslýsing', 'Stage direction');
  $$('.bs-el [data-t]').forEach(b => b.classList.toggle('is-on', b.dataset.t === typeNow || (typeNow === 'blank' && b.dataset.t === 'direction')));
}
let outlineTimer = null;
function refresh() {
  renderType(); renderStats();
  clearTimeout(pageTimer); pageTimer = setTimeout(paging, 350);
  clearTimeout(outlineTimer); outlineTimer = setTimeout(renderOutline, 120);
  if (prefs.view === 'cards') renderCards();
  if (prefs.view === 'cast') renderCast();
  if (prefs.view === 'plot') renderPlot();
  if (prefs.view === 'map') renderMapView();
  if (prefs.view === 'tr') renderTr();
  if (prefs.view === 'board') renderSB();
  if (SC && SC.rev) applyRev();
  if (ASK) ASK.refresh();
}

/* ── Spjöld: scenes as cards ── */
function renderCards() {
  const box = $('#bsCards');
  const { head, items } = F.blocks(SC.text);
  const lines = SC.text.split('\n'), types = ED.types();
  let n = 0;
  const commit = list => { const t = F.joinBlocks(head, list); ED.replaceAll(t); };
  fill(box, 
    h('div', { class: 'bs-cards__head' }, help(L('Dragðu spjald á gripinu ⠿ til að raða atriðunum upp á nýtt (í síma: haltu fingri á spjaldinu augnablik); handritið fylgir. Smelltu á heitið til að fara í atriðið.', 'Drag the cards to reorder the scenes; the script follows. Click a heading to go to the scene.')),
      h('button', { class: 'bs-btn', type: 'button', onclick: () => { ED.replaceAll(SC.text.replace(/\s*$/, '') + L('\n\n.NÝTT ATRIÐI\n= \n', '\n\n.NEW SCENE\n= \n')); renderCards(); } }, L('+ Nýtt atriði', '+ New scene'))),
    items.length ? null : h('p', { class: 'bs-empty' }, L('Engin atriði enn. Skrifaðu línu sem byrjar á punkti (.ELDHÚSIÐ) eða ýttu á Tab þar til línan verður „Atriði“.', 'No scenes yet. Write a line starting with a full stop (.THE KITCHEN) or press Tab until the line becomes “Scene”.')),
    sortableGrid(h('div', { class: 'bs-cards__grid' }, ...items.map((it, i) => {
      const isAct = it.type === 'act';
      const card = h('article', { class: 'bs-card' + (isAct ? ' bs-card--act' : '') },
        h('header', {}, h('span', { class: 'bs-grip', 'aria-hidden': 'true', title: L('Dragðu til að færa', 'Drag to move') }, '⠿'), isAct ? null : h('span', { class: 'mono bs-card__n' }, String(++n)),
          h('button', { class: 'bs-card__t', type: 'button', onclick: () => { show('script'); ED.goto(it.line + 1); } }, it.title || (isAct ? L('Þáttur', 'Act') : L('Atriði', 'Scene'))),
          h('span', { class: 'mono bs-card__p' }, L('bls ', 'p. ') + LAY().labelAt(it.line))),
        isAct ? null : h('textarea', {
          class: 'bs-card__syn', rows: 3, placeholder: L('Hvað gerist? Hvað breytist?', 'What happens? What changes?'), spellcheck: 'true', lang: LANG,
          onchange: e => {
            const v = e.target.value.replace(/\s*\n\s*/g, ' ').trim();
            const L = it.text.split('\n'), at = L.findIndex(l => /^\s*=/.test(l) && !/^={3,}/.test(l.trim()));
            if (at >= 0) { if (v) L[at] = '= ' + v; else L.splice(at, 1); } else if (v) L.splice(1, 0, '= ' + v);
            items[i] = { ...it, text: L.join('\n') }; commit(items);
          },
        }, it.synopsis),
        isAct ? null : h('footer', { class: 'mono' }, it.speakers.length ? it.speakers.join(' · ') : L('enginn talar', 'nobody speaks'), ` · ${it.words} ${L('orð', 'words')}`));
      return card;
    }))));
  function sortableGrid(grid) {
    sortable(grid, { item: '.bs-card', handle: '.bs-grip', onMove: (from, to) => { const list = items.slice(); const [x] = list.splice(from, 1); list.splice(to, 0, x); commit(list); renderCards(); } });
    return grid;
  }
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
      help(L('Allir sem tala í handritinu, sá sem talar mest efst. Lýsingin fer á persónulistann fremst í prentuðu handriti.', 'Everyone who speaks in the script, the one who speaks most at the top. The description goes on the cast list at the front of the printed script.')),
      h('label', { class: 'bs-check' }, h('input', { type: 'checkbox', checked: SC.printCast !== false, onchange: e => { SC.printCast = e.target.checked; touch(); } }), L('Persónulisti í prentun', 'Cast list in print')),
      h('button', { class: 'bs-btn', type: 'button', onclick: () => { const n = (prompt(L('Nafn persónunnar:', 'Character’s name:')) || '').trim().toLocaleUpperCase(LOC); if (n) { SC.chars[n] = SC.chars[n] || { desc: '' }; touch(); renderCast(); } } }, L('+ Persóna', '+ Character'))),
    names.length ? null : h('p', { class: 'bs-empty' }, L('Engar persónur enn. Þær birtast hér um leið og einhver fær línu.', 'No characters yet. They appear here as soon as someone gets a line.')),
    h('div', { class: 'bs-cast' }, ...names.map(nm => {
      const x = by[nm] || { speeches: 0, words: 0, scenes: 0 }, d = SC.chars[nm] || {};
      return h('article', { class: 'bs-person' },
        h('header', {}, h('b', {}, nm), h('span', { class: 'mono' }, x.speeches ? L(`${x.speeches} replikur · ${x.words} orð · ${x.scenes} atriði`, `${x.speeches} ${x.speeches === 1 ? 'speech' : 'speeches'} · ${x.words} ${x.words === 1 ? 'word' : 'words'} · ${x.scenes} ${x.scenes === 1 ? 'scene' : 'scenes'}`) : L('segir ekkert enn', 'says nothing yet'))),
        h('div', { class: 'bs-person__bar' }, h('i', { style: `width:${Math.round(x.words / total * 100)}%` })),
        fitDesc(h('textarea', { rows: 2, placeholder: L('Hver eru þau? (fer á persónulistann)', 'Who are they? (goes on the cast list)'), spellcheck: 'true', lang: LANG, oninput: e => { SC.chars[nm] = { ...d, desc: e.target.value }; touch(); } }, d.desc || '')),
        x.speeches ? h('button', { class: 'bs-link', type: 'button', onclick: () => { show('script'); ED.goto(x.first + 1); } }, L('Fyrsta lína →', 'First line →')) : null,
        h('button', { class: 'bs-link', type: 'button', onclick: () => renameDlg(nm) }, L('Endurnefna…', 'Rename…')),
        !x.speeches ? h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => { delete SC.chars[nm]; touch(); renderCast(); } }, L('Fjarlægja', 'Remove')) : null);
    })));
}

/* a description box as tall as what is written in it (measured once it is on screen) */
function fitDesc(t) {
  const f = () => { if (!t.offsetParent) return; t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  t.addEventListener('input', f);
  new ResizeObserver(() => { if (t.offsetParent && !t.dataset.fit) { t.dataset.fit = '1'; f(); } else if (!t.offsetParent) delete t.dataset.fit; }).observe(t);
  requestAnimationFrame(f);
  return t;
}

/* ── Sviðið and Kort: the play as a production (production.js) ── */
let STAGE = null, BOARDS = [];
const goScript = line => { show('script'); ED.goto(line); };
async function loadBoards() {
  BOARDS = (await items.all('board')).filter(b => !b.trashed).map(b => {
    const c = (b.cards || []).find(x => (x.colors && x.colors.length) || x.color);
    return { id: b.id, title: b.title, work: b.work, colors: c ? (c.colors || [c.color]) : [] };
  });
  // this work's boards first
  BOARDS.sort((x, y) => (y.work === SC.id) - (x.work === SC.id));
}
function renderPlot() {
  if (!STAGE) STAGE = createStage({
    sc: () => SC, types: () => ED.types(), touch, goto: goScript, invite: () => inviteDlg(),
    boards: () => BOARDS, openBoard: id => { ROOMSX.pickBoard(id); setRoom('utlit'); },
    replaceAll: t => ED.replaceAll(t),
    keepVersion: name => versions.add({ script: SC.id, name, text: SC.text }),
    print: (kind, o) => printDoc(kind, o),
  });
  // a cell she is typing in is not drawn over (Drive or the editor may ask for a redraw)
  if ($('#bsPlot').contains(document.activeElement) && document.activeElement.matches('textarea, input')) return;
  STAGE.render($('#bsPlot'));
  loadBoards().catch(() => { });
}
function renderTr() {
  if ($('#bsTr').contains(document.activeElement) && document.activeElement.matches('textarea, input')) return;
  renderTranslation($('#bsTr'), { sc: () => SC, types: () => ED.types(), touch, goto: goScript, print: (html, t) => printHTML(html, t), download });
}
/* ── sounds on cues: the ♪ chip in the script, and the soundboard (board.js) ── */
let BOARD = null;
function renderSB() {
  if (!BOARD) BOARD = createBoard({ sc: () => SC, types: () => ED.types(), touch, pickCue: k => soundForCue(k), live: on => $('.bs-views [data-v="board"]').classList.toggle('is-live', on) });
  BOARD.render($('#bsSB'));
}
async function cueLabels() {
  if (!SC || !ED) return;
  const names = Object.fromEntries((await bank()).map(x => [x.id, x.title]));
  const lab = {};
  for (const [k, f] of Object.entries(SC.cuefx || {})) if (k.startsWith('SQ')) lab[k] = f.sound ? (names[f.sound] || '?') : f.stop ? L('þögn', 'silence') : '';
  ED.sounds(lab, soundForCue, endHere);
}
/** where a sound ends: {HLJÓÐ 2 ÚT} at the cursor, for the sound still playing there (she picks which, if several) */
async function endHere() {
  const open = ED.openSounds();
  const names = Object.fromEntries((await bank()).map(x => [x.id, x.title]));
  const label = k => L('HLJÓÐ ', 'SQ ') + k.slice(2) + (SC.cuefx?.[k]?.sound ? ' · ' + (names[SC.cuefx[k].sound] || '') : '');
  if (!open.length) return alert(L('Ekkert hljóðmerki er á undan hér, svo það er ekkert sem getur endað. Settu fyrst inn ♪ Hljóð ofar í handritinu.', 'There is no sound cue before this point, so nothing can end here. First put a ♪ Sound higher up in the script.'));
  const put = k => { ED.endSound(k); SC.cuefx = SC.cuefx || {}; SC.cuefx[k] = { vol: .8, ...(SC.cuefx[k] || {}), out: SC.cuefx[k]?.out ?? 2 }; touch(); cueLabels(); };
  if (open.length === 1) return put(open[0]);
  const d = dialog(L('Hvaða hljóð endar hér?', 'Which sound ends here?'), [
    h('p', { class: 'bs-hint' }, L('Þessi hljóð eru enn í gangi á þessum stað:', 'These sounds are still going at this point:')),
    h('div', { class: 'bs-pick__ends' }, ...open.map(k => h('button', { class: 'bs-btn', type: 'button', onclick: () => { d.close(); put(k); } }, label(k))))]);
}
/** the ■ chip on {HLJÓÐ 2 ÚT}: how long the fade is, whether the sound loops until then, or take the end out */
function endDlg(key) {
  SC.cuefx = SC.cuefx || {};
  const f = SC.cuefx[key] = SC.cuefx[key] || { vol: .8 };
  const fade = h('input', { type: 'number', min: 0, max: 30, step: .5, value: f.out ?? 2 });
  const loop = h('input', { type: 'checkbox', checked: f.loop || null });
  const d = dialog(L(`Þar sem HLJÓÐ ${key.slice(2)} endar`, `Where SQ ${key.slice(2)} ends`), [
    h('p', { class: 'bs-hint' }, L('Hér dofnar hljóðið út, í samlestri og á hljóðborðinu.', 'Here the sound fades out, in the table read and on the soundboard.')),
    h('label', { class: 'bs-f bs-f--inline' }, h('span', {}, L('Dofnar út á', 'Fades out over')), fade, h('span', {}, L('sekúndum', 'seconds'))),
    h('label', { class: 'bs-fx__chk' }, loop, h('span', {}, L('Endurtaka hljóðið þar til það endar hér (ef það er styttra en kaflinn)', 'Repeat the sound until it ends here (if it is shorter than the passage)')))],
    [h('button', { class: 'bs-btn', type: 'button', onclick: () => { d.close(); ED.dropEnd(key); delete f.out; touch(); } }, L('Taka endinn út', 'Remove the end')),
     h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => { f.out = Math.max(0, +fade.value || 0); f.loop = loop.checked; touch(); d.close(); ED.view.focus(); } }, L('Í lagi', 'OK'))]);
}
/** choose the sound on a sound cue; fresh = the cue was just written; end = the ■ chip of its end was clicked */
async function soundForCue(key, fresh = false, end = false) {
  if (end) return endDlg(key);
  SC.cuefx = SC.cuefx || {};
  const f = SC.cuefx[key], n = key.slice(2);
  const id = await pickSound(f && f.sound, { title: L(`Hljóð á HLJÓÐ ${n}`, `A sound for SQ ${n}`), work: SC.id,
    hint: fresh ? L('Þetta hljóð spilar samlesturinn og hljóðborðið á merkinu. Viltu velja seinna? Lokaðu bara, og smelltu svo á ♪ við merkið.', 'The table read and the soundboard play this sound on the cue. Want to choose later? Just close, then click the ♪ by the cue.') : '' });
  if (id === undefined) { if (prefs.view === 'script') ED.view.focus(); return; }
  if (id === null) { if (f) { delete f.sound; if (!f.stop) delete SC.cuefx[key]; } }
  // the sound's name shows in the ♪ chip; the words in the cue stay hers to write (a description of the sound)
  else SC.cuefx[key] = { vol: .8, ...(f || {}), sound: id };
  touch(); await cueLabels();
  if (prefs.view === 'script') ED.view.focus(); else refresh();
}
const MAPS = {};
function renderMapView() { renderMap($('#bsMap'), { sc: () => SC, types: () => ED.types(), goto: goScript, state: MAPS }); }

/* ── the printed pages (layout.js): counted one way everywhere: the margin, the outline, the cards, paper and PDF ── */
let pageTimer = null;
const LAY = () => LX.layoutCached(SC.text, LX.printOpts(SC, ED.types()));
function paging() {
  if (!SC || !ED) return;
  const pg = new Map();
  LAY().pages.forEach((p, k) => {
    if (!k || !p.lines.length) return;
    const first = p.lines.reduce((a, l) => l.y < a.y || (l.y === a.y && l.x < a.x) ? l : a);
    if (first.src != null && !pg.has(first.src)) pg.set(first.src, p.label);
  });
  ED.paging(pg, SC.sceneNums ? F.sceneNumbers(SC.text.split('\n'), ED.types()) : null, new Set(F.beats(SC.text.split('\n'), ED.types()).map(b => b.line)));
}

/* ── locking: scene numbers written into the headings (#12#), page starts kept with the text they had ── */
function lockNumbers() {
  const lines = SC.text.split('\n'), types = ED.types(), nums = F.sceneNumbers(lines, types), changes = []; let pos = 0;
  lines.forEach((l, i) => { if (types[i] === 'scene' && !F.SCENE_NO_RE.test(l)) changes.push({ from: pos + l.replace(/\s+$/, '').length, to: pos + l.length, insert: ` #${nums.get(i)}#` }); pos += l.length + 1; });
  if (changes.length) ED.view.dispatch({ changes });
  status(L('Númer atriða læst', 'Scene numbers locked'));
}
function unlockNumbers() {
  if (!confirm(L('Opna númerin? Atriðin raðast þá aftur 1, 2, 3 … og númerin á eldri útprentunum passa ekki lengur.', 'Unlock the numbers? The scenes run 1, 2, 3 … again and numbers on older printouts no longer match.'))) return;
  const lines = SC.text.split('\n'), types = ED.types(), changes = []; let pos = 0;
  lines.forEach((l, i) => { const m = types[i] === 'scene' && l.match(F.SCENE_NO_RE); if (m) changes.push({ from: pos + m.index, to: pos + l.length }); pos += l.length + 1; });
  if (changes.length) ED.view.dispatch({ changes });
}
function lockPages() {
  const types = ED.types(), base = LX.printOpts({ ...SC, lock: null }, types);
  if (SC.sceneNums && !F.lockedNumbers(SC.text)) lockNumbers();
  SC.lock = { text: SC.text, starts: LX.pageStarts(LX.layout(SC.text, base)), paper: base.paper, at: Date.now() };
  touch(); paging(); renderStats(); status(L('Síðurnar læstar', 'Pages locked'));
}
function unlockPages() {
  if (!confirm(L('Opna síðurnar? Blaðsíðutölurnar raðast þá upp á nýtt og passa ekki lengur við eintökin sem leikhópurinn er með.', 'Unlock the pages? The page numbers are counted afresh and no longer match the copies the company has.'))) return;
  delete SC.lock; touch(); paging(); renderStats();
}

/* ── scraps: what she cuts, kept with the work (Final Draft's scrap pad) ── */
function toScraps() {
  const v = ED.view, doc = v.state.doc, sel = v.state.selection.main;
  let from = sel.from, to = sel.to;
  if (from === to) {   // nothing chosen: the block the cursor is in (a speech with its name, or a paragraph)
    let a = doc.lineAt(from).number, b = a;
    while (a > 1 && doc.line(a - 1).length) a--; while (b < doc.lines && doc.line(b + 1).length) b++;
    from = doc.line(a).from; to = b < doc.lines ? doc.line(b + 1).from : doc.line(b).to;
  }
  const text = v.state.sliceDoc(from, to).replace(/\s+$/, '');
  if (!text.trim()) return status(L('Veldu það sem á að fara í afganga', 'Choose what goes to the scraps'));
  const lines = SC.text.split('\n'), parts = F.outline(lines, ED.types()).filter(p => p.type === 'scene' && p.line <= doc.lineAt(from).number - 1);
  SC.scraps = [{ id: uid(), at: Date.now(), text, scene: parts.length ? parts[parts.length - 1].title : '' }, ...(SC.scraps || [])];
  v.dispatch({ changes: { from, to }, userEvent: 'delete.cut' });
  touch(); status(L('Fært í afganga (⋯ → Afgangar)', 'Moved to the scraps (⋯ → Scraps)'));
}
function scrapsDlg() {
  const list = SC.scraps || [];
  const d = dialog(L('Afgangar', 'Scraps'), [
    h('p', { class: 'bs-hint' }, L('Það sem þú klipptir út með „→ Afgangar“ (neðst, eða ⌘⇧X). Ekkert af því prentast. Settu það aftur inn þar sem bendillinn er.', 'What you cut with “→ Scraps” (at the bottom, or ⌘⇧X). None of it prints. Put it back where the cursor is.')),
    list.length ? h('ol', { class: 'bs-scraps' }, ...list.map(x => h('li', {},
      h('small', { class: 'mono' }, when(x.at) + (x.scene ? ' · ' + x.scene : '')),
      h('pre', {}, x.text.length > 600 ? x.text.slice(0, 600) + ' …' : x.text),
      h('div', { class: 'bs-row' },
        h('button', { class: 'bs-link', type: 'button', onclick: () => {
          const v = ED.view, at = v.state.doc.lineAt(v.state.selection.main.head);
          const ins = (at.length ? '\n\n' : '') + x.text + '\n';
          v.dispatch({ changes: { from: at.to, insert: ins }, selection: { anchor: at.to + ins.length } });
          d.close(); show('script');
        } }, L('Setja inn hér', 'Put it back here')),
        h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => { if (!confirm(L('Henda þessum afgangi?', 'Throw this scrap away?'))) return; SC.scraps = SC.scraps.filter(y => y.id !== x.id); touch(); d.close(); scrapsDlg(); } }, L('Henda', 'Throw away')))))) : h('p', { class: 'bs-empty' }, L('Engir afgangar enn.', 'No scraps yet.')),
  ]);
}

/* ── the pages on screen, as they will print; and going to a page by its number ── */
/** the first line of a page, by its label ('23', '12a', or one end of '12–13') */
function lineOfPage(label) {
  const want = String(label).trim().toLocaleLowerCase(LOC).replace(/\.$/, '');
  if (!want) return null;
  const p = LAY().pages.find(p => p.label.toLocaleLowerCase(LOC) === want || p.label.split('–').includes(want));
  if (!p || !p.lines.length) return null;
  return p.lines.reduce((a, l) => l.y < a.y || (l.y === a.y && l.x < a.x) ? l : a).src;
}
function goPageDlg() {
  show('script');
  const n = LAY().pages.length, here = LAY().labelAt(lineNow - 1);
  const inp = h('input', { type: 'text', inputmode: 'text', value: '', placeholder: here, spellcheck: 'false', autocomplete: 'off' });
  const msg = h('p', { class: 'bs-hint' }, L(`Þú ert á síðu ${here} af ${n}.`, `You are on page ${here} of ${n}.`));
  const go = () => {
    const line = lineOfPage(inp.value || here);
    if (line == null) { msg.textContent = L(`Engin síða „${inp.value}“. Síðurnar eru ${LAY().pages.map(p => p.label).slice(0, 12).join(', ')}${n > 12 ? ' …' : ''}`, `No page “${inp.value}”. The pages are ${LAY().pages.map(p => p.label).slice(0, 12).join(', ')}${n > 12 ? ' …' : ''}`); msg.classList.add('is-warn'); return; }
    d.close(); ED.goto(line + 1); status(L(`Síða ${inp.value || here}`, `Page ${inp.value || here}`));
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  const d = dialog(L('Fara á síðu', 'Go to page'), [h('label', { class: 'bs-f' }, h('span', {}, L('Síða', 'Page')), inp), msg],
    [h('button', { class: 'bs-btn is-main', type: 'button', onclick: go }, L('Fara', 'Go'))]);
  inp.focus();
}
function previewPages() {
  save();
  const doc = scriptDoc(), html = LX.pagesHTML(doc.pages, doc.o), P = LX.PAPER[doc.paper];
  const box = h('div', { class: 'bs-prev__pages', html });
  const fit = () => { const px = P.w * 96 / 25.4, w = box.clientWidth - 32; box.style.setProperty('--z', Math.min(1.25, Math.max(.3, w / px)).toFixed(3)); };
  const close = () => { o.remove(); removeEventListener('keydown', key, true); removeEventListener('resize', fit); };
  const jump = v => {
    const pg = [...box.querySelectorAll('.pp-pg[data-label]')].find(e => e.dataset.label.toLocaleLowerCase(LOC) === String(v).trim().toLocaleLowerCase(LOC) || e.dataset.label.split('–').includes(String(v).trim()));
    if (pg) pg.scrollIntoView({ block: 'start' }); return !!pg;
  };
  const inp = h('input', { type: 'text', class: 'bs-prev__go', placeholder: L('síða', 'page'), 'aria-label': L('Fara á síðu', 'Go to page'), spellcheck: 'false', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); if (!jump(inp.value)) inp.classList.add('is-bad'); else inp.classList.remove('is-bad'); } } });
  const o = h('div', { class: 'bs-prev', role: 'dialog', 'aria-modal': 'true', 'aria-label': L('Síðurnar', 'The pages') },
    h('header', {},
      h('b', {}, L('Síðurnar', 'The pages')),
      h('span', { class: 'mono bs-prev__n' }, L(`${doc.count} ${doc.count % 10 === 1 && doc.count % 100 !== 11 ? 'síða' : 'síður'}`, `${doc.count} ${doc.count === 1 ? 'page' : 'pages'}`) + ' · ' + (doc.paper === 'letter' ? 'US Letter' : 'A4') + (SC.lock ? L(' · læstar', ' · locked') : '')),
      help(L('Svona prentast handritið, síða fyrir síðu, og svona verður PDF-skráin. Smelltu á línu til að fara þangað í handritinu. Pappír, titilsíða og vatnsmerki: Stillingar.', 'This is how the script prints, page by page, and how the PDF comes out. Click a line to go there in the script. Paper, title page and watermark: Settings.')),
      inp,
      h('button', { class: 'bs-btn', type: 'button', onclick: () => { close(); printDlg(); } }, L('Stillingar…', 'Settings…')),
      h('button', { class: 'bs-btn', type: 'button', onclick: () => pdfScript() }, L('Sækja PDF', 'Download PDF')),
      h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => { close(); printScript(); } }, L('Prenta', 'Print')),
      h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Loka', 'Close'), onclick: close }, '✕')),
    box);
  box.addEventListener('click', e => {
    const l = e.target.closest('.pp-l[data-src]'); if (!l) return;
    close(); show('script'); ED.goto(+l.dataset.src + 1);
  });
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  addEventListener('keydown', key, true); addEventListener('resize', fit);
  document.body.append(o); fit();
  // open where she is writing
  requestAnimationFrame(() => jump(LAY().labelAt(lineNow - 1)));
}

/* ── Final Draft ── */
function fdxOut() {
  download(fileName('.fdx'), toFDX(SC.text, { ...(SC.meta || {}), title: SC.meta?.title || SC.title }, { sceneNums: !!SC.sceneNums }), 'application/xml');
  if (/\{(LX|LQ|LJÓS|LJOS|SQ|SND|HLJÓÐ|HLJOD|AV|VIDEO|MYND)\b/iu.test(SC.text)) status(L('Ljósa- og hljóðmerkin urðu eftir hér (.fountain geymir allt)', 'The light and sound cues stayed here (.fountain keeps everything)'));
}

/* ── a character renamed everywhere: the speeches, and (if she wants) the words, the cast, costumes, notes ── */
function renameDlg(old) {
  const lines = SC.text.split('\n'), types = ED.types();
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu');
  const heads = lines.filter((l, i) => types[i] === 'character' && F.nameOf(l) === old).length;
  const inText = lines.reduce((n, l, i) => n + (['direction', 'dialogue', 'paren', 'lyric', 'scene', 'synopsis', 'act', 'transition'].includes(types[i]) ? (l.match(re) || []).length : 0), 0);
  const nm = h('input', { type: 'text', value: old, spellcheck: 'false' });
  let everywhere = true;
  const d = dialog(L(`Endurnefna ${old}`, `Rename ${old}`), [
    h('label', { class: 'bs-f' }, h('span', {}, L('Nýtt nafn', 'New name')), nm),
    h('p', { class: 'bs-hint' }, L(`${heads} replikur bera nafnið.`, `${heads} speeches carry the name.`)),
    inText ? h('label', { class: 'bs-check' }, h('input', { type: 'checkbox', checked: true, onchange: e => everywhere = e.target.checked }), L(`Líka þar sem nafnið stendur í textanum (${inText} sinnum)`, `Also where the name stands in the text (${inText} times)`)) : null,
    h('p', { class: 'bs-hint' }, L('Lýsingin, leikarinn, búningarnir og glósurnar fylgja nýja nafninu.', 'The description, the actor, the costumes and the notes go with the new name.')),
  ], [h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => {
    const nu = nm.value.trim().toLocaleUpperCase(LOC);
    if (!nu || nu === old) return d.close();
    const cap = w => w.charAt(0).toLocaleUpperCase(LOC) + w.slice(1).toLocaleLowerCase(LOC);
    const changes = []; let pos = 0;
    lines.forEach((l, i) => {
      let nl = l;
      if (types[i] === 'character' && F.nameOf(l) === old) nl = l.replace(re, nu);
      else if (everywhere && ['direction', 'dialogue', 'paren', 'lyric', 'scene', 'synopsis', 'act', 'transition'].includes(types[i])) nl = l.replace(re, m => m === m.toLocaleUpperCase(LOC) ? nu : m === m.toLocaleLowerCase(LOC) ? nu.toLocaleLowerCase(LOC) : cap(nu));
      if (nl !== l) changes.push({ from: pos, to: pos + l.length, insert: nl });
      pos += l.length + 1;
    });
    const move = o => { if (o && o[old] !== undefined && o[nu] === undefined) { o[nu] = o[old]; delete o[old]; } };
    move(SC.chars); move(SC.plot); if (SC.reh) { move(SC.reh.cast); if (SC.reh.mail) move(SC.reh.mail); (SC.reh.notes || []).forEach(n => { n.who = (n.who || []).map(w => w === old ? nu : w); }); }
    if (SC.imm) (SC.imm.blocks || []).forEach(b => { if (b.who) b.who = b.who.map(w => w === old ? nu : w); });
    if (changes.length) ED.view.dispatch({ changes });
    touch(); d.close(); renderCast(); status(L(`${old} heitir nú ${nu}`, `${old} is now ${nu}`));
  } }, L('Endurnefna', 'Rename'))]);
  nm.select();
}

/* ── revisions: what changed since a version she picks, starred in the margin and on paper ── */
let REVBASE = null, REVSET = null, revTimer = null;
async function applyRev(now) {
  clearTimeout(revTimer);
  if (!SC || !SC.rev) { REVSET = null; ED.revision(null); return; }
  if (!REVBASE || REVBASE.id !== SC.rev.base) { const v = await versions.get(SC.rev.base); REVBASE = v ? { id: v.id, text: v.text } : null; }
  if (!REVBASE) { REVSET = null; ED.revision(null); return; }
  const go = () => { REVSET = changedLines(REVBASE.text, SC.text); ED.revision(REVSET); };
  now ? go() : (revTimer = setTimeout(go, 500));
}
const revName = r => r ? REV_COLOURS[r.colour % REV_COLOURS.length][EN ? 1 : 0] : '';

/* ── views ── */
function show(v) {
  prefs.view = v; savePrefs();
  $$('.bs-views [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  { const on = $(`.bs-views [data-v="${v}"]`); if (on && !NARROW.matches) on.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }
  $('#bsPaper').hidden = v !== 'script';
  $('#bsCards').hidden = v !== 'cards';
  $('#bsCast').hidden = v !== 'cast';
  $('#bsPlot').hidden = v !== 'plot';
  $('#bsMap').hidden = v !== 'map';
  $('#bsTr').hidden = v !== 'tr';
  $('#bsSB').hidden = v !== 'board';
  document.body.dataset.view = v;
  if (v === 'board') renderSB();
  if (v === 'cards') renderCards();
  if (v === 'cast') renderCast();
  if (v === 'plot') renderPlot();
  if (v === 'map') renderMapView();
  if (v === 'tr') renderTr();
  // (a phone: the keyboard comes up when she taps the page, not every time she opens the script)
  if (v === 'script') { cueLabels(); if (!PHONE()) requestAnimationFrame(() => ED.view.focus()); }
  markTabs();
}

/* ── dialogs ── */
async function versionsDlg() {
  await save();
  const list = await versions.of(SC.id);
  const name = h('input', { type: 'text', placeholder: L('t.d. „Uppkast 2, eftir leiklestur“', 'e.g. “Draft 2, after the read-through”'), spellcheck: 'true', lang: LANG });
  const markFrom = v => {
    const n = SC.rev ? SC.rev.colour + 1 : 1;
    SC.rev = { base: v.id, name: v.name, colour: n, since: Date.now() };
    touch(); REVBASE = null; applyRev(true); d.close(); versionsDlg();
  };
  const d = dialog(L('Útgáfur', 'Versions'), [
    SC.rev ? h('div', { class: 'bs-revnow' },
      h('span', { class: 'bs-revdot', style: `background:${REV_COLOURS[SC.rev.colour % REV_COLOURS.length][2]}` }),
      h('p', {}, h('b', {}, L(`${revName(SC.rev)} endurskoðun`, `${revName(SC.rev)} revision`)), L(` — breytingar síðan „${SC.rev.name}“ eru merktar með stjörnu á spássíunni${REVSET ? ` (${REVSET.size} línur)` : ''}.`, ` — changes since “${SC.rev.name}” are starred in the margin${REVSET ? ` (${REVSET.size} lines)` : ''}.`)),
      h('button', { class: 'bs-link', type: 'button', onclick: () => { d.close(); printDlg({ onlyChanged: true }); } }, L('Prenta breyttu síðurnar…', 'Print the changed pages…')),
      h('button', { class: 'bs-link', type: 'button', onclick: () => { delete SC.rev; touch(); applyRev(true); d.close(); versionsDlg(); } }, L('Hætta að merkja', 'Stop marking'))) : null,
    h('div', { class: 'bs-revnow bs-lockrow' },
      h('span', { class: 'bs-revdot' + (SC.lock ? ' is-lock' : '') }),
      h('p', {}, SC.lock
        ? [h('b', {}, L('Síðurnar eru læstar', 'The pages are locked')), L(` síðan ${dateLong(new Date(SC.lock.at))}. Blaðsíðutölurnar haldast: það sem bætist við fær 12A, 12B, og þar sem eitthvað hverfur stendur „12–13“.`, ` since ${dateLong(new Date(SC.lock.at))}. The page numbers stay: what is added gets 12A, 12B, and where something goes away the page reads “12–13”.`)]
        : [h('b', {}, L('Læsa síðum', 'Lock the pages')), L(' þegar handritið er farið til leikhópsins: þá er síða 23 alltaf síða 23, og bara breyttu síðurnar eru prentaðar aftur.', ' once the script has gone to the company: then page 23 stays page 23, and only the changed pages are printed again.')]),
      h('button', { class: 'bs-link', type: 'button', onclick: () => { SC.lock ? unlockPages() : lockPages(); d.close(); versionsDlg(); } }, SC.lock ? L('Opna síðurnar', 'Unlock the pages') : L('Læsa', 'Lock'))),
    h('div', { class: 'bs-row' }, name, h('button', { class: 'bs-btn is-main', type: 'button', onclick: async () => {
      await versions.add({ script: SC.id, name: name.value.trim() || L('Útgáfa ', 'Version ') + when(Date.now()), text: SC.text });
      d.close(); versionsDlg();
    } }, L('Vista útgáfu', 'Save version'))),
    h('p', { class: 'bs-hint' }, L('Útgáfa geymir handritið eins og það er núna. Þú getur alltaf skoðað hana, borið saman eða sótt hana aftur. Fyrsta breyting hvers dags geymir líka sjálfvirkt afrit.', 'A version keeps the script as it is now. You can always look at it, compare it or bring it back. The first change each day also keeps an automatic copy.')),
    list.length ? h('ol', { class: 'bs-versions' }, ...list.map(v => h('li', { class: v.auto ? 'is-auto' : '' },
      h('div', {}, h('b', {}, v.name), h('small', { class: 'mono' }, when(v.at) + ' · ' + F.measure(v.text.split('\n')).words + L(' orð', ' words'))),
      h('button', { class: 'bs-link', type: 'button', onclick: () => compareDlg(v) }, L('Bera saman', 'Compare')),
      h('button', { class: 'bs-link', type: 'button', title: L('Næsta endurskoðun: allt sem breytist héðan í frá fær stjörnu á spássíuna, og hægt er að prenta bara breyttu atriðin handa leikhópnum', 'The next revision: everything that changes from here on gets a star in the margin, and you can print only the changed scenes for the company'), onclick: () => markFrom(v) }, SC.rev && SC.rev.base === v.id ? L('✓ Merkt héðan', '✓ Marked from here') : L('Merkja breytingar héðan', 'Mark changes from here')),
      h('button', { class: 'bs-link', type: 'button', onclick: async () => {
        if (!confirm(L(`Sækja „${v.name}“? Handritið eins og það er núna verður geymt sem útgáfa fyrst, svo ekkert tapast.`, `Bring back “${v.name}”? The script as it is now is saved as a version first, so nothing is lost.`))) return;
        await versions.add({ script: SC.id, name: L('Áður en „' + v.name + '“ var sótt', 'Before “' + v.name + '” was brought back'), text: SC.text });
        ED.replaceAll(v.text); d.close();
      } }, L('Sækja', 'Restore'))))) : h('p', { class: 'bs-empty' }, L('Engar útgáfur enn.', 'No versions yet.')),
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
  dialog(L(`„${v.name}“ og núna`, `“${v.name}” and now`), [
    h('p', { class: 'bs-hint' }, changed ? L('Grænt er nýtt síðan þá, rautt er farið.', 'Green is new since then, red is gone.') : L('Engin breyting.', 'No change.')),
    h('div', { class: 'bs-diff' }, ...out),
  ]);
}

function titleDlg() {
  const m = SC.meta = SC.meta || {};
  const f = (k, label, o = {}) => h('label', { class: 'bs-f' }, h('span', {}, label), o.area
    ? h('textarea', { rows: 3, oninput: e => { m[k] = e.target.value; if (k === 'title') { SC.title = e.target.value; $('#bsTitle').value = SC.title; } touch(); } }, m[k] || '')
    : h('input', { type: 'text', value: m[k] || '', placeholder: o.ph || '', oninput: e => { m[k] = e.target.value; if (k === 'title') { SC.title = e.target.value; $('#bsTitle').value = SC.title; } touch(); } }));
  if (!m.title) m.title = SC.title;
  dialog(L('Titilsíða', 'Title page'), [
    h('p', { class: 'bs-hint' }, L('Fremsta síðan í prentuðu handriti og í .fountain-skránni.', 'The first page of the printed script and of the .fountain file.')),
    f('title', L('Titill', 'Title')), f('credit', L('Undir titli', 'Under the title'), { ph: L('Höfundur', 'by') }), f('author', L('Höfundur', 'Author')), f('source', L('Byggt á (valfrjálst)', 'Based on (optional)')),
    f('draft', L('Útgáfa / dagsetning', 'Draft / date'), { ph: L('Uppkast 1 — desember 2026', 'Draft 1 — December 2026') }), f('contact', L('Samband', 'Contact'), { area: true }),
  ]);
}

function helpDlg() {
  const k = (keys, what) => h('div', { class: 'bs-key' }, h('span', { class: 'mono' }, keys), h('span', {}, what));
  dialog(L('Svona virkar þetta', 'How it works'), [
    h('div', { class: 'bs-keys' },
      k('Enter', L('næsta lína: eftir nafn kemur replika, eftir repliku kemur næsta nafn', 'next line: after a name comes the speech, after a speech the next name')),
      k(L('Enter á tómu nafni', 'Enter on an empty name'), L('verður sviðslýsing', 'becomes a stage direction')),
      k('⇧ Enter', L('ný lína innan sömu gerðar', 'new line of the same kind')),
      k('Tab', L('skiptir um gerð: persóna → sviðslýsing → atriði → þáttur → skipting', 'changes the kind: character → direction → scene → act → transition')),
      k(L('Tab í repliku', 'Tab in a speech'), L('(innskot) og til baka', '(parenthetical) and back')),
      k('⌘⌥ 1–8', L('atriði · sviðslýsing · persóna · replika · innskot · skipting · þáttur · lýsing', 'scene · direction · character · speech · parenthetical · transition · act · synopsis')),
      k('⌘I  ⌘B  ⌘U', L('skáletur · feitletur · undirstrikun', 'italic · bold · underline')),
      k("⌘'", L('[[athugasemd]] sem prentast aldrei', '[[a note]] that never prints')),
      k('⌘⇧O', L('{leikmunur}: fer á leikmunalistann, prentast sem orðið', '{prop}: goes on the props list, prints as the word')),
      k('⌘⇧L  ⌘⇧K', L('næsta ljósamerki · næsta hljóðmerki — prentast aldrei hjá leikurunum', 'next light cue · next sound cue — never print for the actors')),
      k('⌘F', L('leita og skipta út', 'find and replace')),
      k('⌘Z  ⇧⌘Z', L('afturkalla · endurgera', 'undo · redo'))),
    h('p', { class: 'bs-hint' }, L('Handritið er geymt sem Fountain, sama snið og Highland, Final Draft og fleiri forrit opna. Línur sem byrja á „/*“ og enda á „*/“ eru geymdar en prentast ekki — góður staður fyrir það sem þú tímir ekki að henda.', 'The script is kept as Fountain, the format Highland, Final Draft and other programs open. Lines between “/*” and “*/” are kept but never print — a good place for what you can’t bear to throw away.')),
  ]);
}

/* ── out and in ── */
const fileName = ext => (SC.title || 'handrit').replace(/[\\/:*?"<>|]+/g, '').trim() + ext;
function download(name, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
let PRINTING = false;
function printHTML(html, title, go = true) {
  if (go) save();
  $('#bsPrint').innerHTML = html;
  $('#bsPrint').dataset.font = prefs.font;
  // the script's own pages carry their margins: the browser adds none (and the paper size is theirs)
  const paper = (html.match(/class="pp-pages" data-paper="(\w+)"/) || [])[1];
  let st = $('#bsPageCss'); if (st) st.remove();
  if (paper) document.head.append(h('style', { id: 'bsPageCss' }, LX.pageCSS(paper)));
  if (!go) return;
  PRINTING = true;
  document.title = title || SC.title || L('Handrit', 'Script');
  print();
  document.title = 'Baksviðs';
}
/* the browser's own Print (its menu, or the share sheet on a tablet) gets the plain script, never what was printed last
   (a stage manager's copy with its cues, a cue sheet); and nothing is left behind after printing */
addEventListener('beforeprint', () => { if (!PRINTING && SC && ED) printScript({ go: false }); });
addEventListener('afterprint', () => { PRINTING = false; setTimeout(() => { if (!PRINTING) { $('#bsPrint').innerHTML = ''; const st = $('#bsPageCss'); if (st) st.remove(); } }, 500); });
const PR = () => ({ paper: 'a4', title: true, cast: SC.printCast !== false, wm: '', ...(SC.print || {}) });
/** the play as pages to print or save: front pages, revision stars, cues for the stage manager, only the changed pages */
function scriptDoc({ onlyChanged = false, cues = false, keep = null, hl = null, front = true } = {}) {
  const lines = SC.text.split('\n'), types = ED.types(), pr = PR();
  const castList = !pr.cast || onlyChanged || !front ? [] : (() => {
    const c = F.cast(lines);
    const names = [...new Set([...c.map(x => x.name), ...Object.keys(SC.chars || {})])];
    return names.map(n => ({ name: n, desc: (SC.chars?.[n] || {}).desc || '' }));
  })();
  const meta = pr.title && front && !onlyChanged ? { ...(SC.meta || {}), title: SC.meta?.title || SC.title } : {};
  const rev = SC.rev && REVSET ? { label: L(`${revName(SC.rev)} endurskoðun · ${dateLong()}`, `${revName(SC.rev)} revision · ${dateLong()}`) } : null;
  const doc = LX.scriptDoc(SC, types, {
    meta, castList, T: { by: L('Höfundur', 'by'), cast: L('Persónur', 'Characters') }, words: { more: L('MEIRA', 'MORE'), cont: L('FRAMH.', 'CONT’D') },
    cues: cues && (EN ? { LX: 'LX', SQ: 'SQ', AV: 'AV' } : { LX: 'LJÓS', SQ: 'HLJÓÐ', AV: 'MYND' }), changed: rev ? REVSET : null, onlyChanged, keep, hl,
  });
  return { ...doc, o: { paper: doc.paper, watermark: (pr.wm || '').trim(), rev } };
}
function printScript({ onlyChanged = false, cues = false, go = true } = {}) {
  if (onlyChanged && (!REVSET || !REVSET.size)) return alert(L('Ekkert hefur breyst enn síðan útgáfan sem þú merktir frá.', 'Nothing has changed yet since the version you marked from.'));
  const d = scriptDoc({ onlyChanged, cues });
  printHTML(LX.pagesHTML(d.pages, d.o), (SC.title || '') + (onlyChanged ? L(' — breyttar síður', ' — changed pages') : ''), go);
}
function pdfScript(o = {}) {
  const d = scriptDoc(o);
  download(fileName((o.onlyChanged ? L(' — breyttar síður', ' — changed pages') : o.cues ? L(' — sýningarstjóri', ' — stage manager') : '') + '.pdf'), LX.pagesPDF(d.pages, { ...d.o, title: SC.title }), 'application/pdf');
}
/** Prenta…: paper, what goes in front, a watermark; then print it, or save it as a PDF file */
function printDlg(start = {}) {
  const pr = PR(), set = (k, v) => { SC.print = { ...PR(), [k]: v }; touch(); };
  let cues = !!start.cues, only = !!start.onlyChanged;
  const chk = (label, on, fn, hint) => h('label', { class: 'bs-check', title: hint || '' }, h('input', { type: 'checkbox', checked: on, onchange: e => fn(e.target.checked) }), label);
  const paper = h('select', { onchange: e => { set('paper', e.target.value); count(); }, disabled: !!SC.lock },
    h('option', { value: 'a4', selected: pr.paper === 'a4' }, 'A4'), h('option', { value: 'letter', selected: pr.paper === 'letter' }, L('US Letter (Bandaríkin, Kanada)', 'US Letter (USA, Canada)')));
  const n = h('span', { class: 'mono bs-hint' });
  const count = () => { const d = scriptDoc({ onlyChanged: only, cues }); n.textContent = L(`${d.pages.length} ${d.pages.length % 10 === 1 && d.pages.length % 100 !== 11 ? 'síða' : 'síður'}`, `${d.pages.length} ${d.pages.length === 1 ? 'page' : 'pages'}`) + (only ? '' : L(` (handritið sjálft ${d.count})`, ` (the play itself ${d.count})`)); };
  const wm = h('input', { type: 'text', value: pr.wm || '', placeholder: L('t.d. DRÖG eða nafnið þitt', 'e.g. DRAFT or your name'), oninput: e => set('wm', e.target.value), spellcheck: 'false' });
  const d = dialog(L('Prenta og vista', 'Print and save'), [
    h('label', { class: 'bs-f' }, h('span', {}, L('Pappír', 'Paper')), paper),
    SC.lock ? h('p', { class: 'bs-hint' }, L('Síðurnar eru læstar, svo pappírinn er sá sem þær voru læstar á.', 'The pages are locked, so the paper is the one they were locked on.')) : null,
    chk(L('Titilsíða', 'Title page'), pr.title, v => { set('title', v); count(); }),
    chk(L('Persónulisti', 'Cast list'), pr.cast, v => { set('cast', v); SC.printCast = v; count(); }),
    chk(L('Númer atriða á spássíunum', 'Scene numbers in the margins'), !!SC.sceneNums, v => { SC.sceneNums = v; touch(); paging(); renderOutline(); count(); }),
    chk(L('Eintak sýningarstjórans: með ljósa- og hljóðmerkjum', 'Stage manager’s copy: with light and sound cues'), cues, v => { cues = v; count(); }),
    SC.rev ? chk(L(`Bara síðurnar sem breyttust (${revName(SC.rev).toLowerCase()} endurskoðun)`, `Only the pages that changed (${revName(SC.rev).toLowerCase()} revision)`), only, v => { only = v; count(); }) : null,
    h('label', { class: 'bs-f' }, h('span', {}, L('Vatnsmerki (valfrjálst)', 'Watermark (optional)')), wm),
    n,
  ], [
    h('button', { class: 'bs-btn', type: 'button', onclick: () => { d.close(); previewPages(); } }, L('Skoða', 'Preview')),
    h('button', { class: 'bs-btn', type: 'button', onclick: () => { d.close(); pdfScript({ onlyChanged: only, cues }); } }, L('Sækja PDF', 'Download PDF')),
    h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => { d.close(); printScript({ onlyChanged: only, cues }); } }, L('Prenta', 'Print')),
  ]);
  count();
}
function printDoc(kind, o = {}) {
  const t = ED.types();
  if (kind === 'html') return printHTML(o.html, (SC.title ? SC.title + ' — ' : '') + o.title);
  if (kind === 'cues') return printHTML(cueSheetHTML(SC, t, o.dept), SC.title + L(' — merkjalisti', ' — cue sheet'));
  if (kind === 'props') return printHTML(propsHTML(SC, t), SC.title + L(' — leikmunir', ' — props'));
  if (kind === 'plot') return printHTML(plotHTML(SC, t), SC.title + L(' — búningar', ' — costumes'));
  if (kind === 'plan') return printHTML(`<header class="pp-dochead"><h1>${F.inline(SC.title || '')}</h1><p>${F.inline(L('Grunnmynd — ', 'Ground plan — ') + o.title)}</p></header><div class="pp-plan">${o.svg}</div>`, SC.title + ' — ' + o.title);
}
/* ── stopping for the day: where she stopped, and one question to take home, both kept in the diary ── */
async function stopDay() {
  await save();
  const ls = SC.text.split('\n');
  const vs = await versions.of(SC.id);
  const morning = vs.filter(v => v.auto && new Date(v.at).toDateString() === new Date().toDateString()).pop();
  const set = morning ? changedLines(morning.text, SC.text) : null;
  const todayText = set ? [...set].sort((a, b) => a - b).map(i => ls[i]).filter(l => l.trim()).join('\n') : '';
  const words = morning ? F.measure(ls).words - F.measure(morning.text.split('\n')).words : null;
  const where = grow(h('textarea', { rows: 2, spellcheck: 'true', lang: LANG, placeholder: L('Hvar hættirðu? Hvað ætlaðirðu að gera næst? (fyrir þig á morgun)', 'Where did you stop? What were you about to do next? (for you tomorrow)') }));
  const qBox = h('p', { class: 'bs-ask__q' }, h('span', { class: 'bs-ask__wait mono' }, L('Ein spurning er á leiðinni …', 'A question is on its way …')));
  let q = null;
  const draw = async () => {
    try {
      const scene = F.outline(ls, ED.types()).filter(p => p.type === 'scene' && p.line < lineNow).pop();
      q = hasKey() ? await dayQuestion({ play: SC.title, today: todayText, scene: scene ? ls.slice(scene.line, scene.end).join('\n') : SC.text.slice(0, 20000) }) : null;
    } catch (e) { console.warn(e); }
    q = q || drawQuestion();
    fill(qBox, q);
  };
  const d = dialog(L('Hætta í dag', 'Stopping for today'), [
    words != null ? h('p', { class: 'bs-hint' }, words > 0 ? L(`Í dag: ${words} orð bættust við.`, `Today: ${words} words more.`) : words < 0 ? L(`Í dag: verkið styttist um ${-words} orð.`, `Today: the play got ${-words} words shorter.`) : L('Í dag: jafnmörg orð og í morgun, en annar texti.', 'Today: as many words as this morning, but different ones.')) : null,
    h('label', { class: 'bs-f' }, h('span', {}, L('Þar sem ég hætti', 'Where I stopped')), where),
    h('p', { class: 'bs-hint' }, L('Og ein spurning til að taka með heim, ekki til að svara núna:', 'And one question to take home, not to answer now:')),
    qBox,
    h('button', { class: 'bs-link', type: 'button', onclick: () => { fill(qBox, h('span', { class: 'bs-ask__wait mono' }, '…')); draw(); } }, L('Önnur spurning', 'Another question')),
  ], [h('button', { class: 'bs-btn is-main', type: 'button', onclick: async e => {
    e.target.disabled = true;
    const at = new Date().toTimeString().slice(0, 5);
    const lines = [L(`Hætti kl. ${at}`, `Stopped at ${at}`) + (words != null && words !== 0 ? ` (${words > 0 ? '+' : ''}${words} ${L('orð', 'words')})` : '') + '.'];
    if (where.value.trim()) lines.push(where.value.trim());
    if (q) lines.push(L('Spurning til morguns: ', 'A question for tomorrow: ') + q);
    await ROOMSX.appendDiary(lines.join('\n\n'), SC.id);
    d.close(); status(L('Komið í dagbókina', 'In the diary'), 'is-ok');
  } }, L('Geyma í dagbókinni', 'Keep in the diary'))]);
  where.focus();
  draw();
}
/* a scene, as prose for the website: NAME: what is said, the directions as they are */
function sceneToPost() {
  const lines = SC.text.split('\n'), types = ED.types();
  const p = F.outline(lines, types).filter(x => x.type === 'scene' && x.line < lineNow).pop();
  if (!p) return alert(L('Settu bendilinn í atriði fyrst.', 'Put the cursor in a scene first.'));
  const out = []; let who = null, para = [];
  const end = () => { if (para.length) out.push(para.join(' ')); para = []; };
  for (let i = p.line + 1; i < p.end; i++) {
    const t = types[i], l = lines[i];
    if (t === 'blank') { end(); who = null; continue; }
    if (t === 'character') { end(); who = F.nameOf(l); para.push(who + ':'); continue; }
    if (t === 'paren') { para.push(F.bare(l).trim()); continue; }
    if (t === 'dialogue' || t === 'lyric') { para.push(F.bare(l).trim()); continue; }
    if (t === 'note' || t === 'boneyard' || t === 'synopsis') continue;
    end(); const s = F.bare(l.slice(F.prefixOf(l, t).length)).trim(); if (s) out.push(s);
  }
  end();
  ROOMSX.newPost({ title: (SC.title ? SC.title + ' — ' : '') + p.title, text: out.join('\n\n'), work: SC.id, from: { kind: 'scene', work: SC.id, line: p.line } });
}
/* ── reports, as Final Draft makes them: the scenes (page, length in eighths, who) and the characters ── */
const eighths = n => { n = Math.max(1, n); const p = Math.floor(n / 8), r = n % 8; return (p ? p + (r ? ' ' : '') : '') + (r ? r + '/8' : ''); };
function reportData() {
  const lines = SC.text.split('\n'), types = ED.types(), lay = LAY();
  const scenes = scenesOf(lines, types), names = namesOf(lines, types, SC), on = presence(lines, types, names, scenes);
  const nums = F.sceneNumbers(lines, types), bts = F.beats(lines, types);
  const rows = scenes.map(() => new Set());
  lay.pages.forEach((p, k) => p.lines.forEach(l => { if (l.src == null || l.framh) return; const i = scenes.findIndex(s => l.src >= s.line && l.src < s.end); if (i >= 0) rows[i].add(k + ':' + l.y); }));
  const sc = scenes.map((s, i) => {
    const m = F.measure(lines.slice(s.line, s.end), types.slice(s.line, s.end));
    return { s, i, no: nums.get(s.line) || String(i + 1), page: lay.labelAt(s.line), e8: Math.max(1, Math.round(rows[i].size / lay.cap * 8)), mins: m.minutes,
      who: names.filter((n, k) => on[k][i]), speak: names.filter((n, k) => on[k][i] === 's'), beats: bts.filter(b => b.scene === s.line).map(b => b.text) };
  });
  const c = F.cast(lines, types);
  const people = names.map((n, k) => {
    const x = c.find(y => y.name === n) || { lines: 0, words: 0 };
    const mine = sc.filter(r => on[k][r.i]);
    return { n, speeches: x.lines || x.speeches || 0, words: x.words || 0, scenes: mine, e8: mine.reduce((a, r) => a + r.e8, 0), first: mine[0] ? mine[0].page : '' };
  }).sort((a, b) => b.words - a.words || b.scenes.length - a.scenes.length);
  return { sc, people, total8: sc.reduce((a, r) => a + r.e8, 0), pages: lay.pages.length };
}
function reportHTML(kind) {
  const R = reportData(), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const head = `<header class="pp-dochead"><h1>${F.inline(SC.title || '')}</h1><p>${kind === 'scenes' ? L('Atriðin', 'Scene report') : L('Persónurnar', 'Character report')} · ${dateLong()} · ${R.pages} ${L('bls.', 'pp.')}</p></header>`;
  if (kind === 'scenes') return head + `<table class="pp-sheet pp-report"><thead><tr><th>${L('Nr.', 'No.')}</th><th>${L('Atriði', 'Scene')}</th><th>${L('Bls.', 'Page')}</th><th>${L('Lengd', 'Length')}</th><th>${L('Mín.', 'Min')}</th><th>${L('Hver', 'Who')}</th></tr></thead><tbody>${
    R.sc.map(r => `<tr><td class="mono">${esc(r.no)}</td><td><b>${esc(r.s.title || '')}</b>${r.s.synopsis ? `<br><small>${esc(r.s.synopsis)}</small>` : ''}${r.beats.length ? `<br><small>◆ ${r.beats.map(esc).join(' ◆ ')}</small>` : ''}</td><td class="mono">${esc(r.page)}</td><td class="mono">${eighths(r.e8)}</td><td class="mono">${r.mins < 1 ? '&lt;1' : Math.round(r.mins)}</td><td>${r.who.map(n => r.speak.includes(n) ? esc(n) : `<i>${esc(n)}</i>`).join(', ')}</td></tr>`).join('')
  }</tbody><tfoot><tr><td></td><td>${R.sc.length} ${L('atriði', R.sc.length === 1 ? 'scene' : 'scenes')}</td><td></td><td class="mono">${eighths(R.total8)}</td><td class="mono">${Math.round(R.sc.reduce((a, r) => a + r.mins, 0))}</td><td><small>${L('skáletrað: nefnd, segir ekkert', 'italic: named, says nothing')}</small></td></tr></tfoot></table>
<p class="pp-note"><small>${L('Lengd í áttundu hlutum úr blaðsíðu, eins og í tökuplönum: 1 3/8 er ein síða og þrír áttundu.', 'Length in eighths of a page, as in schedules: 1 3/8 is one page and three eighths.')}</small></p>`;
  return head + R.people.map(p => `<section class="pp-person"><h2 class="pp-sub">${esc(p.n)}${(SC.reh?.cast || {})[p.n] ? ` <small>· ${esc(SC.reh.cast[p.n])}</small>` : ''}</h2>
<p>${p.speeches} ${L('replikur', p.speeches === 1 ? 'speech' : 'speeches')} · ${num(p.words)} ${L('orð', 'words')} · ${p.scenes.length} ${L('atriði', p.scenes.length === 1 ? 'scene' : 'scenes')} · ${eighths(p.e8)} ${L('bls. á sviðinu', 'pp. on stage')}${p.first ? ' · ' + L('fyrst á bls. ', 'first on p. ') + esc(p.first) : ''}</p>
${(SC.chars?.[p.n] || {}).desc ? `<p><small>${esc(SC.chars[p.n].desc)}</small></p>` : ''}
<table class="pp-sheet pp-report"><tbody>${p.scenes.map(r => `<tr><td class="mono">${esc(r.no)}</td><td>${esc(r.s.title || '')}</td><td class="mono">${L('bls. ', 'p. ')}${esc(r.page)}</td><td class="mono">${eighths(r.e8)}</td><td>${r.speak.includes(p.n) ? '' : `<small>${L('segir ekkert', 'silent')}</small>`}</td></tr>`).join('')}</tbody></table></section>`).join('');
}
function reportsDlg() {
  const pick = kind => { d.close(); printHTML(reportHTML(kind), (SC.title || '') + ' — ' + (kind === 'scenes' ? L('atriðin', 'scenes') : L('persónurnar', 'characters'))); };
  const d = dialog(L('Skýrslur', 'Reports'), [
    h('p', { class: 'bs-hint' }, L('Eins og leikhús og tökulið nota til að skipuleggja: allt reiknað úr prentuðu síðunum.', 'What theatres and film crews plan from: all counted from the printed pages.')),
    h('div', { class: 'bs-choice' },
      h('button', { class: 'bs-btn', type: 'button', onclick: () => pick('scenes') }, h('b', {}, L('Atriðin', 'Scene report')), h('small', {}, L('númer, blaðsíða, lengd í áttundu, mínútur, hver er á sviðinu, vendipunktar', 'number, page, length in eighths, minutes, who is on stage, beats'))),
      h('button', { class: 'bs-btn', type: 'button', onclick: () => pick('people') }, h('b', {}, L('Persónurnar', 'Character report')), h('small', {}, L('hver persóna: replikur, orð, atriðin hennar og síðurnar', 'each character: speeches, words, their scenes and pages')))),
  ], []);
}

function sidesDlg() {
  const lines = SC.text.split('\n'), types = ED.types();
  const names = [...new Set([...F.cast(lines, types).map(x => x.name), ...Object.keys(SC.chars || {})])];
  if (!names.length) return alert(L('Það eru engar persónur í verkinu enn.', 'There are no characters in the play yet.'));
  const who = h('select', { class: 'bs-sel' }, ...names.map(n => h('option', { value: n }, n)));
  const mode = h('select', { class: 'bs-sel' }, h('option', { value: 'scenes' }, L('Atriðin sem þau eru í, heil', 'The scenes they are in, whole')), h('option', { value: 'cues' }, L('Bara stikkorð og eigin línur', 'Only cues and own lines')));
  const d = dialog(L('Hlutverk handa leikara', 'Sides for an actor'), [
    h('p', { class: 'bs-hint' }, L('Prentar bara það sem leikarinn þarf, með blaðsíðutölum úr öllu handritinu svo allir tali um sömu síðu. Línurnar þeirra eru merktar.', 'Prints only what the actor needs, with page numbers from the whole script so everyone talks about the same page. Their lines are marked.')),
    h('label', { class: 'bs-f' }, h('span', {}, L('Persóna', 'Character')), who),
    h('label', { class: 'bs-f' }, h('span', {}, L('Hvað', 'What')), mode),
  ], [h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => { d.close(); if (mode.value === 'cues') return printHTML(sidesHTML(SC, types, who.value, mode.value), SC.title + ' — ' + who.value);
    const doc = scriptDoc({ keep: sidesKeep(SC, types, who.value), hl: who.value, front: false });
    const cover = LX.frontPages({ title: SC.meta?.title || SC.title, credit: L('Hlutverk', 'Sides for'), author: who.value, draft: dateLong() }, [], LX.PAPER[doc.paper], { by: '', cast: '' });
    printHTML(LX.pagesHTML([...cover, ...doc.pages], doc.o), SC.title + ' — ' + who.value); } }, L('Prenta', 'Print')),
    h('button', { class: 'bs-btn', type: 'button', title: L('Á skjánum: línurnar þeirra faldar, hin birtast', 'On screen: their lines hidden, the others shown'), onclick: () => { d.close(); learn(who.value); } }, L('Læra línurnar', 'Learn the lines')),
    h('button', { class: 'bs-btn', type: 'button', title: L('Hlekkur sem leikarinn æfir línurnar sínar úr', 'A link the actor practises their lines from'), onclick: () => { d.close(); actorLinkDlg(who.value); } }, L('Hlekkur fyrir leikara', 'Link for the actor'))]);
}
const learn = who => { save(); openLearn({ sc: () => SC, types: () => ED.types(), touch, goto: goScript, who }); };
/* ── to readers as a Google Doc, and their comments back as [[notes]] on the lines (gdoc.js says how) ── */
function gdocDlg() {
  save();
  const st = h('p', { class: 'bs-hint' }), list = h('ul', { class: 'bs-gdoc__list' }), foot = h('div', { class: 'bs-row' });
  const when = t => t ? new Date(t).toLocaleDateString(LOC, { day: 'numeric', month: 'long' }) + ' ' + new Date(t).toTimeString().slice(0, 5) : '';
  const ensure = async () => {
    if (!drive.signedIn()) { await connect(); if (!drive.signedIn()) throw new Error(L('Það þarf að tengja Google Drive fyrst.', 'Google Drive needs connecting first.')); }
  };
  const busy = async (msg, fn) => { st.textContent = msg; foot.querySelectorAll('button').forEach(b => { b.disabled = true; }); try { await fn(); } catch (e) { st.textContent = L('Tókst ekki: ', 'Did not work: ') + ((e && e.message) || ''); console.warn('gdoc', e); paint(false); return; } paint(); };
  /** the new comments into the script: each at the end of its line */
  const bring = async () => {
    const all = await GD.fetchComments(drive, SC.gdoc.id);
    if (!all) { SC.gdoc.gone = true; touch(); return L('Skjalið finnst ekki lengur í Google Drive (því var eytt).', 'The Doc is no longer in Google Drive (it was deleted).'); }
    const placed = GD.place(SC.text, all, SC.gdoc.seen, L);
    SC.gdoc.seen = [...new Set([...(SC.gdoc.seen || []), ...all.map(c => c.id)])]; SC.gdoc.fetched = Date.now();
    if (!placed.length) { touch(); return L('Engar nýjar athugasemdir.', 'No new comments.'); }
    const orig = SC.text.split('\n');
    ED.replaceAll(GD.applyNotes(SC.text, placed, L)); touch();
    list.replaceChildren(...placed.map(p => h('li', {},
      h('b', {}, (p.c.who || L('Lesandi', 'Reader')) + ': '), p.c.text, p.c.replies.length ? h('small', {}, ` (+${p.c.replies.length})`) : null, ' ',
      p.line >= 0 ? h('button', { class: 'bs-link', type: 'button', onclick: () => { d.close(); show('script'); ED.goto(p.at + 1); } }, '→ ' + F.bare(orig[p.line] || '').slice(0, 40) + '…')
        : h('small', {}, L('— í lok handritsins (orðin fundust ekki)', '— at the end of the script (the words were not found)')))));
    return L(`${placed.length} ${placed.length % 10 === 1 && placed.length % 100 !== 11 ? 'athugasemd sett' : 'athugasemdir settar'} inn sem [[athugasemd]] á línurnar. ⌘Z tekur þær aftur.`, `${placed.length} comment${placed.length === 1 ? '' : 's'} put in as [[notes]] on the lines. ⌘Z takes them out again.`);
  };
  const make = async () => {
    await ensure();
    // the comments on the one before come in first, so none are left behind
    let pre = '';
    if (SC.gdoc && SC.gdoc.id && !SC.gdoc.gone) pre = await bring() + ' ';
    const name = `${SC.title || L('Án titils', 'Untitled')} — ${L('til yfirlestrar', 'for reading')} ${new Date().toISOString().slice(0, 10)}`;
    const parent = (SYNC && SYNC.book().root) || await drive.folder('Baksviðs');
    const r = await GD.send(drive, SC, { parent, name });
    SC.gdoc = { id: r.id, name: r.name || name, at: Date.now(), seen: [] }; touch();
    st.textContent = pre + L('Skjalið er tilbúið í Baksviðs-möppunni þinni.', 'The Doc is ready in your Baksviðs folder.');
    window.open(GD.docUrl(r.id), '_blank', 'noopener');
  };
  function paint(keep = true) {
    const g = SC.gdoc && !SC.gdoc.gone ? SC.gdoc : null;
    if (!keep) { } else if (!st.textContent) st.textContent = g ? L(`„${g.name}“, búið til ${when(g.at)}.`, `“${g.name}”, made ${when(g.at)}.`) + (g.fetched ? L(` Athugasemdir síðast sóttar ${when(g.fetched)}.`, ` Comments last fetched ${when(g.fetched)}.`) : '') : '';
    foot.replaceChildren(...(g ? [
      h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => busy(L('Sæki athugasemdir …', 'Fetching comments …'), async () => { await ensure(); st.textContent = await bring(); }) }, L('Sækja athugasemdir', 'Fetch the comments')),
      h('a', { class: 'bs-btn', href: GD.docUrl(g.id), target: '_blank', rel: 'noopener' }, L('Opna skjalið ↗', 'Open the Doc ↗')),
      h('button', { class: 'bs-btn', type: 'button', title: L('Nýtt skjal með textanum eins og hann er núna; athugasemdirnar á því gamla eru sóttar fyrst', 'A new Doc with the text as it is now; the comments on the old one are fetched first'), onclick: () => busy(L('Bý til nýtt skjal …', 'Making a new Doc …'), make) }, L('Nýtt skjal af textanum núna', 'A new Doc of the text now')),
    ] : [
      h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => busy(L('Bý til skjalið …', 'Making the Doc …'), make) }, L('Búa til Google Doc', 'Make a Google Doc')),
    ]));
  }
  const d = dialog(L('Til yfirlestrar í Google Docs', 'For reading in Google Docs'), [
    h('p', { class: 'bs-row' }, L('Handritið sem Google Doc. Þú deilir því með leikstjóra eða lesanda, þau skrifa athugasemdir, og þær koma hingað á réttu línurnar.', 'The script as a Google Doc. You share it with a director or a reader, they comment, and the comments come here onto the right lines.'),
      help(L('Skjalið fer í Baksviðs-möppuna í Google Drive. Deildu því úr Google Docs (Deila, efst til hægri) með þeim sem eiga að lesa, og leyfðu þeim að skrifa athugasemdir („Commenter“).', 'The Doc goes into the Baksviðs folder in Google Drive. Share it from Google Docs (Share, top right) with those who should read it, and let them comment (“Commenter”).'),
        L('„Sækja athugasemdir“ setur hverja athugasemd inn sem [[athugasemd]] aftast í línuna sem hún var gerð á, með nafni þess sem skrifaði og svörunum. Athugasemdir prentast aldrei; þú eyðir þeim þegar þú ert búin með þær. Hver athugasemd kemur bara einu sinni.', '“Fetch the comments” puts each comment in as a [[note]] at the end of the line it was made on, with the name of who wrote it and the replies. Notes never print; you delete them when you are done with them. Each comment comes in only once.'),
        L('Skrifaðu ekki í skjalið sjálft: handritið er hér. Breyttu handritinu og viltu að lesandinn sjái nýja textann? „Nýtt skjal af textanum núna“.', 'Don’t write in the Doc itself: the script is here. Changed the script and want the reader to see the new text? “A new Doc of the text now”.'))),
    st, list,
  ], [foot]);
  paint();
}

/* a link an actor practises their lines from, wherever they are (tinnatynes.com/linur/; linkshare.js says how) */
function actorLinkDlg(first) {
  save();
  const lines = SC.text.split('\n'), types = ED.types();
  const names = [...new Set(F.cast(lines, types).map(x => x.name))];
  if (!names.length) return alert(L('Það eru engar persónur í verkinu enn.', 'There are no characters in the play yet.'));
  const cast = (SC.reh && SC.reh.cast) || {};
  const who = h('select', { class: 'bs-sel', onchange: () => { actor.value = cast[who.value] || ''; make(); } }, ...names.map(n => h('option', { value: n, selected: n === first || null }, n)));
  const actor = h('input', { type: 'text', class: 'bs-in', value: cast[who.value] || '', placeholder: L('t.d. Guðrún Ósk', 'e.g. Sam Jones'), onchange: () => make() });
  const out = h('input', { type: 'text', class: 'bs-in bs-linkout', readonly: true, 'aria-label': L('Hlekkurinn', 'The link'), onfocus: e => e.target.select() });
  const info = h('p', { class: 'bs-hint' });
  let cur = null;
  async function make() {
    info.textContent = L('Bý til hlekkinn …', 'Making the link …'); cur = null; out.value = '';
    try {
      cur = await actorLink(SC, types, who.value, { actor: actor.value, lang: (SC.readLang || (EN ? 'en' : 'is')).slice(0, 2) === 'is' ? 'is' : 'en' });
      out.value = cur.url;
      info.textContent = L(`${cur.scenes} ${cur.scenes % 10 === 1 && cur.scenes % 100 !== 11 ? 'atriði' : 'atriði'}, ${cur.lines} ${cur.lines % 10 === 1 && cur.lines % 100 !== 11 ? 'lína' : 'línur'}.`, `${cur.scenes} scene${cur.scenes === 1 ? '' : 's'}, ${cur.lines} line${cur.lines === 1 ? '' : 's'}.`)
        + (cur.rehearsals ? L(` Með ${cur.rehearsals} ${cur.rehearsals % 10 === 1 && cur.rehearsals % 100 !== 11 ? 'æfingu' : 'æfingum'} úr Æfingum: hvenær á að mæta og hvaða atriði.`, ` With ${cur.rehearsals} rehearsal${cur.rehearsals === 1 ? '' : 's'} from Rehearsals: when to come and which scenes.`) : '')
        + (cur.size > 30000 ? L(' Hlekkurinn er langur: sendu hann í tölvupósti frekar en SMS.', ' The link is long: send it by email rather than text message.') : '');
    } catch (e) { info.textContent = L('Tókst ekki að búa til hlekkinn: ', 'Could not make the link: ') + ((e && e.message) || ''); }
  }
  const copy = h('button', { class: 'bs-btn is-main', type: 'button', onclick: async () => {
    if (!cur) return;
    try { await navigator.clipboard.writeText(cur.url); } catch { out.focus(); out.select(); document.execCommand('copy'); }
    copy.textContent = L('Afritað ✓', 'Copied ✓'); setTimeout(() => { copy.textContent = L('Afrita hlekkinn', 'Copy the link'); }, 1800);
  } }, L('Afrita hlekkinn', 'Copy the link'));
  const share = navigator.share ? h('button', { class: 'bs-btn', type: 'button', onclick: () => cur && navigator.share({ title: (SC.title || '') + ' — ' + who.value, text: L(`Línurnar þínar í ${SC.title || 'verkinu'}:`, `Your lines in ${SC.title || 'the play'}:`), url: cur.url }).catch(() => { }) }, L('Deila…', 'Share…')) : null;
  const look = h('button', { class: 'bs-btn', type: 'button', onclick: () => cur && window.open(cur.url, '_blank', 'noopener') }, L('Skoða eins og leikarinn', 'See it as the actor does'));
  dialog(L('Hlekkur fyrir leikara', 'A link for an actor'), [
    h('p', { class: 'bs-row' }, L('Leikarinn opnar hlekkinn og æfir línurnar sínar, hvar sem er.', 'The actor opens the link and practises their lines, anywhere.'),
      help(L('Hlekkurinn geymir sjálf atriðin sem persónan er í. Þau fara hvergi á vefinn: textinn er bara í hlekknum og hjá leikaranum.', 'The link holds the scenes the character is in. They are not put anywhere online: the text is only in the link and with the actor.'),
        L('Hver sem fær hlekkinn getur lesið þessi atriði, svo sendu hann bara leikaranum.', 'Anyone who gets the link can read those scenes, so send it only to the actor.'),
        L('Æfingar sem eru framundan í Sviðið → Æfingar fylgja með: hvenær leikarinn á að mæta og hvaða atriði verða æfð. Breytist planið, sendu nýjan hlekk.', 'Coming rehearsals from Stage → Rehearsals go along: when the actor should come and which scenes are rehearsed. If the plan changes, send a new link.'),
        L('Breytirðu handritinu, búðu þá til nýjan hlekk og sendu hann. Það sem leikarinn hefur merkt sem kunnugt helst þar sem línurnar eru eins.', 'If you change the script, make a new link and send it. What the actor has marked as known stays where the lines are the same.'))),
    h('label', { class: 'bs-f' }, h('span', {}, L('Persóna', 'Character')), who),
    h('label', { class: 'bs-f' }, h('span', {}, L('Leikari (sést á síðunni)', 'Actor (shown on the page)')), actor),
    out, info,
  ], [copy, share, look].filter(Boolean));
  make();
}
/* a new password for the door, with a code from Gunnar (gate.js codeForm, door.js) */
function passwordDlg() {
  const had = locked();
  const d = dialog(had ? L('Skipta um lykilorð', 'Change the password') : L('Setja lykilorð', 'Set a password'), [
    h('p', { class: 'bs-row' }, had ? L('Nýja lykilorðið gildir á öllum tækjum; það gamla hættir að virka.', 'The new password works on every device; the old one stops working.') : L('Þá spyr Baksviðs um lykilorð áður en nokkuð sést.', 'Then Baksviðs asks for a password before anything shows.'),
      help(L('Giggi fær 6 stafa kóða í símann sinn. Kóðinn sannar að þetta sért þú, svo enginn annar getur skipt um lykilorðið.', 'Giggi gets a 6-digit code on his phone. The code proves it is you, so nobody else can change the password.'),
        L('Lykilorðið sjálft fer hvergi: tölvan þín býr til lásinn og bara hann er sendur. Verkin þín eru aldrei á vefnum, bara í vafranum og Drive.', 'The password itself goes nowhere: your computer makes the lock and only that is sent. Your works are never on the website, only in the browser and Drive.'),
        L('Tölvur sem mundu gamla lykilorðið biðja um það nýja næst þegar Baksviðs opnast.', 'Computers that remembered the old password ask for the new one next time Baksviðs opens.'))),
    codeForm({ fresh: !had, onDone: () => { d.close(); status(L('Nýja lykilorðið er vistað. Það gildir á öllum tækjum eftir um mínútu.', 'The new password is saved. It works on every device in about a minute.'), 'is-ok'); } }),
  ], [], 'bs-dlg--narrow');
  d.querySelector('input')?.focus();
}
function moreMenu(btn) {
  // on a computer each category is one line and its choices pop out beside it; on a phone every
  // category is a box of its own, one below the other
  const FLY = !NARROW.matches;
  let wait = 0, openCat = null;
  const close = () => { clearTimeout(wait); m.remove(); removeEventListener('pointerdown', out, true); removeEventListener('resize', close); };
  const out = e => { if (!m.contains(e.target) && !btn.contains(e.target)) close(); };
  if ($('.bs-menu')) { $('.bs-menu').dispatchEvent(new Event('bs:close')); return; }
  drawer(false);
  const item = (label, fn, sub) => h('button', { type: 'button', role: 'menuitem', onclick: () => { close(); fn(); } }, h('span', {}, label), sub ? h('small', {}, sub) : null);
  const list = [
    item((document.body.classList.contains('is-asking') ? '✓ ' : '') + L('Spyrja', 'Ask'), () => { if (prefs.room !== 'handrit') setRoom('handrit'); ASK.toggle(); }, L('spurningar um verkið, aldrei svör', 'questions about the play, never answers')),
    item(L('Útgáfur…', 'Versions…'), () => { if (prefs.room !== 'handrit') setRoom('handrit'); versionsDlg(); }, L('geyma, bera saman, sækja eldri', 'keep, compare, bring back an older one')),
    item(EN ? 'Íslenska' : 'English', async () => { await save(); setLang(EN ? 'is' : 'en'); }, EN ? 'skipta yfir á íslensku' : 'show Baksviðs in English'),
    { cat: L('Handritið', 'The script') },
    item(L('Titilsíða…', 'Title page…'), titleDlg),
    item(L('Finna og skipta út…', 'Find and replace…'), () => { show('script'); ED.find(); }, '⌘F'),
    item((SC.sceneNums ? '✓ ' : '') + L('Númer atriða', 'Scene numbers'), () => { SC.sceneNums = !SC.sceneNums; touch(); paging(); renderOutline(); }, L('á spássíunni og á prenti', 'in the margin and in print')),
    SC.sceneNums ? (F.lockedNumbers(SC.text)
      ? item(L('Opna númer atriða…', 'Unlock scene numbers…'), unlockNumbers, L('þau raðast aftur 1, 2, 3 …', 'they run 1, 2, 3 … again'))
      : item(L('Læsa númerum atriða', 'Lock scene numbers'), lockNumbers, L('ný atriði fá 12A, 12B …', 'new scenes get 12A, 12B …'))) : null,
    item(L('Afgangar…', 'Scraps…') + ((SC.scraps || []).length ? ` (${SC.scraps.length})` : ''), scrapsDlg, L('það sem þú klipptir út, geymt', 'what you cut, kept')),
    item(L('Samlestur: lesið upphátt', 'Table read: read aloud'), () => { show('script'); openTableRead({ sc: () => SC, types: () => ED.types(), touch, goto: l => ED.goto(l), cursor: () => lineNow }); }, L('rödd fyrir hverja persónu, og tíminn', 'a voice per character, and the time')),
    { cat: L('Síður og prentun', 'Pages and printing') },
    item(L('Skoða síðurnar', 'See the pages'), previewPages, L('eins og þær prentast', 'as they will print')),
    item(L('Fara á síðu…', 'Go to page…'), goPageDlg, '⌘⌥G'),
    item(L('Prenta eða vista PDF…', 'Print or save a PDF…'), () => printDlg(), L('⌘P prentar strax · pappír, vatnsmerki', '⌘P prints at once · paper, watermark')),
    item(L('Prenta með ljósa- og hljóðmerkjum…', 'Print with light and sound cues…'), () => printDlg({ cues: true }), L('eintak sýningarstjórans', 'the stage manager’s copy')),
    { cat: L('Leikhópurinn', 'The company') },
    item(L('Hlutverk handa leikara…', 'Sides for an actor…'), sidesDlg, L('bara þeirra atriði', 'only their scenes')),
    item(L('Læra línurnar…', 'Learn the lines…'), () => learn(), L('þínar faldar, hin birtast', 'yours hidden, the others shown')),
    item(L('Hlekkur fyrir leikara…', 'A link for an actor…'), () => actorLinkDlg(), L('æfir línurnar sínar hvar sem er', 'practises their lines anywhere')),
    drive.configured() ? item((drive.calWanted() ? '✓ ' : '') + L('Google dagatal…', 'Google Calendar…'), calDlg, L('æfingar og skilafrestir, með áminningu', 'rehearsals and deadlines, with reminders')) : null,
    ...(SYNC ? [item(L('Til yfirlestrar í Google Docs…', 'For reading in Google Docs…'), gdocDlg, SC.gdoc && !SC.gdoc.gone ? L('sækja athugasemdirnar', 'fetch the comments') : L('lesandinn skrifar athugasemdir, þær koma hingað', 'the reader comments, the comments come here'))] : []),
    item(L('Skýrslur…', 'Reports…'), reportsDlg, L('atriðin og persónurnar, eins og í Final Draft', 'scenes and characters, as in Final Draft')),
    item(L('Leikskrá…', 'Programme…'), () => programmeDlg(SC, { types: ED.types(), touch, print: (html, t) => printHTML(html, t) }), L('persónur, leikendur, aðstandendur, hljóðin', 'characters, cast, team, the sounds')),
    { cat: L('Vefurinn þinn', 'Your website') },
    item(L('Atriðið sem drög fyrir vefinn…', 'This scene as a draft for the website…'), sceneToPost, L('bíður í /admin, ekkert birtist', 'waits in /admin, nothing is published')),
    { cat: L('Skrár og afrit', 'Files and backups') },
    item(L('Sækja sem .fountain', 'Download as .fountain'), () => download(fileName('.fountain'), F.toFountain(SC.text, { ...(SC.meta || {}), title: SC.meta?.title || SC.title })), L('opnast í Highland, Final Draft …', 'opens in Highland, Final Draft …')),
    item(L('Sækja sem Final Draft (.fdx)', 'Download as Final Draft (.fdx)'), fdxOut, L('ljósa- og hljóðmerki fylgja ekki', 'light and sound cues stay here')),
    item(L('Opna .fountain- eða .fdx-skrá…', 'Open a .fountain or .fdx file…'), () => $('#bsFile').click(), L('verður nýtt verk', 'becomes a new work')),
    ...(SYNC ? [
      drive.signedIn() || localStorage.getItem('bs.driveOn')
        ? item(L('Opna möppuna í Google Drive', 'Open the folder in Google Drive'), () => { const r = SYNC.book().root; r ? window.open(drive.folderUrl(r), '_blank', 'noopener') : connect(); }, L('Baksviðs-mappan þín', 'your Baksviðs folder'))
        : item(L('Tengja Google Drive', 'Connect Google Drive'), connect, L('allt geymt líka í Drive-inu þínu', 'everything kept in your Drive too')),
      localStorage.getItem('bs.driveOn') ? item(L('Aftengja Google Drive', 'Disconnect Google Drive'), () => {
        if (!confirm(L('Aftengja Drive á þessari tölvu? Ekkert er tekið úr Drive og ekkert af þessari tölvu; það hættir bara að samstilla hér þar til þú tengir aftur.', 'Disconnect Drive on this computer? Nothing is taken out of Drive or off this computer; it just stops syncing here until you connect again.'))) return;
        drive.signOut(); localStorage.removeItem('bs.driveOn'); localStorage.removeItem('bs.pending'); pending = false; driveState('off');
      }) : null,
      ] : []),
    MEM ? item(L('Minnið…', 'The memory…'), memDlg, memLine()) : null,
    item(L('Taka afrit af öllu', 'Back up everything'), async () => download('baksvid-afrit-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(await dump()), 'application/json'), L('ein skrá með öllum verkum og útgáfum', 'one file with every work and version')),
    item(L('Setja inn afrit…', 'Restore a backup…'), () => $('#bsBackup').click()),
    { cat: L('Á skjánum', 'On screen') },
    item(L('Letur: ', 'Font: ') + (EN ? { ritvel: 'Typewriter', bok: 'Book', hreint: 'Clean' } : { ritvel: 'Ritvél', bok: 'Bók', hreint: 'Hreint' })[prefs.font], () => { prefs.font = { ritvel: 'bok', bok: 'hreint', hreint: 'ritvel' }[prefs.font]; savePrefs(); applyPrefs(); }),
    item((prefs.typewriter ? '✓ ' : '') + L('Ritvélarskrun', 'Typewriter scrolling'), () => { prefs.typewriter = !prefs.typewriter; savePrefs(); ED.typewriter(prefs.typewriter); }, L('línan sem þú skrifar er alltaf í miðjunni', 'the line you write stays in the middle')),
    item((prefs.dark ? '✓ ' : '') + L('Dökk síða', 'Dark page'), () => { prefs.dark = !prefs.dark; savePrefs(); applyPrefs(); }),
    NARROW.matches ? item(L('Hnapparnir neðst…', 'The buttons at the bottom…'), () => dockDlg(), L('veldu hvað er í stikunni', 'choose what is in the bar')) : null,
    { cat: L('Annað', 'Other') },
    item(L('Hætta í dag…', 'Stop for today…'), stopDay, L('hvar þú hættir, og ein spurning heim', 'where you stopped, and one question home')),
    item(L('Flýtilyklar og hjálp', 'Shortcuts and help'), helpDlg, '?'),
    item(L('Yfirferð um Baksviðs', 'A walk through Baksviðs'), () => tour(), L('stutta kynningin aftur', 'the short tour again')),
    item(L('Henda þessu verki', 'Throw this work away'), () => trashWork(SC.id)),
    item(locked() ? L('Skipta um lykilorð…', 'Change the password…') : L('Setja lykilorð…', 'Set a password…'), passwordDlg, L('með kóða frá Gigga', 'with a code from Giggi')),
    locked() ? item(L('Læsa Baksviðs', 'Lock Baksviðs'), async () => { await save(); lockAgain(); }, L('lykilorðið næst þegar opnað er', 'the password next time it opens')) : null];
  const groups = [{ label: '', items: [] }];
  for (const x of list) { if (!x) continue; if (x.cat) groups.push({ label: x.cat, items: [] }); else groups[groups.length - 1].items.push(x); }
  const m = h('div', { class: 'bs-menu' + (FLY ? ' is-fly' : ''), role: 'menu' }, h('div', { class: 'bs-menu__top', role: 'none' }, ...groups[0].items),
    ...groups.slice(1).map(g => {
      const id = 'bsMenu-' + groups.indexOf(g);
      if (!FLY) return h('div', { class: 'bs-menu__box', role: 'group', 'aria-labelledby': id }, h('p', { class: 'bs-menu__g', id }, g.label), ...g.items);
      const sub = h('div', { class: 'bs-menu__sub', role: 'menu', 'aria-labelledby': id }, ...g.items);
      const cat = h('button', { type: 'button', class: 'bs-menu__cat', id, role: 'menuitem', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => fly(cat) }, h('span', {}, g.label), h('i', { 'aria-hidden': 'true' }, '›'));
      cat.sub = sub; sub.cat = cat;
      // crossing other categories on the way to the open one's choices must not swap them: a short wait
      cat.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse') return; clearTimeout(wait); wait = setTimeout(() => fly(cat), openCat ? 170 : 40); });
      sub.addEventListener('pointerenter', () => clearTimeout(wait));
      return h('div', { role: 'none' }, cat, sub);
    }));
  function fly(cat) {
    clearTimeout(wait);
    if (cat === openCat || !m.isConnected) return;
    if (openCat) { openCat.sub.classList.remove('is-open'); openCat.setAttribute('aria-expanded', 'false'); }
    openCat = cat; if (!cat) return;
    const s = cat.sub, mr = m.getBoundingClientRect(), cr = cat.getBoundingClientRect();
    s.classList.add('is-open'); cat.setAttribute('aria-expanded', 'true');
    s.style.right = innerWidth - mr.left + 4 + 'px';
    s.style.top = Math.max(8, Math.min(cr.top - 7, innerHeight - s.offsetHeight - 12)) + 'px';
  }
  if (FLY) {
    m.querySelector('.bs-menu__top').addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && openCat) { clearTimeout(wait); wait = setTimeout(() => fly(null), 170); } });
    addEventListener('resize', close);
  }
  const r = btn.getBoundingClientRect();
  m.style.top = r.bottom + 6 + 'px'; m.style.right = Math.max(8, innerWidth - r.right) + 'px';
  // a long menu scrolls inside itself instead of running off the bottom of the screen
  m.style.maxHeight = `calc(100dvh - ${Math.round(r.bottom + 6 + 12)}px)`;
  document.body.append(m);
  m.addEventListener('bs:close', close);
  addEventListener('pointerdown', out, true);
  // the keyboard: arrows move, Escape closes and goes back to the button
  const all = () => [...m.querySelectorAll('button[role=menuitem]')].filter(b => b.closest('.bs-menu__sub') === (document.activeElement?.closest('.bs-menu__sub') || null));
  btn.setAttribute('aria-expanded', 'true');
  const shut = close; m.addEventListener('keydown', e => {
    const b = all(), i = b.indexOf(document.activeElement);
    const sub = document.activeElement?.closest('.bs-menu__sub'), cat = document.activeElement?.sub && document.activeElement;
    // into a category and back out (the choices sit to its left, so either arrow will do)
    if (cat && ['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) { e.preventDefault(); fly(cat); cat.sub.querySelector('button')?.focus(); return; }
    if (sub && ['ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) { e.preventDefault(); sub.cat.focus(); fly(null); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); b[e.key === 'Home' ? 0 : b.length - 1].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); shut(); btn.focus(); }
  });
  new MutationObserver((_, o) => { if (!m.isConnected) { btn.setAttribute('aria-expanded', 'false'); o.disconnect(); } }).observe(document.body, { childList: true });
  if (matchMedia('(hover: none)').matches === false) setTimeout(() => all()[0]?.focus({ preventScroll: true }), 0);
}
/* ── Google Drive: this computer writes, Drive keeps (drive.js, sync.js) ──
   One small round button, the sync sign: green when there is nothing for her to do (spinning while
   it sends), red with a word beside it when Drive needs her. Google's pass lasts an hour and only a
   click can get a new one, so:
     · her next click anywhere renews it, ten minutes before it runs out or any time after;
     · what she has changed since the last round in Drive is remembered (bs.pending, survives a
       reload), so the red says "not in Drive yet" until it is;
     · going to another window or tab sends it, and closing the page with something not yet in
       Drive asks the browser to stop and check first. */
let SYNC = null, DSTATE = 'off';

/* ── MINNIÐ: everything she makes is also copied to a private place on GitHub (memory.js, service/) ── */
let MEM = null, memDirty = false, memTold = false;
function memLine(st = MEM ? MEM.state() : {}) {
  if (st.busy) return L('geymi núna…', 'keeping it now…');
  if (st.err === 'pw') return L('bíður eftir lykilorðinu', 'waits for the password');
  if (st.err === 'offline') return L('bíður eftir netinu', 'waits for the internet');
  if (st.err) return L('náði ekki sambandi síðast', 'could not reach it last time');
  return st.at ? L('allt geymt ', 'all kept ') + when(st.at) : L('fer af stað eftir smástund', 'starts in a moment');
}
function memState(st) {
  if (!st.busy && !st.err) memDirty = false;
  // a device that has her password-lock but not the key yet: say so once, gently
  if (st.err === 'pw' && !memTold) { memTold = true; status(L('Minnið bíður: sláðu inn lykilorðið einu sinni (⋯ → Minnið)', 'The memory waits: type the password once (⋯ → Memory)')); }
  const d = $('#bsMemNow'); if (d) d.textContent = memLine(st);
}
async function bringBack(j) {
  const n = await restore(j);
  ALL = await scripts.all(); renderList();
  if (ROOMSX && ROOMSX.reload) ROOMSX.reload();
  return n;
}
function memDlg() {
  const st = MEM.state();
  const now = h('p', { class: 'bs-hint', id: 'bsMemNow' }, memLine(st));
  const out = h('p', { class: 'bs-hint', 'aria-live': 'polite' });
  const pwBox = st.err === 'pw' || memoryKey() === null ? (() => {
    const pw = h('input', { type: 'password', class: 'bs-in', autocomplete: 'current-password', placeholder: L('Lykilorðið', 'The password') });
    return h('form', { class: 'bs-row', onsubmit: async e => {
      e.preventDefault(); out.textContent = '…';
      if (await opens(pw.value, theLock())) { out.textContent = L('Komið. Minnið tekur við.', 'Done. The memory takes over.'); pwBox.remove(); MEM.now(); }
      else out.textContent = L('Ekki rétt lykilorð.', 'Not the right password.');
    } }, pw, h('button', { class: 'bs-btn is-main', type: 'submit' }, L('Opna minnið', 'Open the memory')));
  })() : null;
  const body = h('div', { class: 'bs-memdlg' },
    h('p', {}, L('Allt sem þú skrifar og safnar hér, verk, útgáfur, hugmyndir, myndir, hljóð og dagbók, er líka geymt jafnóðum á lokuðum stað hjá Gigga á GitHub. Þó tölva eða sími týnist eða eyðist týnist ekkert. Eldri gerðir geymast líka, svo hægt er að finna aftur það sem var skrifað yfir.',
      'Everything you write and gather here, works, versions, ideas, pictures, sounds and the diary, is also kept as you go in a private place of Giggi’s on GitHub. If a computer or phone is lost or wiped, nothing is lost. Older states are kept too, so what was written over can be found again.')),
    h('p', {}, L('Bara þú og Giggi komist þangað. Sýnisverkið fer ekki þangað.', 'Only you and Giggi can get there. The demo play is not kept there.')),
    now, pwBox, out);
  dialog(L('Minnið', 'The memory'), body, [
    h('button', { class: 'bs-btn', type: 'button', onclick: async () => {
      if (!confirm(L('Sækja það sem er í minninu hingað? Ekkert hér er tekið burt eða skrifað yfir með eldra: bara því bætt við sem vantar eða er nýrra.', 'Bring what is in the memory here? Nothing here is removed or covered with something older: only what is missing or newer is added.'))) return;
      try { out.textContent = '…'; const j = await MEM.fetchAll((i, n) => { out.textContent = `${i} / ${n}`; }); const n = await bringBack(j); out.textContent = n ? L(`${n} sótt.`, `${n} brought back.`) : L('Allt var þegar hér.', 'Everything was already here.'); }
      catch (e) { out.textContent = e.pw ? L('Sláðu fyrst inn lykilorðið.', 'Type the password first.') : L('Náði ekki í minnið: ', 'Could not reach the memory: ') + e.message; }
    } }, L('Sækja úr minninu…', 'Bring back from the memory…')),
    h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => { MEM.now(); now.textContent = memLine({ busy: true }); } }, L('Geyma núna', 'Keep it now'))]);
}
const driveOn = () => !!localStorage.getItem('bs.driveOn');
let pending = localStorage.getItem('bs.pending') === '1', pendSeq = 0, roundSeq = -1;
function changed(ms) {
  if (MEM) { memDirty = true; MEM.soon(); }
  if (!SYNC) return;
  pendSeq++;
  if (driveOn() && !pending) { pending = true; localStorage.setItem('bs.pending', '1'); }
  driveState(DSTATE);
  // leaving the window (or a phone going to sleep): no waiting for the typing to settle
  if (drive.signedIn()) SYNC.soon(document.hidden ? 0 : ms);
}
function driveState(st, err) {
  DSTATE = st;
  const b = $('#bsDrive'); if (!b) return;
  // green only while the pass is good: a pass that ran out since the last round is red at once
  if ((st === 'off' || st === 'ok') && driveOn() && !drive.signedIn()) st = 'auth';
  const last = SYNC && SYNC.book().last;
  const at = last ? new Date(last).toTimeString().slice(0, 5) : '';
  const T = {
    off: [L('Drive', 'Drive'), L('Tengja Google Drive: þá er allt líka geymt í Drive-inu þínu', 'Connect Google Drive: then everything is kept in your Drive too')],
    auth: [pending ? L('Ekki í Drive enn', 'Not in Drive yet') : L('Tengja Drive', 'Connect Drive'),
      L('Tengingin við Drive rann út (Google lætur hana gilda í klukkutíma). Smelltu hér, eða hvar sem er á síðunni, og hún tengist aftur. Allt er vistað á þessari tölvu á meðan', 'The connection to Drive ran out (Google lets it last an hour). Click here, or anywhere on the page, and it connects again. Everything is saved on this computer meanwhile')
      + (pending ? L(', og það sem bíður fer í Drive um leið.', ', and what is waiting goes to Drive straight away.') : '.')],
    busy: ['', L('Sendi í Google Drive …', 'Sending to Google Drive …')],
    ok: ['', L('Allt komið í Drive', 'Everything is in Drive') + (at ? L(' — síðast kl. ', ' — last at ') + at : '') + L('. Ekkert sem þú þarft að gera.', '. Nothing for you to do.')],
    error: [L('Drive: villa', 'Drive: error'), L('Tókst ekki að senda í Drive: ', 'Could not send to Drive: ') + ((err && err.message) || L('óþekkt villa', 'unknown error')) + L('. Allt er vistað á þessari tölvu. Smelltu til að reyna aftur.', '. Everything is saved on this computer. Click to try again.')],
  }[st];
  b.querySelector('.bs-drive__t').textContent = T[0]; b.title = T[1]; b.setAttribute('aria-label', T[1]); b.dataset.state = st;
  document.body.classList.toggle('is-drivebad', st === 'auth' || st === 'error');
}
let connecting = null, quietUntil = 0;
function connect({ quiet = false } = {}) {
  if (connecting) return connecting;
  connecting = (async () => {
    try {
      await drive.signIn({ again: driveOn() });
      localStorage.setItem('bs.driveOn', '1');
      await SYNC.now();
    } catch (e) {
      // a renewal on a passing click that did not go through: the red button says so, and the
      // passing clicks leave it alone for two minutes (the button itself always tries)
      if (quiet) { quietUntil = Date.now() + 120e3; driveState(drive.signedIn() ? 'error' : 'auth', e); }
      else if (e && e.name !== 'AuthError') { driveState(drive.signedIn() ? 'error' : 'off', e); console.warn(e); }
    } finally { connecting = null; }
  })();
  return connecting;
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
const SYNC_ICON = '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20.5V16h-4.5"/></svg>';
function setupDrive() {
  if (!drive.configured()) return;
  SYNC = createSync({
    api: drive, store: { scripts, versions, items, media },
    book: { get: () => { try { return JSON.parse(localStorage.getItem('bs.sync') || 'null'); } catch { return null; } }, set: b => localStorage.setItem('bs.sync', JSON.stringify(b)) },
    onChange: ids => fromDrive(ids),
    onState: (st, e) => {
      if (st === 'busy') roundSeq = pendSeq;
      // in Drive: unless she changed something while it was sending (then the next round takes it)
      if (st === 'ok' && roundSeq === pendSeq) { pending = false; localStorage.removeItem('bs.pending'); }
      driveState(st, e); if (st === 'error') console.warn('Drive', e);
      if (st === 'ok') calSoon();
    },
  });
  const b = h('button', { class: 'bs-drive mono', id: 'bsDrive', type: 'button', onclick: () => drive.signedIn() ? SYNC.now().catch(() => { }) : connect() },
    h('i', { 'aria-hidden': 'true', html: SYNC_ICON }), h('span', { class: 'bs-drive__t' }));
  $('#bsFocus').before(b);
  driveState('off');
  drive.prepare();
  // her next click renews the pass (a click is the only thing Google's window may open from)
  document.addEventListener('click', e => {
    if (!driveOn() || connecting || e.target.closest('#bsDrive') || Date.now() < quietUntil) return;
    if (!drive.signedIn() || drive.expiresIn() < 10 * 60e3) connect({ quiet: true });
  }, true);
  // the rhythm: at the start, when she comes back to the window, and every minute while it is open
  const tick = () => { if (drive.signedIn() && !document.hidden) SYNC.now().catch(() => { }); else if (driveOn() && !drive.signedIn()) driveState('auth'); };
  if (drive.signedIn()) setTimeout(tick, 400);
  addEventListener('focus', tick);
  // leaving the window: what is waiting goes now, not in a minute
  document.addEventListener('visibilitychange', async () => {
    if (!document.hidden) return tick();
    await save(); if (ROOMSX) ROOMSX.flush();
    if (pending && drive.signedIn()) SYNC.now().catch(() => { });
  });
  // closing the page with something not yet in Drive: the browser asks her first
  addEventListener('beforeunload', e => { if (pending && driveOn()) { if (drive.signedIn()) SYNC.now().catch(() => { }); e.preventDefault(); e.returnValue = ''; } });
  setInterval(tick, 60e3);
}

/* ── Google Calendar: rehearsals and deadlines in a "Baksviðs" calendar of her own (gcal.js says how) ── */
/** what the stage needs of a work to plan a day: its lines, scenes, names and who is in which scene */
function workData(sc) {
  const lines = (sc.text || '').split('\n'), types = sc.id === SC?.id ? ED.types() : F.classify(lines);
  const scenes = scenesOf(lines, types), names = namesOf(lines, types, sc);
  return { sc, lines, types, scenes, names, presence: presence(lines, types, names, scenes) };
}
const calOpts = () => { try { return JSON.parse(localStorage.getItem('bs.calOpts') || '{}'); } catch { return {}; } };
async function calList() {
  const works = ALL.filter(s => !s.trashed && !s.demo).map(s => s.id === SC?.id ? SC : s).filter(sc => sc.reh && (sc.reh.days || []).some(d => d.date)).map(sc => {
    let d = null;
    const data = () => d || (d = workData(sc));
    return { sc, mail: (sc.reh && sc.reh.mail) || {}, schedule: day => { const x = daySchedule(data(), day); return { rows: x.rows.map(r => ({ title: r.s.title || L('Atriði', 'Scene'), from: r.from })), calls: x.calls }; } };
  });
  return GC.wanted({ works, subs: (await items.all('sub')).filter(x => !x.demo), L, opts: calOpts(), titleOf: id => { const w = id === SC?.id ? SC : ALL.find(s => s.id === id); return w ? w.title || L('Án titils', 'Untitled') : id; } });
}
let calTimer = 0, calBusy = null;
function calSoon(ms = 1500) { clearTimeout(calTimer); calTimer = setTimeout(() => calNow().catch(() => { }), ms); }
/** sends what changed (nothing, when nothing did); `force` sends even an unchanged set (after she deleted things in Google) */
async function calNow({ force = false } = {}) {
  if (!drive.calWanted() || !drive.calGranted()) return null;
  if (calBusy) return calBusy;
  calBusy = (async () => {
    try {
      await save(); if (ROOMSX && ROOMSX.flush) await ROOMSX.flush();
      const list = await calList(), fp = GC.fingerprint(list);
      if (!force && localStorage.getItem('bs.calFp') === fp) return null;
      const r = await GC.push({ api: drive, list,
        getCal: async () => (await items.get('gcal'))?.cal || '',
        setCal: async cal => { await items.put({ id: 'gcal', kind: 'gcal', cal, updated: Date.now() }); changed(2000); } });
      localStorage.setItem('bs.calFp', fp);
      localStorage.setItem('bs.calLast', JSON.stringify({ at: Date.now(), n: list.length }));
      localStorage.removeItem('bs.calErr');
      if (r.made || r.changed || r.removed) status(L('Google dagatal: ', 'Google Calendar: ') + [r.made && L(`${r.made} bætt við`, `${r.made} added`), r.changed && L(`${r.changed} breytt`, `${r.changed} changed`), r.removed && L(`${r.removed} tekið út`, `${r.removed} removed`), r.invited && L(`boð send vegna ${r.invited} ${r.invited % 10 === 1 && r.invited % 100 !== 11 ? 'æfingar' : 'æfinga'}`, `invites sent for ${r.invited} rehearsal${r.invited === 1 ? '' : 's'}`)].filter(Boolean).join(', '), 'is-ok');
      return r;
    } catch (e) {
      localStorage.setItem('bs.calErr', (e && e.message) || 'villa'); console.warn('Calendar', e); throw e;
    } finally { calBusy = null; }
  })();
  return calBusy;
}
const DEMO_NO_CAL = () => L('Netföngin eru bara í sýnisverkinu. Sýnisverkið fer aldrei í Google dagatalið (það eru ekki alvöru æfingar), svo þaðan fara engin boð. Prófaðu í þínu eigin verki: búðu til æfingadag, skrifaðu netfangið við leikarann og smelltu á „✉ Senda boð“.', 'The emails are only in the demo play. The demo never goes into Google Calendar (they are not real rehearsals), so no invites go from it. Try it in a work of your own: add a rehearsal day, put the email beside the actor and click “✉ Send invites”.');
/* ── invites from Stage → Rehearsals: who is called to the coming rehearsals, who has an email, who has answered ── */
async function inviteDlg() {
  await save();
  const body = h('div', { class: 'bs-inv' }), foot = h('div', { class: 'bs-row' }), st = h('p', { class: 'bs-hint', role: 'status' });
  const dlg = dialog(L('Boð til leikhópsins', 'Invites to the cast'), [body, st], [foot]);
  const ANS = { accepted: ['✓', L('kemur', 'coming'), 'is-yes'], declined: ['✕', L('kemst ekki', 'can’t come'), 'is-no'], tentative: ['?', L('kannski', 'maybe'), 'is-maybe'], needsAction: ['…', L('hefur ekki svarað', 'no answer yet'), ''] };
  const connected = () => drive.calWanted() && drive.calGranted();
  const draw = async () => {
    if (SC.demo) {
      fill(body, h('p', {}, L('Þetta er sýnisverkið. Það fer aldrei í Google dagatalið, því æfingarnar í því eru ekki alvöru æfingar, svo héðan fara engin boð.', 'This is the demo play. It never goes into Google Calendar, because its rehearsals are not real ones, so no invites go from here.')),
        h('p', {}, L('Í þínu eigin verki: skrifaðu netföngin við hliðina á leikurunum undir „Hver leikur hvern“, búðu til æfingadag og veldu atriðin, og smelltu svo hér á „✉ Senda boð“.', 'In a work of your own: put the emails beside the actors under “Who plays whom”, add a rehearsal day and choose its scenes, then click “✉ Send invites” here.')));
      return fill(foot, h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => dlg.close() }, L('Í lagi', 'OK')));
    }
    const reh = SC.reh || { days: [], cast: {} }, mail = reh.mail || {}, today = new Date().toISOString().slice(0, 10);
    const data = workData(SC);
    const days = (reh.days || []).filter(x => x.date && x.date >= today && (x.scenes || []).length).map(day => ({ day, calls: Object.keys(daySchedule(data, day).calls) }));
    let ans = new Map();
    if (connected()) try { ans = await GC.answers({ api: drive, cal: (await items.get('gcal'))?.cal || '' }); } catch { }
    const withMail = new Set(days.flatMap(x => x.calls).filter(p => GC.okMail((mail[p] || '').trim())));
    const without = [...new Set(days.flatMap(x => x.calls).filter(p => !withMail.has(p)))];
    const on = calOpts().invite === true;
    fill(body,
      h('p', {}, L('Hver leikari fær boð í tölvupósti, frá netfanginu þínu, um þær æfingar sem hann er boðaður á. Æfingin fer í dagatalið hans, með tímanum sem hann á að mæta og atriðunum. Hann svarar já eða nei, og svarið sést hér.', 'Each actor gets an invite by email, from your address, for the rehearsals they are called to. The rehearsal goes into their calendar, with when to come and the scenes. They answer yes or no, and the answer shows here.')),
      days.length ? h('ul', { class: 'bs-inv__days' }, ...days.map(({ day, calls }) => {
        const got = ans.get(GC.eventId(`reh:${SC.id}:${day.id}`)) || [];
        return h('li', {}, h('b', {}, dateLong(new Date(day.date + 'T12:00')) + ' · ' + (day.from || '10:00') + '–' + (day.to || '14:00') + (day.place ? ' · ' + day.place : '')),
          h('div', { class: 'bs-inv__people' }, ...calls.map(p => {
            const m = (mail[p] || '').trim().toLowerCase(), a = m && got.find(x => x.email === m);
            const [sym, word, cls] = !GC.okMail(m) ? ['—', L('ekkert netfang', 'no email'), 'is-none'] : a ? ANS[a.answer] || ANS.needsAction : ['○', on ? L('fær boð næst', 'invited next') : L('ekki boðið enn', 'not invited yet'), ''];
            return h('span', { class: 'bs-inv__p ' + cls, title: m || '' }, h('span', { 'aria-hidden': 'true' }, sym + ' '), p, h('small', {}, ' · ' + word));
          })));
      })) : h('p', { class: 'bs-empty' }, L('Engar æfingar framundan með atriðum. Bættu við æfingadegi og veldu atriðin sem á að æfa; þá sést hverjir eru boðaðir.', 'No coming rehearsals with scenes. Add a rehearsal day and choose the scenes to rehearse; then it shows who is called.')),
      without.length ? h('p', { class: 'bs-hint' }, L('Vantar netfang: ', 'No email for: ') + without.join(', ') + L('. Skrifaðu það við hliðina á leikaranum undir „Hver leikur hvern“.', '. Put it beside the actor under “Who plays whom”.')) : null,
      on ? h('p', { class: 'bs-hint' }, L('Boðin eru á. Breytirðu degi, tíma, stað eða hverjir eru boðaðir fá leikararnir tölvupóst um það sjálfkrafa; ný röð atriða uppfærist í dagatalinu þeirra án pósts.', 'Invites are on. Change a day, the hours, the place or who is called and the actors are emailed about it automatically; a new scene order updates in their calendar without an email.')) : null);
    const btns = [];
    if (!connected()) btns.push(h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => run(async () => {
      localStorage.setItem('bs.calOn', '1'); await connect();
      if (!drive.calGranted()) { localStorage.removeItem('bs.calOn'); throw new Error(L('Aðgangur að dagatalinu var ekki veittur', 'Access to the calendar was not given')); }
      localStorage.removeItem('bs.calFp'); await calNow({ force: true }); return L('Google dagatal er tengt.', 'Google Calendar is connected.');
    }) }, L('Tengja Google dagatal fyrst', 'Connect Google Calendar first')));
    else if (withMail.size) btns.push(h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => run(async () => {
      if (!on && !confirm(L(`Senda boð til ${[...withMail].join(', ')}? Google sendir þau í tölvupósti, frá netfanginu þínu.`, `Send invites to ${[...withMail].join(', ')}? Google emails them, from your address.`))) return '';
      const o = calOpts(); o.invite = true; localStorage.setItem('bs.calOpts', JSON.stringify(o));
      const r = await calNow({ force: true });
      return r && r.invited ? L(`Boð send vegna ${r.invited} ${r.invited % 10 === 1 && r.invited % 100 !== 11 ? 'æfingar' : 'æfinga'}.`, `Invites sent for ${r.invited} rehearsal${r.invited === 1 ? '' : 's'}.`) : L('Allt er eins og það á að vera: engin ný boð þurftu að fara.', 'Everything is as it should be: no new invites were needed.');
    }) }, on ? L('Uppfæra núna', 'Update now') : L(`✉ Senda boð (${withMail.size})`, `✉ Send invites (${withMail.size})`)));
    if (connected() && on) btns.push(h('button', { class: 'bs-btn', type: 'button', onclick: () => run(async () => {
      if (!confirm(L('Hætta að senda boð? Leikararnir eru teknir af æfingunum í Google dagatali og fá tölvupóst um að boðið falli niður. Æfingarnar sjálfar eru áfram í þínu dagatali.', 'Stop sending invites? The actors are taken off the rehearsals in Google Calendar and get an email that the invite is withdrawn. The rehearsals stay in your calendar.'))) return '';
      const o = calOpts(); o.invite = false; localStorage.setItem('bs.calOpts', JSON.stringify(o)); await calNow({ force: true });
      return L('Boðin eru af.', 'Invites are off.');
    }) }, L('Hætta að senda boð', 'Stop sending invites')));
    btns.push(h('button', { class: 'bs-btn', type: 'button', onclick: () => dlg.close() }, L('Loka', 'Close')));
    fill(foot, ...btns);
  };
  const run = async fn => {
    foot.querySelectorAll('button').forEach(b => { b.disabled = true; }); st.textContent = L('Augnablik …', 'One moment …');
    try { st.textContent = await fn(); } catch (e) { st.textContent = L('Tókst ekki: ', 'Did not work: ') + ((e && e.message) || ''); }
    await draw();
  };
  await draw();
}
function calDlg() {
  const o = calOpts();
  const chk = (k, label, sub) => h('label', { class: 'bs-check bs-calopt' }, h('input', { type: 'checkbox', checked: o[k] !== false || null, onchange: e => { o[k] = e.target.checked; localStorage.setItem('bs.calOpts', JSON.stringify(o)); calSoon(300); } }), h('span', {}, label, h('small', {}, sub)));
  const mails = (demo = false) => { const n = new Set(); for (const s of ALL.filter(x => !x.trashed && !!x.demo === demo).map(x => x.id === SC?.id ? SC : x)) for (const m of Object.values((s.reh && s.reh.mail) || {})) if (GC.okMail((m || '').trim())) n.add(m.trim().toLowerCase()); return n.size; };
  const opt = (k, label, sub, ask) => h('label', { class: 'bs-check bs-calopt' }, h('input', { type: 'checkbox', checked: o[k] === true || null, onchange: e => {
    if (e.target.checked && ask && !ask()) { e.target.checked = false; return; }
    o[k] = e.target.checked; localStorage.setItem('bs.calOpts', JSON.stringify(o)); calSoon(300); } }), h('span', {}, label, h('small', {}, sub)));
  const st = h('p', { class: 'bs-hint' });
  const paint = () => {
    let last = null; try { last = JSON.parse(localStorage.getItem('bs.calLast') || 'null'); } catch { }
    const err = localStorage.getItem('bs.calErr');
    st.textContent = !drive.calWanted() ? L('Ekki tengt.', 'Not connected.')
      : !drive.calGranted() ? L('Tengingin við Google rann út: smelltu á „Tengja aftur“.', 'The connection to Google ran out: click “Connect again”.')
      : err ? L('Síðasta tilraun tókst ekki: ', 'The last try did not work: ') + err
      : last ? L(`Tengt. ${last.n} atburðir í dagatalinu „Baksviðs“ — síðast kl. ${new Date(last.at).toTimeString().slice(0, 5)}.`, `Connected. ${last.n} events in the “Baksviðs” calendar — last at ${new Date(last.at).toTimeString().slice(0, 5)}.`)
      : L('Tengt.', 'Connected.');
    foot.replaceChildren(...buttons());
  };
  const busy = async fn => { st.textContent = L('Augnablik …', 'One moment …'); try { await fn(); } catch (e) { localStorage.setItem('bs.calErr', (e && e.message) || 'villa'); } paint(); };
  const buttons = () => !drive.calWanted() || !drive.calGranted() ? [
    h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => busy(async () => {
      localStorage.setItem('bs.calOn', '1');
      await connect();
      if (!drive.calGranted()) { localStorage.removeItem('bs.calOn'); throw new Error(L('Aðgangur að dagatalinu var ekki veittur', 'Access to the calendar was not given')); }
      localStorage.removeItem('bs.calFp'); await calNow({ force: true });
    }) }, drive.calWanted() ? L('Tengja aftur', 'Connect again') : L('Tengja Google dagatal', 'Connect Google Calendar')),
    drive.calWanted() ? h('button', { class: 'bs-btn', type: 'button', onclick: () => { localStorage.removeItem('bs.calOn'); paint(); } }, L('Aftengja', 'Disconnect')) : null,
  ].filter(Boolean) : [
    h('button', { class: 'bs-btn', type: 'button', onclick: () => busy(() => calNow({ force: true })) }, L('Uppfæra núna', 'Update now')),
    h('a', { class: 'bs-btn', href: GC.CAL_URL, target: '_blank', rel: 'noopener' }, L('Opna Google dagatal ↗', 'Open Google Calendar ↗')),
    h('button', { class: 'bs-btn', type: 'button', onclick: () => { localStorage.removeItem('bs.calOn'); localStorage.removeItem('bs.calFp'); paint(); status(L('Dagatalið er aftengt. „Baksviðs“ er enn í Google dagatalinu þínu; þar má eyða því.', 'The calendar is disconnected. “Baksviðs” is still in your Google Calendar; you can delete it there.')); } }, L('Aftengja', 'Disconnect')),
  ];
  const foot = h('div', { class: 'bs-row' });
  dialog(L('Google dagatal', 'Google Calendar'), [
    h('p', { class: 'bs-row' }, L('Það sem hefur dagsetningu fer í dagatal sem heitir „Baksviðs“, og síminn minnir þig á.', 'What has a date goes into a calendar called “Baksviðs”, and your phone reminds you.'),
      help(L('Baksviðs býr til sitt eigið dagatal í Google dagatalinu þínu og heldur því við: breytirðu æfingu eða fresti hér, breytist það þar. Það sem hverfur hér hverfur þar.', 'Baksviðs makes a calendar of its own in your Google Calendar and keeps it up to date: change a rehearsal or a deadline here and it changes there. What goes away here goes away there.'),
        L('Það sér ekkert annað í dagatalinu þínu og snertir ekki önnur dagatöl. Það notar sömu Google-tengingu og Drive.', 'It sees nothing else in your calendar and touches no other calendar. It uses the same Google connection as Drive.'),
        L('Boð til leikhópsins: skrifaðu netföng leikaranna í Sviðið → Æfingar, við hliðina á leikurunum. Hver fær boð um þær æfingar sem hann er boðaður á, frá netfanginu þínu, og æfingin birtist í dagatalinu hans með tímanum sem hann á að mæta og atriðunum.', 'Invites to the cast: put the actors’ emails in Stage → Rehearsals, beside the actors. Each gets an invite for the rehearsals they are called to, from your address, and the rehearsal shows in their own calendar with when to come and the scenes.'),
        L('Google sendir þeim nýjan póst bara þegar dagurinn, tíminn, staðurinn eða hópurinn breytist. Eyðirðu æfingu fá þau afboðun. Svörin þeirra (já/nei/kannski) sérðu í Google dagatalinu.', 'Google emails them again only when the day, the hours, the place or who is called changes. Delete a rehearsal and they get a cancellation. Their answers (yes/no/maybe) show in Google Calendar.'))),
    chk('reh', L('Æfingar', 'Rehearsals'), L('Sviðið → Æfingar: tíminn, staðurinn, atriðin og hvenær hver er boðaður · áminning daginn áður og klukkutíma áður', 'Stage → Rehearsals: the hours, the place, the scenes and when each person is called · reminders the day before and an hour before')),
    chk('subs', L('Skilafrestir', 'Deadlines'), L('Umsóknir: þar til umsóknin er send · áminning viku fyrir og daginn áður, kl. 9', 'Submissions: until it is sent · reminders a week before and the day before, at 9')),
    chk('answers', L('Svar væntanlegt', 'Answers expected'), L('Þegar umsókn er send og þú veist hvenær svarið kemur · án áminningar', 'Once a submission is sent and you know when the answer comes · no reminder')),
    opt('invite', L('Senda leikurunum boð', 'Send the cast invites'), L('Þeir sem eru boðaðir og þú hefur netfang fyrir fá boð í tölvupósti, frá þér · netföngin eru í Sviðið → Æfingar', 'Those called whom you have an email for get an invite by email, from you · the emails are in Stage → Rehearsals'),
      () => { const n = mails(); if (!n) { alert(mails(true) ? DEMO_NO_CAL() : L('Það eru engin netföng enn. Skrifaðu þau í Sviðið → Æfingar, við hliðina á leikurunum, og kveiktu svo á þessu.', 'There are no emails yet. Put them in Stage → Rehearsals, beside the actors, then turn this on.')); return false; }
        return confirm(L(`Google sendir ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'manneskju' : 'manneskjum'} boð í tölvupósti, frá netfanginu þínu, um æfingarnar sem þau eru boðuð á. Halda áfram?`, `Google will email an invite to ${n} ${n === 1 ? 'person' : 'people'}, from your address, for the rehearsals they are called to. Go ahead?`)); }),
    opt('meet', L('Meet-hlekkur á æfingar', 'A Meet link on rehearsals'), L('Fyrir samlestur á netinu: hlekkurinn er í atburðinum, hjá þér og leikurunum', 'For a read-through online: the link is in the event, for you and the cast')),
    st,
  ], [foot]);
  paint();
}

/* ── the rooms ── */
let ROOMSX = null, ASK = null, SOUNDS = null;
/** which cues use a sound from the bank, in every work: ['HLJÓÐ 2', 'HLJÓÐ 5 · Annað verk'] */
const cueName = k => { const m = /^(LX|SQ|AV)(.*)$/.exec(k) || []; return ({ LX: L('LJÓS', 'LX'), SQ: L('HLJÓÐ', 'SQ'), AV: L('MYND', 'AV') }[m[1]] || k) + ' ' + (m[2] || ''); };
function soundUsage(id) {
  const works = ALL.filter(s => !s.trashed).map(s => s.id === SC?.id ? SC : s);
  return works.flatMap(s => Object.entries(s.cuefx || {}).filter(([, f]) => f && f.sound === id).map(([k]) => cueName(k) + (s.id !== SC?.id ? ' · ' + (s.title || L('Án titils', 'Untitled')) : '')));
}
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
  if (r !== 'handrit') ['#bsPaper', '#bsCards', '#bsCast', '#bsPlot', '#bsMap', '#bsTr', '#bsSB'].forEach(x => { $(x).hidden = true; });
  if (ASK) ASK.toggle(false);
  if (r === 'handrit') show(prefs.view || 'script'); else $$('.bs-views [data-v]').forEach(b => b.setAttribute('aria-pressed', 'false'));
  ROOMSX.show(r);
  $('.bs-desk').scrollTop = 0;
  markTabs();
}

const NARROW = matchMedia('(max-width: 820px)');
/* ── Sýna: tick what is seen in the script; only the page changes, never the script, the print or the table read ── */
const SHOW_KINDS = () => [['SQ', L('Hljóð', 'Sound'), 'sl-cue--SQ'], ['LX', L('Ljós', 'Light'), 'sl-cue--LX'], ['AV', L('Myndir', 'Video'), 'sl-cue--AV'], ['note', L('Athugasemdir', 'Comments'), 'sl-note'], ['synopsis', L('Lýsingar', 'Synopses'), 'is-syn'], ['boneyard', L('Strikað út', 'Crossed out'), 'is-bone']];
function showLabel() {
  const n = (prefs.hide || []).length, b = $('#bsShow');
  b.textContent = n ? L(`Sýna · ${n} falið`, `Show · ${n} hidden`) : L('Sýna', 'Show');
  b.classList.toggle('is-some', !!n);
}
function showMenu(btn) {
  if ($('.bs-showmenu')) return $('.bs-showmenu').remove();
  const set = next => { prefs.hide = next; savePrefs(); ED.hide?.(next); showLabel(); paint(); };
  const box = h('div', { class: 'bs-showmenu', role: 'dialog', 'aria-label': L('Sýna í handritinu', 'Show in the script') });
  const paint = () => {
    const hid = new Set(prefs.hide || []);
    fill(box, h('p', { class: 'bs-showmenu__t mono' }, L('Sýna í handritinu', 'Show in the script')),
      ...SHOW_KINDS().map(([k, label, cls]) => h('label', { class: 'bs-showmenu__row' },
        h('input', { type: 'checkbox', checked: !hid.has(k) || null, onchange: e => set(e.target.checked ? [...hid].filter(x => x !== k) : [...hid, k]) }),
        h('span', { class: 'bs-showmenu__sw ' + cls }), h('span', {}, label))),
      h('div', { class: 'bs-showmenu__all' },
        h('button', { class: 'bs-link', type: 'button', onclick: () => set(SHOW_KINDS().map(x => x[0])) }, L('Bara textinn', 'Text only')),
        h('button', { class: 'bs-link', type: 'button', onclick: () => set([]) }, L('Allt', 'Everything'))));
  };
  paint();
  document.body.append(box);
  const r = btn.getBoundingClientRect();
  box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, r.left + r.width / 2 - box.offsetWidth / 2)) + 'px';
  box.style.bottom = (innerHeight - r.top + 8) + 'px';
  btn.setAttribute('aria-expanded', 'true');
  const close = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !box.contains(e.target) && e.target !== btn) { box.remove(); btn.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', close, true); removeEventListener('keydown', close, true); } };
  addEventListener('pointerdown', close, true); addEventListener('keydown', close, true);
}
/* ── the welcome tour: one thing at a time, pointing at the real buttons ── */
function tour() {
  const side = on => { if (NARROW.matches) drawer(on); else if (on && !prefs.side) { prefs.side = true; applyPrefs(); } };
  const atScript = () => { side(false); setRoom('handrit'); show('script'); };
  const atMenu = () => { atScript(); if (NARROW.matches) drawer(true); };
  atScript(); // first, so the tour sees which buttons this screen shows
  runTour([
    { at: null, title: L('Velkomin baksviðs', 'Welcome backstage'), before: atScript,
      text: [L('Þetta herbergi er bara fyrir þig. Það er hvergi tengt af vefnum og enginn annar sér það.', 'This room is only for you. Nothing on the website links here, and no one else sees it.'),
        L('Hér er stutt yfirferð, eitt atriði í einu. Það tekur um mínútu, og þú getur sleppt henni hvenær sem er.', 'Here is a short walk-through, one thing at a time. It takes about a minute, and you can skip it at any point.')] },
    { at: '.bs-rooms', title: L('Herbergin', 'The rooms'), before: () => { setRoom('handrit'); side(true); },
      text: (NARROW.matches ? '' : L('Handrit, ', 'Script, ')) + L('Hugmyndir (líka úr símanum: texti, myndir, rödd), Útlit (borð fyrir leikmynd, búninga og ljós), Hljóð, Dagbók og Umsóknir.', 'Ideas (from your phone too: text, pictures, voice), Looks (boards for set, costumes and light), Sounds, Diary and Submissions.') },
    { at: '#bsWorks', title: L('Verkin þín', 'Your works'), before: () => side(true),
      text: L('Hvert verk á sinn stað hér. Fyrir neðan er uppbygging verksins: smelltu á atriði til að fara þangað.', 'Each work has its place here. Below is the outline of the play: click a scene to go there.') },
    { at: '.bs-paper', title: L('Síðan', 'The page'), before: atScript,
      text: [L('Hér skrifarðu. Enter fer í næstu línu og Tab skiptir um gerð hennar: persóna, replika, sviðslýsing, atriði.', 'This is where you write. Enter goes to the next line and Tab changes its kind: character, speech, direction, scene.'),
        L('Allt er vistað jafnóðum.', 'Everything is saved as you go.')] },
    { at: '#bsType', title: L('Gerð línunnar', 'Kind of line'), before: atScript,
      text: L('Hér velurðu líka gerðina, og setur inn athugasemd [[sem aldrei prentast]], leikmun, ljósamerki og ♪ hljóð sem samlesturinn spilar.', 'Here you choose the kind too, and put in a comment [[that never prints]], a prop, a light cue and a ♪ sound the table read plays.') },
    { at: '#bsShow', title: L('Sýna', 'Show'), before: atScript,
      text: L('Felur merki og athugasemdir af síðunni þegar þú vilt bara textinn. Ekkert hverfur úr handritinu.', 'Hides cues and comments from the page when you just want the text. Nothing leaves the script.') },
    { at: '.bs-views', title: L('Sama verkið, aðrar hliðar', 'The same play, other sides'), before: atMenu,
      text: L('Spjöld (atriðin til að raða), Persónur, Kort (allt kvöldið í einni línu), Sviðið (búningar, leikmunir, ljós og hljóð, grunnmyndir, æfingar), Þýðing og Hljóðborð fyrir æfingar.', 'Cards (the scenes to arrange), Characters, Map (the whole evening in one line), Stage (costumes, props, light and sound, ground plans, rehearsals), Translation, and the Soundboard for rehearsals.') },
    { at: '#bsDrive', title: L('Google Drive', 'Google Drive'), before: atScript,
      text: L('Allt er geymt í þessum vafra. Tengdu Drive-ið þitt og þá er það líka geymt þar og bíður þín á hinum tölvunum og í símanum.', 'Everything is kept in this browser. Connect your Drive and it is kept there too, waiting for you on your other computers and your phone.') },
    { at: '#bsMore', title: L('Meira', 'More'), before: atScript,
      text: [L('Spyrja: dramatúrgurinn spyr um verkið svo þú hugsir lengra, og skrifar aldrei neitt fyrir þig. Útgáfur: geymdu handritið eins og það er núna, áður en þú breytir miklu.', 'Ask: the dramaturg asks about the play so you think further, and never writes anything for you. Versions: keep the script as it is now, before a big change.'),
        L('Líka: prenta og vista sem PDF, samlestur upphátt, hlutverk handa leikurum, leikskrá, tungumálið, og þessi yfirferð aftur.', 'Also: print and save as PDF, a table read aloud, sides for actors, a programme, the language, and this walk-through again.')] },
    { at: null, title: L('Eitt enn: ?', 'One more thing: ?'), before: atScript,
      text: [L('Litla ? á hverri síðu segir hvað hún gerir. Ýttu á ? á lyklaborðinu til að sjá flýtilyklana.', 'The little ? on each page says what it does. Press ? on the keyboard to see the shortcuts.'),
        L('Gangi þér vel.', 'Have a good time writing.')] },
  ], { done: () => { prefs.toured = true; prefs.toldStore = true; savePrefs(); if (NARROW.matches) drawer(false); else ED.view.focus(); } });
}
function applyPrefs() {
  document.body.dataset.font = prefs.font;
  document.body.classList.toggle('is-darkpaper', !!prefs.dark);
  document.body.classList.toggle('is-noside', !prefs.side && !NARROW.matches);
}
// on a phone the side is a drawer: it opens on the button and closes when she picks something
const drawer = open => { document.body.classList.toggle('is-sideopen', open); markTabs(); };
// on a phone the views (Handrit, Spjöld …) move from the bar to the top of the drawer: the same buttons, so every
// handler stays as it is; back on a wide screen. ⋯ is in the bar everywhere.
function placeBar() {
  const views = $('.bs-views');
  if (NARROW.matches) $('#bsSideTop').append(views);
  else if (views.parentElement !== $('.bs-bar')) $('#bsSaved').after(views);
}

/* ── the phone ──
   A tab bar at the bottom, where the thumb is: the script, its cards, ideas and the diary one tap away,
   and Meira (the drawer) for every other view, room and work. While she types, the bar steps aside and
   the kind-of-line button, the count and "Lokið" ride just above the keyboard. */
const PHONE = () => NARROW.matches;
const HAMBURGER = '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>';
// every page the bar can hold: the script's views and the rooms. prefs.dock = her choice, in her order (1–5); Meira is always last.
const VIEWS = ['script', 'cards', 'cast', 'map', 'plot', 'tr', 'board'];
const TABS = [
  ['script', L('Handrit', 'Script'), '<path d="M5 19.5h3.5L19 9l-3.5-3.5L5 16z"/><path d="M13.5 7.5 17 11"/>'],
  ['cards', L('Spjöld', 'Cards'), '<rect x="3.5" y="4" width="7.5" height="7" rx="1.5"/><rect x="13" y="4" width="7.5" height="7" rx="1.5"/><rect x="3.5" y="13" width="7.5" height="7" rx="1.5"/><rect x="13" y="13" width="7.5" height="7" rx="1.5"/>'],
  ['cast', L('Persónur', 'Characters'), '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.6-3.8 3.4-6 7-6s6.4 2.2 7 6"/>'],
  ['map', L('Kort', 'Map'), '<path d="M4 6h7M13 6h7M4 12h4M10 12h10M4 18h11M17 18h3"/>'],
  ['plot', L('Sviðið', 'Stage'), '<path d="M3.5 20.5h17"/><path d="M12 3.5 6 17.5h12z"/>'],
  ['tr', L('Þýðing', 'Translation'), '<path d="M4 5.5h8M8 4v1.5c0 4-2 7-4.5 8.5M5.5 9.5c1 2 3 3.5 5.5 4"/><path d="M12.5 20l3.5-8.5 3.5 8.5M13.7 17.5h4.6"/>'],
  ['board', L('Hljóðborð', 'Soundboard'), '<path d="M6 4v16M12 4v16M18 4v16"/><rect x="4" y="13" width="4" height="3" rx="1"/><rect x="10" y="7" width="4" height="3" rx="1"/><rect x="16" y="11" width="4" height="3" rx="1"/>'],
  ['hugmyndir', L('Hugmyndir', 'Ideas'), '<path d="M9 17.5h6M10 20.5h4"/><path d="M12 3.5a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3.5z"/>'],
  ['utlit', L('Útlit', 'Looks'), '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-9 8"/>'],
  ['hljod', L('Hljóð', 'Sounds'), '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'],
  ['dagbok', L('Dagbók', 'Diary'), '<path d="M6 3.5h11.5v17H6a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 6 3.5z"/><path d="M9 8h5.5M9 11.5h5.5"/>'],
  ['umsoknir', L('Umsóknir', 'Submissions'), '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>'],
];
const DOCK0 = ['script', 'cards', 'hugmyndir', 'dagbok'];
const dockKeys = () => { const k = (Array.isArray(prefs.dock) ? prefs.dock : DOCK0).filter(x => TABS.some(t => t[0] === x)).slice(0, 5); return k.length ? k : DOCK0; };
const tabOf = k => TABS.find(t => t[0] === k);
const svgOf = d => h('i', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${d}</svg>` });
function paintDock() {
  const nav = $('#bsTabs'); if (!nav) return;
  const keys = dockKeys();
  nav.style.setProperty('--n', keys.length + 1);
  fill(nav, ...keys.map(k => { const [, t, d] = tabOf(k); return h('button', { type: 'button', 'data-tab': k, onclick: () => tab(k) }, svgOf(d), h('span', {}, t)); }),
    h('button', { type: 'button', 'data-tab': 'more', onclick: () => tab('more'), title: L('Allt hitt, og að velja hnappana hér', 'Everything else, and choosing the buttons here') }, svgOf(HAMBURGER), h('span', {}, L('Meira', 'More'))));
  markTabs();
}
/* she chooses what stands in the bar: tick up to five, the arrows set the order */
function dockDlg() {
  let keys = dockKeys().slice();
  const box = h('div', { class: 'bs-dockpick' });
  const put = () => { prefs.dock = keys.slice(); savePrefs(); paintDock(); paint(); };
  const paint = () => {
    const row = (k, on, i) => {
      const [, t, d] = tabOf(k);
      return h('li', { class: on ? 'is-on' : '' }, svgOf(d), h('span', {}, t),
        on ? h('button', { type: 'button', class: 'bs-mini', title: L('Ofar', 'Earlier'), disabled: i === 0 || null, onclick: () => { [keys[i - 1], keys[i]] = [keys[i], keys[i - 1]]; put(); } }, '←') : null,
        on ? h('button', { type: 'button', class: 'bs-mini', title: L('Neðar', 'Later'), disabled: i === keys.length - 1 || null, onclick: () => { [keys[i + 1], keys[i]] = [keys[i], keys[i + 1]]; put(); } }, '→') : null,
        on ? h('button', { type: 'button', class: 'bs-mini', title: L('Taka úr', 'Take out'), disabled: keys.length < 2 || null, onclick: () => { keys.splice(i, 1); put(); } }, '✕')
          : h('button', { type: 'button', class: 'bs-btn', disabled: keys.length >= 5 || null, onclick: () => { keys.push(k); put(); } }, L('+ Bæta við', '+ Add')));
    };
    fill(box,
      h('h3', { class: 'mono' }, L(`Í stikunni (${keys.length} af 5)`, `In the bar (${keys.length} of 5)`)),
      h('ol', {}, ...keys.map((k, i) => row(k, true, i))),
      h('h3', { class: 'mono' }, L('Hægt að bæta við', 'Can be added')),
      h('ol', {}, ...TABS.filter(([k]) => !keys.includes(k)).map(([k]) => row(k, false))),
      h('p', { class: 'bs-hint' }, L('Meira er alltaf síðast: þar er allt hitt.', 'More is always last: everything else is there.')));
  };
  paint();
  dialog(L('Hnapparnir neðst', 'The buttons at the bottom'), box, [
    h('button', { class: 'bs-btn', type: 'button', onclick: () => { keys = DOCK0.slice(); put(); } }, L('Eins og í byrjun', 'As at first')),
    h('button', { class: 'bs-btn is-main', type: 'button', onclick: e => e.target.closest('dialog').close() }, L('Lokið', 'Done'))], 'bs-dockdlg');
}
let fitKb = () => { };
function phoneTabs() {
  const nav = h('nav', { class: 'bs-dock', id: 'bsTabs', 'aria-label': L('Aðalsíður', 'Main pages') });
  // a long press on the bar: choose its buttons
  nav.addEventListener('contextmenu', e => { e.preventDefault(); dockDlg(); });
  $('.bs-status').after(nav);
  paintDock();
  // the drawer ends with the same choice, where she will look for it
  $('.bs-side').append(h('button', { type: 'button', class: 'bs-btn bs-dockedit', onclick: () => { drawer(false); dockDlg(); } }, L('Velja hnappana neðst…', 'Choose the buttons at the bottom…')));
  $('.bs-status').append(h('button', { type: 'button', class: 'bs-done mono', id: 'bsDone', onmousedown: e => e.preventDefault(), onclick: () => document.activeElement?.blur() }, L('Lokið', 'Done')));
  markTabs();
  // an iPhone zooms in on a field with small letters and stays there: this stops that (pinching still works on iOS)
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    const m = document.querySelector('meta[name=viewport]'); if (m && !/maximum-scale/.test(m.content)) m.content += ', maximum-scale=1';
  }
  // the keyboard: on an iPhone the page does not shrink for it, so the page is made as tall as what is left
  const vv = window.visualViewport;
  const typing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && a.type !== 'checkbox' && a.type !== 'radio'; };
  const fit = () => {
    const kb = PHONE() && typing();
    document.body.classList.toggle('is-kb', kb);
    const short = vv && PHONE() && innerHeight - vv.height * vv.scale > 80; // times the zoom: a zoomed page is not a keyboard
    document.body.style.height = short ? vv.height + 'px' : '';
    if (short && vv.offsetTop) scrollTo(0, 0);
    if (kb && ED.view.hasFocus) requestAnimationFrame(() => ED.view.dispatch({ selection: ED.view.state.selection, scrollIntoView: true }));
  };
  // a field taken out of the page (a room changes) sends no focusout: so look again on every tap and page change too
  fitKb = fit;
  addEventListener('focusin', fit); addEventListener('focusout', () => setTimeout(fit, 60)); addEventListener('pointerup', () => setTimeout(fit, 120));
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  NARROW.addEventListener('change', fit);
}
function tab(k) {
  if (k === 'more') return drawer(!document.body.classList.contains('is-sideopen'));
  drawer(false);
  if (VIEWS.includes(k)) { if (prefs.room !== 'handrit') { prefs.view = k; setRoom('handrit'); } else show(k); }
  else setRoom(k);
}
function markTabs() {
  setTimeout(() => fitKb(), 0);
  const nav = $('#bsTabs'); if (!nav) return;
  const cur = prefs.room !== 'handrit' ? prefs.room : prefs.view, open = document.body.classList.contains('is-sideopen');
  const known = dockKeys().includes(cur);
  nav.querySelectorAll('[data-tab]').forEach(b => { const k = b.dataset.tab; b.setAttribute('aria-current', String(open ? k === 'more' : k === cur || (!known && k === 'more'))); });
}

/* ── start ── */
function translatePage() {
  document.documentElement.lang = LANG;
  if (!EN) return;
  $$('[data-en]').forEach(e => { e.textContent = e.dataset.en; });
  $$('[data-en-title]').forEach(e => { e.title = e.dataset.enTitle; });
  $$('[data-en-label]').forEach(e => { e.setAttribute('aria-label', e.dataset.enLabel); });
  $('#bsTitle').lang = 'en';
}
async function boot() {
  translatePage();
  await gate();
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
  $('#bsSide').addEventListener('click', () => { if (NARROW.matches) return drawer(!document.body.classList.contains('is-sideopen')); prefs.side = !prefs.side; savePrefs(); applyPrefs(); });
  $('.bs-side').addEventListener('click', e => { if (NARROW.matches && e.target.closest('.bs-work, .bs-ol, #bsNew, .bs-filter, .bs-tag')) drawer(false); });
  $('.bs-desk').addEventListener('pointerdown', () => drawer(false));
  NARROW.addEventListener('change', () => { placeBar(); applyPrefs(); });
  placeBar();
  phoneTabs();
  $('#bsSideTop').addEventListener('click', e => { if (NARROW.matches && e.target.closest('[data-v]')) drawer(false); });
  $('#bsFocus').addEventListener('click', () => { document.body.classList.toggle('is-focus'); if (document.body.classList.contains('is-focus')) ED.view.focus(); });
  // from another room (the phone's drawer shows the views there too) a view opens the script first
  $$('.bs-views [data-v]').forEach(b => b.addEventListener('click', () => { if (prefs.room === 'handrit') return show(b.dataset.v); prefs.view = b.dataset.v; setRoom('handrit'); }));
  // the kind-of-line menu closes as soon as she has chosen (and on a click elsewhere, or Esc)
  // click, not pointerdown: a finger can scroll the list; mousedown is stopped so the cursor stays in the script
  const elMenu = on => { $('.bs-el').classList.toggle('is-open', on); $('#bsType').setAttribute('aria-expanded', String(on)); };
  [$('.bs-el'), $('#bsType')].forEach(x => x.addEventListener('mousedown', e => e.preventDefault()));
  $$('.bs-el [data-t]').forEach(b => b.addEventListener('click', () => { ED.setType(b.dataset.t); elMenu(false); }));
  $$('.bs-el [data-tag]').forEach(b => b.addEventListener('click', () => { elMenu(false); if (b.dataset.tag === 'SQend') endHere(); else ED.tag(b.dataset.tag); }));
  $$('.bs-el [data-wrap]').forEach(b => b.addEventListener('click', () => { elMenu(false); ED.wrap('[[', ']]'); }));
  $$('.bs-el [data-dual]').forEach(b => b.addEventListener('click', () => { elMenu(false); if (!ED.dual()) status(L('Settu bendilinn í seinni replikuna: hún fer við hlið þeirrar á undan', 'Put the cursor in the second speech: it goes beside the one before')); }));
  $$('.bs-el [data-scrap]').forEach(b => b.addEventListener('click', () => { elMenu(false); toScraps(); }));
  $('#bsType').addEventListener('click', () => elMenu(!$('.bs-el').classList.contains('is-open')));
  ED.hide?.(prefs.hide || []);
  showLabel();
  $('#bsShow').addEventListener('click', e => showMenu(e.currentTarget));
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.bs-el, #bsType')) elMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') elMenu(false); });
  // ⌘⌥G: go to a page (before the editor's own go-to-line takes the keys)
  addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.altKey && e.code === 'KeyG' && prefs.room === 'handrit') { e.preventDefault(); e.stopPropagation(); goPageDlg(); } }, true);
  $('#bsStats').addEventListener('click', () => { if (prefs.room === 'handrit') previewPages(); });
  const SCRIPTFILE = /\.(fountain|txt|spmd|fdx)$/i;
  $('#bsOpen').addEventListener('click', () => $('#bsFile').click());
  $('#bsFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); });
  // a .fountain or .fdx file dragged into the window (anywhere the room itself does not take files) becomes a new work
  addEventListener('dragover', e => { if (!e.defaultPrevented && [...(e.dataTransfer?.items || [])].some(i => i.kind === 'file')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  addEventListener('drop', e => {
    if (e.defaultPrevented) return;
    const f = [...(e.dataTransfer?.files || [])].find(f => SCRIPTFILE.test(f.name));
    e.preventDefault();
    if (f) openFile(f);
    else if (e.dataTransfer?.files?.length) status(L('Hér opnast .fountain- og .fdx-skrár', 'Only .fountain and .fdx files open here'));
  });
  async function openFile(f) {
    const src = await f.text();
    let got;
    if (/\.fdx$/i.test(f.name) || /^\s*<\?xml[\s\S]{0,400}<FinalDraft/.test(src)) { try { got = fromFDX(src); } catch { return alert(L('Þessi .fdx-skrá opnaðist ekki.', 'This .fdx file did not open.')); } }
    else got = F.fromFountain(src);
    const { text, meta } = got;
    newScript(text, { ...meta, title: meta.title || f.name.replace(SCRIPTFILE, '') });
  }
  $('#bsBackup').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const n = await restore(JSON.parse(await f.text())); ALL = await scripts.all(); renderList(); alert(n ? L(`${n} verk sett inn.`, `${n} works restored.`) : L('Ekkert nýtt í afritinu: allt var þegar hér, jafn nýtt eða nýrra.', 'Nothing new in the backup: everything was already here, as new or newer.')); }
    catch { alert(L('Þetta er ekki afrit úr Baksviðs.', 'This is not a Baksviðs backup.')); }
  });
  addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); }
    if ((e.metaKey || e.ctrlKey) && e.key === 'p') { e.preventDefault(); printScript(); }
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); $('#bsFile').click(); }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === 'x' || e.key === 'X') && prefs.view === 'script' && prefs.room === 'handrit') { e.preventDefault(); toScraps(); }
    if (e.key === 'Escape' && document.body.classList.contains('is-asking') && !document.querySelector('dialog[open]')) ASK.toggle(false);
    if (e.key === 'Escape' && document.body.classList.contains('is-focus') && !document.querySelector('dialog[open]')) document.body.classList.remove('is-focus');
    if (e.key === '?' && !e.target.closest('input, textarea, .cm-content, dialog')) helpDlg();
  });

  SOUNDS = createSoundRoom({
    works: () => ALL.filter(s => !s.trashed).map(s => ({ id: s.id, title: s.id === SC?.id ? SC.title : s.title })),
    current: () => SC && SC.id,
    changed: () => changed(),
    usage: soundUsage,
    print: (html, title) => printHTML(html, (SC.title ? SC.title + ' — ' : '') + title),
    forget: (id, gone) => { if (SYNC) { SYNC.forgetItem(id, gone); changed(500); } },
  });
  ROOMSX = createRooms({
    sounds: SOUNDS,
    works: () => ALL.filter(s => !s.trashed).map(s => ({ id: s.id, title: s.id === SC?.id ? SC.title : s.title })),
    current: () => SC && SC.id,
    changed: () => { changed(); if (ROOMSX && ROOMSX.room === 'umsoknir') ROOMSX.dueSoon().then(d => { const b = $('.bs-rooms [data-room="umsoknir"]'); b.dataset.due = d.length ? String(d.length) : ''; }); },
    forget: (id, gone) => { if (SYNC) { SYNC.forgetItem(id, gone); changed(500); } },
    /** the application package for a submission: built from the work it is for */
    pack: async (sub, saveSub) => {
      const sc = sub.work === SC?.id ? SC : await scripts.get(sub.work);
      if (!sc) return alert(L('Veldu fyrst verkið sem umsóknin er fyrir.', 'First choose the work the submission is for.'));
      packageDlg(sub, sc, { saveSub, print: (html, t) => printHTML(html, t), save: s => { if (s === SC) touch(); else { s.updated = Date.now(); scripts.put(s).then(() => changed()); } } });
    },
  });
  ASK = createAsk({
    play: () => SC.title || L('Án titils', 'Untitled'),
    text: () => SC.text,
    cast: () => [...new Set([...F.cast(SC.text.split('\n'), ED.types()).map(c => c.name), ...Object.keys(SC.chars || {})])],
    work: () => SC.id,
    keep: (t, w) => ROOMSX.keepIdea(t, w),
    scene: () => {
      const lines = SC.text.split('\n'), types = ED.types();
      const sc = F.outline(lines, types).filter(p => p.type === 'scene');
      const p = sc.filter(x => x.line < lineNow).pop() || sc[0];
      if (!p) return lines.length > 3 ? { title: L('Allt verkið', 'The whole play'), text: SC.text.slice(0, 20000) } : null;
      return { title: p.title, text: lines.slice(p.line, p.end).join('\n') };
    },
    act: () => {
      const lines = SC.text.split('\n'), parts = F.outline(lines, ED.types()), acts = parts.filter(p => p.type === 'act');
      if (!acts.length) return SC.text.trim() ? { title: L('Allt verkið', 'The whole play'), text: SC.text } : null;
      const i = Math.max(0, acts.findLastIndex(a => a.line < lineNow));
      return { title: acts[i].title, text: lines.slice(acts[i].line, acts[i + 1] ? acts[i + 1].line : lines.length).join('\n') };
    },
  });
  $$('.bs-rooms [data-room]').forEach(b => b.addEventListener('click', () => { setRoom(b.dataset.room); if (NARROW.matches) drawer(false); }));
  setupDrive();
  // a deadline within a week, not yet sent: a mark on the room button, and a word in the corner once a day
  const due = async () => {
    const d = await ROOMSX.dueSoon(), b = $('.bs-rooms [data-room="umsoknir"]');
    b.dataset.due = d.length ? String(d.length) : '';
    b.title = d.map(x => `${x.to}: ${x.days < 0 ? L('fresturinn liðinn', 'deadline passed') : x.days === 0 ? L('í dag', 'today') : x.days === 1 ? L('á morgun', 'tomorrow') : L(`eftir ${x.days} daga`, `in ${x.days} days`)}`).join('\n');
    return d;
  };
  due().then(d => { d = d.filter(x => !x.demo); const k = 'bs.dueTold'; if (d.length && localStorage.getItem(k) !== new Date().toDateString()) { localStorage.setItem(k, new Date().toDateString()); setTimeout(() => status(L('Skilafrestur: ', 'Deadline: ') + d[0].to + ' — ' + (d[0].days <= 0 ? L('í dag', 'today') : d[0].days === 1 ? L('á morgun', 'tomorrow') : L(`eftir ${d[0].days} daga`, `in ${d[0].days} days`)), 'is-due'), 1500); } }).catch(() => { });
  setInterval(() => due().catch(() => { }), 10 * 60e3);
  ALL = await scripts.all();
  try { if (await freshDemo() && ROOMSX && ROOMSX.reload) ROOMSX.reload(); } catch (e) { console.warn('demo', e); }
  if (!ALL.length && !localStorage.getItem('bs.demoMade')) {
    // the first time on this computer: a whole play with something in every corner, instead of an empty page
    localStorage.setItem('bs.demoMade', '1');
    try { const id = await makeDemo(); ALL = await scripts.all(); await open(id); if (ROOMSX && ROOMSX.reload) ROOMSX.reload(); }
    catch (e) { console.warn('demo', e); await newScript(); }
  } else if (!ALL.length) await newScript();
  else await open((ALL.find(s => s.id === prefs.last && !s.trashed) || ALL.find(s => !s.trashed) || ALL[0]).id);
  show(prefs.view || 'script');
  setRoom(prefs.room || 'handrit');
  persist();
  // MINNIÐ: a first round soon after opening (it also catches anything a closed tab never sent)
  MEM = createMemory({ key: memoryKey, onState: memState });
  setTimeout(() => MEM.now(), 6000);
  document.addEventListener('visibilitychange', () => { if (document.hidden && memDirty) MEM.now(); });
  addEventListener('online', () => { if (memDirty || MEM.state().err) MEM.now(); });
  // a device with none of her own works yet (a new phone, a wiped computer): offer what the memory has
  if (!ALL.some(s => !s.demo) && memoryKey() !== null) setTimeout(async () => {
    try {
      const n = await MEM.count();
      if (n && confirm(L(`Minnið geymir ${n} ${n === 1 ? 'verk' : 'verk'} frá þér. Sækja þau hingað, með hugmyndum, myndum og dagbók?`, `The memory keeps ${n} ${n === 1 ? 'work' : 'works'} of yours. Bring them here, with ideas, pictures and the diary?`))) {
        status(L('Sæki úr minninu…', 'Bringing back from the memory…'), 'is-busy');
        await bringBack(await MEM.fetchAll());
        status(L('Sótt úr minninu', 'Brought back from the memory'), 'is-ok');
      }
    } catch { }
  }, 2500);
  // the site's keeper of copies, so this room opens and works without a connection too
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js', { scope: './' }).catch(() => { });
  document.body.classList.add('is-ready');
  // the first time: the welcome tour (it can be taken again from the ⋯ menu)
  if (!prefs.toured) setTimeout(() => tour(), 700);
}
boot().catch(e => { console.error(e); ($('#bsBoot') || $('#bsEditor')).textContent = L('Tókst ekki að opna: ', 'Could not open: ') + (e && e.message || e); });
