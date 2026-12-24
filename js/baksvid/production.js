/* Baksviðs — the play as a production: what the people around her need from the script.
   Sviðið (the stage view), six tabs (Rými and Æfingar live in spaces.js):
     Búningar     the costume plot: who is on in which scene, in what, where a change is quick
     Leikmunir    every {prop} in the script: where, who handles it, where it is last seen
     Ljós & hljóð every {LX 4: …} / {HLJÓÐ 2: …} cue, numbered, with the words it comes on
     Grunnmyndir  a drawing of the stage for each scene, from above
   Kort (the map): the whole evening in one strip — how long each scene is, talk or action, who is on.
   And the pages for others: an actor's sides, the cue sheet, the props list.
   Everything is read from the script itself; only what she adds (a costume, a note, a drawing) is kept,
   on the script (sc.plot, sc.props, sc.plans). */
import * as F from './fountain.js?v=20261224f';
import * as LX from './layout.js?v=20261224f';
import { h, fill, L, EN, LANG, LOC, dateLong, help } from './ui.js?v=20261224f';
import { pickSound, bank, srcOf } from './sounds.js?v=20261224f';
import { renderSpaces, renderRehearsals } from './spaces.js?v=20261224f';
import { SYMS, symName, symbolSVG, autoPlan, fromGemini, sceneLines } from './stageplan.js?v=20261224f';
import { stagePlan, hasKey } from './ask.js?v=20261224f';

const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nameRe = nm => new RegExp('(^|[^\\p{L}])' + reEsc(nm) + '([^\\p{L}]|$)', 'iu');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** the scenes, each with its number as the script shows it (5A when the numbers are locked) and a key that stays its own when scenes move (its heading, and which time that heading comes) */
export function scenesOf(lines, types) {
  const seen = {}, nums = F.sceneNumbers(lines, types);
  return F.outline(lines, types).filter(p => p.type === 'scene').map(p => {
    const t = (p.title || 'atriði').toLocaleLowerCase('is'); seen[t] = (seen[t] || 0) + 1;
    return { ...p, no: nums.get(p.line) || '', key: t + '#' + seen[t] };
  });
}
/** who is in the play: those who speak, and those she has added by hand */
export const namesOf = (lines, types, sc) => [...new Set([...F.cast(lines, types).map(x => x.name), ...Object.keys(sc.chars || {})])];
/** on stage: speaks in the scene ('s'), or is named in its stage directions ('n'), or not at all ('') */
export function presence(lines, types, names, scenes) {
  return names.map(nm => {
    const re = nameRe(nm);
    return scenes.map(p => p.speakers.includes(nm) ? 's' : lines.slice(p.line, p.end).some((l, k) => types[p.line + k] === 'direction' && re.test(l)) ? 'n' : '');
  });
}
const sceneOfLine = (scenes, line) => scenes.findIndex(p => line >= p.line && line < p.end);

const DEPTS = { LX: () => L('Ljós', 'Light'), SQ: () => L('Hljóð', 'Sound'), AV: () => L('Mynd', 'Video') };
const deptWord = d => ({ LX: L('LJÓS', 'LX'), SQ: L('HLJÓÐ', 'SQ'), AV: L('MYND', 'AV') }[d]);

/** cues in order, with what is odd about them (a number twice, a number that goes backwards) */
export function cueList(lines, types) {
  const all = F.tags(lines, types).filter(g => g.kind === 'cue');
  const last = {}, seen = {};
  for (const c of all) {
    const n = parseFloat(c.num);
    c.warn = [];
    if (c.end) { if (!seen[c.dept + c.num]) c.warn.push(L(`ekkert ${deptWord(c.dept)} ${c.num} á undan`, `no ${deptWord(c.dept)} ${c.num} before it`)); continue; }
    if (!c.num) c.warn.push(L('ekkert númer', 'no number'));
    else {
      const k = c.dept + c.num;
      if (seen[k]) c.warn.push(L('sama númer tvisvar', 'same number twice'));
      seen[k] = true;
      if (last[c.dept] != null && n < last[c.dept]) c.warn.push(L('kemur á eftir hærra númeri', 'comes after a higher number'));
      last[c.dept] = Math.max(last[c.dept] ?? -Infinity, n);
    }
  }
  return all;
}
/** the script with every cue numbered in order, per department (point cues 4.5 become whole numbers) */
export function renumbered(text, moved = {}) {
  const count = {};
  return text.split('\n').map(l => l.replace(F.TAG_RE, (m, x) => {
    const g = F.tagOf(x);
    if (g.kind !== 'cue') return m;
    if (g.end) { const word = (x.trim().match(/^\S+?(?=[\s\d:.—–-]|$)/u) || [deptWord(g.dept)])[0]; const nw = (moved[g.dept + g.num] || (g.dept + g.num)).slice(g.dept.length); return `{${word} ${nw} ${x.trim().split(/\s+/).pop()}}`; }
    count[g.dept] = (count[g.dept] || 0) + 1;
    if (g.num && !(g.dept + g.num in moved)) moved[g.dept + g.num] = g.dept + count[g.dept];   // old number → new (for the sounds and colours on the cues)
    const word = (x.trim().match(/^\S+?(?=[\s\d:.—–-]|$)/u) || [deptWord(g.dept)])[0];
    return `{${word} ${count[g.dept]}${g.note ? ': ' + g.note : ''}}`;
  })).join('\n');
}
/** props, by their own name: where they are, who handles them, first and last seen */
export function propList(lines, types, names, scenes) {
  const m = new Map();
  for (const g of F.tags(lines, types).filter(x => x.kind === 'prop')) {
    const k = g.name.toLocaleLowerCase('is');
    const p = m.get(k) || { name: g.name, key: k, scenes: new Set(), who: new Set(), first: g.line, last: g.line, lines: [] };
    const si = sceneOfLine(scenes, g.line); if (si >= 0) p.scenes.add(si);
    if (g.who) p.who.add(g.who);
    names.forEach(nm => { if (nameRe(nm).test(lines[g.line])) p.who.add(nm); });
    p.last = g.line; p.lines.push(g.line); m.set(k, p);
  }
  return [...m.values()].map(p => ({ ...p, scenes: [...p.scenes].sort((a, b) => a - b), who: [...p.who] })).sort((a, b) => a.first - b.first);
}

