/* Baksviðs — Samlestur: the play read aloud at the table, a voice for each character.
   The browser's own voices (speechSynthesis): free, nothing leaves the computer. She can take
   one part herself ("Ég"): the reading stops at her lines until she says them and presses space.
   It keeps the time: how long each scene took read aloud, kept on the script (sc.reads).
   Not every language has a voice on every computer (macOS has none for Icelandic); then the
   nearest one reads, and says so. Or Google's voices (ask.js speech()): Icelandic, a voice per
   character, the (parenthetical) as the way it is said; they cost a little, each line only once. */
import * as F from './fountain.js?v=20261210zl';
import { h, fill, L, EN, dateLong } from './ui.js?v=20261210zl';
import { scenesOf } from './production.js?v=20261210zl';
import { speech, VOICES, ttsPrice, ttsSpent, hasKey } from './ask.js?v=20261210zl';
import { createCuePlayer } from './sounds.js?v=20261210zl';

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
  let who = null, scene = -1, how = '';
  types.forEach((t, i) => {
    const l = lines[i];
    if (t === 'scene') { scene = i; who = null; out.push({ line: i, who: null, text: F.bare(l.slice(F.prefixOf(l, t).length)), scene, head: true }); return; }
    if (t === 'act') { who = null; out.push({ line: i, who: null, text: F.bare(l.slice(F.prefixOf(l, t).length)), scene, head: true }); return; }
    if (t === 'character') { who = F.nameOf(l); how = ''; return; }
    if ((t === 'dialogue' || t === 'lyric') && who) { const s = F.bare(l).trim(); if (s) out.push({ line: i, who, text: s, scene, style: how }); how = ''; return; }
    if (t === 'paren') { how = F.bare(l).replace(/^\s*\(|\)\s*$/g, '').trim(); return; }
    if (t !== 'blank') who = null;
    if (t === 'direction' && directions) { const s = F.bare(l).trim(); if (s) out.push({ line: i, who: null, text: s, scene }); }
  });
  // one speech over several lines is one turn
  return out.reduce((a, x) => { const p = a[a.length - 1]; if (p && !x.head && !p.head && p.who === x.who && x.line - p.line <= 2 && p.who) { p.text += ' ' + x.text; return a; } a.push({ ...x }); return a; }, []);
}

