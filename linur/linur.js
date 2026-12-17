/* Línur — an actor practises their lines from a link Tinna sends out of Baksviðs.
   The scenes are in the link itself, after the # (deflate, base64url): that part is never sent to any
   server, so the play is only in the link and on this device. What the actor marks as known stays on
   this device (localStorage), keyed by the words of each line, so a newer link keeps what still matches.
   Two ways in: Lesa (the scene, their lines marked, can be hidden) and Æfa (the cue, then their line
   hidden — a hint, a word at a time, or all of it — "Kunni" or "Aftur"). */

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
    read: 'Lesa', drill: 'Æfa', back: 'Atriðin', you: 'Þú', hideMine: 'Fela mínar línur', tapShow: 'Ýttu til að sjá',
    hint: 'Vísbending', more: 'Eitt orð í viðbót', show: 'Sýna', again: 'Aftur', had: 'Kunni', onlyLeft: 'Bara það sem ég kann ekki',
    lineOf: (a, b) => `Lína ${a} af ${b}`, cue: 'Stikkorð', start: 'Byrjun atriðisins', yourLine: 'Þín lína', done: 'Búið!',
    score: (a, b) => `Þú kunnir ${a} af ${b}.`, allKnown: 'Þú kannt allar línurnar hér. Vel gert.', againLeft: 'Aftur, bara það sem vantaði', againAll: 'Aftur, allt',
    next: 'Næsta atriði', toList: 'Yfirlit',
    forget: 'Byrja upp á nýtt (gleyma því sem ég kann)', forgetQ: 'Gleyma því sem þú hefur merkt sem kunnugt í þessu verki?',
    remove: 'Taka verkið úr þessu tæki', removeQ: 'Taka þetta verk úr þessu tæki? Þú getur opnað hlekkinn aftur seinna.',
    homeTip: 'Geymdu hlekkinn til að finna síðuna aftur; hún man hvar þú varst.', private: 'Textinn er bara í hlekknum og í þessu tæki.',
    empty: 'Opnaðu hlekkinn sem þú fékkst sendan, og línurnar þínar birtast hér.', bad: 'Þessi hlekkur opnast ekki. Hann hefur kannski klippst í sundur: biddu um hann aftur, eða afritaðu hann allan.',
    old: 'Þessi vafri er of gamall fyrir síðuna. Prófaðu nýjustu útgáfu af Safari eða Chrome.', yours: 'Verkin þín',
    keys: 'Bil: vísbending / sýna · Enter: kunni · ←: aftur',
    nextReh: 'Næsta æfing', laterReh: 'Síðar', come: 'Mæta', scenesOn: 'Atriði', forReh: 'Æfa fyrir æfinguna', onNext: 'á næstu æfingu',
    today: 'Í dag', tomorrow: 'Á morgun', inDays: n => `Eftir ${n} daga`, rehAsOf: d => `Æfingatímar eins og þeir voru ${d}.`, rehRange: 'æfingin',
    days: ['sunnudagur', 'mánudagur', 'þriðjudagur', 'miðvikudagur', 'fimmtudagur', 'föstudagur', 'laugardagur'], and: 'og',
    months: ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'],
  },
  en: {
    brand: 'Lines', role: 'Role', version: 'Version of', known: (a, b) => `${a} of ${b} lines known`,
    lines: n => `${n} line${n === 1 ? '' : 's'}`, knownShort: n => `${n} known`, practiseAll: 'Practise all', practiseLeft: 'Practise what is left', scenes: 'Scenes',
    read: 'Read', drill: 'Practise', back: 'Scenes', you: 'You', hideMine: 'Hide my lines', tapShow: 'Tap to see',
    hint: 'Hint', more: 'One more word', show: 'Show', again: 'Again', had: 'Got it', onlyLeft: 'Only what I don’t know yet',
    lineOf: (a, b) => `Line ${a} of ${b}`, cue: 'Cue', start: 'Top of the scene', yourLine: 'Your line', done: 'Done!',
    score: (a, b) => `You had ${a} of ${b}.`, allKnown: 'You know every line here. Well done.', againLeft: 'Again, only what was missing', againAll: 'Again, all of it',
    next: 'Next scene', toList: 'Overview',
    forget: 'Start over (forget what I know)', forgetQ: 'Forget what you have marked as known in this play?',
    remove: 'Remove the play from this device', removeQ: 'Remove this play from this device? You can open the link again later.',
    homeTip: 'Keep the link to find the page again; it remembers where you were.', private: 'The text is only in the link and on this device.',
    empty: 'Open the link you were sent, and your lines appear here.', bad: 'This link does not open. It may have been cut short: ask for it again, or copy all of it.',
    old: 'This browser is too old for the page. Try the latest Safari or Chrome.', yours: 'Your plays',
    keys: 'Space: hint / show · Enter: got it · ←: again',
    nextReh: 'Next rehearsal', laterReh: 'Later', come: 'Be there', scenesOn: 'Scenes', forReh: 'Practise for this rehearsal', onNext: 'at the next rehearsal',
    today: 'Today', tomorrow: 'Tomorrow', inDays: n => `In ${n} days`, rehAsOf: d => `Rehearsal times as they were on ${d}.`, rehRange: 'rehearsal',
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], and: 'and',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
};
let t = W.is;
const dateOf = iso => { const [y, m, d] = (iso || '').split('-').map(Number); if (!y) return ''; return t === W.is ? `${d}. ${t.months[m - 1]} ${y}` : `${d} ${t.months[m - 1]} ${y}`; };
const todayISO = () => { const n = new Date(); return new Date(n - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dayOf = iso => { const [y, m, d] = iso.split('-').map(Number), w = t.days[new Date(y, m - 1, d).getDay()]; return t === W.is ? `${w} ${d}. ${t.months[m - 1]}` : `${w} ${d} ${t.months[m - 1]}`; };
const untilOf = iso => { const a = new Date(todayISO() + 'T12:00'), b = new Date(iso + 'T12:00'), n = Math.round((b - a) / 864e5); return n === 0 ? t.today : n === 1 ? t.tomorrow : t.inDays(n); };
const listOf = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ' + t.and + ' ' + a[a.length - 1];
/** the rehearsals still ahead (the link may be days old), and the scenes of each that this link holds */
const rehearsals = () => (D.r || []).filter(r => r && r.d >= todayISO()).map(r => ({ ...r, idx: (r.s || []).map(n => D.s.findIndex(x => x.n === n)).filter(i => i >= 0) }));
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
  view = v;
  if (push) { history.pushState({ v }, '', location.href); depth++; } else history.replaceState({ v }, '', location.href);
  render();
  window.scrollTo(0, 0);
}
addEventListener('popstate', e => { depth = Math.max(0, depth - 1); view = (e.state && e.state.v) || { name: D ? 'home' : 'empty' }; render(); });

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

function rehCard() {
  const list = rehearsals(), r = list[0];
  if (!r) return null;
  const titles = r.idx.map(i => D.s[i]);
  return h('section', { class: 'ln-reh' },
    h('p', { class: 'ln-k' }, t.nextReh, h('span', { class: 'ln-when' }, untilOf(r.d))),
    h('p', { class: 'ln-rehday' }, dayOf(r.d)),
    h('p', { class: 'ln-rehtime' }, (!r.c || r.c === r.f) ? h('b', {}, `${r.f}–${r.t}`) : [h('b', {}, t.come + ' ' + r.c), ` · ${t.rehRange} ${r.f}–${r.t}`], r.p ? h('span', { class: 'ln-place' }, r.p) : null),
    titles.length ? h('ul', { class: 'ln-rehsc' }, ...titles.map(s => h('li', {}, h('span', { class: 'ln-num' }, String(s.n)), h('span', {}, s.h || '—')))) : null,
    titles.length ? h('div', { class: 'ln-cta' }, h('button', { class: 'ln-btn', type: 'button', onclick: () => go({ name: 'scene', i: r.idx[0], mode: 'drill', set: r.idx }) }, t.forReh)) : null,
    list.length > 1 ? h('details', { class: 'ln-later' }, h('summary', {}, `${t.laterReh} (${list.length - 1})`),
      h('ul', {}, ...list.slice(1).map(x => h('li', {}, h('b', {}, dayOf(x.d)), h('span', {}, ` · ${t.come.toLowerCase()} ${x.c || x.f}` + (x.p ? ' · ' + x.p : '')),
        x.idx.length ? h('small', {}, t.scenesOn + ' ' + listOf(x.idx.map(i => String(D.s[i].n)))) : null)))) : null,
    h('p', { class: 'ln-asof' }, t.rehAsOf(dateOf(D.d))));
}

function renderHome() {
  const nextIdx = (rehearsals()[0] || { idx: [] }).idx;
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
    rehCard(),
    h('section', { class: 'ln-scenes' },
      h('h2', { class: 'ln-h' }, t.scenes),
      ...D.s.map((s, i) => { const n = mine(s).length, k = knownIn(s); return h('button', { class: 'ln-scene' + (n && k === n ? ' is-done' : ''), type: 'button', onclick: () => go({ name: 'scene', i, mode: store.get('linur:mode', 'drill') }) },
        h('span', { class: 'ln-num' }, String(s.n)),
        h('span', { class: 'ln-sh' }, h('b', {}, s.h || '—'), h('small', {}, t.lines(n) + (n ? ' · ' + t.knownShort(k) : '')), nextIdx.includes(i) ? h('em', { class: 'ln-tag' }, t.onNext) : null),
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
  const mode = view.mode === 'read' ? 'read' : 'drill';
  store.set('linur:mode', mode);
  const tab = (m, label) => h('button', { class: 'ln-seg__b' + (mode === m ? ' is-on' : ''), type: 'button', 'aria-pressed': String(mode === m), onclick: () => { view = { ...view, mode: m }; history.replaceState({ v: view }, '', location.href); render(); } }, label);
  const n = mine(s).length, k = knownIn(s);
  app.append(
    h('header', { class: 'ln-bar-top' },
      h('button', { class: 'ln-back', type: 'button', onclick: () => depth > 0 ? history.back() : go({ name: 'home' }, false) }, '← ' + t.back),
      h('div', { class: 'ln-st' }, h('span', { class: 'ln-num' }, String(s.n)), h('b', {}, s.h || '—')),
      h('div', { class: 'ln-mini' }, bar(k, n), h('small', {}, `${k}/${n}`)),
      h('nav', { class: 'ln-seg', 'aria-label': 'Ham' }, tab('read', t.read), tab('drill', t.drill))));
  const box = h('section', { class: 'ln-body' });
  app.append(box);
  if (mode === 'read') readView(box, s);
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
  const i = view.i, set = view.set;
  if (set && set.length) {
    // practising for a rehearsal: on through that rehearsal's scenes only
    const at = set.indexOf(i), prev = set[at - 1], next = set[at + 1];
    return h('div', { class: 'ln-scenenav' },
      prev != null ? h('button', { class: 'ln-btn', type: 'button', onclick: () => go({ ...view, i: prev }) }, '← ' + D.s[prev].n) : h('span'),
      next != null ? h('button', { class: 'ln-btn', type: 'button', onclick: () => go({ ...view, i: next, only: false }) }, t.next + ' → ' + D.s[next].n) : h('button', { class: 'ln-btn', type: 'button', onclick: () => go({ name: 'home' }) }, t.toList));
  }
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
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js', { scope: '/linur/' }).catch(() => { });
})();
// a second link opened in the same tab: start again with it
addEventListener('hashchange', () => { if (location.hash.length > 1) location.reload(); });
