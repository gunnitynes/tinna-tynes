/* Baksviðs — Hljóðborð: the sounds by hand, for rehearsals.
   Left: the script's cues in order. GO (the space bar) plays the next one, as the table read would:
   a sound with its volume, loop and fade, a silence, a light shown as a colour.
   Right: pads she fills herself, in three kinds:
     Brellur   (effects)  one shot, plays from the start each press
     Stemning  (moods)    loops, fades in on a press and out on the next
     Tónlist   (music)    plays through, fades out on the next press
   Everything that plays shows in "Í gangi" with its own fader, so she can ride it while they act.
   Kept on the script: sc.board = { pads:[{id, sound, kind, vol, fade, loop}], master, fade } */
import * as F from './fountain.js?v=20261210zb';
import { h, fill, L, help } from './ui.js?v=20261210zb';
import { items, media, uid } from './store.js?v=20261210zb';
import { pickSound, bank } from './sounds.js?v=20261210zb';

const KINDS = [
  ['fx', () => L('Brellur', 'Effects'), () => L('Eitt skot: spilast frá byrjun í hvert sinn', 'One shot: plays from the start each time'), { loop: false, fade: 0, vol: .9 }],
  ['mood', () => L('Stemningar', 'Moods'), () => L('Hljóma áfram (lykkja); ný stemning víxlast við þá sem hljómar', 'Keep going (a loop); a new mood crossfades with the one playing'), { loop: true, fade: 3, vol: .7 }],
  ['music', () => L('Tónlist', 'Music'), () => L('Spilast í gegn; annað ýtt dofnar út', 'Plays through; a second press fades it out'), { loop: false, fade: 2, vol: .8 }],
];
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
const mmss = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* the sound: one AudioContext, a master fader, a gain per voice */
function engine(onchange) {
  let ac = null, master = null;
  const buffers = new Map(), voices = new Map();
  const ready = () => { if (!ac) { ac = new AudioContext(); master = ac.createGain(); master.connect(ac.destination); } if (ac.state === 'suspended') ac.resume(); return ac; };
  function buffer(id) {
    if (buffers.has(id)) return buffers.get(id);
    const p = (async () => { const it = await items.get(id); const m = it && it.media && it.media[0] && await media.get(it.media[0]); if (!m) return null; return ready().decodeAudioData(await m.blob.arrayBuffer()); })();
    buffers.set(id, p); p.catch(() => buffers.delete(id)); return p;
  }
  function stop(vid, fade = .05) {
    const v = voices.get(vid); if (!v) return;
    const t = ac.currentTime, f = Math.max(.03, fade);
    v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + f);
    try { v.s.stop(t + f + .05); } catch { }
    voices.delete(vid); onchange();
  }
  return {
    ready, buffer,
    async play(vid, sound, { vol = .8, loop = false, fade = 0, title = '', pan = 0 } = {}) {
      ready();
      if (voices.has(vid)) stop(vid, .04);
      const b = await buffer(sound); if (!b) return false;
      const s = ac.createBufferSource(), g = ac.createGain(), pn = ac.createStereoPanner();
      pn.pan.value = Math.max(-1, Math.min(1, pan || 0));
      s.buffer = b; s.loop = !!loop; s.connect(g).connect(pn).connect(master);
      const t = ac.currentTime;
      g.gain.setValueAtTime(fade ? 0 : vol, t); if (fade) g.gain.linearRampToValueAtTime(vol, t + fade);
      const v = { s, g, vol, dip: 1, t0: t, dur: b.duration, loop: !!loop, title, pan };
      voices.set(vid, v);
      s.onended = () => { if (voices.get(vid) === v) { voices.delete(vid); onchange(); } };
      s.start(); onchange(); return true;
    },
    stop,
    stopAll(fade = 2) { for (const k of [...voices.keys()]) stop(k, fade); },
    setVol(vid, x) { const v = voices.get(vid); if (!v) return; v.vol = x; v.g.gain.cancelScheduledValues(ac.currentTime); v.g.gain.setTargetAtTime(x * v.dip, ac.currentTime, .05); },
    /** a level cue: the chosen voices go to a share of their own level over a few seconds (1 = back up) */
    dip(match, x, fade = 2) { if (!ac) return; const t = ac.currentTime, d = Math.max(.05, fade); for (const [vid, v] of voices) if (match(vid)) { v.dip = x; v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(v.vol * x, t + d); } onchange(); },
    setMaster(x) { ready(); master.gain.setTargetAtTime(x, ac.currentTime, .05); },
    has: vid => voices.has(vid),
    list: () => [...voices.entries()],
    /** where a voice is: seconds in, and 0..1 */
    pos(vid) { const v = voices.get(vid); if (!v || !ac) return null; const t = ac.currentTime - v.t0; return { t: v.loop ? t % v.dur : Math.min(t, v.dur), dur: v.dur, p: v.loop ? (t % v.dur) / v.dur : Math.min(1, t / v.dur) }; },
    close() { for (const k of [...voices.keys()]) stop(k, .1); setTimeout(() => ac && ac.close().catch(() => { }), 300); ac = null; buffers.clear(); },
  };
}