/** ctx: { sc(), types(), touch(), goto(line), lang() } — opens the reading bar */
export async function openTableRead(ctx) {

  document.querySelector('.bs-read')?.remove();
  const sc = ctx.sc(), types = ctx.types();
  const lines = sc.text.split('\n'), scenes = scenesOf(lines, types);
  const all = 'speechSynthesis' in window ? await voicesReady() : [];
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
  // Google's voices: a different one for each character, an even one for the directions
  const GORDER = ['Kore', 'Puck', 'Leda', 'Charon', 'Aoede', 'Fenrir', 'Sulafat', 'Orus', 'Achernar', 'Algenib', 'Despina', 'Gacrux', 'Iapetus', 'Vindemiatrix', 'Umbriel', 'Zephyr', 'Enceladus', 'Sadachbia', 'Alnilam', 'Erinome'];
  R.engine = R.engine || 'browser';
  R.g = R.g || { voices: {}, narrator: 'Schedar' };
  { const usedG = new Set(Object.values(R.g.voices)); names.forEach(n => { if (!R.g.voices[n]) { const v = GORDER.find(x => !usedG.has(x)) || GORDER[0]; R.g.voices[n] = v; usedG.add(v); } }); }
  const google = () => R.engine === 'google' && hasKey();

  let turns = readingOf(sc.text, types, { directions: R.directions });
  /* the cues: a sound or a light goes when the reading reaches its line (sc.cuefx, set in Sviðið → Ljós & hljóð) */
  const FX = sc.cuefx || {};
  // a cue after the words of its line ("Ég er hérna. {HLJÓÐ 1 ÚT}") comes when the line has been said, not as it starts
  const afterWords = g => { const l = lines[g.line] || ''; return /\S/.test(l.slice(0, g.at).replace(F.TAG_RE, '')) && !/\S/.test(l.slice(g.at).replace(F.TAG_RE, '')); };
  // a new scene (or act) ends the sounds of the last one, unless a sound is marked to carry over (fx.carry)
  const SCENE_ENDS = types.map((t, i) => (t === 'scene' || t === 'act') ? { line: i, scene: true } : null).filter(Boolean);
  const CUES = [...SCENE_ENDS, ...F.tags(lines, types).filter(g => g.kind === 'cue' && g.num && FX[g.dept + g.num]).map(g => ({ line: g.line, key: g.dept + g.num, end: !!g.end, late: afterWords(g) }))]
    .sort((a, b) => a.line - b.line || (b.scene ? 1 : 0) - (a.scene ? 1 : 0));
  const CP = createCuePlayer(); CP.prepare(FX);
  const ENDS = new Set(CUES.filter(c => c.end).map(c => c.key));
  let cueAt = 0, seeked = false;
  const fireCues = (line, said = false) => { while (cueAt < CUES.length && (CUES[cueAt].line < line || (CUES[cueAt].line === line && (said || !CUES[cueAt].late)))) { const c = CUES[cueAt++]; if (c.scene) CP.endScene(FX, ENDS); else if (c.end) CP.end(c.key, FX[c.key].out ?? 2); else CP.fire(c.key, FX[c.key]); } };
  // a jump: not every cue on the way at once, but how things stand there (the last light, the atmospheres still running)
  function seekCues() {
    CP.reset();
    const line = turns[at] ? turns[at].line : Infinity;
    let light = null, loops = [];
    cueAt = 0;
    while (cueAt < CUES.length && CUES[cueAt].line < line) {
      const c = CUES[cueAt++], f = FX[c.key];
      if (c.scene) { loops = loops.filter(x => FX[x.key].carry || ENDS.has(x.key)); continue; }
      if (c.end) { loops = loops.filter(x => x.key !== c.key); continue; }
      if (f.color != null || f.level != null) light = c;
      else { if (f.stop) loops = []; if (f.sound && (f.loop || ENDS.has(c.key))) loops.push(c); }   // a sound with its own end further on is still playing
    }
    if (light) CP.fire(light.key, { ...FX[light.key], fade: 0 });
    for (const c of loops) CP.fire(c.key, { ...FX[c.key], stop: false });
    seeked = true;
  }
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
    if (!t) { CP.reset(3); seeked = false; finish(); return; }   // the end: sound and light go down slowly, like a curtain
    tickScene(t);
    fireCues(t.line);
    ctx.goto(t.line + 1);
    const v = t.who ? R.voices[t.who] : R.narrator;
    const gv = t.who ? R.g.voices[t.who] : R.g.narrator;
    waitingMe = google() ? gv === ME : !!(v && v.name === ME);
    show();
    if (waitingMe) return;                      // her own line: space, or ▶▶, moves on
    if (google() ? gv === NONE : (v && v.name === NONE)) return next();
    if (google()) return sayGoogle(t, gv, my);
    const parts = sentences(t.text);
    let k = 0;
    const one = () => {
      if (my !== token || !playing) return;
      if (k >= parts.length) { fireCues(t.line, true); at++; return setTimeout(() => { if (my === token && playing) say(); }, t.who ? 280 : 420); }
      const u = new SpeechSynthesisUtterance(parts[k++]);
      const voice = voiceOf(v ? v.name : '');
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = R.rate * (t.who ? 1 : 1.05); u.pitch = v ? v.pitch : 1;
      u.onend = one; u.onerror = e => { if (e.error !== 'interrupted' && e.error !== 'canceled') one(); };
      speechSynthesis.speak(u);
    };
    one();
  }
  /* Google: each turn fetched once (the next two ahead while this one plays), played at her speed */
  const clips = new Map();
  const chunks = s => { const out = []; let cur = ''; for (const x of sentences(s)) { if ((cur + x).length > 1200 && cur) { out.push(cur.trim()); cur = ''; } cur += x; } if (cur.trim()) out.push(cur.trim()); return out; };
  const LANGNAME = { is: 'Icelandic', en: 'English', da: 'Danish', nb: 'Norwegian', sv: 'Swedish', fi: 'Finnish', de: 'German', nl: 'Dutch', fr: 'French', es: 'Spanish', it: 'Italian', pl: 'Polish' };
  const speak = 'Speak ' + (LANGNAME[want] || 'Icelandic') + ' with natural native pronunciation.';
  const styleOf = t => speak + ' ' + (t.head ? 'Calm and clear, announcing a heading.' : !t.who ? 'Calm, even narration of a stage direction.' : t.style ? `An actor in a play; the playwright's direction for this line: "${t.style}".` : 'An actor in a play, natural and unforced.');
  function clipsFor(i) {
    const t = turns[i]; if (!t) return null;
    const voice = t.who ? R.g.voices[t.who] : R.g.narrator;
    if (voice === ME || voice === NONE) return null;
    const k = i + '|' + voice + '|' + t.text;
    if (!clips.has(k)) { const p = Promise.all(chunks(t.text).map(text => speech({ text, voice, style: styleOf(t) }))); p.catch(() => clips.delete(k)); clips.set(k, p); }
    return clips.get(k);
  }
  // Google takes ~4 s a line and a line is often 1-2 s long, so the next six are always on their way
  const ahead = () => { for (let i = 1; i <= 6; i++) clipsFor(at + i); };
  let audio = null, gErr = null;
  async function sayGoogle(t, voice, my) {
    const got = clipsFor(at); ahead();
    let parts;
    const slow = setTimeout(() => { if (my === token) fill(now, h('b', { class: 'mono' }, t.who || ''), h('span', { class: 'bs-ask__wait mono' }, L('Sæki röddina …', 'Fetching the voice …'))); }, 350);
    try { parts = await got; } catch (e) { clearTimeout(slow); if (my !== token) return; gErr = e.message; pause(); fill(now, h('span', { class: 'bs-ask__err' }, e.message)); return; }
    clearTimeout(slow);
    if (my !== token || !playing) return;
    show(); costNow();
    ahead();
    let k = 0;
    const one = () => {
      if (my !== token || !playing) return;
      if (k >= parts.length) { fireCues(t.line, true); at++; return setTimeout(() => { if (my === token && playing) say(); }, t.who ? 200 : 350); }
      const url = URL.createObjectURL(parts[k++].blob);
      audio = new Audio(url); audio.playbackRate = R.rate; audio.preservesPitch = true; audio.volume = .85;
      audio.onended = () => { URL.revokeObjectURL(url); one(); };
      audio.onerror = () => { URL.revokeObjectURL(url); one(); };
      audio.play().catch(() => { });
    };
    one();
  }
  const stopAudio = () => { if (audio) { audio.pause(); audio = null; } if ('speechSynthesis' in window) speechSynthesis.cancel(); };
  function play() { if (!turns[at]) { at = 0; seeked = false; } if (!seeked) seekCues(); else CP.resume(); playing = true; startedAt = startedAt || Date.now(); setPlayIcon(); say(); }
  function pause() { playing = false; token++; stopAudio(); CP.pause(); stopClock(); sceneKey = null; waitingMe = false; setPlayIcon(); show(); if (Object.keys(elapsed).length) { finish(); } }
  function next() { token++; stopAudio(); at = Math.min(turns.length, at + 1); waitingMe = false; seekCues(); if (!playing) CP.pause(); playing ? say() : show(); }
  function prev() { token++; stopAudio(); at = Math.max(0, at - 1); waitingMe = false; seekCues(); if (!playing) CP.pause(); playing ? say() : show(); }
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
  function close() { pause(); CP.close(); if (Object.keys(elapsed).length) finish(); clearInterval(clk); removeEventListener('keydown', key, true); bar.remove(); document.body.classList.remove('is-reading'); }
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
  const VL = v => { const x = VOICES.find(y => y[0] === v); return x ? `${v} — ${EN ? x[1].toLowerCase() : x[2].toLowerCase()}` : v; };
  const gSel = (cur, onPick, withMe = true) => h('select', { class: 'bs-sel', onchange: e => onPick(e.target.value) },
    withMe ? h('option', { value: ME, selected: cur === ME }, L('Ég les sjálf', 'I read it myself')) : null,
    h('option', { value: NONE, selected: cur === NONE }, L('— þögn —', '— silent —')),
    ...VOICES.map(([v]) => h('option', { value: v, selected: v === cur }, VL(v))));
  const firstLine = n => (turns.find(t => t.who === n) || {}).text || n;
  const listen = (voice, text) => h('button', { class: 'bs-read__hear', type: 'button', title: L('Hlusta á röddina', 'Hear the voice'), onclick: async e => {
    if (voice === ME || voice === NONE) return;
    const b = e.currentTarget; b.disabled = true; b.textContent = '…';
    try { const { blob } = await speech({ text: text.split(/(?<=[.!?…])\s/)[0].slice(0, 160), voice, style: speak }); const u = URL.createObjectURL(blob); const a = new Audio(u); a.onended = () => URL.revokeObjectURL(u); a.play(); costNow(); }
    catch (err) { alert(err.message); } finally { b.disabled = false; b.textContent = '▶'; }
  } }, '▶');
  const cost = h('p', { class: 'bs-hint bs-read__cost' });
  function costNow() {
    if (!google()) return fill(cost);
    const left = turns.slice(at).filter(t => { const v = t.who ? R.g.voices[t.who] : R.g.narrator; return v !== ME && v !== NONE; }).reduce((a, t) => a + t.text.split(/\s+/).length, 0);
    const sec = left / 2.2, usd = sec * ttsPrice(), m = ttsSpent();
    fill(cost, L(`Héðan til enda: um ${Math.max(1, Math.round(sec / 60))} mín af tali, ${usd < .01 ? 'innan við 1 sent' : 'um $' + usd.toFixed(2)} ef ekkert af því hefur verið lesið áður (lesnar línur eru geymdar og kosta ekkert aftur). Þennan mánuð: $${m.usd.toFixed(2)}.`, `From here to the end: about ${Math.max(1, Math.round(sec / 60))} min of speech, ${usd < .01 ? 'under a cent' : 'about $' + usd.toFixed(2)} if none of it has been read before (lines already read are kept and cost nothing again). This month: $${m.usd.toFixed(2)}.`));
  }
  function renderCast() {
    const engine = h('div', { class: 'bs-chips' },
      h('button', { class: 'bs-chip' + (!google() ? ' is-on' : ''), type: 'button', onclick: () => { pause(); R.engine = 'browser'; R.chosen = true; ctx.touch(); renderCast(); } }, L('Raddir tölvunnar — ókeypis', 'This computer’s voices — free')),
      h('button', { class: 'bs-chip' + (google() ? ' is-on' : ''), type: 'button', disabled: !hasKey(), title: hasKey() ? '' : L('Þarf Gemini-lykilinn (Spyrja → lykill)', 'Needs the Gemini key (Ask → key)'), onclick: () => { pause(); R.engine = 'google'; R.chosen = true; ctx.touch(); renderCast(); } }, L('Raddir Google — íslenska', 'Google’s voices — Icelandic')));
    if (google()) {
      fill(cast, engine,
        h('p', { class: 'bs-hint' }, L('Google les með íslenskum framburði. Innskot eins og (hvíslar) segir röddinni hvernig línan er sögð. Hver lína er sótt einu sinni og geymd í þessum vafra.', 'Google reads with real pronunciation. A parenthetical like (whispers) tells the voice how the line is said. Each line is fetched once and kept in this browser.')),
        h('div', { class: 'bs-read__grid' },
          ...names.map(n => h('label', { class: 'bs-f' }, h('span', {}, n), h('span', { class: 'bs-read__v' }, gSel(R.g.voices[n], v => { R.g.voices[n] = v; ctx.touch(); costNow(); }), listen(R.g.voices[n], firstLine(n))))),
          h('label', { class: 'bs-f' }, h('span', {}, L('Sviðslýsingar', 'Stage directions')), h('span', { class: 'bs-read__v' }, gSel(R.directions ? R.g.narrator : NONE, v => { if (v === NONE) R.directions = false; else { R.directions = true; R.g.narrator = v; } turns = readingOf(sc.text, types, { directions: R.directions }); at = Math.min(at, turns.length - 1); ctx.touch(); costNow(); }, false), listen(R.g.narrator, L('Eldhús. Eitt ljós yfir borðinu.', 'A kitchen. One light over the table.')))),
          h('label', { class: 'bs-f' }, h('span', {}, L('Hraði', 'Speed') + ' ' + R.rate.toFixed(2) + '×'), h('input', { type: 'range', min: .6, max: 1.6, step: .05, value: R.rate, oninput: e => { R.rate = +e.target.value; if (audio) audio.playbackRate = R.rate; e.target.previousSibling.textContent = L('Hraði', 'Speed') + ' ' + R.rate.toFixed(2) + '×'; ctx.touch(); } }))),
        cost, times);
      costNow(); fill(times, ...timesList());
      return;
    }
    if (!all.length) { fill(cast, engine, h('p', { class: 'bs-warn' }, L('Þessi vafri á engar raddir. Raddir Google virka samt.', 'This browser has no voices. Google’s voices still work.')), times); fill(times, ...timesList()); return; }
    fill(cast, engine,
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
  const more = h('details', { class: 'bs-read__more', open: !R.chosen }, h('summary', { class: 'mono' }, L('Raddir og tími', 'Voices and time')), cast);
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
