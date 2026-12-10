/* Baksviðs — Tinna's own room behind the site. Not linked, not indexed, nothing in it on the server:
   the work lives in this browser (store.js) until her Google Drive is connected.
   Three views of one script: Handrit (the page), Spjöld (scenes as index cards to move about),
   Persónur (who is in it, how much they say, a line on each for the cast list),
   Kort (the whole evening in one strip), Sviðið (costumes, props, cues, ground plans: production.js).
   Beside the script: the rooms (rooms.js) and the dramaturg who only asks (ask.js). */
import * as F from './fountain.js?v=20261210zl';
import { scripts, versions, persist, dump, restore, uid } from './store.js?v=20261210zl';
import { createEditor, LABEL } from './editor.js?v=20261210zl';
import * as realDrive from './drive.js?v=20261210zl';
// on this computer only (localhost?fakedrive): a pretend Drive for testing; never on the site
const drive = location.hostname === 'localhost' && new URLSearchParams(location.search).has('fakedrive') ? await import('./fakedrive.js') : realDrive;
import { createSync } from './sync.js?v=20261210zl';
import { $, $$, h, fill, when, dialog, grow, L, EN, LANG, LOC, setLang, dateLong, help } from './ui.js?v=20261210zl';
import { items, media } from './store.js?v=20261210zl';
import { createRooms, ROOMS, icon } from './rooms.js?v=20261210zl';
import { createAsk, dayQuestion, drawQuestion, hasKey } from './ask.js?v=20261210zl';
import { renderTranslation } from './translation.js?v=20261210zl';
import { openTableRead } from './tableread.js?v=20261210zl';
import { gate, locked, lockAgain } from './gate.js?v=20261210zl';
import { createSoundRoom, pickSound, bank } from './sounds.js?v=20261210zl';
import { createBoard } from './board.js?v=20261210zl';
import { programmeDlg, packageDlg } from './pages.js?v=20261210zl';
import { runTour } from './tour.js?v=20261210zl';
import { createStage, renderMap, sidesHTML, cueSheetHTML, propsHTML, plotHTML, scenesOf, changedLines, REV_COLOURS } from './production.js?v=20261210zl';