/* ═════════ the stage view ═════════ */
/** ctx: { sc(), types(), touch(), goto(line), cast(), boards(): [{id,title,colors}], openBoard(id), replaceAll(text), keepVersion(name) } */
export function createStage(ctx) {
  let tab = 'plot', scene = 0, sel = null, bp = -1, bpKey = null;
  let prop = null, propKey = null, propFrom = '', undo = null;   // a suggested ground plan, shown until she takes or leaves it
  const TABS = () => [['plot', L('Búningar', 'Costumes')], ['props', L('Leikmunir', 'Props')], ['cues', L('Ljós & hljóð', 'Light & sound')], ['plans', L('Grunnmyndir', 'Ground plans')], ['reh', L('Æfingar', 'Rehearsals')]];
  function data() {
    const sc = ctx.sc(), lines = sc.text.split('\n'), types = ctx.types();
    const scenes = scenesOf(lines, types), names = namesOf(lines, types, sc);
    return { sc, lines, types, scenes, names };
  }
  function render(box, t) {
    if (t) tab = t;
    const nav = h('nav', { class: 'bs-tabs' }, ...TABS().map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => render(box, k) }, l)));
    const body = h('div', { class: 'bs-stage__body' });
    const slot = h('span', { class: 'bs-tabs__help' });
    nav.append(slot);
    fill(box, nav, body);
    // the tab's own "?" sits at the end of the tab bar, not on a line of its own (also after the tab redraws itself)
    const tuck = () => { const b = body.querySelector('.bs-help'); if (!b) return; slot.replaceChildren(b); for (const x of body.querySelectorAll('.bs-cards__head')) if (!x.children.length) x.remove(); };
    new MutationObserver(tuck).observe(body, { childList: true, subtree: true });
    ({ plot, props, cues, plans, spaces, reh })[tab](body, data());
    tuck();
  }

  /* ── Búningar ── */
  function plot(box, { sc, lines, types, scenes, names }) {
    sc.plot = sc.plot || {};
    const keys = scenes.map(p => p.key);
    const on = presence(lines, types, names, scenes).map(r => r.map(Boolean));
    if (!scenes.length || !names.length) return fill(box, h('p', { class: 'bs-empty' }, L('Búningaplanið verður til úr handritinu: atriðin eru dálkarnir, persónurnar línurnar. Það þarf að minnsta kosti eitt atriði og eina persónu.', 'The costume plot is made from the script: the scenes are the columns, the characters the rows. It needs at least one scene and one character.')));
    const quick = (ni, si) => {
      if (si === 0 || !on[ni][si] || !on[ni][si - 1]) return false;
      const a = ((sc.plot[names[ni]] || {})[keys[si]] || '').trim(), b = ((sc.plot[names[ni]] || {})[keys[si - 1]] || '').trim();
      return a && b && a !== b;
    };
    const tds = [];
    const mark = () => tds.forEach((row, ni) => row.forEach((td, si) => { const q = quick(ni, si); td.classList.toggle('is-quick', !!q); td.title = q ? L('Hröð skipting: í atriðinu á undan, í öðru', 'Quick change: in the scene before, in something else') : ''; }));
    const cell = (nm, ni, si) => {
      const v = (sc.plot[nm] || {})[keys[si]] || '';
      const ta = h('textarea', { rows: 2, spellcheck: 'true', lang: LANG, placeholder: on[ni][si] ? '…' : '', 'aria-label': nm + L(', atriði ', ', scene ') + scenes[si].no,
        oninput: e => { sc.plot[nm] = { ...(sc.plot[nm] || {}), [keys[si]]: e.target.value }; if (!e.target.value) delete sc.plot[nm][keys[si]]; ctx.touch(); }, onchange: mark }, v);
      return (tds[ni] = tds[ni] || [])[si] = h('td', { class: on[ni][si] ? 'is-on' : 'is-off' }, ta);
    };
    fill(box,
      h('div', { class: 'bs-cards__head' },
        help(L('Hver er á sviðinu í hvaða atriði (litaðir reitir: talar, eða er nefnd í sviðslýsingu) og í hverju. ', 'Who is on stage in which scene (coloured cells: speaks, or is named in a stage direction) and in what. '), h('span', { class: 'bs-plot__key' }, '↻'), L(' merkir hraða skiptingu: annar búningur beint úr atriðinu á undan.', ' marks a quick change: a different costume straight from the scene before.')),
        h('button', { class: 'bs-btn', type: 'button', onclick: () => printDoc('plot') }, L('Prenta', 'Print'))),
      h('div', { class: 'bs-plot' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', { class: 'bs-plot__corner mono' }, L('Persóna / atriði', 'Character / scene')),
          ...scenes.map((p, i) => h('th', {}, h('button', { type: 'button', onclick: () => ctx.goto(p.line + 1), title: p.title }, h('span', { class: 'mono' }, p.no), h('small', {}, p.title || L('Atriði', 'Scene'))))))),
        h('tbody', {}, ...names.map((nm, ni) => h('tr', {}, h('th', {}, nm, h('small', { class: 'mono' }, on[ni].filter(Boolean).length + L(' atr.', ' sc.'))), ...scenes.map((p, si) => cell(nm, ni, si))))))));
    mark();
  }

  /* ── Leikmunir ── */
  function props(box, { sc, lines, types, scenes, names }) {
    sc.props = sc.props || {};
    const list = propList(lines, types, names, scenes);
    const note = (p, k, ph) => h('input', { type: 'text', class: 'bs-cellin', value: (sc.props[p.key] || {})[k] || '', placeholder: ph, spellcheck: 'true', lang: LANG,
      oninput: e => { sc.props[p.key] = { ...(sc.props[p.key] || {}), [k]: e.target.value }; ctx.touch(); } });
    const sceneChip = si => h('button', { class: 'bs-chipn mono', type: 'button', title: scenes[si].title, onclick: () => ctx.goto(scenes[si].line + 1) }, scenes[si].no);
    fill(box,
      h('div', { class: 'bs-cards__head' },
        help(L('Settu hlut innan slaufusviga í handritinu, {bolli}, og hann fer á listann. Ef orðið beygist: {bollann|bolli} — það fyrra stendur í textanum, það seinna á listanum. ⌘⇧O setur sviga utan um valið orð.', 'Put a thing in curly brackets in the script, {cup}, and it goes on the list. If the word changes form: {cups|cup} — the first stands in the text, the second on the list. ⌘⇧O puts brackets round the selected word.')),
        list.length ? h('button', { class: 'bs-btn', type: 'button', onclick: () => printDoc('props') }, L('Prenta', 'Print')) : null),
      list.length ? h('div', { class: 'bs-tablewrap' }, h('table', { class: 'bs-table bs-propstable' },
        h('thead', {}, h('tr', {}, ...[L('Hlutur', 'Prop'), L('Atriði', 'Scenes'), L('Hver', 'Who'), L('Síðast', 'Last seen'), L('Hvaðan', 'Source'), L('Athugasemd', 'Note')].map(x => h('th', {}, x)))),
        h('tbody', {}, ...list.map(p => h('tr', {},
          h('th', {}, h('button', { class: 'bs-propname', type: 'button', title: L('Sýna fyrsta staðinn í handritinu', 'Show the first place in the script'), onclick: () => ctx.goto(p.first + 1) }, p.name), h('small', { class: 'mono' }, ' ×' + p.lines.length)),
          h('td', {}, h('span', { class: 'bs-chips' }, ...p.scenes.map(sceneChip))),
          h('td', {}, p.who.join(', ') || '—'),
          h('td', {}, h('button', { class: 'bs-link bs-trunc', type: 'button', title: F.bare(lines[p.last]), onclick: () => ctx.goto(p.last + 1) }, F.bare(lines[p.last]).slice(0, 60))),
          h('td', {}, note(p, 'source', L('t.d. leikmunadeild', 'e.g. props store'))),
          h('td', {}, note(p, 'note', '…'))))))) : h('p', { class: 'bs-empty' }, L('Engir leikmunir merktir enn.', 'No props marked yet.')));
  }

  /* ── Ljós & hljóð ── */
  let dept = '';
  function cues(box, { sc, lines, types, scenes }) {
    const all = cueList(lines, types), list = all.filter(c => !dept || c.dept === dept);
    const lay = LX.layoutCached(sc.text, LX.printOpts(sc, types)), pageOf = line => lay.labelAt(line);
    const chip = (d, label) => h('button', { class: 'bs-chip' + (dept === d ? ' is-on' : ''), type: 'button', onclick: () => { dept = d; render(box.parentNode); } }, label, h('small', {}, ' ' + all.filter(c => !d || c.dept === d).length));
    const warn = all.filter(c => c.warn.length).length;
    fill(box,
      h('div', { class: 'bs-cards__head' },
        help(L('Merki í handritinu: {LJÓS 4: hægt niður í blátt}, {HLJÓÐ 2: rigning}, {MYND 1: …}. ⌘⇧L setur inn næsta ljósamerki, ⌘⇧K næsta hljóðmerki. Þau prentast aldrei í handriti leikaranna.', 'Cues in the script: {LX 4: slow fade to blue}, {SQ 2: rain}, {AV 1: …}. ⌘⇧L drops in the next light cue, ⌘⇧K the next sound cue. They never print in the actors’ script.')),
        all.length ? h('span', { class: 'bs-row' },
          h('button', { class: 'bs-btn', type: 'button', onclick: () => {
            if (!confirm(L('Númera öll merki upp á nýtt, í röð, fyrir hverja deild? Handritið eins og það er núna verður geymt sem útgáfa fyrst.', 'Renumber every cue in order, per department? The script as it is now is saved as a version first.'))) return;
            ctx.keepVersion(L('Áður en merkin voru endurnúmeruð', 'Before the cues were renumbered')).then(() => { const moved = {}; const t = renumbered(sc.text, moved); if (sc.cuefx) { const fx = {}; for (const [k, v] of Object.entries(sc.cuefx)) if (moved[k]) fx[moved[k]] = v; sc.cuefx = fx; } ctx.replaceAll(t); });
          } }, L('Endurnúmera', 'Renumber')),
          h('button', { class: 'bs-btn', type: 'button', onclick: () => printDoc('cues', { dept }) }, L('Prenta merkjalista', 'Print cue sheet'))) : null),
      all.length ? h('div', { class: 'bs-chips' }, chip('', L('Öll', 'All')), ...['LX', 'SQ', 'AV'].filter(d => all.some(c => c.dept === d)).map(d => chip(d, DEPTS[d]()))) : null,
      warn ? h('p', { class: 'bs-warn' }, L(`${warn} merki þarf að skoða (merkt rauðu).`, `${warn} cues need a look (marked red).`)) : null,
      list.length ? h('div', { class: 'bs-tablewrap' }, h('table', { class: 'bs-table bs-cues' },
        h('thead', {}, h('tr', {}, ...[L('Merki', 'Cue'), L('Bls', 'Pg'), L('Atriði', 'Scene'), L('Kemur á', 'Comes on'), L('Hvað gerist', 'What happens'), L('Í samlestri', 'In the table read')].map(x => h('th', {}, x)))),
        h('tbody', {}, ...list.map(c => { const si = sceneOfLine(scenes, c.line); return h('tr', { class: c.warn.length ? 'is-warn' : '', title: c.warn.join(' · ') },
          h('th', {}, h('button', { class: 'sl-cue sl-cue--' + c.dept, type: 'button', onclick: () => ctx.goto(c.line + 1) }, deptWord(c.dept) + ' ' + (c.num || '?') + (c.end ? ' ' + L('ÚT', 'OUT') : ''))),
          h('td', { class: 'mono' }, String(pageOf(c.line))),
          h('td', {}, si >= 0 ? scenes[si].no + ' · ' + (scenes[si].title || '') : '—'),
          h('td', { class: 'bs-on' }, c.on ? [h('b', {}, c.on.who || ''), ' ', (c.on.after ? L('eftir: ', 'after: ') : '') + '„…' + c.on.words + '“'] : L('í byrjun atriðis', 'top of the scene')),
          h('td', {}, c.end ? h('span', { class: 'bs-dimtxt' }, L('hljóðið dofnar út', 'the sound fades out')) : c.note || h('span', { class: 'bs-dimtxt' }, c.text.slice(0, 70)), c.warn.length ? h('small', { class: 'bs-warntxt' }, ' ' + c.warn.join(' · ')) : null),
          h('td', { class: 'bs-fx' }, fxCell(sc, c, () => render(box.parentNode)))); })))) : h('p', { class: 'bs-empty' }, L('Engin merki enn.', 'No cues yet.')));
  }

  /* what a cue does in the table read: a sound from the bank on a sound cue, a colour on a light cue.
     Kept on the script by cue number: sc.cuefx['SQ2'] = { sound, vol, loop, fade, stop } · sc.cuefx['LX4'] = { color, level, fade } */
  function fxCell(sc, c, redraw) {
    if (!c.num || c.dept === 'AV') return h('span', { class: 'bs-dimtxt' }, '—');
    const key = c.dept + c.num;
    sc.cuefx = sc.cuefx || {};
    const f = sc.cuefx[key];
    if (c.end) return h('span', { class: 'bs-fx__row' }, h('span', { class: 'bs-dimtxt' }, L('dofnar út á', 'fades out over')),
      h('label', { class: 'bs-fx__chk' }, h('input', { type: 'number', min: 0, max: 30, step: .5, value: f && f.out != null ? f.out : 2, onchange: e => { sc.cuefx[key] = { ...(sc.cuefx[key] || {}), out: +e.target.value }; ctx.touch(); } }), h('span', {}, 's')));
    const set = (patch) => { sc.cuefx[key] = { ...(sc.cuefx[key] || {}), ...patch }; ctx.touch(); };
    const clear = () => { delete sc.cuefx[key]; ctx.touch(); redraw(); };
    if (c.dept === 'LX') {
      if (!f) return h('button', { class: 'bs-link', type: 'button', title: L('Liturinn sem síðan fær í samlestrinum þegar merkið kemur', 'The colour the page takes in the table read when the cue comes'), onclick: () => { set({ color: '#ffffff', level: 1, fade: 2 }); redraw(); } }, L('+ litur', '+ colour'));
      const lv = h('span', { class: 'mono' }, Math.round((f.level ?? 1) * 100) + '%');
      return h('span', { class: 'bs-fx__row' },
        h('input', { type: 'color', value: f.color || '#ffffff', title: L('Litur ljóssins', 'The colour of the light'), oninput: e => set({ color: e.target.value }) }),
        h('input', { type: 'range', min: 0, max: 1, step: .05, value: f.level ?? 1, title: L('Birta (0 = myrkur)', 'Brightness (0 = dark)'), oninput: e => { set({ level: +e.target.value }); lv.textContent = Math.round(e.target.value * 100) + '%'; } }), lv,
        h('button', { class: 'bs-link', type: 'button', title: L('Myrkur', 'Blackout'), onclick: () => { set({ level: 0 }); redraw(); } }, L('myrkur', 'black')),
        h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Taka af', 'Take off'), onclick: clear }, '✕'));
    }
    // sound
    const name = h('span', { class: 'bs-fx__name' }, f && f.sound ? '…' : '');
    if (f && f.sound) bank().then(all => { const it = all.find(x => x.id === f.sound); name.textContent = it ? it.title : L('(horfið úr bankanum)', '(gone from the bank)'); });
    const choose = async () => { const id = await pickSound(f && f.sound); if (id === undefined) return; if (id === null) { if (f) { delete f.sound; if (!f.stop) delete sc.cuefx[key]; ctx.touch(); } } else set({ sound: id, vol: (f && f.vol) ?? .8 }); redraw(); };
    const chk = (k, label, title) => h('label', { class: 'bs-fx__chk', title }, h('input', { type: 'checkbox', checked: !!(f && f[k]) || null, onchange: e => { set({ [k]: e.target.checked }); } }), h('span', {}, label));
    if (!f) return h('span', { class: 'bs-fx__row' },
      h('button', { class: 'bs-link', type: 'button', onclick: choose }, L('+ hljóð', '+ sound')),
      h('button', { class: 'bs-link', type: 'button', title: L('Merkið þaggar það sem hljómar (án nýs hljóðs)', 'The cue silences what is playing (no new sound)'), onclick: () => { set({ stop: true, fade: 2 }); redraw(); } }, L('þögn', 'silence')),
      h('button', { class: 'bs-link', type: 'button', title: L('Merkið lækkar það sem hljómar, t.d. tónlist undir línu, og annað merki hækkar það aftur', 'The cue turns down what is playing, e.g. music under a line, and another cue brings it back up'), onclick: () => { set({ dip: .3, fade: 2 }); redraw(); } }, L('lækka', 'lower')));
    // a level cue: down to a share of its own level (or back up at 100%), for everything or one cue's sound
    const dipRow = f.dip != null ? (() => {
      const pc = h('span', { class: 'mono' }, Math.round(f.dip * 100) + '%');
      const others = Object.entries(sc.cuefx).filter(([k, x]) => k !== key && k.startsWith('SQ') && x && x.sound).map(([k]) => k).sort((a, b) => parseFloat(a.slice(2)) - parseFloat(b.slice(2)));
      return h('span', { class: 'bs-fx__row' },
        h('span', { class: 'bs-dimtxt' }, L('styrkur', 'level')),
        h('select', { class: 'bs-sel', title: L('Hvað lækkar', 'What goes down'), onchange: e => set({ dipOf: e.target.value || undefined }) },
          h('option', { value: '' }, L('allt sem hljómar', 'everything playing')), ...others.map(k => h('option', { value: k, selected: f.dipOf === k || null }, L('HLJÓÐ ', 'SQ ') + k.slice(2)))),
        h('input', { type: 'range', min: 0, max: 1, step: .05, value: f.dip, title: L('Niður í (100% = aftur upp)', 'Down to (100% = back up)'), oninput: e => { set({ dip: +e.target.value }); pc.textContent = Math.round(e.target.value * 100) + '%'; } }), pc,
        h('button', { class: 'bs-link', type: 'button', onclick: () => { set({ dip: 1 }); redraw(); } }, L('aftur upp', 'back up')),
        h('label', { class: 'bs-fx__chk', title: L('Sekúndur', 'Seconds') }, h('input', { type: 'number', min: 0, max: 20, step: .5, value: f.fade ?? 2, onchange: e => set({ fade: +e.target.value }) }), h('span', {}, 's')),
        h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Taka af', 'Take off'), onclick: () => { if (!f.sound && !f.stop) return clear(); delete f.dip; delete f.dipOf; ctx.touch(); redraw(); } }, '✕'));
    })() : null;
    if (f.dip != null && !f.sound && !f.stop) return h('span', { class: 'bs-fx__col' }, dipRow);
    return h('span', { class: 'bs-fx__col' },
      h('span', { class: 'bs-fx__row' },
        f.sound ? h('button', { class: 'bs-snd__play', type: 'button', 'aria-label': L('Hlusta', 'Listen'), onclick: async e => { const it = (await bank()).find(x => x.id === f.sound); if (!it) return; const a = new Audio(await srcOf(it)); a.volume = f.vol ?? .8; a.play(); e.currentTarget.onclick = () => a.pause(); } }, '▶') : null,
        h('button', { class: 'bs-link', type: 'button', onclick: choose }, f.sound ? name : L('+ hljóð', '+ sound')),
        h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Taka af', 'Take off'), onclick: clear }, '✕')),
      h('span', { class: 'bs-fx__row' },
        f.sound ? h('label', { class: 'bs-fx__chk' }, h('span', {}, L('styrkur', 'volume')), h('input', { type: 'range', min: 0, max: 1, step: .05, value: f.vol ?? .8, 'aria-label': L('Styrkur', 'Volume'), oninput: e => set({ vol: +e.target.value }) })) : null,
        f.sound ? chk('loop', L('endurtekið', 'loop'), L('Hljóðið hljómar þar til annað merki þaggar það', 'The sound plays until another cue silences it')) : null,
        f.sound ? chk('stop', L('víxlast við það sem hljómar', 'crossfades with what is playing'), L('Það sem hljómar fyrir dofnar út á meðan þetta kemur inn, á sekúndunum hér til hægri', 'What is already playing fades out while this comes in, over the seconds on the right'))
          : chk('stop', L('þaggar fyrri', 'silences earlier'), L('Það sem hljómar fyrir dofnar út þegar merkið kemur', 'What is already playing fades out when the cue comes')),
        f.sound ? chk('carry', L('heldur áfram í næsta atriði', 'carries into the next scene'), L('Hljóð endar annars sjálfkrafa þegar nýtt atriði byrjar', 'Otherwise a sound ends by itself when a new scene starts')) : null,
        h('label', { class: 'bs-fx__chk', title: L('Sekúndur sem hljóðið er að koma inn (og fyrri að fara)', 'Seconds the sound takes to come in (and the earlier one to go)') }, h('span', {}, L('kemur inn á', 'comes in over')), h('input', { type: 'number', min: 0, max: 20, step: .5, value: f.fade || 0, 'aria-label': L('Sekúndur', 'Seconds'), onchange: e => set({ fade: +e.target.value }) }), h('span', {}, 's'))),
      f.sound && f.dip == null ? h('span', { class: 'bs-fx__row' },
        f.dip == null ? h('button', { class: 'bs-link', type: 'button', title: L('Lætur merkið líka lækka það sem hljómar fyrir', 'Make the cue also turn down what was playing'), onclick: () => { set({ dip: .3 }); redraw(); } }, L('+ lækka það sem hljómar fyrir', '+ turn down what is playing')) : null) : null,
      dipRow);
  }

  /* ── Rými and Æfingar (spaces.js) ── */
  const S2 = { sel: null };
  const sub = () => ({ touch: ctx.touch, goto: ctx.goto, invite: ctx.invite, print: (html, title) => ctx.print('html', { html, title }) });
  const withPresence = d => ({ ...d, presence: presence(d.lines, d.types, d.names, d.scenes) });
  function spaces(box, d) { renderSpaces(box, sub(), withPresence(d), S2); }
  function reh(box, d) { renderRehearsals(box, sub(), withPresence(d), S2); }

  /* ── Grunnmyndir ── */
  function plans(box, { sc, scenes, names, lines, types }) {
    if (!scenes.length) return fill(box, h('p', { class: 'bs-empty' }, L('Grunnmyndirnar fylgja atriðunum. Skrifaðu fyrsta atriðið og teiknaðu sviðið fyrir það hér.', 'Ground plans follow the scenes. Write the first scene and draw the stage for it here.')));
    sc.plans = sc.plans || {};
    scene = Math.min(scene, scenes.length - 1);
    const p = scenes[scene], key = p.key;
    const real = sc.plans[key] = sc.plans[key] || { items: [], board: null };
    if (propKey !== key) { prop = null; propKey = null; }
    if (undo && undo.key !== key) undo = null;
    const plan = prop || real;
    const save = () => { if (plan === prop) return; if (!plan.items.length && !plan.board && !(plan.moves || []).length) delete sc.plans[key]; ctx.touch(); };
    /* blocking: where each character goes, at a line of the scene. A move is kept with the line's own
       words (and its distance from the heading), so it stays with the line when text above it changes */
    if (bpKey !== key) { bp = -1; bpKey = key; }
    const moves = plan.moves = plan.moves || [];
    const lineOf = m => {
      let best = -1, dist = 1e9;
      for (let i = p.line; i < p.end; i++) if (m.snip && lines[i].startsWith(m.snip) && Math.abs(i - p.line - m.off) < dist) { best = i; dist = Math.abs(i - p.line - m.off); }
      return best >= 0 ? best : Math.min(p.end - 1, p.line + m.off);
    };
    moves.sort((a, b) => lineOf(a) - lineOf(b));
    if (bp >= moves.length) bp = moves.length - 1;
    const posAt = k => { const P = {}; plan.items.forEach(it => { if (it.t === 'person') P[it.id] = { x: it.x, y: it.y }; }); for (let j = 0; j <= k; j++) for (const [id, v] of Object.entries(moves[j].pos || {})) if (P[id]) P[id] = { ...v }; return P; };
    const speaker = i => { for (let j = i; j >= p.line; j--) { if (types[j] === 'character') return F.nameOf(lines[j]); if (types[j] === 'blank' && j < i) return null; } return null; };
    const lineLabel = i => { const w = speaker(i), t = F.bare(lines[i]).trim(); return (w ? w + ': ' : '') + (t.length > 48 ? t.slice(0, 46) + '…' : t); };
    const W = 1000, H = 640, S = { x: 60, y: 50, w: 880, h: 500 };
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'bs-plan__svg');
    const el = (n, a = {}, ...kids) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) if (v != null) e.setAttribute(k, v); kids.forEach(k => e.append(k)); return e; };
    const board = ctx.boards().find(b => b.id === plan.board);
    const tint = board && board.colors && board.colors[0];
    // the stage: the floor, a grid every metre-ish, the edge where the audience sits
    const grid = el('g', { class: 'pl-grid' });
    for (let x = S.x; x <= S.x + S.w; x += 55) grid.append(el('line', { x1: x, y1: S.y, x2: x, y2: S.y + S.h }));
    for (let y = S.y; y <= S.y + S.h; y += 55) grid.append(el('line', { x1: S.x, y1: y, x2: S.x + S.w, y2: y }));
    svg.append(el('rect', { x: S.x, y: S.y, width: S.w, height: S.h, class: 'pl-floor', style: tint ? `fill:${tint};fill-opacity:.16` : null }), grid,
      el('line', { x1: S.x - 30, y1: S.y + S.h, x2: S.x + S.w + 30, y2: S.y + S.h, class: 'pl-edge' }),
      Object.assign(el('text', { x: W / 2, y: S.y + S.h + 50, class: 'pl-aud' }), { textContent: L('ÁHORFENDUR', 'AUDIENCE') }),
      Object.assign(el('text', { x: W / 2, y: 34, class: 'pl-aud' }), { textContent: L('BAKSVIÐS', 'UPSTAGE') }));
    const layer = el('g'); svg.append(layer);
    const pt = e => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
    const snap = v => Math.round(v / 5) * 5;
    function draw(P = posAt(bp)) {
      layer.replaceChildren();
      // where each character came from, at this move: a faint ring and a dashed path
      if (bp >= 0 && !draw.playing) { const B = posAt(bp - 1); for (const [id, v] of Object.entries(moves[bp].pos || {})) { const a = B[id]; if (!a || (a.x === v.x && a.y === v.y)) continue;
        layer.append(el('line', { x1: a.x, y1: a.y, x2: v.x, y2: v.y, class: 'pl-path' }), el('circle', { cx: a.x, cy: a.y, r: 24, class: 'pl-ghost' })); } }
      plan.items.forEach(it => {
        const at = it.t === 'person' && P[it.id] ? P[it.id] : it;
        const g = el('g', { class: 'pl-it pl-' + it.t + (sel === it.id ? ' is-sel' : '') + (it.t === 'person' && bp >= 0 && (moves[bp].pos || {})[it.id] ? ' is-moved' : ''), transform: `translate(${at.x} ${at.y}) rotate(${it.rot || 0})`, tabindex: 0 });
        if (it.t === 'piece' && it.sym && SYMS[it.sym]) g.append(...symbolSVG(el, it));
        else if (it.t === 'piece') g.append(el('rect', { x: -it.w / 2, y: -it.h / 2, width: it.w, height: it.h, rx: 4, style: it.color ? `fill:${it.color}` : null }));
        if (it.t === 'door') g.append(el('rect', { x: -it.w / 2, y: -7, width: it.w, height: 14, rx: 2 }), el('path', { d: `M0 -7 L0 -30 M-7 -22 L0 -31 L7 -22` }));
        if (it.t === 'person') g.append(el('circle', { r: 24 }));
        {
          const tx = el('text', { y: it.t === 'door' ? 34 : it.sym ? it.h / 2 + 22 : 7, class: 'pl-label' + (it.t === 'text' ? ' pl-label--free' : '') + (it.sym ? ' pl-label--sym' : ''), transform: it.rot && it.sym ? `rotate(${-it.rot} 0 0)` : null });
          tx.textContent = it.t === 'person' ? initials(it.label) : it.label || '';
          g.append(tx);
          if (it.t === 'person') { const full = el('text', { y: 48, class: 'pl-label pl-label--small' }); full.textContent = it.label; g.append(full); }
        }
        if (sel === it.id && it.t === 'piece') { const hd = el('circle', { cx: it.w / 2, cy: it.h / 2, r: 9, class: 'pl-handle' }); hd.dataset.handle = '1'; g.append(hd); }
        g.addEventListener('pointerdown', e => {
          e.preventDefault(); e.stopPropagation(); sel = it.id; draw(); inspector();
          const blocking = it.t === 'person' && bp >= 0, cur = blocking ? posAt(bp)[it.id] : it;
          const a = pt(e), ox = cur.x, oy = cur.y, ow = it.w, oh = it.h, resize = e.target.dataset.handle;
          const move = ev => { const b = pt(ev); if (resize) { it.w = Math.max(20, snap(ow + (b.x - a.x) * 2)); it.h = Math.max(14, snap(oh + (b.y - a.y) * 2)); }
            else if (blocking) { const m = moves[bp]; m.pos = m.pos || {}; m.pos[it.id] = { x: snap(ox + b.x - a.x), y: snap(oy + b.y - a.y) }; }
            else { it.x = snap(ox + b.x - a.x); it.y = snap(oy + b.y - a.y); } draw(); };
          const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); save(); inspector(); };
          addEventListener('pointermove', move); addEventListener('pointerup', up);
        });
        layer.append(g);
      });
    }
    const initials = s => String(s || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toLocaleUpperCase(LOC);
    svg.addEventListener('pointerdown', () => { sel = null; draw(); inspector(); });
    const add = it => { it.id = Math.random().toString(36).slice(2, 9); plan.items.push(it); sel = it.id; save(); if (it.t === 'person') return render(box.parentNode); draw(); inspector(); };
    const insp = h('div', { class: 'bs-plan__insp' });
    function inspector() {
      const it = plan.items.find(x => x.id === sel);
      if (!it) return fill(insp, help(L('Smelltu á hlut til að breyta honum. Dragðu til að færa; hornið stækkar leikmynd.', 'Click a thing to change it. Drag to move; the corner resizes a set piece.')));
      fill(insp,
        h('label', { class: 'bs-f' }, h('span', {}, L('Heiti', 'Label')), h('input', { type: 'text', value: it.label || '', lang: LANG, oninput: e => { it.label = e.target.value; draw(); save(); } })),
        it.t === 'piece' ? h('label', { class: 'bs-f' }, h('span', {}, L('Litur', 'Colour')), h('input', { type: 'color', value: it.color || '#b9a88f', oninput: e => { it.color = e.target.value; draw(); save(); } })) : null,
        h('div', { class: 'bs-row bs-row--wrap' },
          h('button', { class: 'bs-btn', type: 'button', 'aria-label': L('Snúa 15° til vinstri', 'Turn 15° left'), onclick: () => { it.rot = ((it.rot || 0) - 15) % 360; draw(); save(); } }, '⟲ 15°'),
          h('button', { class: 'bs-btn', type: 'button', 'aria-label': L('Snúa 15° til hægri', 'Turn 15° right'), onclick: () => { it.rot = ((it.rot || 0) + 15) % 360; draw(); save(); } }, '⟳ 15°'),
          h('button', { class: 'bs-btn', type: 'button', onclick: () => add({ ...it, x: it.x + 30, y: it.y + 30 }) }, L('Afrita', 'Duplicate')),
          h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => { plan.items = plan.items.filter(x => x !== it); moves.forEach(m => delete (m.pos || {})[it.id]); sel = null; save(); draw(); inspector(); } }, L('Taka burt', 'Remove'))),
        it.t === 'person' && bp >= 0 && (moves[bp].pos || {})[it.id] ? h('button', { class: 'bs-link', type: 'button', onclick: () => { delete moves[bp].pos[it.id]; save(); draw(); inspector(); } }, L('Stendur kyrr á þessari línu', 'Stays put on this line')) : null);
    }
    const castSel = h('select', { class: 'bs-sel', onchange: e => { if (e.target.value) { const n = plan.items.filter(x => x.t === 'person').length; add({ t: 'person', x: S.x + S.w / 2 + ((n % 5) - 2) * 90, y: S.y + S.h / 2 + Math.floor(n / 5) * 80, label: e.target.value }); } e.target.value = ''; } },
      h('option', { value: '' }, L('+ Persóna …', '+ Character …')), ...names.map(n => h('option', { value: n }, n)));
    const prev = scene > 0 ? sc.plans[scenes[scene - 1].key] : null;
    const boards = ctx.boards();
    const cap = h('div', { class: 'bs-plan__cap' });
    const setBp = k => { bp = k; sel = null; render(box.parentNode); };
    const people = plan.items.filter(x => x.t === 'person');
    const pickLine = h('select', { class: 'bs-sel', title: L('Veldu línuna sem hreyfingin verður á; dragðu svo persónurnar þangað sem þær fara', 'Choose the line the move happens on; then drag the characters to where they go'), onchange: e => {
        const i = +e.target.value; if (!e.target.value) return;
        const m = { id: Math.random().toString(36).slice(2, 9), off: i - p.line, snip: lines[i].slice(0, 30), pos: {} };
        moves.push(m); moves.sort((a, b) => lineOf(a) - lineOf(b)); save(); setBp(moves.indexOf(m)); } },
      h('option', { value: '' }, L('+ Hreyfing við línu …', '+ Move at a line …')),
      ...lines.slice(p.line + 1, p.end).map((l, k) => p.line + 1 + k).filter(i => (types[i] === 'dialogue' && types[i - 1] !== 'dialogue') || types[i] === 'direction' || (types[i] === 'paren')).map(i => h('option', { value: i }, lineLabel(i))));
    // play the scene's blocking: each move in turn, the line it happens on underneath
    const play = () => {
      if (!moves.length) return;
      draw.playing = true; let k = -1;
      const lerp = (A, B, t) => Object.fromEntries(Object.keys(B).map(id => [id, { x: A[id].x + (B[id].x - A[id].x) * t, y: A[id].y + (B[id].y - A[id].y) * t }]));
      const next = () => {
        if (k >= moves.length - 1 || !svg.isConnected) { draw.playing = false; cap.textContent = ''; bp = moves.length - 1; draw(); return; }
        const A = posAt(k), B = posAt(k + 1); k++;
        cap.textContent = (k + 1) + '. ' + lineLabel(lineOf(moves[k]));
        const t0 = performance.now(), dur = 1100;
        const frame = now => { const t = Math.min(1, (now - t0) / dur), e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; draw(lerp(A, B, e)); if (t < 1) requestAnimationFrame(frame); else setTimeout(next, 700); };
        requestAnimationFrame(frame);
      };
      cap.textContent = L('Upphaf', 'Start'); draw(posAt(-1)); setTimeout(next, 700);
    };
    /* a suggested plan: from the scene's own words (free, here), or arranged by Gemini from them */
    const names2 = names.filter((n, k) => (presence(lines, types, names, scenes)[k] || [])[scene]);
    const suggest = from => { const a = autoPlan(p, lines, types, names2, S); prop = a; propKey = key; propFrom = from; bp = -1; sel = null; return a; };
    const askGemini = async btn => {
      const a = autoPlan(p, lines, types, names2, S);
      const pc = v => (it, ax) => Math.round((it[ax] - S[ax]) / S[ax === 'x' ? 'w' : 'h'] * 100);
      const draft = { pieces: a.items.filter(i => i.t !== 'person').map(i => ({ sym: i.t === 'door' ? 'door' : i.sym, label: i.label, x: pc()(i, 'x'), y: pc()(i, 'y'), rot: i.rot || 0 })), people: a.items.filter(i => i.t === 'person').map(i => ({ name: i.label, x: pc()(i, 'x'), y: pc()(i, 'y') })) };
      btn.disabled = true; btn.textContent = L('Gemini raðar…', 'Gemini is arranging…');
      try {
        const j = await stagePlan({ play: sc.title, title: p.title, lines: sceneLines(p, lines, types), names: names2, syms: Object.keys(SYMS).filter(k => k !== 'doorway'), draft });
        prop = fromGemini(j, p, lines, types, names2, S); propKey = key; propFrom = 'gemini'; bp = -1; sel = null;
      } catch (e) { alert(e.message || String(e)); }
      render(box.parentNode);
    };
    function suggestBar() {
      if (prop) {
        const n = prop.items.filter(i => i.t !== 'person').length, np = prop.items.filter(i => i.t === 'person').length;
        return h('div', { class: 'bs-plan__prop' },
          h('b', {}, propFrom === 'gemini' ? L('✦ Tillaga frá Gemini', '✦ Gemini’s suggestion') : L('Tillaga úr textanum', 'A suggestion from the text')),
          h('span', { class: 'bs-dimtxt' }, (() => { const one = k => k % 10 === 1 && k % 100 !== 11, m = prop.moves.length; return L(`${n} ${one(n) ? 'hlutur' : 'hlutir'}, ${np} ${one(np) ? 'persóna' : 'persónur'}, ${m} ${one(m) ? 'hreyfing' : 'hreyfingar'}. Þú getur dregið til áður en þú notar hana.`, `${n} thing${n === 1 ? '' : 's'}, ${np} character${np === 1 ? '' : 's'}, ${m} move${m === 1 ? '' : 's'}. You can drag things before you take it.`); })() + (real.items.length ? L(' Hún kemur í stað þess sem er á grunnmyndinni.', ' It replaces what is on the plan now.') : '')),
          h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => { undo = { key, items: real.items, moves: real.moves || [] }; real.items = prop.items; real.moves = prop.moves; prop = null; propKey = null; ctx.touch(); render(box.parentNode); } }, L('Nota hana', 'Use it')),
          h('button', { class: 'bs-btn', type: 'button', onclick: () => { prop = null; propKey = null; render(box.parentNode); } }, L('Hætta við', 'Discard')));
      }
      const g = hasKey();
      return h('div', { class: 'bs-plan__suggest' },
        h('button', { class: 'bs-btn', type: 'button', title: L('Les hlutina {…} og orðin í sviðslýsingunum (borð, stóll, dyr, gluggi …) og stillir sviðinu upp; persónurnar þar sem textinn setur þær', 'Reads the props {…} and the words in the stage directions (table, chair, door, window …) and sets the stage; the characters where the text puts them'), onclick: () => { suggest('text'); render(box.parentNode); } }, L('Tillaga úr textanum', 'Suggest from the text')),
        h('button', { class: 'bs-btn', type: 'button', disabled: !g || null, title: g ? L('Gemini les atriðið og raðar sömu táknum betur: dyr á jaðrana, húsgögn þar sem leikurinn þarf þau, leið persónanna. Ekkert er teiknað nýtt.', 'Gemini reads the scene and arranges the same symbols better: doors on the edges, furniture where the playing needs it, the characters’ way through the scene. Nothing new is drawn.') : L('Þarf Gemini-lykil (Spyrja → Lykill)', 'Needs a Gemini key (Ask → Key)'), onclick: e => askGemini(e.currentTarget) }, L('✦ Raða sviðinu', '✦ Arrange the stage')),
        undo ? h('button', { class: 'bs-link', type: 'button', onclick: () => { real.items = undo.items; real.moves = undo.moves; undo = null; ctx.touch(); render(box.parentNode); } }, L('Afturkalla tillöguna', 'Undo the suggestion')) : null);
    }
    const blockBar = people.length ? h('div', { class: 'bs-plan__block' },
      h('span', { class: 'mono bs-dimtxt bs-h-help' }, L('Hreyfingar', 'Blocking'), help(L('Upphaf: hvar persónurnar standa þegar atriðið byrjar. Bættu við hreyfingu við línu og dragðu persónurnar þangað sem þær fara á henni; strikalínan sýnir leiðina. ▶ spilar atriðið.', 'Start: where the characters stand when the scene begins. Add a move at a line and drag the characters to where they go on it; the dashed line shows the way. ▶ plays the scene.'))),
      h('button', { class: 'bs-chip' + (bp < 0 ? ' is-on' : ''), type: 'button', onclick: () => setBp(-1) }, L('Upphaf', 'Start')),
      ...moves.map((m, k) => h('button', { class: 'bs-chip' + (bp === k ? ' is-on' : ''), type: 'button', title: lineLabel(lineOf(m)), onclick: () => setBp(k) }, (k + 1) + ' · ' + lineLabel(lineOf(m)).slice(0, 22))),
      pickLine,
      moves.length ? h('button', { class: 'bs-btn', type: 'button', onclick: play }, L('▶ Spila', '▶ Play')) : null,
      bp >= 0 ? h('button', { class: 'bs-link', type: 'button', onclick: () => ctx.goto(lineOf(moves[bp]) + 1) }, L('línan í handritinu', 'the line in the script')) : null,
      bp >= 0 ? h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => { moves.splice(bp, 1); save(); setBp(bp - 1); } }, L('Taka hreyfinguna burt', 'Remove the move')) : null) : null;
    fill(box,
      h('div', { class: 'bs-plan__nav' },
        h('button', { class: 'bs-btn', type: 'button', 'aria-label': L('Fyrra atriði', 'Previous scene'), disabled: scene === 0, onclick: () => { scene--; sel = null; render(box.parentNode); } }, '←'),
        h('select', { class: 'bs-sel', title: L('Atriðið sem grunnmyndin er af. ✓ = atriðið hefur grunnmynd.', 'The scene the ground plan is for. ✓ = the scene has a ground plan.'), 'aria-label': L('Atriði', 'Scene'), onchange: e => { scene = +e.target.value; sel = null; render(box.parentNode); } }, ...scenes.map((s, i) => h('option', { value: i, selected: i === scene }, s.no + ' · ' + (s.title || L('Atriði', 'Scene')) + (sc.plans[s.key] ? ' ✓' : '')))),
        h('button', { class: 'bs-btn', type: 'button', 'aria-label': L('Næsta atriði', 'Next scene'), disabled: scene === scenes.length - 1, onclick: () => { scene++; sel = null; render(box.parentNode); } }, '→'),
        h('button', { class: 'bs-link', type: 'button', onclick: () => ctx.goto(p.line + 1) }, L('Í handritið', 'To the script'))),
      h('div', { class: 'bs-plan__tools' },
        h('select', { class: 'bs-sel', title: L('Hlutur með eigin tákni', 'A thing with its own symbol'), onchange: e => { const k = e.target.value; e.target.value = ''; if (!k) return; if (k === '_') return add({ t: 'piece', x: S.x + S.w / 2, y: S.y + S.h / 2, w: 160, h: 80, label: L('Leikmynd', 'Set piece') }); add({ t: 'piece', sym: k, x: S.x + S.w / 2, y: S.y + S.h / 2, w: SYMS[k].w, h: SYMS[k].h, label: symName(k, EN) }); } },
          h('option', { value: '' }, L('+ Leikmynd …', '+ Set piece …')), h('option', { value: '_' }, L('Kassi án tákns', 'A plain block')),
          ...Object.keys(SYMS).filter(k => k !== 'doorway').sort((a, b) => symName(a, EN).localeCompare(symName(b, EN), LOC)).map(k => h('option', { value: k }, symName(k, EN)))),
        h('button', { class: 'bs-tool', type: 'button', onclick: () => add({ t: 'door', x: S.x + 60, y: S.y + 20, w: 70, label: L('Inn', 'Entrance') }) }, L('+ Inngangur', '+ Entrance')),
        castSel,
        h('button', { class: 'bs-tool', type: 'button', onclick: () => add({ t: 'text', x: S.x + S.w / 2, y: S.y + 40, label: L('texti', 'text') }) }, L('+ Texti', '+ Text')),
        prev && prev.items.length && !plan.items.length ? h('button', { class: 'bs-btn', type: 'button', onclick: () => { plan.items = prev.items.map(x => ({ ...x, id: Math.random().toString(36).slice(2, 9) })); save(); render(box.parentNode); } }, L('Afrita úr fyrra atriði', 'Copy from the scene before')) : null,
        boards.length ? h('select', { class: 'bs-sel', title: L('Útlitsborð fyrir atriðið: liturinn fer á gólfið', 'A Looks board for the scene: its colour goes on the floor'), onchange: e => { plan.board = e.target.value || null; save(); render(box.parentNode); } },
          h('option', { value: '' }, L('Gólflitur: enginn', 'Floor colour: none')), ...boards.map(b => h('option', { value: b.id, selected: b.id === plan.board }, L('Gólflitur: ', 'Floor colour: ') + (b.title || L('Án titils', 'Untitled'))))) : null,
        board ? h('button', { class: 'bs-link', type: 'button', onclick: () => ctx.openBoard(board.id) }, L('Opna borðið', 'Open the board')) : null,
        h('button', { class: 'bs-btn', type: 'button', onclick: () => printDoc('plan', { svg: svg.outerHTML, title: (scene + 1) + '. ' + (p.title || '') }) }, L('Prenta', 'Print'))),
      suggestBar(),
      prop ? null : blockBar,
      h('div', { class: 'bs-plan' + (prop ? ' is-proposal' : '') }, h('div', { class: 'bs-plan__stage' }, svg, cap), insp));
    draw(); inspector();
    svg.addEventListener('keydown', e => {
      const it = plan.items.find(x => x.id === sel); if (!it) return;
      const d = e.shiftKey ? 25 : 5;
      if (e.key === 'Backspace' || e.key === 'Delete') { plan.items = plan.items.filter(x => x !== it); sel = null; }
      else if (e.key.startsWith('Arrow')) { it.x += e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0; it.y += e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0; }
      else return;
      e.preventDefault(); save(); draw(); inspector();
    });
  }

  /* ── the pages for others ── */
  function printDoc(kind, o = {}) { ctx.print(kind, o); }
  return { render, goScene: i => { scene = i; tab = 'plans'; } };
}

