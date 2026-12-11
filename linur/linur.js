/* Línur — an actor practises their lines from a link Tinna sends out of Baksviðs.
   The scenes are in the link itself, after the # (deflate, base64url): that part is never sent to any
   server, so the play is only in the link and on this phone. What the actor marks as known stays on
   this phone (localStorage), keyed by the words of each line, so a newer link keeps what still matches.
   Three ways in: Lesa (the scene, their lines marked, can be hidden), Æfa (the cue, then their line
   hidden — a hint, a word at a time, or all of it — "Kunni" or "Aftur"), Hlusta (the phone reads the
   others' lines aloud and stops at theirs). */

/* ── small helpers ── */
const h = (tag, a = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false));
  return el;
};
const app = document.getElementById('app');
const hash = s => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(36); };
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
  del: k => { try { localStorage.removeItem(k); } catch { } },
};

async function unpack(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const u8 = Uint8Array.from(b, c => c.charCodeAt(0));
  const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const d = JSON.parse(await new Response(ds).text());
  if (!d || d.v !== 1 || !Array.isArray(d.s)) throw new Error('bad');
  return d;
}

/* ── words, in the play's language ── */
const W = {
  is: {
    brand: 'Línur', role: 'Hlutverk', version: 'Útgáfa frá', known: (a, b) => `${a} af ${b} ${b % 10 === 1 && b % 100 !== 11 ? 'línu' : 'línum'} kunnar`,
    lines: n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'lína' : 'línur'}`, knownShort: n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'kunn' : 'kunnar'}`, practiseAll: 'Æfa allt', practiseLeft: 'Æfa það sem vantar', scenes: 'Atriðin',
    read: 'Lesa', drill: 'Æfa', listen: 'Hlusta', back: 'Atriðin', you: 'Þú', hideMine: 'Fela mínar línur', tapShow: 'Ýttu til að sjá',
    hint: 'Vísbending', more: 'Eitt orð í viðbót', show: 'Sýna', again: 'Aftur', had: 'Kunni', onlyLeft: 'Bara það sem ég kann ekki',
    lineOf: (a, b) => `Lína ${a} af ${b}`, cue: 'Stikkorð', start: 'Byrjun atriðisins', yourLine: 'Þín lína', done: 'Búið!',
    score: (a, b) => `Þú kunnir ${a} af ${b}.`, allKnown: 'Þú kannt allar línurnar hér. Vel gert.', againLeft: 'Aftur, bara það sem vantaði', againAll: 'Aftur, allt',
    next: 'Næsta atriði', toList: 'Yfirlit', play: 'Byrja', pause: 'Hlé', go: 'Áfram', listenNote: 'Síminn les hinar línurnar upphátt og stoppar við þínar. Segðu þína línu og ýttu á Áfram.',
    noVoice: 'Engin rödd á þessu máli í tækinu: önnur rödd les.', noSpeech: 'Þetta tæki getur ekki lesið upphátt.',
    forget: 'Byrja upp á nýtt (gleyma því sem ég kann)', forgetQ: 'Gleyma því sem þú hefur merkt sem kunnugt í þessu verki?',
    remove: 'Taka verkið af þessum síma', removeQ: 'Taka þetta verk af þessum síma? Þú getur opnað hlekkinn aftur seinna.',
    homeTip: 'Til að finna síðuna aftur: bættu henni á heimaskjáinn (Deila → Á heimaskjá).', private: 'Textinn er bara í hlekknum og á þessum síma.',
    empty: 'Opnaðu hlekkinn sem þú fékkst sendan, og línurnar þínar birtast hér.', bad: 'Þessi hlekkur opnast ekki. Hann hefur kannski klippst í sundur: biddu um hann aftur, eða afritaðu hann allan.',
    old: 'Þessi vafri er of gamall fyrir síðuna. Prófaðu nýjustu útgáfu af Safari eða Chrome.', yours: 'Verkin þín',
    keys: 'Bil: vísbending / sýna · Enter: kunni · ←: aftur', months: ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'],
  },
  en: {
    brand: 'Lines', role: 'Role', version: 'Version of', known: (a, b) => `${a} of ${b} lines known`,
    lines: n => `${n} line${n === 1 ? '' : 's'}`, knownShort: n => `${n} known`, practiseAll: 'Practise all', practiseLeft: 'Practise what is left', scenes: 'Scenes',
    read: 'Read', drill: 'Practise', listen: 'Listen', back: 'Scenes', you: 'You', hideMine: 'Hide my lines', tapShow: 'Tap to see',
    hint: 'Hint', more: 'One more word', show: 'Show', again: 'Again', had: 'Got it', onlyLeft: 'Only what I don’t know yet',
    lineOf: (a, b) => `Line ${a} of ${b}`, cue: 'Cue', start: 'Top of the scene', yourLine: 'Your line', done: 'Done!',
    score: (a, b) => `You had ${a} of ${b}.`, allKnown: 'You know every line here. Well done.', againLeft: 'Again, only what was missing', againAll: 'Again, all of it',
    next: 'Next scene', toList: 'Overview', play: 'Start', pause: 'Pause', go: 'Go on', listenNote: 'The phone reads the other lines aloud and stops at yours. Say your line and press Go on.',
    noVoice: 'No voice for this language on this device: another voice reads.', noSpeech: 'This device cannot read aloud.',
    forget: 'Start over (forget what I know)', forgetQ: 'Forget what you have marked as known in this play?',
    remove: 'Remove the play from this phone', removeQ: 'Remove this play from this phone? You can open the link again later.',
    homeTip: 'To find the page again: add it to your home screen (Share → Add to Home Screen).', private: 'The text is only in the link and on this phone.',
    empty: 'Open the link you were sent, and your lines appear here.', bad: 'This link does not open. It may have been cut short: ask for it again, or copy all of it.',
    old: 'This browser is too old for the page. Try the latest Safari or Chrome.', yours: 'Your plays',
    keys: 'Space: hint / show · Enter: got it · ←: again', months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
};
let t = W.is;
const dateOf = iso => { const [y, m, d] = (iso || '').split('-').map(Number); if (!y) return ''; return t === W.is ? `${d}. ${t.months[m - 1]} ${y}` : `${d} ${t.months[m - 1]} ${y}`; };
const firstLetters = s => s.replace(/([\p{L}\p{N}])[\p{L}\p{N}'’-]*/gu, '$1');

/* ── the play in hand ── */
let D = null, KEY = '', known = {};
const lineKey = (s, x) => hash(s.h + '|' + x[1]);
const mine = s => s.x.filter(x => x[0] === D.who);
const knownIn = s => mine(s).filter(x => known[lineKey(s, x)]).length;
const saveKnown = () => store.set(KEY + ':known', known);
function useData(d, packed) {
  D = d; t = W[d.lang] || W.is;
  document.documentElement.lang = d.lang === 'en' ? 'en' : 'is';
  document.title = `${d.who} — ${d.t || t.brand}`;
  KEY = 'linur:' + hash((d.t || '') + '|' + d.who);
  known = store.get(KEY + ':known', {});
  if (packed) {
    store.set(KEY + ':data', packed);
    const list = store.get('linur:list', []).filter(x => x.k !== KEY);
    list.unshift({ k: KEY, t: d.t, who: d.who, actor: d.actor, d: d.d });
    store.set('linur:list', list.slice(0, 12));
  }
}

/* ── views ── */
let view = { name: 'home' }, depth = 0;
function go(v, push = true) {
  speechStop();
  view = v;
  if (push) { history.pushState({ v }, '', location.href); depth++; } else history.replaceState({ v }, '', location.href);
  render();
  window.scrollTo(0, 0);
}
addEventListener('popstate', e => { depth = Math.max(0, depth - 1); speechStop(); view = (e.state && e.state.v) || { name: D ? 'home' : 'empty' }; render(); });

function render() {
  app.replaceChildren();
  if (!D) return renderEmpty();
  if (view.name === 'scene') return renderScene();
  renderHome();
}

function bar(a, b) { const p = b ? Math.round(100 * a / b) : 0; return h('div', { class: 'ln-bar', role: 'progressbar', 'aria-valuenow': p, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: `width:${p}%` })); }

function renderEmpty(msg) {
  const list = store.get('linur:list', []);
  app.append(h('header', { class: 'ln-top' }, h('p', { class: 'ln-brand' }, t.brand.toUpperCase() + ' · TINNA TYNES')),
    h('section', { class: 'ln-empty' },
      h('p', { class: 'ln-lead' }, msg || t.empty),
      list.length ? h('div', { class: 'ln-plays' }, h('h2', { class: 'ln-h' }, t.yours),
        ...list.map(x => h('button', { class: 'ln-play', type: 'button', onclick: async () => { try { const s = store.get(x.k + ':data'); useData(await unpack(s)); go({ name: 'home' }, false); } catch { } } },
          h('b', {}, x.t || '—'), h('span', {}, x.who + (x.actor ? ' · ' + x.actor : ''))))) : null));
}

function renderHome() {
  const all = D.s.reduce((n, s) => n + mine(s).length, 0), had = D.s.reduce((n, s) => n + knownIn(s), 0);
  const firstLeft = D.s.findIndex(s => knownIn(s) < mine(s).length);
  app.append(
    h('header', { class: 'ln-top' },
      h('p', { class: 'ln-brand' }, t.brand.toUpperCase() + ' · TINNA TYNES'),
      h('h1', { class: 'ln-title' }, D.t || '—'),
      D.au ? h('p', { class: 'ln-by' }, D.au) : null),
    h('section', { class: 'ln-role' },
      h('p', { class: 'ln-k' }, t.role),
      h('p', { class: 'ln-who' }, D.who),
      D.actor ? h('p', { class: 'ln-actor' }, D.actor) : null,
      h('div', { class: 'ln-prog' }, bar(had, all), h('p', {}, t.known(had, all))),
      h('div', { class: 'ln-cta' },
        h('button', { class: 'ln-btn is-main', type: 'button', onclick: () => go({ name: 'scene', i: firstLeft >= 0 ? firstLeft : 0, mode: 'drill', only: firstLeft >= 0 && had > 0 }) }, had && firstLeft >= 0 ? t.practiseLeft : t.practiseAll))),
    h('section', { class: 'ln-scenes' },
      h('h2', { class: 'ln-h' }, t.scenes),
      ...D.s.map((s, i) => { const n = mine(s).length, k = knownIn(s); return h('button', { class: 'ln-scene' + (n && k === n ? ' is-done' : ''), type: 'button', onclick: () => go({ name: 'scene', i, mode: store.get('linur:mode', 'drill') }) },
        h('span', { class: 'ln-num' }, String(s.n)),
        h('span', { class: 'ln-sh' }, h('b', {}, s.h || '—'), h('small', {}, t.lines(n) + (n ? ' · ' + t.knownShort(k) : ''))),
        n ? bar(k, n) : h('span'));
      })),
    h('footer', { class: 'ln-foot' },
      D.d ? h('p', {}, t.version + ' ' + dateOf(D.d)) : null,
      h('p', {}, t.private),
      h('p', {}, t.homeTip),
      h('p', { class: 'ln-footbtns' },
        h('button', { class: 'ln-link', type: 'button', onclick: () => { if (confirm(t.forgetQ)) { known = {}; saveKnown(); render(); } } }, t.forget),
        h('button', { class: 'ln-link', type: 'button', onclick: () => { if (!confirm(t.removeQ)) return; store.del(KEY + ':data'); store.del(KEY + ':known'); store.set('linur:list', store.get('linur:list', []).filter(x => x.k !== KEY)); D = null; history.replaceState(null, '', location.pathname); render(); } }, t.remove))));
}

/* ── one scene ── */
function renderScene() {
  const s = D.s[view.i];
  if (!s) return go({ name: 'home' }, false);
  const mode = view.mode || 'drill';
  store.set('linur:mode', mode);
  const tab = (m, label) => h('button', { class: 'ln-seg__b' + (mode === m ? ' is-on' : ''), type: 'button', 'aria-pressed': String(mode === m), onclick: () => { view = { ...view, mode: m }; history.replaceState({ v: view }, '', location.href); speechStop(); render(); } }, label);
  const n = mine(s).length, k = knownIn(s);
  app.append(
    h('header', { class: 'ln-bar-top' },
      h('button', { class: 'ln-back', type: 'button', onclick: () => depth > 0 ? history.back() : go({ name: 'home' }, false) }, '← ' + t.back),
      h('div', { class: 'ln-st' }, h('span', { class: 'ln-num' }, String(s.n)), h('b', {}, s.h || '—')),
      h('div', { class: 'ln-mini' }, bar(k, n), h('small', {}, `${k}/${n}`)),
      h('nav', { class: 'ln-seg', 'aria-label': 'Ham' }, tab('read', t.read), tab('drill', t.drill), 'speechSynthesis' in window ? tab('listen', t.listen) : null)));
  const box = h('section', { class: 'ln-body' });
  app.append(box);
  if (mode === 'read') readView(box, s);
  else if (mode === 'listen') listenView(box, s);
  else drillView(box, s);
}

/** the little bar at the top of a scene, after a line is marked */
function mini(s) { const m = document.querySelector('.ln-mini'); if (!m) return; const n = mine(s).length, k = knownIn(s); m.replaceChildren(bar(k, n), h('small', {}, `${k}/${n}`)); }
const nameOf = w => w === D.who ? t.you + ' · ' + w : w;
function turnEl(x, { hide = false, s } = {}) {
  if (!x[0]) return h('p', { class: 'ln-dir' }, x[1]);
  const me = x[0] === D.who;
  const text = h('p', { class: 'ln-text' }, x[1]);
  const el = h('div', { class: 'ln-turn' + (me ? ' is-mine' : '') },
    h('p', { class: 'ln-name' }, nameOf(x[0]), x[2] ? h('span', { class: 'ln-how' }, ' (' + x[2] + ')') : null), text);
  if (me && hide) {
    text.textContent = firstLetters(x[1]); text.classList.add('is-hidden');
    el.setAttribute('role', 'button'); el.tabIndex = 0; el.title = t.tapShow;
    const open = () => { text.textContent = x[1]; text.classList.remove('is-hidden'); el.removeAttribute('role'); };
    el.addEventListener('click', open, { once: true }); el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }, { once: true });
  }
  if (me && s && known[lineKey(s, x)]) el.classList.add('is-known');
  return el;
}

