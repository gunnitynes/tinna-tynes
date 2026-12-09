/* Baksviðs — Samlestur: the play read aloud at the table, a voice for each character.
   The browser's own voices (speechSynthesis): free, nothing leaves the computer. She can take
   one part herself ("Ég"): the reading stops at her lines until she says them and presses space.
   It keeps the time: how long each scene took read aloud, kept on the script (sc.reads).
   Not every language has a voice on every computer (macOS has none for Icelandic); then the
   nearest one reads, and says so. */
import * as F from './fountain.js?v=20261209n';
import { h, fill, L, EN, dateLong } from './ui.js?v=20261209n';
import { scenesOf } from './production.js?v=20261209n';

const ME = '__me', NONE = '__none';
const mmss = s => { s = Math.round(s); const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
const voicesReady = () => new Promise(ok => {
  const v = speechSynthesis.getVoices(); if (v.length) return ok(v);
  speechSynthesis.addEventListener('voiceschanged', () => ok(speechSynthesis.getVoices()), { once: true });
  setTimeout(() => ok(speechSynthesis.getVoices()), 2000);
});
// for a language with no voice here, the nearest that has one
const NEAR = { is: ['nb', 'no', 'da', 'sv', 'fo', 'de'], fo: ['da', 'nb', 'is'], nn: ['nb', 'no', 'da', 'sv'] };

/** what is said, in order: [{ line, who|null (a direction), text, scene }] */
export function readingOf(text, types, { directions = true } = {}) {
  const lines = text.split('\n'), out = [];
  let who = null, scene = -1;
  types.forEach((t, i) => {
    const l = lines[i];
    if (t === 'scene') { scene = i; who = null; out.push({ line: i, who: null, text: F.bare(l.slice(F.prefixOf(l, t).length)), scene, head: true }); return; }
    if (t === 'act') { who = null; out.push({ line: i, who: null, text: F.bare(l.slice(F.prefixOf(l, t).length)), scene, head: true }); return; }
    if (t === 'character') { who = F.nameOf(l); return; }
    if ((t === 'dialogue' || t === 'lyric') && who) { const s = F.bare(l).trim(); if (s) out.push({ line: i, who, text: s, scene }); return; }
    if (t === 'paren') return;
    if (t !== 'blank') who = null;
    if (t === 'direction' && directions) { const s = F.bare(l).trim(); if (s) out.push({ line: i, who: null, text: s, scene }); }
  });
  // one speech over several lines is one turn
  return out.reduce((a, x) => { const p = a[a.length - 1]; if (p && !x.head && !p.head && p.who === x.who && x.line - p.line <= 2 && p.who) { p.text += ' ' + x.text; return a; } a.push({ ...x }); return a; }, []);
}

/** ctx: { sc(), types(), touch(), goto(line), lang() } — opens the reading bar */
export async function openTableRead(ctx) {
  if (!('speechSynthesis' in window)) return alert(L('Þessi vafri getur ekki lesið upphátt.', 'This browser cannot read aloud.'));
  document.querySelector('.bs-read')?.remove();
  const sc = ctx.sc(), types = ctx.types();
  const lines = sc.text.split('\n'), scenes = scenesOf(lines, types);
  const all = await voicesReady();
  const want = (sc.readLang || (EN ? 'en' : 'is')).slice(0, 2);
  const byLang = l => all.filter(v => v.lang.toLowerCase().startsWith(l));
  let pool = byLang(want), near = null;
  // no voice in the play's language: every near one, so the characters still sound apart
  if (!pool.length) { const ls = (NEAR[want] || ['en']).filter(l => byLang(l).length); if (ls.length) { near = ls[0]; pool = ls.flatMap(byLang); } }
  if (!pool.length) pool = all;
  const R = sc.read = sc.read || { voices: {}, directions: true, rate: 1 };
  const names = [...new Set(F.cast(lines, types).map(c => c.name))];
  // a voice each, different where there are enough of them; the stage directions get their own
  const pick = (i, used) => pool.find(v => !used.has(v.name)) || pool[i % pool.length];
  const used = new Set(Object.values(R.voices).map(v => v.name));
  // where voices run out, the same voice higher or lower
  const PITCH = [1, 1.25, .82, 1.4, .7, 1.12, .92];
  names.forEach((n, i) => { if (!R.voices[n]) { const v = pick(i, used); const twice = v && used.has(v.name); R.voices[n] = { name: v ? v.name : '', pitch: twice ? PITCH[(i % (PITCH.length - 1)) + 1] : 1 }; if (v) used.add(v.name); } });
  if (!R.narrator) R.narrator = { name: (pool[pool.length - 1] || {}).name || '', pitch: .9 };
  const voiceOf = name => all.find(v => v.name === name) || pool[0];

  let turns = readingOf(sc.text, types, { directions: R.directions });
  let at = Math.max(0, turns.findIndex(t => t.line >= (ctx.cursor ? ctx.cursor() - 1 : 0)) - 0);
  if (at < 0) at = 0;
  let playing = false, waitingMe = false, sceneStart = null, sceneKey = null, elapsed = {}, startedAt = 0;
  const keyOfLine = line => { const s = scenes.find(p => line >= p.line && line < p.end); return s ? s.key : null; };

  const bar = h('div', { class: 'bs-read', role: 'region', 'aria-label': L('Samlestur', 'Table read') });
  const now = h('div', { class: 'bs-read__now' });
  const clock = h('span', { class: 'bs-read__clock mono' }, '0:00');
  const btnPlay = h('button', { class: 'bs-read__play', type: 'button', 'aria-label': L('Spila', 'Play'), onclick: () => playing ? pause() : play() });
  const setPlayIcon = () => { btnPlay.innerHTML = playing ? '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>'; btnPlay.setAttribute('aria-label', playing ? L('Hlé', 'Pause') : L('Spila', 'Play')); };
  const speechTotal = () => Object.values(elapsed).reduce((a, b) => a + b, 0) + (sceneStart ? (performance.now() - sceneStart) / 1000 : 0);

  function show() {
    const t = turns[at];
    if (!t) return fill(now, h('span', {}, L('Búið.', 'The end.')));
    fill(now,
      h('b', { class: 'mono' }, t.head ? '' : t.who ? (R.voices[t.who]?.name === ME ? t.who + L(' — þú', ' — you') : t.who) : L('sviðslýsing', 'direction')),
      h('span', { class: t.who ? '' : 'is-dir' }, t.text.length > 160 ? t.text.slice(0, 160) + '…' : t.text),
      waitingMe ? h('small', { class: 'bs-read__me' }, L('Þín lína: lestu hana og ýttu á bilslána', 'Your line: say it, then press space')) : null);
  }
  function tickScene(t) {
    const k = keyOfLine(t.line);
    if (k === sceneKey) return;
    if (sceneKey && sceneStart) elapsed[sceneKey] = (elapsed[sceneKey] || 0) + (performance.now() - sceneStart) / 1000;
    sceneKey = k; sceneStart = k ? performance.now() : null;
  }
  function stopClock() { if (sceneKey && sceneStart) { elapsed[sceneKey] = (elapsed[sceneKey] || 0) + (performance.now() - sceneStart) / 1000; sceneStart = null; } }
  const sentences = s => s.match(/[^.!?…]+[.!?…]*["“”»]?\s*/g) || [s];
  let token = 0;
  function say() {
    const my = ++token;
    const t = turns[at];
    if (!t) { finish(); return; }
    tickScene(t);
    ctx.goto(t.line + 1);
    const v = t.who ? R.voices[t.who] : R.narrator;
    waitingMe = !!(v && v.name === ME);
    show();
    if (waitingMe) return;                      // her own line: space, or ▶▶, moves on
    if (v && v.name === NONE) return next();
    const parts = sentences(t.text);
    let k = 0;
    const one = () => {
      if (my !== token || !playing) return;
      if (k >= parts.length) { at++; return setTimeout(() => { if (my === token && playing) say(); }, t.who ? 280 : 420); }
      const u = new SpeechSynthesisUtterance(parts[k++]);
      const voice = voiceOf(v ? v.name : '');
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = R.rate * (t.who ? 1 : 1.05); u.pitch = v ? v.pitch : 1;
      u.onend = one; u.onerror = e => { if (e.error !== 'interrupted' && e.error !== 'canceled') one(); };
      speechSynthesis.speak(u);
    };
    one();
  }
  function play() { if (!turns[at]) at = 0; playing = true; startedAt = startedAt || Date.now(); setPlayIcon(); say(); }
  function pause() { playing = false; token++; speechSynthesis.cancel(); stopClock(); sceneKey = null; waitingMe = false; setPlayIcon(); show(); if (Object.keys(elapsed).length) { finish(); } }
  function next() { token++; speechSynthesis.cancel(); at = Math.min(turns.length, at + 1); waitingMe = false; playing ? say() : show(); }
  function prev() { token++; speechSynthesis.cancel(); at = Math.max(0, at - 1); waitingMe = false; playing ? say() : show(); }
  let kept = null;
  function finish() {
    playing = false; setPlayIcon(); stopClock();
    if (Object.keys(elapsed).length) {
      // one entry per sitting: going on after a pause updates it
      const rec = { at: Date.now(), total: Math.round(speechTotal()), scenes: Object.fromEntries(Object.entries(elapsed).map(([k, v]) => [k, Math.round(v)])), rate: R.rate, whole: at >= turns.length };
      sc.reads = kept ? [rec, ...(sc.reads || []).slice(1)] : [rec, ...(sc.reads || [])].slice(0, 5);
      kept = rec; ctx.touch();
    }
    show(); fill(times, ...timesList());
  }
  function close() { pause(); if (Object.keys(elapsed).length) finish(); clearInterval(clk); removeEventListener('keydown', key, true); bar.remove(); document.body.classList.remove('is-reading'); }
  const key = e => {
    if (e.target.closest('input, textarea, select, .cm-content, dialog')) { if (!(e.target.closest('.cm-content') && e.key === ' ' && waitingMe)) return; }
    if (e.key === ' ' && (waitingMe || e.target === document.body || bar.contains(e.target))) { e.preventDefault(); if (waitingMe) { at++; waitingMe = false; say(); } else (playing ? pause() : play()); }
    if (e.key === 'Escape') close();
  };
  addEventListener('keydown', key, true);

  /* the casting: a voice per character, "you" for the part she reads herself */
  const voiceSel = (cur, onPick, withMe = true) => h('select', { class: 'bs-sel', onchange: e => onPick(e.target.value) },
    withMe ? h('option', { value: ME, selected: cur === ME }, L('Ég les sjálf', 'I read it myself')) : null,
    h('option', { value: NONE, selected: cur === NONE }, L('— þögn —', '— silent —')),
    ...pool.map(v => h('option', { value: v.name, selected: v.name === cur }, v.name.replace(/\s*\(.*\)$/, '') + ' · ' + v.lang)));
  const cast = h('div', { class: 'bs-read__cast' });
  const times = h('div', { class: 'bs-read__times' });
  const timesList = () => {
    const last = (sc.reads || [])[0];
    if (!last) return [h('p', { class: 'bs-hint' }, L('Tíminn er mældur á meðan lesið er: hvert atriði og allt verkið.', 'The time is measured as it reads: each scene and the whole play.'))];
    const est = F.measure(lines, types).minutes * 60;
    return [h('p', { class: 'bs-hint' }, L(`Síðasti lestur (${dateLong(last.at)}${last.whole ? '' : ', hluti'}): ${mmss(last.total)}. Áætlun út frá orðafjölda: ${mmss(est)}.`, `Last read (${dateLong(last.at)}${last.whole ? '' : ', part'}): ${mmss(last.total)}. Estimate from the word count: ${mmss(est)}.`)),
      h('ol', { class: 'bs-read__scenes' }, ...scenes.filter(p => last.scenes[p.key]).map(p => h('li', {}, h('span', {}, p.title), h('span', { class: 'mono' }, mmss(last.scenes[p.key])))))];
  };
  function renderCast() {
    fill(cast,
      h('label', { class: 'bs-f bs-f--inline' }, h('span', {}, L('Mál verksins', 'Language of the play')), h('select', { class: 'bs-sel', onchange: e => { sc.readLang = e.target.value; sc.read = { voices: {}, directions: R.directions, rate: R.rate }; ctx.touch(); close(); openTableRead(ctx); } },
        ...['is', 'en', 'da', 'nb', 'sv', 'fi', 'de', 'nl', 'fr', 'es', 'it', 'pl'].filter(l => l === 'is' || l === 'en' || byLang(l).length).map(l => h('option', { value: l, selected: l === want }, (EN ? { is: 'Icelandic', en: 'English', da: 'Danish', nb: 'Norwegian', sv: 'Swedish', fi: 'Finnish', de: 'German', nl: 'Dutch', fr: 'French', es: 'Spanish', it: 'Italian', pl: 'Polish' } : { is: 'Íslenska', en: 'Enska', da: 'Danska', nb: 'Norska', sv: 'Sænska', fi: 'Finnska', de: 'Þýska', nl: 'Hollenska', fr: 'Franska', es: 'Spænska', it: 'Ítalska', pl: 'Pólska' })[l])))),
      near ? h('p', { class: 'bs-warn' }, L(`Þessi tölva á enga íslenska rödd, svo ${near === 'nb' || near === 'no' ? 'norsk' : near === 'da' ? 'dönsk' : near === 'sv' ? 'sænsk' : 'önnur'} rödd les. Það heyrist hrynjandin og tíminn, ekki framburðurinn.`, `This computer has no voice for the play’s language, so a ${near} voice reads. You hear the rhythm and the timing, not the pronunciation.`)) : null,
      h('div', { class: 'bs-read__grid' },
        ...names.map(n => h('label', { class: 'bs-f' }, h('span', {}, n), h('span', { class: 'bs-read__v' }, voiceSel(R.voices[n].name, v => { R.voices[n].name = v; ctx.touch(); }),
          h('input', { type: 'range', min: .5, max: 1.6, step: .05, value: R.voices[n].pitch, title: L('Tónhæð', 'Pitch'), 'aria-label': n + L(': tónhæð', ': pitch'), oninput: e => { R.voices[n].pitch = +e.target.value; ctx.touch(); } })))),
        h('label', { class: 'bs-f' }, h('span', {}, L('Sviðslýsingar', 'Stage directions')), voiceSel(R.directions ? R.narrator.name : NONE, v => { if (v === NONE) { R.directions = false; } else { R.directions = true; R.narrator.name = v; } turns = readingOf(sc.text, types, { directions: R.directions }); at = Math.min(at, turns.length - 1); ctx.touch(); }, false)),
        h('label', { class: 'bs-f' }, h('span', {}, L('Hraði', 'Speed') + ' ' + R.rate.toFixed(2) + '×'), h('input', { type: 'range', min: .6, max: 1.6, step: .05, value: R.rate, oninput: e => { R.rate = +e.target.value; e.target.previousSibling.textContent = L('Hraði', 'Speed') + ' ' + R.rate.toFixed(2) + '×'; ctx.touch(); } }))),
      times);
    fill(times, ...timesList());
  }
  const more = h('details', { class: 'bs-read__more' }, h('summary', { class: 'mono' }, L('Raddir og tími', 'Voices and time')), cast);
  const clk = setInterval(() => { clock.textContent = mmss(speechTotal()); }, 500);
  fill(bar,
    h('div', { class: 'bs-read__row' },
      h('button', { class: 'bs-read__btn', type: 'button', 'aria-label': L('Fyrri', 'Previous'), onclick: prev }, '⏮'),
      btnPlay,
      h('button', { class: 'bs-read__btn', type: 'button', 'aria-label': L('Næsta', 'Next'), onclick: next }, '⏭'),
      now, clock,
      h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Loka', 'Close'), onclick: close }, '✕')),
    more);
  renderCast(); setPlayIcon(); show();
  document.body.append(bar); document.body.classList.add('is-reading');
  return { close };
}