/* ═════════ the map of the play ═════════ */
/** ctx: { sc(), types(), goto(line) } */
export function renderMap(box, ctx) {
  const sc = ctx.sc(), lines = sc.text.split('\n'), types = ctx.types();
  const parts = F.outline(lines, types);
  const scenes = scenesOf(lines, types), names = namesOf(lines, types, sc);
  if (!scenes.length) return fill(box, h('p', { class: 'bs-empty' }, L('Kortið verður til úr atriðunum. Það birtist um leið og verkið hefur atriði.', 'The map is made from the scenes. It appears as soon as the play has scenes.')));
  const est = scenes.map(p => F.measure(lines.slice(p.line, p.end), types.slice(p.line, p.end)));
  // the rhythm: a table read's own times, where there is one, beside the estimate
  const read = (sc.reads || []).find(r => Object.keys(r.scenes || {}).length);
  const timed = scenes.map(p => read && read.scenes[p.key] != null ? read.scenes[p.key] / 60 : null);
  // and a run in rehearsal, timed with the stopwatch (Æfingar)
  const run = (sc.runs || []).find(r => Object.keys(r.scenes || {}).length);
  const ran = scenes.map(p => run && run.scenes[p.key] != null ? run.scenes[p.key] / 60 : null);
  const mode = ctx.state && ctx.state.timed === 'run' && run ? 'run' : ctx.state && ctx.state.timed && read ? 'read' : '';
  const useTimed = !!mode, src = mode === 'run' ? ran : timed;
  const m = est.map((x, i) => useTimed && src[i] != null ? { ...x, minutes: src[i] } : x);
  const total = m.reduce((a, x) => a + x.minutes, 0) || 1;
  const mmss = x => { const s = Math.round(x * 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const on = presence(lines, types, names, scenes);
  const mins = x => x < 1 ? '<1' : Math.round(x);
  const talk = x => x.words ? x.spoken / x.words : 0;
  const flex = i => `flex:${Math.max(m[i].minutes, .4)} 1 0`;
  // acts above the strip
  const acts = parts.filter(p => p.type === 'act');
  const actOf = i => acts.filter(a => a.line < scenes[i].line).length - 1;
  const actRow = acts.length ? h('div', { class: 'bs-map__row bs-map__acts' }, h('span', { class: 'bs-map__lab' }),
    h('div', { class: 'bs-map__cells' }, ...acts.map((a, k) => { const idx = scenes.map((_, i) => i).filter(i => actOf(i) === k); const w = idx.reduce((s, i) => s + Math.max(m[i].minutes, .4), 0); return w ? h('div', { class: 'bs-map__act', style: `flex:${w} 1 0` }, a.title) : null; }))) : null;
  const strip = h('div', { class: 'bs-map__row' }, h('span', { class: 'bs-map__lab mono bs-h-help' }, L('Atriði', 'Scenes'), help(
      L(`Hver kubbur er eitt atriði, í röð frá byrjun til enda. Allt verkið er um ${total < 1 ? 'innan við mínúta' : Math.round(total) + ' mínútur'}.`, `Each block is one scene, in order from start to end. The whole play is about ${total < 1 ? 'under a minute' : Math.round(total) + ' minutes'}.`),
      L('Breidd: því lengra sem atriðið er, því breiðari er kubburinn.', 'Width: the longer the scene, the wider its block.'),
      L('Litur: blái hlutinn er tal, appelsínuguli hlutinn er það sem gerist án orða (sviðslýsingar). Hátt blátt = mikið talað.', 'Colour: the blue part is talk, the orange part is what happens without words (stage directions). Tall blue = a lot of talk.'),
      L('Smelltu á kubb til að fara í atriðið í handritinu.', 'Click a block to go to the scene in the script.'),
      L('Línurnar fyrir neðan fylgja sömu atriðum: vendipunktar (◆), tíminn í samlestri og rennsli (appelsínugult = hægara en áætlað, blátt = hraðara), ljósamerki, hljóð (rák = hve lengi það heyrist), og loks ein lína á persónu: fyllt = talar, strikað = nefnd en segir ekkert.', 'The rows below follow the same scenes: beats (◆), the time in the table read and the run (orange = slower than estimated, blue = faster), light cues, sound (a bar = how long it is heard), and then one row per character: filled = speaks, striped = named but says nothing.'))),
    h('div', { class: 'bs-map__cells' }, ...scenes.map((p, i) => h('button', { type: 'button', class: 'bs-map__scene', style: `${flex(i)};--talk:${talk(m[i]).toFixed(2)}`, title: `${p.no}. ${p.title} — ~${mins(m[i].minutes)} ${L('mín', 'min')}, ${Math.round(talk(m[i]) * 100)}% ${L('tal', 'talk')}`, onclick: () => ctx.goto(p.line + 1) }, h('span', { class: 'mono' }, p.no)))));
  // where in its scene a line falls, 0..100
  const sceneOf = line => scenes.findIndex(p => line >= p.line && line < p.end);
  const at = (i, line) => Math.max(0, Math.min(100, (line - scenes[i].line) / Math.max(1, scenes[i].end - scenes[i].line) * 100));
  const tags = F.tags(lines, types).filter(t => t.kind === 'cue' && t.num && (t.dept === 'SQ' || t.dept === 'LX'));
  const fx = sc.cuefx || {};
  const tick = (t, i) => h('i', { class: 'bs-map__tick is-' + t.dept.toLowerCase() + (t.end ? ' is-end' : ''), style: `left:${at(i, t.line).toFixed(1)}%`, title: (t.dept === 'SQ' ? L('HLJÓÐ ', 'SQ ') : L('LJÓS ', 'LX ')) + t.num + (t.end ? L(' ÚT', ' OUT') : '') + (t.note ? ' · ' + t.note : '') });
  const lane = (dept, label) => h('div', { class: 'bs-map__row' }, h('span', { class: 'bs-map__lab mono' }, label),
    h('div', { class: 'bs-map__cells' }, ...scenes.map((p, i) => h('div', { class: 'bs-map__lane', style: flex(i) }, ...tags.filter(t => t.dept === dept && sceneOf(t.line) === i).map(t => tick(t, i))))));
  // how long each sound is heard: to its ■ end, or the end of its scene (further if it carries over), or its own length
  const sndLane = h('div', { class: 'bs-map__row' }, h('span', { class: 'bs-map__lab mono' }, L('Hljóð', 'Sound')), h('div', { class: 'bs-map__cells' }));
  function drawSound(secs = {}) {
    const spans = scenes.map(() => []);
    tags.filter(t => t.dept === 'SQ' && !t.end && fx['SQ' + t.num] && fx['SQ' + t.num].sound).forEach(t => {
      const f = fx['SQ' + t.num], i0 = sceneOf(t.line); if (i0 < 0) return;
      const endTag = tags.find(e => e.dept === 'SQ' && e.end && e.num === t.num && e.line > t.line);
      const len = secs[f.sound];
      let line = endTag ? endTag.line : null;
      if (line == null && !f.loop && len) {
        // a sound that just plays once: its own length, against the scene's minutes
        const frac = len / 60 / Math.max(.05, m[i0].minutes);
        line = scenes[i0].line + Math.min(1, at(i0, t.line) / 100 + frac) * (scenes[i0].end - scenes[i0].line);
      }
      if (line == null) line = f.carry ? lines.length : scenes[i0].end;
      if (!endTag && !f.carry) line = Math.min(line, scenes[i0].end);
      scenes.forEach((p, i) => { if (p.end <= t.line || p.line >= line) return; spans[i].push({ a: i === i0 ? at(i, t.line) : 0, z: line >= p.end ? 100 : at(i, line), name: t.note || ('SQ' + t.num), dip: f.dip != null && f.dip < 1 }); });
    });
    fill(sndLane.lastChild, ...scenes.map((p, i) => h('div', { class: 'bs-map__lane bs-map__lane--snd' + (spans[i].length ? '' : ' is-quiet'), style: flex(i), title: spans[i].length ? '' : L('Ekkert hljóð í þessu atriði', 'No sound in this scene') },
      ...spans[i].map((s, k) => h('i', { class: 'bs-map__span', style: `left:${s.a.toFixed(1)}%;width:${Math.max(1.5, s.z - s.a).toFixed(1)}%;top:${(k % 3) * 5 + 2}px`, title: s.name })),
      // the cues themselves, on top of how long each sound is heard
      ...tags.filter(t => t.dept === 'SQ' && sceneOf(t.line) === i).map(t => tick(t, i)))));
  }
  drawSound();
  bank().then(all => drawSound(Object.fromEntries(all.filter(x => x.secs).map(x => [x.id, x.secs]))));
  // the table read against the estimate
  const paceRow = (label, t, verb, none) => h('div', { class: 'bs-map__row' }, h('span', { class: 'bs-map__lab mono' }, label),
    h('div', { class: 'bs-map__cells' }, ...scenes.map((p, i) => { const r = t[i] != null ? t[i] / Math.max(.05, est[i].minutes) : null;
      return h('span', { class: 'bs-map__pace mono' + (r == null ? ' is-none' : r > 1.3 ? ' is-slow' : r < .7 ? ' is-fast' : ''), style: flex(i), title: r == null ? none : L(`${verb[0]}: ${mmss(t[i])} · áætlað: ${mmss(est[i].minutes)}`, `${verb[1]}: ${mmss(t[i])} · estimated: ${mmss(est[i].minutes)}`) }, r == null ? '·' : mmss(t[i])); })));
  const pace = read ? paceRow(L('Samlestur', 'Table read'), timed, ['Lesið', 'Read'], L('Ekki lesið', 'Not read')) : null;
  const runRow = run ? paceRow(L('Rennsli', 'Run'), ran, ['Rennt', 'Run'], L('Ekki tekið í rennslinu', 'Not in the run')) : null;
  // the turning points (a = line further down in a scene): where in the scene each falls
  const bts = F.beats(lines, types);
  const beatRow = bts.length ? h('div', { class: 'bs-map__row' }, h('span', { class: 'bs-map__lab mono bs-h-help' }, L('Vendipunktar', 'Beats'), help(L('Línur sem byrja á = inni í atriði (ekki rétt undir fyrirsögninni): þar sem eitthvað snýst. Smelltu til að fara þangað.', 'Lines beginning with = inside a scene (not right under the heading): where something turns. Click to go there.'))),
    h('div', { class: 'bs-map__cells' }, ...scenes.map((p, i) => h('div', { class: 'bs-map__lane bs-map__lane--beat', style: flex(i) },
      ...bts.filter(b => sceneOf(b.line) === i).map(b => h('button', { type: 'button', class: 'bs-map__beat', style: `left:${at(i, b.line).toFixed(1)}%`, title: b.text, 'aria-label': b.text, onclick: () => ctx.goto(b.line + 1) })))))) : null;
  const rows = names.map((nm, ni) => h('div', { class: 'bs-map__row' }, h('span', { class: 'bs-map__lab' }, nm),
    h('div', { class: 'bs-map__cells' }, ...scenes.map((p, i) => h('i', { class: 'bs-map__on is-' + (on[ni][i] || 'off'), style: flex(i), title: on[ni][i] === 's' ? L('talar', 'speaks') : on[ni][i] === 'n' ? L('nefnd í sviðslýsingu', 'named in a direction') : '' })))));
  // who shares the stage with whom, and in how many scenes (most first)
  const together = [];
  names.forEach((a, i) => names.forEach((b, j) => { if (j <= i) return; const n = scenes.filter((_, k) => on[i][k] && on[j][k]).length; if (n) together.push([a, b, n]); }));
  together.sort((x, y) => y[2] - x[2]);
  const share = names.map((nm, ni) => ({ nm, min: scenes.reduce((s, _, i) => s + (on[ni][i] ? m[i].minutes : 0), 0) })).sort((a, b) => b.min - a.min);
  const longest = m.map((x, i) => i).sort((a, b) => m[b].minutes - m[a].minutes)[0];
  const talkiest = m.map((x, i) => i).filter(i => m[i].words > 30).sort((a, b) => talk(m[b]) - talk(m[a]));
  fill(box, h('div', { class: 'bs-map' },
    read || run ? h('div', { class: 'bs-row bs-map__mode' }, h('span', { class: 'bs-dimtxt' }, L('Breidd atriðis:', 'Scene width:')),
      ...[['', L('áætluð lengd', 'estimated length')], read ? ['read', L('tími í samlestri ', 'table-read time ') + dateLong(new Date(read.at))] : null, run ? ['run', L('tími í rennsli ', 'run time ') + dateLong(new Date(run.at))] : null].filter(Boolean).map(([v, l]) =>
        h('button', { class: 'bs-chip' + (mode === v ? ' is-on' : ''), type: 'button', onclick: () => { ctx.state = ctx.state || {}; ctx.state.timed = v; renderMap(box, ctx); } }, l))) : null,
    h('div', { class: 'bs-map__grid' }, actRow, strip, beatRow, pace, runRow, lane('LX', L('Ljós', 'Light')), sndLane, ...rows),
    h('div', { class: 'bs-map__facts' },
      h('section', {}, h('h3', { class: 'mono' }, L('Tími á sviðinu', 'Time on stage')),
        h('ol', {}, ...share.map(x => h('li', {}, h('b', {}, x.nm), h('span', { class: 'bs-map__bar' }, h('i', { style: `width:${Math.round(x.min / total * 100)}%` })), h('small', { class: 'mono' }, Math.round(x.min / total * 100) + '%'))))),
      h('section', {}, h('h3', { class: 'mono' }, L('Saman á sviðinu', 'On stage together')),
        together.length ? h('ul', { class: 'bs-pairs' }, ...together.slice(0, 30).map(([a, b, n]) => h('li', { title: L(`${n} ${n === 1 ? 'atriði' : 'atriði'} saman`, `${n} scene${n === 1 ? '' : 's'} together`) }, h('span', { class: 'bs-pairs__n' }, a + ' · ' + b), h('small', { class: 'mono' }, ' ' + n)))) : h('p', { class: 'bs-hint' }, L('Enginn er á sviðinu með öðrum enn.', 'No one is on stage with anyone yet.'))),
      h('section', {}, h('h3', { class: 'mono' }, L('Atriðin', 'The scenes')),
        h('p', {}, L('Lengst: ', 'Longest: '), h('button', { class: 'bs-link', type: 'button', onclick: () => ctx.goto(scenes[longest].line + 1) }, `${scenes[longest].no}. ${scenes[longest].title}`), ` (~${mins(m[longest].minutes)} ${L('mín', 'min')})`),
        talkiest.length ? h('p', {}, L('Mest tal: ', 'Most talk: '), h('button', { class: 'bs-link', type: 'button', onclick: () => ctx.goto(scenes[talkiest[0]].line + 1) }, `${scenes[talkiest[0]].no}. ${scenes[talkiest[0]].title}`)) : null,
        read && timed.some((t, i) => t != null && t / Math.max(.05, est[i].minutes) > 1.3) ? (() => { const i = timed.map((t, k) => t == null ? 0 : t / Math.max(.05, est[k].minutes)).reduce((b, r, k, a) => r > a[b] ? k : b, 0);
          return h('p', {}, L('Hægara en áætlað: ', 'Slower than estimated: '), h('button', { class: 'bs-link', type: 'button', onclick: () => ctx.goto(scenes[i].line + 1) }, `${scenes[i].no}. ${scenes[i].title}`), ` (${mmss(timed[i])} / ~${mmss(est[i].minutes)})`); })() : null,
        talkiest.length > 1 ? h('p', {}, L('Mest án orða: ', 'Most without words: '), h('button', { class: 'bs-link', type: 'button', onclick: () => ctx.goto(scenes[talkiest.at(-1)].line + 1) }, `${scenes[talkiest.at(-1)].no}. ${scenes[talkiest.at(-1)].title}`)) : null))));
}

/* ═════════ pages to print ═════════ */
const head = (title, sub) => `<header class="pp-dochead"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</header>`;
/** an actor's sides: their scenes whole (their part marked), or only their cues and lines */
export function sidesHTML(sc, types, who, mode) {
  const lines = sc.text.split('\n'), scenes = scenesOf(lines, types);
  const re = nameRe(who);
  const title = `${sc.title || ''} — ${who}`;
  if (mode === 'cues') {
    // the old way: each of her speeches, with only the end of the one before it
    const out = [head(title, L('Stikkorð og eigin línur', 'Cues and own lines'))];
    let prev = null, cur = null, scene = '';
    const flush = () => { if (cur && cur.who === who) out.push(`<div class="pp-cuescr">${prev ? `<p class="pp-cueline">… ${esc(prev.words)} <span class="pp-cuewho">(${esc(prev.who)})</span></p>` : ''}<div class="pp-speech is-hl"><p class="pp-char">${esc(who)}</p>${cur.lines.join('')}</div></div>`); if (cur) { const w = cur.text.split(/\s+/).filter(Boolean); if (w.length) prev = { who: cur.who, words: w.slice(-6).join(' ') }; } cur = null; };
    types.forEach((t, i) => {
      if (t === 'scene') { flush(); scene = F.bare(lines[i]); out.push(`<h3 class="pp-scene pp-scene--small">${esc(scene)}<span class="pp-pg">${L('bls. ', 'p. ')}${LX.layoutCached(sc.text, LX.printOpts(sc, types)).labelAt(i)}</span></h3>`); prev = null; }
      else if (t === 'character') { flush(); cur = { who: F.nameOf(lines[i]), lines: [], text: '' }; }
      else if (cur && (t === 'dialogue' || t === 'paren' || t === 'lyric')) { cur.lines.push(`<p class="pp-${t === 'dialogue' ? 'line' : t}">${F.inline(lines[i])}</p>`); if (t !== 'paren') cur.text += ' ' + F.bare(lines[i]); }
      else if (t !== 'blank') flush();
    });
    flush();
    return `<section class="pp-play">${out.join('\n').replace(/(<h3 class="pp-scene pp-scene--small">[^]*?<\/h3>\n)(?=<h3|$)/g, '')}</section>`;
  }
  const keep = sidesKeep(sc, types, who);
  return head(title, L('Atriðin sem þau eru í', 'The scenes they are in')) + F.toHTML(sc.text, {}, { keep, hl: who, pageOf: i => F.pageAt(lines, i, types), pageLabel: L('bls. ', 'p. ') });
}
/** the scenes an actor is in (they speak, or their name is in a direction): [from, to) line ranges */
export function sidesKeep(sc, types, who) {
  const lines = sc.text.split('\n'), re = nameRe(who);
  return scenesOf(lines, types).filter(p => p.speakers.includes(who) || lines.slice(p.line, p.end).some((l, k) => types[p.line + k] === 'direction' && re.test(l))).map(p => [p.line, p.end]);
}
export function cueSheetHTML(sc, types, dept) {
  const lines = sc.text.split('\n'), scenes = scenesOf(lines, types);
  const list = cueList(lines, types).filter(c => !dept || c.dept === dept);
  const sub = (dept ? DEPTS[dept]() : L('Ljós, hljóð og mynd', 'Light, sound and video')) + ' · ' + dateLong();
  return head((sc.title || '') + ' — ' + L('merkjalisti', 'cue sheet'), sub) + `<table class="pp-sheet"><thead><tr><th>${L('Merki', 'Cue')}</th><th>${L('Bls', 'Pg')}</th><th>${L('Atriði', 'Scene')}</th><th>${L('Kemur á', 'Comes on')}</th><th>${L('Hvað gerist', 'What happens')}</th></tr></thead><tbody>${list.map(c => { const si = sceneOfLine(scenes, c.line); return `<tr><td class="pp-sheet__q">${esc(deptWord(c.dept) + ' ' + (c.num || '?') + (c.end ? ' ' + L('ÚT', 'OUT') : ''))}</td><td>${F.pageAt(lines, c.line, types)}</td><td>${si >= 0 ? scenes[si].no : ''}</td><td>${c.on ? `<b>${esc(c.on.who || '')}</b> ${c.on.after ? L('eftir: ', 'after: ') : ''}„…${esc(c.on.words)}“` : L('í byrjun atriðis', 'top of the scene')}</td><td>${esc(c.end ? L('hljóðið dofnar út', 'the sound fades out') : (c.note || c.text))}</td></tr>`; }).join('')}</tbody></table>`;
}
export function propsHTML(sc, types) {
  const lines = sc.text.split('\n'), scenes = scenesOf(lines, types), names = namesOf(lines, types, sc);
  const list = propList(lines, types, names, scenes), P = sc.props || {};
  return head((sc.title || '') + ' — ' + L('leikmunalisti', 'props list'), dateLong()) + `<table class="pp-sheet"><thead><tr><th>${L('Hlutur', 'Prop')}</th><th>${L('Atriði', 'Scenes')}</th><th>${L('Hver', 'Who')}</th><th>${L('Hvaðan', 'Source')}</th><th>${L('Athugasemd', 'Note')}</th></tr></thead><tbody>${list.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${p.scenes.map(i => scenes[i].no).join(', ')}</td><td>${esc(p.who.join(', '))}</td><td>${esc((P[p.key] || {}).source || '')}</td><td>${esc((P[p.key] || {}).note || '')}</td></tr>`).join('')}</tbody></table>`;
}
export function plotHTML(sc, types) {
  const lines = sc.text.split('\n'), scenes = scenesOf(lines, types), names = namesOf(lines, types, sc), on = presence(lines, types, names, scenes), P = sc.plot || {};
  return head((sc.title || '') + ' — ' + L('búningaplan', 'costume plot'), dateLong()) + `<table class="pp-sheet pp-sheet--plot"><thead><tr><th></th>${scenes.map((p, i) => `<th>${p.no}<small>${esc(p.title)}</small></th>`).join('')}</tr></thead><tbody>${names.map((nm, ni) => `<tr><th>${esc(nm)}</th>${scenes.map((p, i) => `<td class="${on[ni][i] ? 'is-on' : ''}">${esc((P[nm] || {})[p.key] || (on[ni][i] ? '·' : ''))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

/* ═════════ revisions ═════════ */
/** the colours a theatre goes through, one per revision: [is, en, the dot] */
export const REV_COLOURS = [['Hvít', 'White', '#f4f1ea'], ['Blá', 'Blue', '#8fb8ff'], ['Bleik', 'Pink', '#ffb3c8'], ['Gul', 'Yellow', '#ffe27a'], ['Græn', 'Green', '#9be3a8'], ['Gullin', 'Goldenrod', '#e8b64c'], ['Ljósbrún', 'Buff', '#e3cfa6'], ['Laxableik', 'Salmon', '#ff9d85'], ['Kirsuberjarauð', 'Cherry', '#d94a5c']];
/** which lines of the new text are new or changed since the old one (0-based). A line cut away marks
    the line now standing where it was. Myers' diff: quick when the changes are few, as revisions are. */
export function changedLines(a, b) {
  const A = a.split('\n'), B = b.split('\n'), out = new Set();
  let s = 0; while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let e = 0; while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
  const x = A.slice(s, A.length - e), y = B.slice(s, B.length - e), N = x.length, M = y.length;
  const mark = i => out.add(Math.max(0, Math.min(B.length - 1, s + i)));
  if (!N && !M) return out;
  if (!N || !M) { if (M) y.forEach((_, i) => mark(i)); else mark(0); return out; }
  const MAX = Math.min(N + M, 1500), off = MAX + 1, V = new Int32Array(2 * MAX + 3), trace = [];
  for (let d = 0; d <= MAX; d++) {
    trace.push(V.slice());
    for (let k = -d; k <= d; k += 2) {
      let xi = (k === -d || (k !== d && V[off + k - 1] < V[off + k + 1])) ? V[off + k + 1] : V[off + k - 1] + 1, yi = xi - k;
      while (xi < N && yi < M && x[xi] === y[yi]) { xi++; yi++; }
      V[off + k] = xi;
      if (xi >= N && yi >= M) {
        // walk back the way it came
        let cx = N, cy = M;
        for (let dd = d; dd > 0; dd--) {
          const v = trace[dd], kk = cx - cy;
          const pk = (kk === -dd || (kk !== dd && v[off + kk - 1] < v[off + kk + 1])) ? kk + 1 : kk - 1;
          const px = v[off + pk], py = px - pk;
          while (cx > px && cy > py) { cx--; cy--; }
          if (cx === px) mark(py); else mark(py);   // a line put in at py, or one cut away from before py
          cx = px; cy = py;
        }
        return out;
      }
    }
  }
  // too many changes to trace: a line counts as changed if the old text never had it
  const had = new Map(); x.forEach(l => had.set(l, (had.get(l) || 0) + 1));
  y.forEach((l, i) => { const n = had.get(l) || 0; if (n) had.set(l, n - 1); else mark(i); });
  return out;
}