/** ctx: { sc(), types(), touch(), pickCue(key) → Promise, goto(line), live(bool) } */
export function createBoard(ctx) {
  const S = { next: 0, light: null, lastWork: null, names: {} };
  let box = null, raf = 0;
  const E = engine(() => { paintLive(); ctx.live(E.list().length > 0); });
  const boardOf = sc => sc.board = sc.board || { pads: [], master: 1, fade: 2 };

  function cues() {
    const sc = ctx.sc(), lines = sc.text.split('\n');
    const fx = sc.cuefx || {};
    return F.tags(lines, ctx.types()).filter(t => t.kind === 'cue' && t.num && (t.dept === 'SQ' || t.dept === 'LX')).map(t => ({ ...t, key: t.dept + t.num, fx: fx[t.dept + t.num] }));
  }
  async function fire(c) {
    // a cue in a new scene: the sounds of the last scene's cues fade out first (not the pads, and not those marked to carry over)
    if (S.scene !== undefined && c.scene !== S.scene) { const fx = ctx.sc().cuefx || {}, ends = new Set(cues().filter(x => x.end).map(x => x.key)); for (const [vid] of E.list()) if (vid.startsWith('cue:')) { const k = vid.slice(4), g = fx[k] || {}; if (!g.carry && !ends.has(k)) E.stop(vid, g.out ?? 2); } }
    S.scene = c.scene;
    const f = c.fx; if (!f) return;
    if (c.end) { E.stop('cue:' + c.key, f.out ?? 2); return; }
    if (c.dept === 'LX') { S.light = { key: c.key, note: c.note, color: f.color || '#ffffff', level: f.level ?? 1 }; paintLight(); return; }
    if (f.dip != null) E.dip(vid => !f.dipOf || vid === 'cue:' + f.dipOf, f.dip, f.fade ?? 2);
    if (f.stop) E.stopAll(f.fade || .6);
    if (f.sound) await E.play('cue:' + c.key, f.sound, { vol: f.vol ?? .8, loop: !!f.loop, fade: f.fade || 0, pan: f.pan || 0, title: (c.dept === 'SQ' ? L('HLJÓÐ ', 'SQ ') : '') + c.num + (S.names[f.sound] ? ' · ' + S.names[f.sound] : '') });
  }
  function go() {
    const list = cues(); if (!list.length) return;
    if (S.next >= list.length) return;
    const c = list[S.next]; S.next++;
    fire(c); paint();
  }
  async function hitPad(p) {
    const vid = 'pad:' + p.id;
    if (p.kind !== 'fx' && E.has(vid)) { E.stop(vid, p.fade ?? 2); return; }
    // moods crossfade: a new mood comes in while the one before goes out, over the same time
    if (p.kind === 'mood') { const pads = boardOf(ctx.sc()).pads; for (const [k] of E.list()) { const o = k.startsWith('pad:') && pads.find(x => 'pad:' + x.id === k); if (o && o.kind === 'mood') E.stop(k, Math.max(1, p.fade ?? 2)); } }
    await E.play(vid, p.sound, { vol: p.vol ?? .8, loop: !!p.loop, fade: p.kind === 'fx' ? 0 : p.kind === 'mood' ? Math.max(1, p.fade ?? 2) : (p.fade ?? 0), pan: p.pan || 0, title: S.names[p.sound] || '' });
  }
  async function addPad(kind) {
    const id = await pickSound(null, { title: L('Hljóð á borðið', 'A sound for the board'), hint: KINDS.find(k => k[0] === kind)[2](), work: ctx.sc().id, allowOff: false });
    if (!id) return;
    const d = KINDS.find(k => k[0] === kind)[3];
    boardOf(ctx.sc()).pads.push({ id: uid(), sound: id, kind, ...d });
    ctx.touch(); await names(); paint();
  }
  async function names() { const all = await bank(); S.names = Object.fromEntries(all.map(x => [x.id, x.title])); }

  /* ── drawing ── */
  const liveBox = h('div', { class: 'bs-sb__live' });
  const lightBox = h('div', { class: 'bs-sb__light' });
  function paintLight() {
    const l = S.light;
    fill(lightBox, h('span', { class: 'bs-sb__swatch', style: l ? `background:color-mix(in srgb, ${l.color} ${Math.round(l.level * 100)}%, #000)` : '' }),
      h('span', { class: 'mono' }, l ? (L('LJÓS ', 'LX ') + l.key.slice(2) + (l.note ? ' · ' + l.note : '') + ' · ' + Math.round(l.level * 100) + '%') : L('Ljós: ekkert merki enn', 'Light: no cue yet')));
  }
  function paintLive() {
    const list = E.list();
    fill(liveBox, list.length ? h('ol', {}, ...list.map(([vid, v]) => h('li', { 'data-vid': vid },
      h('span', { class: 'bs-sb__vt' }, v.title || '—', v.loop ? h('small', { class: 'mono' }, ' ⟲') : null),
      h('span', { class: 'bs-sb__bar' }, h('i')), h('small', { class: 'mono bs-sb__time' }),
      h('input', { type: 'range', min: 0, max: 1, step: .01, value: v.vol, title: L('Styrkur', 'Volume'), oninput: e => E.setVol(vid, +e.target.value) }),
      h('button', { class: 'bs-link', type: 'button', title: L('Dofna út', 'Fade out'), onclick: () => E.stop(vid, boardOf(ctx.sc()).fade ?? 2) }, L('dofna', 'fade')),
      h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Stöðva', 'Stop'), onclick: () => E.stop(vid, .05) }, '✕'))))
      : h('p', { class: 'bs-hint' }, L('Ekkert hljómar.', 'Nothing is playing.')));
    if (box) box.querySelectorAll('.bs-sb__pad').forEach(el => el.classList.toggle('is-on', E.has('pad:' + el.dataset.id)));
    if (box) box.querySelectorAll('.bs-sb__cue').forEach(el => el.classList.toggle('is-on', E.has('cue:' + el.dataset.key)));
    tick();
  }
  function tick() {
    cancelAnimationFrame(raf);
    if (!box || !box.isConnected || box.hidden || !E.list().length) return;
    for (const li of liveBox.querySelectorAll('li')) { const p = E.pos(li.dataset.vid); if (!p) continue; li.querySelector('.bs-sb__bar i').style.width = (p.p * 100) + '%'; li.querySelector('.bs-sb__time').textContent = mmss(p.t) + ' / ' + mmss(p.dur); }
    for (const el of box.querySelectorAll('.bs-sb__pad.is-on')) { const p = E.pos('pad:' + el.dataset.id); if (p) el.style.setProperty('--p', p.p); }
    raf = requestAnimationFrame(tick);
  }

  function paint() {
    if (!box) return;
    const sc = ctx.sc(), b = boardOf(sc), list = cues();
    if (S.next > list.length) S.next = list.length;
    const nx = list[S.next];
    const label = c => (c.dept === 'SQ' ? L('HLJÓÐ ', 'SQ ') : L('LJÓS ', 'LX ')) + c.num + (c.end ? L(' ÚT', ' OUT') : '');
    const what = c => c.end ? L(`${S.names[(c.fx || {}).sound] || 'hljóðið'} dofnar út · ${(c.fx || {}).out ?? 2} s`, `${S.names[(c.fx || {}).sound] || 'the sound'} fades out · ${(c.fx || {}).out ?? 2} s`) : !c.fx ? L('(ekkert á merkinu)', '(nothing on the cue)') : c.dept === 'LX' ? (c.fx.level === 0 ? L('myrkur', 'blackout') : Math.round((c.fx.level ?? 1) * 100) + '%')
      : [c.fx.dip != null ? (c.fx.dip >= 1 ? L('aftur upp', 'back up') : L('lækkar í ', 'down to ') + Math.round(c.fx.dip * 100) + '%') + (c.fx.dipOf ? ' (' + c.fx.dipOf.replace('SQ', L('HLJÓÐ ', 'SQ ')) + ')' : '') : '',
        c.fx.sound ? (S.names[c.fx.sound] || '?') : '', c.fx.stop ? (c.fx.sound ? L('víxlast', 'crossfades') : L('þaggar', 'silences')) : '', c.fx.loop ? '⟲' : '', c.fx.pan ? (c.fx.pan < 0 ? L('◂ vinstri', '◂ left') : L('hægri ▸', 'right ▸')) : ''].filter(Boolean).join(' · ');
    // big: the words in the script the cue comes on; small, under it: what plays (each name once)
    const said = o => (o.who ? o.who + ': ' : '') + '„…' + o.words + '“';
    const sentence = c => c.on && !c.on.after ? said(c.on) : c.text ? c.text : c.on ? L('eftir ', 'after ') + said(c.on) : (c.sceneTitle || '—');
    const meta = c => { const w = what(c), n = (c.note || '').trim(); return n && !w.toLocaleLowerCase('is').includes(n.toLocaleLowerCase('is')) ? n + ' · ' + w : w; };
    const cueList = h('ol', { class: 'bs-sb__cues' }, ...list.map((c, i) => h('li', { class: 'bs-sb__cue' + (i === S.next ? ' is-next' : '') + (i < S.next ? ' is-done' : '') + (c.fx ? '' : ' is-empty'), 'data-key': c.key },
      h('button', { class: 'bs-sb__set', type: 'button', title: L('Næsta merki verður þetta', 'Make this the next cue'), onclick: () => { S.next = i; paint(); } },
        h('span', { class: 'sl-cue sl-cue--' + c.dept }, label(c)),
        c.dept === 'LX' && c.fx ? h('span', { class: 'bs-sb__dot', style: `background:color-mix(in srgb, ${c.fx.color || '#fff'} ${Math.round((c.fx.level ?? 1) * 100)}%, #000)` }) : null,
        h('span', { class: 'bs-sb__what' }, h('b', {}, sentence(c)), h('small', {}, meta(c)))),
      c.fx ? h('button', { class: 'bs-snd__play', type: 'button', title: L('Spila þetta merki núna', 'Play this cue now'), onclick: () => { fire(c); S.next = i + 1; paint(); } }, '▶')
        : c.dept === 'SQ' ? h('button', { class: 'bs-link', type: 'button', onclick: async () => { await ctx.pickCue(c.key); await names(); paint(); } }, L('+ hljóð', '+ sound')) : h('span'))));

    const padsOf = k => b.pads.filter(p => p.kind === k);
    const allPads = KINDS.flatMap(([k]) => padsOf(k));
    const pad = p => {
      const key = KEYS[allPads.indexOf(p)];
      const edit = h('div', { class: 'bs-sb__edit', hidden: true },
        h('label', { class: 'bs-fx__chk' }, h('input', { type: 'checkbox', checked: p.loop || null, onchange: e => { p.loop = e.target.checked; ctx.touch(); } }), h('span', {}, L('lykkja', 'loop'))),
        p.kind !== 'fx' ? h('label', { class: 'bs-fx__chk', title: L('Sekúndur inn og út', 'Seconds in and out') }, h('input', { type: 'number', min: 0, max: 20, step: .5, value: p.fade ?? 0, onchange: e => { p.fade = +e.target.value; ctx.touch(); } }), h('span', {}, 's')) : null,
        h('label', { class: 'bs-fx__chk', title: L('Vinstri — hægri (tvísmelltu fyrir miðju)', 'Left — right (double-click for the middle)') }, h('span', {}, L('V', 'L')), h('input', { type: 'range', class: 'bs-fx__pan', min: -1, max: 1, step: .1, value: p.pan || 0, oninput: e => { p.pan = +e.target.value || undefined; ctx.touch(); }, ondblclick: e => { e.target.value = 0; p.pan = undefined; ctx.touch(); } }), h('span', {}, L('H', 'R'))),
        h('select', { class: 'bs-sel', title: L('Gerð', 'Kind'), onchange: e => { p.kind = e.target.value; ctx.touch(); paint(); } }, ...KINDS.map(([k, n]) => h('option', { value: k, selected: k === p.kind }, n()))),
        h('button', { class: 'bs-link', type: 'button', onclick: async () => { const id = await pickSound(p.sound, { title: L('Annað hljóð', 'Another sound'), work: sc.id, allowOff: false }); if (id) { p.sound = id; ctx.touch(); await names(); paint(); } } }, L('skipta um hljóð', 'change sound')),
        h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => { E.stop('pad:' + p.id, .3); b.pads = b.pads.filter(x => x !== p); ctx.touch(); paint(); } }, L('taka af borðinu', 'remove')));
      return h('div', { class: 'bs-sb__pad bs-sb__pad--' + p.kind + (E.has('pad:' + p.id) ? ' is-on' : ''), 'data-id': p.id },
        h('button', { class: 'bs-sb__hit', type: 'button', onclick: () => hitPad(p) },
          key ? h('kbd', { class: 'mono' }, key.toUpperCase()) : null,
          h('b', {}, S.names[p.sound] || L('(horfið úr bankanum)', '(gone from the bank)')),
          h('small', { class: 'mono' }, p.kind === 'fx' ? '▶' : p.loop ? '⟲' : '▶', p.kind !== 'fx' ? ` ${p.fade ?? 0}s` : '')),
        h('div', { class: 'bs-sb__padctl' },
          h('input', { type: 'range', min: 0, max: 1, step: .01, value: p.vol ?? .8, title: L('Styrkur', 'Volume'), oninput: e => { p.vol = +e.target.value; E.setVol('pad:' + p.id, p.vol); }, onchange: () => ctx.touch() }),
          h('button', { class: 'bs-link', type: 'button', 'aria-label': L('Stillingar', 'Settings'), onclick: () => { edit.hidden = !edit.hidden; } }, '⋯')),
        edit);
    };

    fill(box, h('div', { class: 'bs-sb' },
      h('header', { class: 'bs-sb__top' },
        h('div', {}, h('h2', { class: 'bs-h-help' }, L('Hljóðborð', 'Soundboard'), help(L('Fyrir æfingar: merkin úr handritinu eitt af öðru, og brellur, stemningar og tónlist þegar þú vilt.', 'For rehearsals: the script’s cues one by one, and effects, moods and music whenever you want.')))),
        lightBox,
        h('span', { class: 'bs-row' },
          h('label', { class: 'bs-fx__chk', title: L('Heildarstyrkur', 'Master volume') }, h('span', {}, L('Allt', 'All')), h('input', { type: 'range', min: 0, max: 1, step: .01, value: b.master ?? 1, oninput: e => { b.master = +e.target.value; E.setMaster(b.master); }, onchange: () => ctx.touch() })),
          h('label', { class: 'bs-fx__chk', title: L('Sekúndur sem „Dofna út“ tekur', 'Seconds “Fade out” takes') }, h('input', { type: 'number', min: 0, max: 20, step: .5, value: b.fade ?? 2, onchange: e => { b.fade = +e.target.value; ctx.touch(); } }), h('span', {}, 's')),
          h('button', { class: 'bs-btn', type: 'button', title: 'Esc', onclick: () => E.stopAll(b.fade ?? 2) }, L('Dofna allt út', 'Fade all out')),
          h('button', { class: 'bs-btn', type: 'button', title: L('Strax (⇧Esc)', 'At once (⇧Esc)'), onclick: () => E.stopAll(.05) }, L('Þögn strax', 'Silence now')))),
      h('div', { class: 'bs-sb__cols' },
        h('section', { class: 'bs-sb__left' },
          h('button', { class: 'bs-sb__go', type: 'button', disabled: !nx || null, onclick: go },
            h('span', { class: 'bs-sb__gow' }, 'GO'),
            h('span', {}, nx ? h('b', {}, label(nx) + (nx.note ? ' · ' + nx.note : '')) : h('b', {}, list.length ? L('Búið: öll merkin spiluð', 'Done: every cue played') : L('Engin merki í handritinu', 'No cues in the script')),
              h('small', { class: 'mono' }, L('bilslá · ↑↓ velur', 'space bar · ↑↓ chooses')))),
          list.length ? h('div', { class: 'bs-row bs-sb__nav' },
            h('button', { class: 'bs-link', type: 'button', onclick: () => { S.next = 0; S.light = null; S.scene = undefined; paintLight(); paint(); } }, L('Byrja upp á nýtt', 'Back to the top'))) : null,
          list.length ? cueList : h('p', { class: 'bs-empty' }, L('Settu hljóðmerki í handritið (♪ Hljóð neðst til vinstri), þá birtast þau hér í röð.', 'Put sound cues in the script (♪ Sound at the bottom left), and they show here in order.'))),
        h('section', { class: 'bs-sb__right' },
          h('h3', { class: 'mono' }, L('Í gangi', 'Playing')), liveBox,
          ...KINDS.map(([k, n, hint]) => h('div', { class: 'bs-sb__group' },
            h('header', { class: 'bs-row' }, h('h3', {}, n()), h('small', { class: 'bs-dimtxt' }, hint()), h('button', { class: 'bs-btn', type: 'button', onclick: () => addPad(k) }, L('+ Bæta við', '+ Add'))),
            padsOf(k).length ? h('div', { class: 'bs-sb__pads' }, ...padsOf(k).map(pad)) : null))))));
    paintLive(); paintLight();
  }

  // keys while the board is in front: space GO, arrows choose, Esc fades out, 1–0 / Q–P the pads
  addEventListener('keydown', e => {
    if (document.body.dataset.view !== 'board' || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input:not([type=range]):not([type=checkbox]), textarea, select, .cm-content')) return;
    const list = cues(), b = boardOf(ctx.sc());
    if (e.key === ' ') { e.preventDefault(); go(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); S.next = Math.min(list.length, S.next + 1); paint(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); S.next = Math.max(0, S.next - 1); paint(); }
    else if (e.key === 'Escape') { e.preventDefault(); E.stopAll(e.shiftKey ? .05 : (b.fade ?? 2)); }
    else {
      const i = KEYS.indexOf(e.key.toLowerCase()); if (i < 0) return;
      const all = KINDS.flatMap(([k]) => b.pads.filter(p => p.kind === k));
      if (all[i]) { e.preventDefault(); hitPad(all[i]); }
    }
  });

  return {
    async render(el) {
      box = el;
      const sc = ctx.sc();
      if (S.lastWork !== sc.id) { if (S.lastWork) E.stopAll(.3); S.lastWork = sc.id; S.next = 0; S.light = null; S.scene = undefined; }
      E.setMaster(boardOf(sc).master ?? 1);
      await names(); paint();
      // get the sounds ready so the first press does not wait
      for (const f of Object.values(sc.cuefx || {})) if (f.sound) E.buffer(f.sound).catch(() => { });
      for (const p of boardOf(sc).pads) E.buffer(p.sound).catch(() => { });
    },
    /** another work was opened: silence */
    switched() { E.stopAll(.3); },
    playing: () => E.list().length,
  };
}