function readView(box, s) {
  const hide = store.get('linur:hide', false);
  const sw = h('label', { class: 'ln-switch' }, h('input', { type: 'checkbox', checked: hide || null, onchange: e => { store.set('linur:hide', e.target.checked); render(); } }), h('span', {}, t.hideMine));
  box.append(h('div', { class: 'ln-tools' }, sw), h('div', { class: 'ln-script' }, ...s.x.map(x => turnEl(x, { hide, s }))), sceneNav());
}

function sceneNav() {
  const i = view.i;
  return h('div', { class: 'ln-scenenav' },
    i > 0 ? h('button', { class: 'ln-btn', type: 'button', onclick: () => go({ ...view, i: i - 1 }) }, '← ' + D.s[i - 1].n) : h('span'),
    i < D.s.length - 1 ? h('button', { class: 'ln-btn', type: 'button', onclick: () => go({ ...view, i: i + 1, only: false }) }, t.next + ' →') : h('button', { class: 'ln-btn', type: 'button', onclick: () => go({ name: 'home' }) }, t.toList));
}

/* Æfa: one of their lines at a time, the cue before it */
let keyHandler = null;
addEventListener('keydown', e => { if (keyHandler && !e.target.closest('input, textarea, select') && !e.metaKey && !e.ctrlKey) keyHandler(e); });
function drillView(box, s) {
  keyHandler = null;
  const only = !!view.only;
  const idx = s.x.map((x, i) => i).filter(i => s.x[i][0] === D.who && !(only && known[lineKey(s, s.x[i])]));
  const onlySw = h('label', { class: 'ln-switch' }, h('input', { type: 'checkbox', checked: only || null, onchange: e => { view = { ...view, only: e.target.checked }; history.replaceState({ v: view }, '', location.href); render(); } }), h('span', {}, t.onlyLeft));
  box.append(h('div', { class: 'ln-tools' }, onlySw));
  if (!idx.length) { box.append(h('div', { class: 'ln-card ln-end' }, h('p', { class: 'ln-big' }, mine(s).length ? t.allKnown : t.lines(0))), sceneNav()); return; }
  let at = 0, level = 0, shown = false, score = 0;
  const stage = h('div', { class: 'ln-drill' });
  box.append(stage);
  function words(text, n) {
    const parts = text.split(/(\s+)/), out = []; let w = 0;
    for (const p of parts) { if (/^\s+$/.test(p) || !p) { out.push(p); continue; } out.push(w < n ? p : firstLetters(p)); w++; }
    return out.join('');
  }
  function blanks(text) { return h('span', { class: 'ln-blanks', 'aria-label': '…' }, ...text.split(/\s+/).filter(Boolean).map(w => h('i', { style: `width:${Math.min(9, 0.9 + w.length * 0.45)}em` }))); }
  function step() {
    const i = idx[at], x = s.x[i];
    if (x == null) return finish();
    const before = [];
    for (let j = i - 1; j >= 0 && before.length < 2; j--) { if (s.x[j][0] === D.who) break; before.unshift(s.x[j]); }
    const nWords = x[1].split(/\s+/).filter(Boolean).length;
    const line = h('p', { class: 'ln-text ln-answer' + (shown ? '' : ' is-hidden') }, shown ? x[1] : level === 0 ? blanks(x[1]) : words(x[1], level - 1));
    const k = lineKey(s, x);
    const actions = shown
      ? [h('button', { class: 'ln-btn', type: 'button', onclick: () => mark(false) }, '↺ ' + t.again), h('button', { class: 'ln-btn is-main', type: 'button', onclick: () => mark(true) }, '✓ ' + t.had)]
      : [h('button', { class: 'ln-btn', type: 'button', onclick: hint }, level === 0 ? t.hint : t.more), h('button', { class: 'ln-btn is-main', type: 'button', onclick: show }, t.show)];
    stage.replaceChildren(
      h('p', { class: 'ln-count' }, t.lineOf(at + 1, idx.length), h('span', { class: 'ln-dots' }, ...idx.map((_, j) => h('i', { class: j < at ? 'is-past' : j === at ? 'is-now' : '' })))),
      h('div', { class: 'ln-cuebox' }, before.length ? before.map((b, j) => { const el = turnEl(b); if (j < before.length - 1) el.classList.add('is-faint'); return el; }) : h('p', { class: 'ln-dir' }, t.start)),
      h('div', { class: 'ln-card' + (known[k] ? ' is-known' : '') },
        h('p', { class: 'ln-name' }, t.yourLine, x[2] ? h('span', { class: 'ln-how' }, ' (' + x[2] + ')') : null), line),
      h('div', { class: 'ln-actions' }, ...actions),
      ...(matchMedia('(hover: hover)').matches ? [h('p', { class: 'ln-keys' }, t.keys)] : []));
    function hint() { level = Math.min(level + 1, nWords + 1); if (level > nWords) return show(); step(); }
    function show() { shown = true; step(); }
    function mark(ok) {
      if (ok) { known[k] = 1; score++; } else delete known[k];
      saveKnown(); at++; level = 0; shown = false; mini(s);
      if (!ok) idx.push(i);                     // a missed line comes round again at the end
      step();
    }
    keyHandler = e => {
      if (e.key === ' ') { e.preventDefault(); shown ? mark(true) : level === 0 ? hint() : show(); }
      else if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); shown ? mark(true) : show(); }
      else if (e.key === 'ArrowLeft' || e.key === 'Backspace') { if (shown) { e.preventDefault(); mark(false); } }
    };
  }
  function finish() {
    keyHandler = null;
    const total = mine(s).length, left = mine(s).filter(x => !known[lineKey(s, x)]).length;
    stage.replaceChildren(h('div', { class: 'ln-card ln-end' },
      h('p', { class: 'ln-big' }, left ? t.done : t.allKnown),
      h('p', {}, t.known(total - left, total)),
      bar(total - left, total),
      h('div', { class: 'ln-actions' },
        left ? h('button', { class: 'ln-btn is-main', type: 'button', onclick: () => { view = { ...view, only: true }; history.replaceState({ v: view }, '', location.href); render(); } }, t.againLeft) : null,
        h('button', { class: 'ln-btn', type: 'button', onclick: () => { view = { ...view, only: false }; history.replaceState({ v: view }, '', location.href); render(); } }, t.againAll))),
      sceneNav());
  }
  step();
}