const mins = m => m < 1 ? L('< 1 mín', '< 1 min') : m < 60 ? Math.round(m) + L(' mín', ' min') : Math.floor(m / 60) + L(' klst ', ' h ') + Math.round(m % 60) + L(' mín', ' min');
const pages = p => p < 1 ? L('< 1 bls', '< 1 page') : (Math.round(p * 10) / 10).toLocaleString(LOC) + L(' bls', ' pp');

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
const DEMO_EN = `# Act One

.THE KITCHEN — LATE AT NIGHT
= This is what a script looks like here. This line describes the scene: it shows on the cards but never prints.

A kitchen. One light over the table. ANNA sits and waits. The clock ticks.

@Anna
(to herself)
He isn't coming.

@Jon
(in the doorway)
I'm here.

Silence. She doesn't look up. [[Note: only seen here, never in print]]

@Anna
This is how it works: I write a name, press *Enter* and write the line. Enter again, and the next name.

@Jon
And Tab changes what kind of line it is. Try it.

> BLACKOUT
`;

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
  const sc = { id: uid(), title: meta.title || L('Nýtt verk', 'New work'), text, meta: { credit: L('eftir', 'by'), author: 'Tinna Tynes', ...meta }, chars: {}, created: Date.now(), updated: Date.now() };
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
  status(L('Vistað', 'Saved'), 'is-ok');
  REVBASE = null; applyRev(true);
  if (BOARD) BOARD.switched();
  cueLabels();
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
      h('span', {}, s.id === SC?.id ? (SC.title || L('Án titils', 'Untitled')) : (s.title || L('Án titils', 'Untitled'))), h('small', { class: 'mono' }, when(s.id === SC?.id ? SC.updated : s.updated)))),
    bin.length ? h('details', { class: 'bs-bin' }, h('summary', { class: 'mono' }, L(`Ruslafata (${bin.length})`, `Bin (${bin.length})`)),
      ...bin.map(s => h('div', { class: 'bs-bin__row' }, h('span', {}, s.title || L('Án titils', 'Untitled')),
        h('button', { class: 'bs-link', type: 'button', onclick: async () => { s.trashed = false; await scripts.put(s); ALL = await scripts.all(); renderList(); } }, L('Sækja', 'Restore')),
        h('button', { class: 'bs-link is-bad', type: 'button', onclick: async () => {
          if (!confirm(L(`Eyða „${s.title}“ fyrir fullt og allt, með öllum vistuðum útgáfum? Það er ekki hægt að afturkalla.`, `Delete “${s.title}” for good, with all its saved versions? This cannot be undone.`))) return;
          await scripts.destroy(s.id); if (SYNC) { SYNC.forget(s.id); changed(500); } ALL = await scripts.all(); renderList();
        } }, L('Eyða alveg', 'Delete forever'))))) : null].filter(Boolean));
}
function renderOutline() {
  const box = $('#bsOutline'); if (!box || !SC) return;
  const lines = SC.text.split('\n'), types = ED.types(), parts = F.outline(lines, types);
  if (!parts.length) { fill(box, h('p', { class: 'bs-hint' }, L('Atriðin birtast hér um leið og þú skrifar þau (Tab → Atriði).', 'Scenes appear here as soon as you write them (Tab → Scene).'))); return; }
  let scene = 0;
  const here = parts.filter(p => p.line < lineNow).pop();
  fill(box, ...parts.map(p => h('button', {
    class: 'bs-ol bs-ol--' + p.type + (p === here ? ' is-on' : ''), type: 'button', onclick: () => { show('script'); ED.goto(p.line + 1); },
  }, p.type === 'scene' ? h('span', { class: 'mono bs-ol__n' }, String(++scene)) : null, h('span', { class: 'bs-ol__t' }, p.title || (p.type === 'act' ? L('Þáttur', 'Act') : L('Atriði', 'Scene'))), h('span', { class: 'mono bs-ol__p' }, String(F.pageAt(lines, p.line, types))))));
}
function renderStats() {
  if (!SC) return;
  const m = F.measure(SC.text.split('\n'), ED.types());
  $('#bsStats').textContent = `${m.words.toLocaleString(LOC)} ${L('orð', 'words')} · ${pages(m.pages)} · ~${mins(m.minutes)}`;
  $('#bsStats').title = L(`Áætlað: ${pages(m.pages)} á A4 og um ${mins(m.minutes)} á sviði (talað orð ~130 á mínútu, sviðslýsingar hægar).`, `Estimate: ${pages(m.pages)} on A4 and about ${mins(m.minutes)} on stage (speech ~130 words a minute, stage directions slower).`);
}
function renderType() {
  $('#bsType').textContent = LABEL[typeNow] || L('Sviðslýsing', 'Stage direction');
  $$('.bs-el [data-t]').forEach(b => b.classList.toggle('is-on', b.dataset.t === typeNow || (typeNow === 'blank' && b.dataset.t === 'direction')));
}
let outlineTimer = null;
function refresh() {
  renderType(); renderStats();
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
  let n = 0, drag = null;
  const commit = list => { const t = F.joinBlocks(head, list); ED.replaceAll(t); };
  fill(box, 
    h('div', { class: 'bs-cards__head' }, help(L('Dragðu spjöld til að raða atriðunum upp á nýtt; handritið fylgir. Smelltu á heitið til að fara í atriðið.', 'Drag the cards to reorder the scenes; the script follows. Click a heading to go to the scene.')),
      h('button', { class: 'bs-btn', type: 'button', onclick: () => { ED.replaceAll(SC.text.replace(/\s*$/, '') + L('\n\n.NÝTT ATRIÐI\n= \n', '\n\n.NEW SCENE\n= \n')); renderCards(); } }, L('+ Nýtt atriði', '+ New scene'))),
    items.length ? null : h('p', { class: 'bs-empty' }, L('Engin atriði enn. Skrifaðu línu sem byrjar á punkti (.ELDHÚSIÐ) eða ýttu á Tab þar til línan verður „Atriði“.', 'No scenes yet. Write a line starting with a full stop (.THE KITCHEN) or press Tab until the line becomes “Scene”.')),
    h('div', { class: 'bs-cards__grid' }, ...items.map((it, i) => {
      const isAct = it.type === 'act';
      const card = h('article', { class: 'bs-card' + (isAct ? ' bs-card--act' : ''), draggable: 'true' },
        h('header', {}, isAct ? null : h('span', { class: 'mono bs-card__n' }, String(++n)),
          h('button', { class: 'bs-card__t', type: 'button', onclick: () => { show('script'); ED.goto(it.line + 1); } }, it.title || (isAct ? L('Þáttur', 'Act') : L('Atriði', 'Scene'))),
          h('span', { class: 'mono bs-card__p' }, L('bls ', 'p. ') + F.pageAt(lines, it.line, types))),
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
      help(L('Allir sem tala í handritinu, sá sem talar mest efst. Lýsingin fer á persónulistann fremst í prentuðu handriti.', 'Everyone who speaks in the script, the one who speaks most at the top. The description goes on the cast list at the front of the printed script.')),
      h('label', { class: 'bs-check' }, h('input', { type: 'checkbox', checked: SC.printCast !== false, onchange: e => { SC.printCast = e.target.checked; touch(); } }), L('Persónulisti í prentun', 'Cast list in print')),
      h('button', { class: 'bs-btn', type: 'button', onclick: () => { const n = (prompt(L('Nafn persónunnar:', 'Character’s name:')) || '').trim().toLocaleUpperCase(LOC); if (n) { SC.chars[n] = SC.chars[n] || { desc: '' }; touch(); renderCast(); } } }, L('+ Persóna', '+ Character'))),
    names.length ? null : h('p', { class: 'bs-empty' }, L('Engar persónur enn. Þær birtast hér um leið og einhver fær línu.', 'No characters yet. They appear here as soon as someone gets a line.')),
    h('div', { class: 'bs-cast' }, ...names.map(nm => {
      const x = by[nm] || { speeches: 0, words: 0, scenes: 0 }, d = SC.chars[nm] || {};
      return h('article', { class: 'bs-person' },
        h('header', {}, h('b', {}, nm), h('span', { class: 'mono' }, x.speeches ? L(`${x.speeches} replikur · ${x.words} orð · ${x.scenes} atriði`, `${x.speeches} ${x.speeches === 1 ? 'speech' : 'speeches'} · ${x.words} ${x.words === 1 ? 'word' : 'words'} · ${x.scenes} ${x.scenes === 1 ? 'scene' : 'scenes'}`) : L('segir ekkert enn', 'says nothing yet'))),
        h('div', { class: 'bs-person__bar' }, h('i', { style: `width:${Math.round(x.words / total * 100)}%` })),
        h('textarea', { rows: 2, placeholder: L('Hver eru þau? (fer á persónulistann)', 'Who are they? (goes on the cast list)'), spellcheck: 'true', lang: LANG, oninput: e => { SC.chars[nm] = { ...d, desc: e.target.value }; touch(); } }, d.desc || ''),
        x.speeches ? h('button', { class: 'bs-link', type: 'button', onclick: () => { show('script'); ED.goto(x.first + 1); } }, L('Fyrsta lína →', 'First line →')) : null,
        !x.speeches ? h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => { delete SC.chars[nm]; touch(); renderCast(); } }, L('Fjarlægja', 'Remove')) : null);
    })));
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
    sc: () => SC, types: () => ED.types(), touch, goto: goScript,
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
  { const on = $(`.bs-views [data-v="${v}"]`); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }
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
  if (v === 'script') { cueLabels(); requestAnimationFrame(() => ED.view.focus()); }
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
      h('button', { class: 'bs-link', type: 'button', onclick: () => printScript({ onlyChanged: true }) }, L('Prenta breyttu atriðin', 'Print the changed scenes')),
      h('button', { class: 'bs-link', type: 'button', onclick: () => { delete SC.rev; touch(); applyRev(true); d.close(); versionsDlg(); } }, L('Hætta að merkja', 'Stop marking'))) : null,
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
    f('title', L('Titill', 'Title')), f('credit', L('Undir titli', 'Under the title'), { ph: L('eftir', 'by') }), f('author', L('Höfundur', 'Author')), f('source', L('Byggt á (valfrjálst)', 'Based on (optional)')),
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
  if (!go) return;
  PRINTING = true;
  document.title = title || SC.title || L('Handrit', 'Script');
  print();
  document.title = 'Baksviðs';
}
/* the browser's own Print (its menu, or the share sheet on a tablet) gets the plain script, never what was printed last
   (a stage manager's copy with its cues, a cue sheet); and nothing is left behind after printing */
