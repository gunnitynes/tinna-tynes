/* Baksviðs — Læra línurnar: an actor's own lines hidden, the others' lines shown (or read aloud by the
   table read's voices) up to each of theirs. A hint gives the first letters, then a word at a time;
   "Sýna" shows the line, and they mark whether they had it. What they had is kept (sc.learn), so the
   next time can be only the lines not yet known. Nothing leaves the computer. */
import * as F from './fountain.js?v=20261211j';
import { h, fill, L, LOC, help } from './ui.js?v=20261211j';
import { scenesOf, sidesKeep } from './production.js?v=20261211j';
import { readingOf } from './tableread.js?v=20261211j';

const firstLetters = s => s.replace(/([\p{L}\p{N}])[\p{L}\p{N}'’-]*/gu, '$1');

/** ctx: { sc(), types(), touch(), goto(line), who? } */
export function openLearn(ctx) {
  document.querySelector('.bs-learn')?.remove();
  const sc = ctx.sc(), types = ctx.types(), lines = sc.text.split('\n');
  const names = [...new Set(F.cast(lines, types).map(c => c.name))];
  if (!names.length) return alert(L('Það eru engar persónur í verkinu enn.', 'There are no characters in the play yet.'));
  const scenes = scenesOf(lines, types);
  const all = readingOf(sc.text, types, { directions: true });
  const S = { who: ctx.who && names.includes(ctx.who) ? ctx.who : names[0], scene: '', only: false, aloud: false, turns: [], cur: 0, hint: 0, shown: false, score: { ok: 0, no: 0 } };
  const known = () => (sc.learn = sc.learn || {})[S.who] = (sc.learn || {})[S.who] || {};
  const keyOf = t => t.line + ':' + t.text.slice(0, 24);

  const feed = h('div', { class: 'bs-learn__feed' });
  const foot = h('div', { class: 'bs-learn__foot' });
  const tally = h('span', { class: 'mono bs-learn__tally' });
  const whoSel = h('select', { class: 'bs-sel', 'aria-label': L('Persóna', 'Character'), onchange: e => { S.who = e.target.value; build(); } }, ...names.map(n => h('option', { value: n, selected: n === S.who || null }, n)));
  const sceneSel = h('select', { class: 'bs-sel', 'aria-label': L('Atriði', 'Scene'), onchange: e => { S.scene = e.target.value; build(); } });
  const onlyChk = h('input', { type: 'checkbox', onchange: e => { S.only = e.target.checked; build(); } });
  const aloudChk = h('input', { type: 'checkbox', onchange: e => { S.aloud = e.target.checked; if (!S.aloud) speechSynthesis.cancel(); } });

  // the turns for this character: the scenes they are in (or one of them), from the top
  function build() {
    speechSynthesis?.cancel();
    const keep = sidesKeep(sc, types, S.who), inKeep = l => keep.some(([a, z]) => l >= a && l < z);
    const theirs = scenes.filter(s => inKeep(s.line));
    fill(sceneSel, h('option', { value: '' }, L(`Öll atriðin þeirra (${theirs.length})`, `All their scenes (${theirs.length})`)),
      ...theirs.map(s => h('option', { value: s.key, selected: s.key === S.scene || null }, (scenes.indexOf(s) + 1) + '. ' + (s.title || ''))));
    if (S.scene && !theirs.some(s => s.key === S.scene)) S.scene = '';
    const sel = S.scene ? theirs.filter(s => s.key === S.scene) : theirs;
    S.turns = all.filter(t => sel.some(s => t.line >= s.line && t.line < s.end));
    S.cur = 0; S.hint = 0; S.shown = false; S.score = { ok: 0, no: 0 };
    feed.replaceChildren();
    const mine = S.turns.filter(t => t.who === S.who);
    const k = known(), had = mine.filter(t => k[keyOf(t)]).length;
    tally.textContent = mine.length ? L(`${had} af ${mine.length} línum kunnar`, `${had} of ${mine.length} lines known`) : '';
    if (!mine.length) { fill(foot, h('p', { class: 'bs-empty' }, L('Engar línur hér.', 'No lines here.'))); return; }
    run();
  }
  const mineNow = t => t && t.who === S.who && !(S.only && known()[keyOf(t)]);
  const say = (t, then) => {
    if (!S.aloud || !('speechSynthesis' in window)) return then();
    const u = new SpeechSynthesisUtterance(t.text), R = sc.read || {}, v = t.who ? (R.voices || {})[t.who] : R.narrator;
    const voice = v && speechSynthesis.getVoices().find(x => x.name === v.name);
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    if (v && v.pitch) u.pitch = v.pitch;
    u.rate = (R.rate || 1) * (t.who ? 1 : 1.1);
    u.onend = u.onerror = then;
    speechSynthesis.speak(u);
  };
  // show the others' lines up to the next one of theirs (read aloud one after another when that is on)
  function run() {
    S.hint = 0; S.shown = false;
    const step = () => {
      const t = S.turns[S.cur];
      if (!t) return finish();
      if (mineNow(t)) return ask(t);
      feed.append(line(t, false)); feed.lastChild.scrollIntoView({ block: 'end', behavior: 'smooth' });
      S.cur++;
      if (S.aloud && !t.head) { fill(foot, h('p', { class: 'bs-dimtxt' }, L('Hin lesa…', 'The others are reading…'))); say(t, step); } else step();
    };
    step();
  }
  const line = (t, me, body) => h('div', { class: 'bs-learn__t' + (t.head ? ' is-head' : !t.who ? ' is-dir' : '') + (me ? ' is-me' : '') },
    t.who ? h('b', { class: 'mono' }, t.who) : null, body || h('p', {}, t.head ? t.text : t.text));
  // one of their lines: hidden, with a hint, then shown and marked
  function ask(t) {
    const words = t.text.split(/\s+/);
    const box = h('p', { class: 'bs-learn__hidden' });
    const paint = () => {
      if (S.shown) { box.textContent = t.text; box.classList.add('is-shown'); return; }
      if (!S.hint) { box.textContent = '· · ·  ' + L(`(${words.length} orð)`, `(${words.length} words)`); return; }
      box.textContent = (words.slice(0, S.hint - 1).join(' ') + (S.hint - 1 < words.length ? ' ' + firstLetters(words.slice(S.hint - 1).join(' ')) : '')).trim();
    };
    feed.append(line(t, true, box)); feed.lastChild.scrollIntoView({ block: 'end', behavior: 'smooth' });
    paint();
    const hint = () => { if (S.shown) return; S.hint = Math.min(words.length + 1, S.hint + 1); if (S.hint > words.length) S.shown = true; paint(); buttons(); };
    const show = () => { S.shown = true; paint(); buttons(); };
    const mark = ok => {
      const k = known(); if (ok && !S.hint) k[keyOf(t)] = 1; else delete k[keyOf(t)];
      S.score[ok ? 'ok' : 'no']++; ctx.touch(); count();
      box.closest('.bs-learn__t').classList.add(ok ? 'is-ok' : 'is-no');
      S.cur++; run();
    };
    const buttons = () => fill(foot, S.shown
      ? [h('button', { class: 'bs-btn bs-learn__no', type: 'button', onclick: () => mark(false) }, L('✗ Ekki enn', '✗ Not yet')),
        h('button', { class: 'bs-btn is-main bs-learn__ok', type: 'button', onclick: () => mark(true) }, L('✓ Kunni hana', '✓ Had it'))]
      : [h('button', { class: 'bs-btn', type: 'button', onclick: hint }, S.hint ? L('Meira', 'More') : L('Vísbending', 'Hint')),
        h('button', { class: 'bs-btn is-main', type: 'button', onclick: show }, L('Sýna línuna', 'Show the line'))]);
    buttons();
    S.act = { hint, show, mark };
  }
  function count() { const mine = S.turns.filter(t => t.who === S.who), k = known(); tally.textContent = L(`${mine.filter(t => k[keyOf(t)]).length} af ${mine.length} línum kunnar`, `${mine.filter(t => k[keyOf(t)]).length} of ${mine.length} lines known`); }
  function finish() {
    S.act = null;
    const n = S.score.ok + S.score.no;
    const mine = S.turns.filter(t => t.who === S.who), k = known();
    tally.textContent = L(`${mine.filter(t => k[keyOf(t)]).length} af ${mine.length} línum kunnar`, `${mine.filter(t => k[keyOf(t)]).length} of ${mine.length} lines known`);
    fill(foot, h('p', {}, n ? L(`Búið: ${S.score.ok} af ${n} án hjálpar.`, `Done: ${S.score.ok} of ${n} without help.`) : L('Búið.', 'Done.')),
      h('button', { class: 'bs-btn', type: 'button', onclick: build }, L('Aftur frá byrjun', 'Again from the top')),
      S.score.no ? h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => { S.only = true; onlyChk.checked = true; build(); } }, L('Bara þær sem vantar', 'Only the ones missing')) : null);
  }
  const close = () => { speechSynthesis?.cancel(); removeEventListener('keydown', key, true); o.remove(); };
  const key = e => {
    if (e.target.closest && e.target.closest('select,input')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(); }
    if (!S.act) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (S.shown) S.act.mark(true); else S.act.show(); }
    else if (e.key.toLowerCase() === 'h') { e.preventDefault(); S.act.hint(); }
    else if ((e.key === 'Backspace' || e.key === 'ArrowLeft') && S.shown) { e.preventDefault(); S.act.mark(false); }
  };
  const o = h('div', { class: 'bs-learn', role: 'dialog', 'aria-modal': 'true', 'aria-label': L('Læra línurnar', 'Learn the lines') },
    h('header', {},
      h('b', {}, L('Læra línurnar', 'Learn the lines')), whoSel, sceneSel,
      h('label', { class: 'bs-fx__chk' }, onlyChk, h('span', {}, L('bara ókunnar', 'only unknown'))),
      'speechSynthesis' in window ? h('label', { class: 'bs-fx__chk', title: L('Raddirnar úr samlestrinum lesa hin hlutverkin', 'The table read’s voices read the other parts') }, aloudChk, h('span', {}, L('hin upphátt', 'others aloud'))) : null,
      help(L('Línurnar þínar eru faldar; hin birtast fram að næstu línu þinni. Segðu hana, og ýttu svo á Sýna (bil). Vísbending (H): fyrst fyrstu stafirnir, svo orð fyrir orð. ✓ Kunni hana (bil) eða ✗ Ekki enn (←). Það sem þú kunnir án hjálpar er munað.', 'Your lines are hidden; the others show up to your next one. Say it, then press Show (space). Hint (H): first the first letters, then a word at a time. ✓ Had it (space) or ✗ Not yet (←). What you had without help is remembered.')),
      tally,
      h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Loka', 'Close'), onclick: close }, '✕')),
    feed, foot);
  addEventListener('keydown', key, true);
  document.body.append(o);
  build();
}