/* Hlusta: the others' lines read aloud, a stop at each of theirs */
let speaking = false;
function speechStop() { speaking = false; try { speechSynthesis.cancel(); } catch { } }
function voices() { return new Promise(ok => { const v = speechSynthesis.getVoices(); if (v.length) return ok(v); speechSynthesis.onvoiceschanged = () => ok(speechSynthesis.getVoices()); setTimeout(() => ok(speechSynthesis.getVoices()), 1500); }); }
function listenView(box, s) {
  keyHandler = null;
  if (!('speechSynthesis' in window)) { box.append(h('p', { class: 'ln-note' }, t.noSpeech)); return; }
  const feed = h('div', { class: 'ln-script ln-feed' }), note = h('p', { class: 'ln-note' }, t.listenNote);
  const playBtn = h('button', { class: 'ln-btn is-main', type: 'button' }, t.play);
  const goBtn = h('button', { class: 'ln-btn', type: 'button', disabled: true }, t.go + ' →');
  box.append(note, h('div', { class: 'ln-actions ln-sticky' }, playBtn, goBtn), feed);
  let at = 0, wait = null, voice = null, others = {};
  voices().then(vs => {
    const lang = D.lang === 'en' ? 'en' : 'is';
    const pool = vs.filter(v => v.lang.toLowerCase().startsWith(lang));
    if (!pool.length) note.append(h('br'), h('small', {}, t.noVoice));
    const use = pool.length ? pool : vs;
    // a different voice for each of the others, where the phone has more than one
    [...new Set(s.x.map(x => x[0]).filter(w => w && w !== D.who))].forEach((w, i) => { others[w] = use[i % Math.max(1, use.length)] || null; });
    voice = use[0] || null;
  });
  const say = x => new Promise(done => {
    const u = new SpeechSynthesisUtterance(x[1]); const v = others[x[0]] || voice;
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = D.lang === 'en' ? 'en-GB' : 'is-IS';
    u.rate = x[0] ? 1 : 1.1; u.onend = u.onerror = done; speechSynthesis.speak(u);
  });
  // `at` is the turn now; `drawn` how many turns are on the page (a pause never draws one twice)
  let drawn = 0, cur = null;
  async function run() {
    speaking = true; playBtn.textContent = t.pause;
    while (speaking && at < s.x.length) {
      const x = s.x[at];
      if (drawn <= at) { cur = turnEl(x, { hide: x[0] === D.who }); feed.append(cur); drawn = at + 1; cur.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      if (x[0] === D.who) {
        cur.classList.add('is-now'); goBtn.disabled = false; goBtn.focus();
        const went = await new Promise(ok => { wait = ok; });
        goBtn.disabled = true;
        if (!went) return;                         // paused at their line: it waits there
        cur.click(); cur.classList.remove('is-now');
      } else if (x[0]) { await say(x); if (!speaking) return; }   // paused mid-line: that line again on resume
      at++;
    }
    if (at >= s.x.length) { speaking = false; playBtn.textContent = t.done; playBtn.disabled = true; feed.append(sceneNav()); }
  }
  playBtn.addEventListener('click', () => {
    if (!speaking) return run();
    speechStop(); playBtn.textContent = t.play;
    if (wait) { const w = wait; wait = null; w(false); }
  });
  goBtn.addEventListener('click', () => { if (wait) { const w = wait; wait = null; w(true); } });
}

/* ── start ── */
(async function start() {
  if (!('DecompressionStream' in window)) { app.append(h('section', { class: 'ln-empty' }, h('p', { class: 'ln-lead' }, W.is.old), h('p', { class: 'ln-lead' }, W.en.old))); return; }
  const packed = location.hash.slice(1);
  if (packed) {
    try { useData(await unpack(packed), packed); }
    catch { return renderEmpty(t.bad); }
  } else {
    const list = store.get('linur:list', []);
    if (list.length === 1) try { useData(await unpack(store.get(list[0].k + ':data'))); } catch { }
  }
  view = history.state && history.state.v && D ? history.state.v : { name: D ? 'home' : 'empty' };
  history.replaceState({ v: view }, '', location.href);
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => { });
})();
// a second link opened in the same tab: start again with it
addEventListener('hashchange', () => { if (location.hash.length > 1) location.reload(); });