addEventListener('beforeprint', () => { if (!PRINTING && SC && ED) printScript({ go: false }); });
addEventListener('afterprint', () => { PRINTING = false; setTimeout(() => { if (!PRINTING) $('#bsPrint').innerHTML = ''; }, 500); });
function printScript({ onlyChanged = false, cues = false, go = true } = {}) {
  const lines = SC.text.split('\n'), types = ED.types();
  const castList = SC.printCast === false || onlyChanged ? [] : (() => {
    const c = F.cast(lines);
    const names = [...new Set([...c.map(x => x.name), ...Object.keys(SC.chars || {})])];
    return names.map(n => ({ name: n, desc: (SC.chars?.[n] || {}).desc || '' }));
  })();
  const meta = { ...(SC.meta || {}), title: SC.meta?.title || SC.title };
  const opt = { castList, labels: { by: L('eftir', 'by'), cast: L('Persónur', 'Characters') }, cues: cues && (EN ? true : { LX: 'LJÓS', SQ: 'HLJÓÐ', AV: 'MYND' }) };
  if (SC.rev && REVSET) {
    opt.changed = REVSET;
    meta.draft = [meta.draft, L(`${revName(SC.rev)} endurskoðun, `, `${revName(SC.rev)} revision, `) + dateLong()].filter(Boolean).join(' · ');
  }
  if (onlyChanged) {
    if (!REVSET || !REVSET.size) return alert(L('Ekkert hefur breyst enn síðan útgáfan sem þú merktir frá.', 'Nothing has changed yet since the version you marked from.'));
    const keep = scenesOf(lines, types).filter(p => [...REVSET].some(i => i >= p.line && i < p.end)).map(p => [p.line, p.end]);
    if ([...REVSET].some(i => !keep.some(([x, z]) => i >= x && i < z))) keep.unshift([0, (scenesOf(lines, types)[0] || { line: lines.length }).line]);
    opt.keep = keep; opt.pageOf = i => F.pageAt(lines, i, types); opt.pageLabel = L('bls. ', 'p. ');
    return printHTML(`<header class="pp-dochead"><h1>${F.inline(meta.title || '')}</h1><p>${F.inline(L(`Breytt atriði — ${revName(SC.rev).toLowerCase()} endurskoðun, ${dateLong()}. Stjarna merkir breytta línu.`, `Changed scenes — ${revName(SC.rev).toLowerCase()} revision, ${dateLong()}. A star marks a changed line.`))}</p></header>` + F.toHTML(SC.text, {}, opt));
  }
  printHTML(F.toHTML(SC.text, meta, opt), null, go);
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
    const at = new Date().toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', hour12: false });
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
  ], [h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => { d.close(); printHTML(sidesHTML(SC, types, who.value, mode.value), SC.title + ' — ' + who.value); } }, L('Prenta', 'Print'))]);
}
function moreMenu(btn) {
  const close = () => { m.remove(); removeEventListener('pointerdown', out, true); };
  const out = e => { if (!m.contains(e.target) && e.target !== btn) close(); };
  const item = (label, fn, sub) => h('button', { type: 'button', role: 'menuitem', onclick: () => { close(); fn(); } }, h('span', {}, label), sub ? h('small', {}, sub) : null);
  const m = h('div', { class: 'bs-menu', role: 'menu' },
    item(L('Titilsíða…', 'Title page…'), titleDlg),
    item(L('Prenta / vista sem PDF', 'Print / save as PDF'), () => printScript(), '⌘P'),
    item(L('Prenta með ljósa- og hljóðmerkjum', 'Print with light and sound cues'), () => printScript({ cues: true }), L('eintak sýningarstjórans', 'the stage manager’s copy')),
    item(L('Hlutverk handa leikara…', 'Sides for an actor…'), sidesDlg, L('bara þeirra atriði', 'only their scenes')),
    item(L('Leikskrá…', 'Programme…'), () => programmeDlg(SC, { types: ED.types(), touch, print: (html, t) => printHTML(html, t) }), L('persónur, leikendur, aðstandendur, hljóðin', 'characters, cast, team, the sounds')),
    item(L('Atriðið sem drög fyrir vefinn…', 'This scene as a draft for the website…'), sceneToPost, L('bíður í /admin, ekkert birtist', 'waits in /admin, nothing is published')),
    h('hr'),
    item(L('Samlestur: lesið upphátt', 'Table read: read aloud'), () => { show('script'); openTableRead({ sc: () => SC, types: () => ED.types(), touch, goto: l => ED.goto(l), cursor: () => lineNow }); }, L('rödd fyrir hverja persónu, og tíminn', 'a voice per character, and the time')),
    h('hr'),
    item(L('Sækja sem .fountain', 'Download as .fountain'), () => download(fileName('.fountain'), F.toFountain(SC.text, { ...(SC.meta || {}), title: SC.meta?.title || SC.title })), L('opnast í Highland, Final Draft …', 'opens in Highland, Final Draft …')),
    item(L('Opna .fountain-skrá…', 'Open a .fountain file…'), () => $('#bsFile').click(), L('verður nýtt verk', 'becomes a new work')),
    h('hr'),
    ...(SYNC ? [
      drive.signedIn() || localStorage.getItem('bs.driveOn')
        ? item(L('Opna möppuna í Google Drive', 'Open the folder in Google Drive'), () => { const r = SYNC.book().root; r ? window.open(drive.folderUrl(r), '_blank', 'noopener') : connect(); }, L('Baksviðs-mappan þín', 'your Baksviðs folder'))
        : item(L('Tengja Google Drive', 'Connect Google Drive'), connect, L('allt geymt líka í Drive-inu þínu', 'everything kept in your Drive too')),
      localStorage.getItem('bs.driveOn') ? item(L('Aftengja Google Drive', 'Disconnect Google Drive'), () => {
        if (!confirm(L('Aftengja Drive á þessari tölvu? Ekkert er tekið úr Drive og ekkert af þessari tölvu; það hættir bara að samstilla hér þar til þú tengir aftur.', 'Disconnect Drive on this computer? Nothing is taken out of Drive or off this computer; it just stops syncing here until you connect again.'))) return;
        drive.signOut(); localStorage.removeItem('bs.driveOn'); localStorage.removeItem('bs.pending'); pending = false; driveState('off');
      }) : null,
      h('hr')] : []),
    item(L('Taka afrit af öllu', 'Back up everything'), async () => download('baksvid-afrit-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(await dump()), 'application/json'), L('ein skrá með öllum verkum og útgáfum', 'one file with every work and version')),
    item(L('Setja inn afrit…', 'Restore a backup…'), () => $('#bsBackup').click()),
    h('hr'),
    item(L('Letur: ', 'Font: ') + (EN ? { ritvel: 'Typewriter', bok: 'Book', hreint: 'Clean' } : { ritvel: 'Ritvél', bok: 'Bók', hreint: 'Hreint' })[prefs.font], () => { prefs.font = { ritvel: 'bok', bok: 'hreint', hreint: 'ritvel' }[prefs.font]; savePrefs(); applyPrefs(); }),
    item((prefs.typewriter ? '✓ ' : '') + L('Ritvélarskrun', 'Typewriter scrolling'), () => { prefs.typewriter = !prefs.typewriter; savePrefs(); ED.typewriter(prefs.typewriter); }, L('línan sem þú skrifar er alltaf í miðjunni', 'the line you write stays in the middle')),
    item((prefs.dark ? '✓ ' : '') + L('Dökk síða', 'Dark page'), () => { prefs.dark = !prefs.dark; savePrefs(); applyPrefs(); }),
    h('hr'),
    item(L('Henda þessu verki', 'Throw this work away'), async () => {
      if (!confirm(L(`Setja „${SC.title}“ í ruslafötuna? Þú getur sótt það þangað aftur.`, `Put “${SC.title}” in the bin? You can bring it back from there.`))) return;
      await save(); const s = await scripts.get(SC.id); s.trashed = true; await scripts.put(s);
      ALL = await scripts.all(); const next = ALL.find(x => !x.trashed);
      next ? open(next.id) : newScript();
    }),
    item(L('Hætta í dag…', 'Stop for today…'), stopDay, L('hvar þú hættir, og ein spurning heim', 'where you stopped, and one question home')),
    item(L('Flýtilyklar og hjálp', 'Shortcuts and help'), helpDlg, '?'),
    item(L('Yfirferð um Baksviðs', 'A walk through Baksviðs'), () => tour(), L('stutta kynningin aftur', 'the short tour again')),
    h('hr'),
    item(EN ? 'Íslenska' : 'English', async () => { await save(); setLang(EN ? 'is' : 'en'); }, EN ? 'skipta yfir á íslensku' : 'show Baksviðs in English'),
    locked() ? item(L('Læsa Baksviðs', 'Lock Baksviðs'), async () => { await save(); lockAgain(); }, L('lykilorðið næst þegar opnað er', 'the password next time it opens')) : null);
  const r = btn.getBoundingClientRect();
  m.style.top = r.bottom + 6 + 'px'; m.style.right = Math.max(8, innerWidth - r.right) + 'px';
  document.body.append(m);
  addEventListener('pointerdown', out, true);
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
const driveOn = () => !!localStorage.getItem('bs.driveOn');
let pending = localStorage.getItem('bs.pending') === '1', pendSeq = 0, roundSeq = -1;
function changed(ms) {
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
  const at = last ? new Date(last).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
  const T = {
    off: ['', L('Tengja Google Drive: þá er allt líka geymt í Drive-inu þínu', 'Connect Google Drive: then everything is kept in your Drive too')],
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
    },
  });
  const b = h('button', { class: 'bs-drive mono', id: 'bsDrive', type: 'button', onclick: () => drive.signedIn() ? SYNC.now().catch(() => { }) : connect() },
    h('i', { 'aria-hidden': 'true', html: SYNC_ICON }), h('span', { class: 'bs-drive__t' }));
  $('#bsVersions').before(b);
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
  if (r !== 'handrit') ['#bsPaper', '#bsCards', '#bsCast', '#bsPlot', '#bsMap', '#bsTr'].forEach(x => { $(x).hidden = true; });
  if (ASK) ASK.toggle(false);
  if (r === 'handrit') show(prefs.view || 'script');
  ROOMSX.show(r);
  $('.bs-desk').scrollTop = 0;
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
  atScript(); // first, so the tour sees which buttons this screen shows
  runTour([
    { at: null, title: L('Velkomin baksviðs', 'Welcome backstage'), before: atScript,
      text: [L('Þetta herbergi er bara fyrir þig. Það er hvergi tengt af vefnum og enginn annar sér það.', 'This room is only for you. Nothing on the website links here, and no one else sees it.'),
        L('Hér er stutt yfirferð, eitt atriði í einu. Það tekur um mínútu, og þú getur sleppt henni hvenær sem er.', 'Here is a short walk-through, one thing at a time. It takes about a minute, and you can skip it at any point.')] },
    { at: '.bs-rooms', title: L('Herbergin', 'The rooms'), before: () => { setRoom('handrit'); side(true); },
      text: L('Handrit, Hugmyndir (líka úr símanum: texti, myndir, rödd), Útlit (borð fyrir leikmynd, búninga og ljós), Hljóð, Dagbók og Umsóknir.', 'Script, Ideas (from your phone too: text, pictures, voice), Looks (boards for set, costumes and light), Sounds, Diary and Submissions.') },
    { at: '#bsWorks', title: L('Verkin þín', 'Your works'), before: () => side(true),
      text: L('Hvert verk á sinn stað hér. Fyrir neðan er uppbygging verksins: smelltu á atriði til að fara þangað.', 'Each work has its place here. Below is the outline of the play: click a scene to go there.') },
    { at: '.bs-paper', title: L('Síðan', 'The page'), before: atScript,
      text: [L('Hér skrifarðu. Enter fer í næstu línu og Tab skiptir um gerð hennar: persóna, replika, sviðslýsing, atriði.', 'This is where you write. Enter goes to the next line and Tab changes its kind: character, speech, direction, scene.'),
        L('Allt er vistað jafnóðum.', 'Everything is saved as you go.')] },
    { at: '#bsType', title: L('Gerð línunnar', 'Kind of line'), before: atScript,
      text: L('Hér velurðu líka gerðina, og setur inn athugasemd [[sem aldrei prentast]], leikmun, ljósamerki og ♪ hljóð sem samlesturinn spilar.', 'Here you choose the kind too, and put in a comment [[that never prints]], a prop, a light cue and a ♪ sound the table read plays.') },
    { at: '#bsShow', title: L('Sýna', 'Show'), before: atScript,
      text: L('Felur merki og athugasemdir af síðunni þegar þú vilt bara textinn. Ekkert hverfur úr handritinu.', 'Hides cues and comments from the page when you just want the text. Nothing leaves the script.') },
    { at: '.bs-views', title: L('Sama verkið, aðrar hliðar', 'The same play, other sides'), before: atScript,
      text: L('Spjöld (atriðin til að raða), Persónur, Kort (allt kvöldið í einni línu), Sviðið (búningar, leikmunir, ljós og hljóð, grunnmyndir, æfingar), Þýðing og Hljóðborð fyrir æfingar.', 'Cards (the scenes to arrange), Characters, Map (the whole evening in one line), Stage (costumes, props, light and sound, ground plans, rehearsals), Translation, and the Soundboard for rehearsals.') },
    { at: '#bsAskBtn', title: L('Spyrja', 'Ask'), before: atScript,
      text: L('Dramatúrginn. Hann spyr spurninga um verkið, svo þú hugsir lengra, og skrifar aldrei neitt fyrir þig.', 'The dramaturg. It asks questions about the play, so you think further, and never writes anything for you.') },
    { at: '#bsDrive', title: L('Google Drive', 'Google Drive'), before: atScript,
      text: L('Allt er geymt í þessum vafra. Tengdu Drive-ið þitt og þá er það líka geymt þar og bíður þín á hinum tölvunum og í símanum.', 'Everything is kept in this browser. Connect your Drive and it is kept there too, waiting for you on your other computers and your phone.') },
    { at: '#bsVersions', title: L('Útgáfur', 'Versions'), before: atScript,
      text: L('Geymdu handritið eins og það er núna, áður en þú breytir miklu. Þú getur alltaf borið saman eða sótt eldri útgáfu.', 'Keep the script as it is now, before a big change. You can always compare or bring back an older version.') },
    { at: '#bsMore', title: L('Meira', 'More'), before: atScript,
      text: L('Prenta og vista sem PDF, samlestur upphátt, hlutverk handa leikurum, leikskrá, og þessi yfirferð aftur.', 'Print and save as PDF, a table read aloud, sides for actors, a programme, and this walk-through again.') },
    { at: null, title: L('Eitt enn: ?', 'One more thing: ?'), before: atScript,
      text: [L('Litla ? á hverri síðu segir hvað hún gerir. Ýttu á ? á lyklaborðinu til að sjá flýtilyklana.', 'The little ? on each page says what it does. Press ? on the keyboard to see the shortcuts.'),
        L('Gangi þér vel.', 'Have a good time writing.')] },
  ], { done: () => { prefs.toured = true; prefs.toldStore = true; savePrefs(); if (NARROW.matches) drawer(false); ED.view.focus(); } });
}
function applyPrefs() {
  document.body.dataset.font = prefs.font;
  document.body.classList.toggle('is-darkpaper', !!prefs.dark);
  document.body.classList.toggle('is-noside', !prefs.side && !NARROW.matches);
}
// on a phone the side is a drawer: it opens on the button and closes when she picks something
const drawer = open => document.body.classList.toggle('is-sideopen', open);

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
  $('#bsLang').addEventListener('click', async () => { await save(); setLang(EN ? 'is' : 'en'); });
  if (EN) $('#bsLang').setAttribute('lang', 'is');
  $('#bsVersions').addEventListener('click', versionsDlg);
  $('#bsSide').addEventListener('click', () => { if (NARROW.matches) return drawer(!document.body.classList.contains('is-sideopen')); prefs.side = !prefs.side; savePrefs(); applyPrefs(); });
  $('.bs-side').addEventListener('click', e => { if (NARROW.matches && e.target.closest('.bs-work, .bs-ol, #bsNew, .bs-filter, .bs-tag')) drawer(false); });
  $('.bs-desk').addEventListener('pointerdown', () => drawer(false));
  NARROW.addEventListener('change', applyPrefs);
  $('#bsFocus').addEventListener('click', () => { document.body.classList.toggle('is-focus'); if (document.body.classList.contains('is-focus')) ED.view.focus(); });
  $$('.bs-views [data-v]').forEach(b => b.addEventListener('click', () => show(b.dataset.v)));
  // the kind-of-line menu closes as soon as she has chosen (and on a click elsewhere, or Esc)
  const elMenu = on => $('.bs-el').classList.toggle('is-open', on);
  $$('.bs-el [data-t]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); ED.setType(b.dataset.t); elMenu(false); }));
  $$('.bs-el [data-tag]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); elMenu(false); if (b.dataset.tag === 'SQend') endHere(); else ED.tag(b.dataset.tag); }));
  $$('.bs-el [data-wrap]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); elMenu(false); ED.wrap('[[', ']]'); }));
  $('#bsType').addEventListener('click', () => elMenu(!$('.bs-el').classList.contains('is-open')));
  ED.hide?.(prefs.hide || []);
  showLabel();
  $('#bsShow').addEventListener('click', e => showMenu(e.currentTarget));
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.bs-el, #bsType')) elMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') elMenu(false); });
  $('#bsFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const { text, meta } = F.fromFountain(await f.text());
    newScript(text, { ...meta, title: meta.title || f.name.replace(/\.(fountain|txt|spmd)$/i, '') });
  });
  $('#bsBackup').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const n = await restore(JSON.parse(await f.text())); ALL = await scripts.all(); renderList(); alert(n ? L(`${n} verk sett inn.`, `${n} works restored.`) : L('Ekkert nýtt í afritinu: allt var þegar hér, jafn nýtt eða nýrra.', 'Nothing new in the backup: everything was already here, as new or newer.')); }
    catch { alert(L('Þetta er ekki afrit úr Baksviðs.', 'This is not a Baksviðs backup.')); }
  });
  addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); }
    if ((e.metaKey || e.ctrlKey) && e.key === 'p') { e.preventDefault(); printScript(); }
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
  $('#bsAskBtn').addEventListener('click', () => ASK.toggle());
  $$('.bs-rooms [data-room]').forEach(b => b.addEventListener('click', () => { setRoom(b.dataset.room); if (NARROW.matches) drawer(false); }));
  setupDrive();
  // a deadline within a week, not yet sent: a mark on the room button, and a word in the corner once a day
  const due = async () => {
    const d = await ROOMSX.dueSoon(), b = $('.bs-rooms [data-room="umsoknir"]');
    b.dataset.due = d.length ? String(d.length) : '';
    b.title = d.map(x => `${x.to}: ${x.days < 0 ? L('fresturinn liðinn', 'deadline passed') : x.days === 0 ? L('í dag', 'today') : x.days === 1 ? L('á morgun', 'tomorrow') : L(`eftir ${x.days} daga`, `in ${x.days} days`)}`).join('\n');
    return d;
  };
  due().then(d => { const k = 'bs.dueTold'; if (d.length && localStorage.getItem(k) !== new Date().toDateString()) { localStorage.setItem(k, new Date().toDateString()); setTimeout(() => status(L('Skilafrestur: ', 'Deadline: ') + d[0].to + ' — ' + (d[0].days <= 0 ? L('í dag', 'today') : d[0].days === 1 ? L('á morgun', 'tomorrow') : L(`eftir ${d[0].days} daga`, `in ${d[0].days} days`)), 'is-due'), 1500); } }).catch(() => { });
  setInterval(() => due().catch(() => { }), 10 * 60e3);
  ALL = await scripts.all();
  if (!ALL.length) await newScript(EN ? DEMO_EN : DEMO, { title: L('Prufa — svona virkar þetta', 'Try me — this is how it works') });
  else await open((ALL.find(s => s.id === prefs.last && !s.trashed) || ALL.find(s => !s.trashed) || ALL[0]).id);
  show(prefs.view || 'script');
  setRoom(prefs.room || 'handrit');
  persist();
  // the site's keeper of copies, so this room opens and works without a connection too
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js').catch(() => { });
  document.body.classList.add('is-ready');
  // the first time: the welcome tour (it can be taken again from the ⋯ menu)
  if (!prefs.toured) setTimeout(() => tour(), 700);
}
boot().catch(e => { console.error(e); ($('#bsBoot') || $('#bsEditor')).textContent = L('Tókst ekki að opna: ', 'Could not open: ') + (e && e.message || e); });
