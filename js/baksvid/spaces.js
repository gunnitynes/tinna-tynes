/* Baksviðs — two more tabs of Sviðið (production.js):
   Rými      a piece the audience walks through: rooms down the side, minutes across. What happens is a
             block in a room's row; audience groups follow routes from room to room, drawn as coloured lines.
             It says when an actor would have to be in two places at once, when a room is fuller than it holds,
             when a group misses something marked "must see", and when a route is longer or shorter than the piece.
             Kept on the script: sc.imm = { len, rooms:[{id,name,cap}], groups:[{id,name,size,color,start,route:[{room,dur}]}],
             blocks:[{id,room,start,dur,title,scene,who:[],must}] }
   Æfingar   rehearsals: who plays whom, the days and who is free, and which scenes can be rehearsed on each day
             (everyone in them is free). A call sheet per day, with the time each person is needed.
             Kept on the script: sc.reh = { cast:{NAME:'actor'}, factor, days:[{id,date,from,to,place,note,free:{person:'n'|'m'},scenes:[key]}] } */
import * as F from './fountain.js?v=20261217b';
import { h, fill, L, EN, dateLong, help } from './ui.js?v=20261217b';
import { uid } from './store.js?v=20261217b';
import { renderNotes } from './notes.js?v=20261217b';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const COLORS = ['#ff5a36', '#5aa9ff', '#f2c46b', '#9be3a8', '#c98bff', '#ff8fc4', '#61d6d0', '#e8e2d6'];
const clock = m => { m = Math.round(m); return Math.floor(m / 60) + ':' + String(((m % 60) + 60) % 60).padStart(2, '0'); };
const range = (a, b) => clock(a) + '–' + clock(b);

/* ════════════════ Rými ════════════════ */
export function immOf(sc) { return sc.imm = sc.imm || { len: 60, rooms: [], groups: [], blocks: [] }; }
/** where each group is, minute by minute: [{ group, room, from, to }] */
export function legsOf(imm) {
  return imm.groups.flatMap(g => { let t = g.start || 0; return (g.route || []).map(s => { const leg = { group: g, room: s.room, from: t, to: t + (+s.dur || 0) }; t = leg.to; return leg; }); });
}
/** everything that is wrong, in words */
export function immWarnings(imm, names = []) {
  const out = [], rooms = Object.fromEntries(imm.rooms.map(r => [r.id, r])), rn = id => (rooms[id] || {}).name || '?';
  // an actor in two places at once
  const who = new Set(imm.blocks.flatMap(b => b.who || []));
  for (const n of who) {
    const bs = imm.blocks.filter(b => (b.who || []).includes(n)).sort((a, b) => a.start - b.start);
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j];
      if (b.start < a.start + a.dur && a.start < b.start + b.dur) out.push({ kind: 'clash', text: L(`${n} er á tveimur stöðum í einu: „${a.title || rn(a.room)}“ (${rn(a.room)} ${range(a.start, a.start + a.dur)}) og „${b.title || rn(b.room)}“ (${rn(b.room)} ${range(b.start, b.start + b.dur)}).`, `${n} is in two places at once: “${a.title || rn(a.room)}” (${rn(a.room)} ${range(a.start, a.start + a.dur)}) and “${b.title || rn(b.room)}” (${rn(b.room)} ${range(b.start, b.start + b.dur)}).`) });
    }
  }
  const legs = legsOf(imm);
  // a room fuller than it holds
  for (const r of imm.rooms) {
    if (!(+r.cap > 0)) continue;
    let over = null;
    for (let t = 0; t <= imm.len; t++) {
      const n = legs.filter(l => l.room === r.id && l.from <= t && t < l.to).reduce((a, l) => a + (+l.group.size || 0), 0);
      if (n > r.cap) { if (!over) over = { from: t, n }; else over.n = Math.max(over.n, n); }
      else if (over) { out.push({ kind: 'cap', text: L(`${r.name}: of margir ${range(over.from, t)} (${over.n} manns, rúmar ${r.cap}).`, `${r.name} is too full ${range(over.from, t)}: ${over.n} people, holds ${r.cap}.`) }); over = null; }
    }
    if (over) out.push({ kind: 'cap', text: L(`${r.name}: of margir frá ${clock(over.from)} (${over.n} manns, rúmar ${r.cap}).`, `${r.name} is too full from ${clock(over.from)}: ${over.n} people, holds ${r.cap}.`) });
  }
  // a group that misses what it must see
  for (const b of imm.blocks.filter(b => b.must)) for (const g of imm.groups) {
    const mine = legs.filter(l => l.group === g && l.room === b.room);
    const seen = mine.reduce((a, l) => a + Math.max(0, Math.min(l.to, b.start + b.dur) - Math.max(l.from, b.start)), 0);
    if (seen <= 0) out.push({ kind: 'miss', text: L(`${g.name} sér ekki „${b.title || rn(b.room)}“ (${rn(b.room)} ${range(b.start, b.start + b.dur)}).`, `${g.name} does not see “${b.title || rn(b.room)}” (${rn(b.room)} ${range(b.start, b.start + b.dur)}).`) });
    else if (seen < b.dur - .01) out.push({ kind: 'miss', text: L(`${g.name} sér bara hluta af „${b.title || rn(b.room)}“ (${Math.round(seen)} af ${b.dur} mín).`, `${g.name} sees only part of “${b.title || rn(b.room)}” (${Math.round(seen)} of ${b.dur} min).`) });
  }
  // a route that does not fit the piece
  for (const g of imm.groups) {
    const end = (g.start || 0) + (g.route || []).reduce((a, s) => a + (+s.dur || 0), 0);
    if (g.route && g.route.length && Math.abs(end - imm.len) > .01) out.push({ kind: 'len', text: L(`${g.name}: leiðin endar á ${clock(end)}, verkið á ${clock(imm.len)}.`, `${g.name}’s route ends at ${clock(end)}, the piece at ${clock(imm.len)}.`) });
  }
  return out;
}

/** ctx: { touch(), print(html,title), goto(line) }, d: { sc, lines, types, scenes, names, presence } */
export function renderSpaces(box, ctx, d, state) {
  const imm = immOf(d.sc), S = state;
  const save = () => ctx.touch();
  const redraw = () => renderSpaces(box, ctx, d, S);
  const rooms = imm.rooms, len = Math.max(5, +imm.len || 60);
  const tick = len > 150 ? 15 : len > 60 ? 10 : 5;
  const pct = m => (m / len * 100) + '%';
  const roomIdx = id => rooms.findIndex(r => r.id === id);

  if (!rooms.length) {
    const inp = h('input', { type: 'text', placeholder: L('t.d. Eldhúsið', 'e.g. The kitchen') });
    const add = () => { const n = inp.value.trim(); if (!n) return inp.focus(); rooms.push({ id: uid(), name: n, cap: '' }); save(); redraw(); };
    return fill(box, h('div', { class: 'bs-imm__intro' },
      h('p', { class: 'bs-hint' }, L('Fyrir verk sem áhorfendur ganga í gegnum: rýmin niður, mínúturnar þvert. Það sem gerist er kubbur í röð rýmisins, og hóparnir fylgja leiðum milli rýma. Hér sést ef leikari þarf að vera á tveimur stöðum í einu, ef rými fyllist, eða ef hópur missir af einhverju sem hann verður að sjá.', 'For a piece the audience walks through: rooms down the side, minutes across. What happens is a block in a room’s row, and the groups follow routes between rooms. It shows if an actor must be in two places at once, if a room overfills, or if a group misses something it must see.')),
      h('label', { class: 'bs-f bs-f--inline' }, h('span', {}, L('Fyrsta rýmið', 'The first room')), inp, h('button', { class: 'bs-btn', type: 'button', onclick: add }, L('Bæta við', 'Add')))));
  }

  const sel = imm.blocks.find(b => b.id === S.sel);
  const warns = immWarnings(imm, d.names);
  // the grid
  const ticks = []; for (let m = 0; m <= len; m += tick) ticks.push(m);
  const head = h('div', { class: 'bs-imm__row bs-imm__row--head' }, h('div', { class: 'bs-imm__lab mono' }, L('mín', 'min')),
    h('div', { class: 'bs-imm__track' }, ...ticks.map(m => h('span', { class: 'bs-imm__tick mono', style: `left:${pct(m)}` }, String(m)))));
  const tracks = [];
  const rows = rooms.map((r, ri) => {
    const track = h('div', { class: 'bs-imm__track', 'data-room': r.id, onpointerdown: e => {
      if (e.target !== track) return;
      const x = track.getBoundingClientRect(), m = Math.max(0, Math.min(len - 1, Math.round((e.clientX - x.left) / x.width * len)));
      const b = { id: uid(), room: r.id, start: m, dur: Math.min(5, len - m), title: '', scene: '', who: [], must: false };
      imm.blocks.push(b); S.sel = b.id; save(); redraw();
    } },
      ...ticks.map(m => h('i', { class: 'bs-imm__grid', style: `left:${pct(m)}` })),
      ...imm.blocks.filter(b => b.room === r.id).map(b => block(b)));
    tracks.push(track);
    return h('div', { class: 'bs-imm__row' },
      h('div', { class: 'bs-imm__lab' },
        h('input', { class: 'bs-imm__name', type: 'text', value: r.name, 'aria-label': L('Heiti rýmis', 'Room name'), onchange: e => { r.name = e.target.value; save(); redraw(); } }),
        h('input', { class: 'bs-imm__cap mono', type: 'number', min: 0, value: r.cap || '', placeholder: L('rúmar', 'holds'), title: L('Hve marga áhorfendur rýmið rúmar', 'How many audience the room holds'), onchange: e => { r.cap = e.target.value ? +e.target.value : ''; save(); redraw(); } }),
        h('span', { class: 'bs-imm__move' },
          ri > 0 ? h('button', { class: 'bs-link', type: 'button', title: L('Upp', 'Up'), onclick: () => { rooms.splice(ri - 1, 0, rooms.splice(ri, 1)[0]); save(); redraw(); } }, '↑') : null,
          h('button', { class: 'bs-link', type: 'button', title: L('Taka rýmið út', 'Remove the room'), onclick: () => {
            const n = imm.blocks.filter(b => b.room === r.id).length;
            if (n && !confirm(L(`Taka „${r.name}“ út, með ${n} kubbum sem eru þar?`, `Remove “${r.name}” with the ${n} blocks in it?`))) return;
            imm.rooms = rooms.filter(x => x !== r); imm.blocks = imm.blocks.filter(b => b.room !== r.id); imm.groups.forEach(g => { g.route = (g.route || []).filter(s => s.room !== r.id); }); save(); redraw();
          } }, '✕'))),
      track);
  });
  function block(b) {
    const el = h('div', { class: 'bs-imm__block' + (b.id === S.sel ? ' is-sel' : '') + (b.must ? ' is-must' : ''), style: `left:${pct(b.start)};width:${pct(b.dur)}`, title: [b.title, range(b.start, b.start + b.dur), (b.who || []).join(', ')].filter(Boolean).join(' · ') },
      h('b', {}, b.title || L('(án heitis)', '(untitled)')), h('small', { class: 'mono' }, (b.who || []).join(', ')), h('i', { class: 'bs-imm__grip' }));
    // drag: move along the row (and to another room), or stretch from the right edge
    el.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault();
      const grip = e.target.classList.contains('bs-imm__grip');
      const tr = el.parentNode.getBoundingClientRect(), perMin = tr.width / len;
      const x0 = e.clientX, s0 = b.start, d0 = b.dur; let moved = false;
      el.setPointerCapture(e.pointerId);
      const mv = ev => {
        const dm = Math.round((ev.clientX - x0) / perMin);
        if (dm) moved = true;
        if (grip) { b.dur = Math.max(1, Math.min(len - b.start, d0 + dm)); el.style.width = pct(b.dur); }
        else { b.start = Math.max(0, Math.min(len - b.dur, s0 + dm)); el.style.left = pct(b.start); }
        if (!grip) { const over = tracks.find(t => { const r = t.getBoundingClientRect(); return ev.clientY >= r.top && ev.clientY < r.bottom; }); if (over && over.dataset.room !== b.room) { b.room = over.dataset.room; over.append(el); moved = true; } }
      };
      const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); if (moved) save(); S.sel = b.id; redraw(); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
    });
    return el;
  }
  // the groups' routes, drawn over the rows
  const svgRows = rooms.length, rowH = 56;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'bs-imm__routes'); svg.setAttribute('viewBox', `0 0 1000 ${svgRows * rowH}`); svg.setAttribute('preserveAspectRatio', 'none');
  imm.groups.forEach((g, gi) => {
    const legs = legsOf({ groups: [g] }).filter(l => roomIdx(l.room) >= 0);
    let dpath = '';
    legs.forEach((l, i) => {
      const y = roomIdx(l.room) * rowH + rowH - 7 - gi * 4, x1 = l.from / len * 1000, x2 = Math.min(l.to, len) / len * 1000;
      dpath += (i === 0 ? `M${x1},${y}` : `L${x1},${y}`) + `L${x2},${y}`;
    });
    if (!dpath) return;
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', dpath); p.setAttribute('stroke', g.color || COLORS[gi % COLORS.length]); p.setAttribute('fill', 'none'); p.setAttribute('stroke-width', '3'); p.setAttribute('vector-effect', 'non-scaling-stroke'); p.setAttribute('stroke-linejoin', 'round');
    svg.append(p);
  });
  const gridBox = h('div', { class: 'bs-imm' }, head, h('div', { class: 'bs-imm__body' }, ...rows, h('div', { class: 'bs-imm__svgwrap' }, svg)));

  // the block she picked
  const inspector = sel ? (() => {
    const scenes = d.scenes;
    const fromScene = key => {
      const i = scenes.findIndex(s => s.key === key); if (i < 0) return;
      sel.title = sel.title || scenes[i].title; sel.who = d.names.filter((n, k) => d.presence[k][i]);
      const mins = F.measure(d.lines.slice(scenes[i].line, scenes[i].end), d.types.slice(scenes[i].line, scenes[i].end)).minutes;
      if (mins) sel.dur = Math.max(1, Math.min(len - sel.start, Math.round(mins)));
    };
    return h('div', { class: 'bs-imm__insp' },
      h('label', { class: 'bs-f' }, h('span', {}, L('Hvað gerist', 'What happens')), h('input', { type: 'text', value: sel.title, onchange: e => { sel.title = e.target.value; save(); redraw(); } })),
      h('label', { class: 'bs-f' }, h('span', {}, L('Atriði úr handritinu', 'Scene from the script')), h('select', { class: 'bs-sel', onchange: e => { sel.scene = e.target.value; if (sel.scene) fromScene(sel.scene); save(); redraw(); } },
        h('option', { value: '' }, '—'), ...scenes.map((s, i) => h('option', { value: s.key, selected: s.key === sel.scene }, (i + 1) + ' · ' + (s.title || ''))))),
      h('label', { class: 'bs-f bs-f--narrow' }, h('span', {}, L('Byrjar (mín)', 'Starts (min)')), h('input', { type: 'number', min: 0, max: len - 1, value: sel.start, onchange: e => { sel.start = Math.max(0, Math.min(len - 1, +e.target.value)); sel.dur = Math.min(sel.dur, len - sel.start); save(); redraw(); } })),
      h('label', { class: 'bs-f bs-f--narrow' }, h('span', {}, L('Lengd (mín)', 'Length (min)')), h('input', { type: 'number', min: 1, max: len, value: sel.dur, onchange: e => { sel.dur = Math.max(1, Math.min(len - sel.start, +e.target.value)); save(); redraw(); } })),
      h('div', { class: 'bs-f bs-imm__who' }, h('span', {}, L('Hver eru þar', 'Who is there')), h('div', { class: 'bs-chips' }, ...d.names.map(n => h('button', { class: 'bs-chip' + ((sel.who || []).includes(n) ? ' is-on' : ''), type: 'button', onclick: () => { sel.who = (sel.who || []).includes(n) ? sel.who.filter(x => x !== n) : [...(sel.who || []), n]; save(); redraw(); } }, n)))),
      h('label', { class: 'bs-fx__chk' }, h('input', { type: 'checkbox', checked: sel.must || null, onchange: e => { sel.must = e.target.checked; save(); redraw(); } }), h('span', {}, L('Allir hópar verða að sjá þetta', 'Every group must see this'))),
      h('span', { class: 'bs-row' },
        sel.scene ? h('button', { class: 'bs-link', type: 'button', onclick: () => { const s = scenes.find(x => x.key === sel.scene); if (s) ctx.goto(s.line + 1); } }, L('Í handritið', 'To the script')) : null,
        h('button', { class: 'bs-link', type: 'button', onclick: () => { imm.blocks = imm.blocks.filter(b => b !== sel); S.sel = null; save(); redraw(); } }, L('Eyða kubbnum', 'Delete the block')),
        h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Loka', 'Close'), onclick: () => { S.sel = null; redraw(); } }, '✕')));
  })() : h('p', { class: 'bs-hint' }, L('Smelltu í röð rýmis til að setja inn kubb. Dragðu kubb til (líka í annað rými), eða teygðu hann frá hægri brún.', 'Click in a room’s row to add a block. Drag a block (into another room too), or stretch it from its right edge.'));

  // the groups and their routes
  const groupCard = (g, gi) => {
    const total = (g.route || []).reduce((a, s) => a + (+s.dur || 0), 0);
    return h('div', { class: 'bs-imm__group', style: `--g:${g.color || COLORS[gi % COLORS.length]}` },
      h('header', { class: 'bs-row' },
        h('input', { type: 'color', value: g.color || COLORS[gi % COLORS.length], onchange: e => { g.color = e.target.value; save(); redraw(); } }),
        h('input', { class: 'bs-imm__gname', type: 'text', value: g.name, onchange: e => { g.name = e.target.value; save(); redraw(); } }),
        h('label', { class: 'bs-fx__chk' }, h('input', { type: 'number', min: 0, value: g.size || '', placeholder: '0', onchange: e => { g.size = +e.target.value || 0; save(); redraw(); } }), h('span', {}, L('manns', 'people'))),
        h('label', { class: 'bs-fx__chk' }, h('span', {}, L('byrjar', 'starts')), h('input', { type: 'number', min: 0, value: g.start || 0, onchange: e => { g.start = +e.target.value || 0; save(); redraw(); } }), h('span', {}, L('mín', 'min'))),
        h('button', { class: 'bs-link', type: 'button', onclick: () => ctx.print(routeHTML(d.sc, [g]), L('Leið ', 'Route ') + g.name) }, L('Prenta leiðina', 'Print the route')),
        h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Eyða hópnum', 'Delete the group'), onclick: () => { if (!confirm(L(`Eyða hópnum „${g.name}“?`, `Delete the group “${g.name}”?`))) return; imm.groups = imm.groups.filter(x => x !== g); save(); redraw(); } }, '✕')),
      h('ol', { class: 'bs-imm__route' }, ...(g.route || []).map((s, si) => h('li', {},
        h('select', { class: 'bs-sel', onchange: e => { s.room = e.target.value; save(); redraw(); } }, ...rooms.map(r => h('option', { value: r.id, selected: r.id === s.room }, r.name))),
        h('input', { type: 'number', min: 1, value: s.dur, onchange: e => { s.dur = Math.max(1, +e.target.value || 1); save(); redraw(); } }), h('span', { class: 'mono' }, L('mín', 'min')),
        h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Taka út', 'Remove'), onclick: () => { g.route.splice(si, 1); save(); redraw(); } }, '✕'))),
        h('li', {}, h('button', { class: 'bs-link', type: 'button', onclick: () => { g.route = g.route || []; const last = g.route[g.route.length - 1]; const next = rooms[(last ? roomIdx(last.room) + 1 : 0) % rooms.length]; g.route.push({ room: next.id, dur: Math.max(1, Math.min(10, len - (g.start || 0) - total)) }); save(); redraw(); } }, L('+ næsta rými', '+ next room')),
          h('span', { class: 'mono bs-dimtxt' }, ` ${clock((g.start || 0) + total)} / ${clock(len)}`))));
  };

  fill(box, h('div', { class: 'bs-spaces' },
    h('div', { class: 'bs-cards__head' },
      h('p', { class: 'bs-hint' }, L('Rýmin niður, mínúturnar þvert. Línurnar eru leiðir hópanna.', 'Rooms down, minutes across. The lines are the groups’ routes.')),
      h('span', { class: 'bs-row' },
        h('label', { class: 'bs-fx__chk' }, h('span', {}, L('Lengd verksins', 'Length of the piece')), h('input', { type: 'number', min: 5, max: 600, value: len, onchange: e => { imm.len = Math.max(5, +e.target.value || 60); save(); redraw(); } }), h('span', {}, L('mín', 'min'))),
        h('button', { class: 'bs-btn', type: 'button', onclick: () => { const n = prompt(L('Heiti rýmisins', 'Name of the room')); if (n && n.trim()) { rooms.push({ id: uid(), name: n.trim(), cap: '' }); save(); redraw(); } } }, L('+ Rými', '+ Room')),
        h('button', { class: 'bs-btn', type: 'button', onclick: () => { const i = imm.groups.length; imm.groups.push({ id: uid(), name: L('Hópur ', 'Group ') + (i + 1), size: 0, color: COLORS[i % COLORS.length], start: 0, route: [] }); save(); redraw(); } }, L('+ Hópur', '+ Group')),
        imm.groups.length ? h('button', { class: 'bs-btn', type: 'button', onclick: () => ctx.print(routeHTML(d.sc, imm.groups), L('Leiðir hópanna', 'The groups’ routes')) }, L('Prenta leiðir', 'Print routes')) : null,
        imm.blocks.some(b => (b.who || []).length) ? h('button', { class: 'bs-btn', type: 'button', onclick: () => ctx.print(tracksHTML(d.sc), L('Leiðir leikaranna', 'The actors’ tracks')) }, L('Prenta leiðir leikara', 'Print actor tracks')) : null)),
    gridBox,
    inspector,
    warns.length ? h('div', { class: 'bs-warn bs-imm__warns' }, h('b', {}, L(`${warns.length} atriði að skoða`, `${warns.length} things to look at`)), h('ul', {}, ...warns.map(w => h('li', { class: 'is-' + w.kind }, w.text))))
      : imm.blocks.length ? h('p', { class: 'bs-ok mono' }, L('✓ Enginn á tveimur stöðum, engin rými of full, engir hópar missa af neinu.', '✓ Nobody in two places, no rooms too full, no group misses anything.')) : null,
    imm.groups.length ? h('section', { class: 'bs-imm__groups' }, ...imm.groups.map(groupCard)) : null));
}

const docHead = (sc, sub) => `<header class="pp-dochead"><h1>${F.inline(sc.title || '')}</h1><p>${esc(sub)}</p></header>`;
/** a route sheet per group: where they go, when, and what happens there while they are in the room */
export function routeHTML(sc, groups) {
  const imm = immOf(sc), rn = id => (imm.rooms.find(r => r.id === id) || {}).name || '?';
  return groups.map(g => {
    const legs = legsOf({ groups: [g] });
    const rows = legs.map(l => {
      const what = imm.blocks.filter(b => b.room === l.room && b.start < l.to && l.from < b.start + b.dur).sort((a, b) => a.start - b.start)
        .map(b => `${esc(b.title || '—')} <small>${range(Math.max(b.start, l.from), Math.min(b.start + b.dur, l.to))}${(b.who || []).length ? ' · ' + esc(b.who.join(', ')) : ''}</small>`).join('<br>');
      return `<tr><td class="mono">${range(l.from, l.to)}</td><td><b>${esc(rn(l.room))}</b></td><td>${what || '<i>—</i>'}</td></tr>`;
    }).join('');
    return `<section class="pp-sheetpage">${docHead(sc, L('Leið — ', 'Route — ') + g.name + (g.size ? ` (${g.size} ${L('manns', 'people')})` : ''))}<table class="pp-sheet"><thead><tr><th>${L('Tími', 'Time')}</th><th>${L('Rými', 'Room')}</th><th>${L('Það sem gerist þar', 'What happens there')}</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  }).join('');
}
/** each actor's track through the piece: where to be, when */
export function tracksHTML(sc) {
  const imm = immOf(sc), rn = id => (imm.rooms.find(r => r.id === id) || {}).name || '?';
  const who = [...new Set(imm.blocks.flatMap(b => b.who || []))];
  return who.map(n => {
    const bs = imm.blocks.filter(b => (b.who || []).includes(n)).sort((a, b) => a.start - b.start);
    return `<section class="pp-sheetpage">${docHead(sc, L('Leið leikarans — ', 'Actor’s track — ') + n)}<table class="pp-sheet"><thead><tr><th>${L('Tími', 'Time')}</th><th>${L('Rými', 'Room')}</th><th>${L('Hvað', 'What')}</th></tr></thead><tbody>${bs.map(b => `<tr><td class="mono">${range(b.start, b.start + b.dur)}</td><td><b>${esc(rn(b.room))}</b></td><td>${esc(b.title || '—')}${b.who.length > 1 ? ` <small>${L('með', 'with')} ${esc(b.who.filter(x => x !== n).join(', '))}</small>` : ''}</td></tr>`).join('')}</tbody></table></section>`;
  }).join('');
}

/* ════════════════ Æfingar ════════════════ */
export function rehOf(sc) { return sc.reh = sc.reh || { cast: {}, factor: 4, days: [] }; }
const personOf = (reh, name) => (reh.cast[name] || '').trim() || name;
/** stage minutes of a scene: the last table read if it timed it, otherwise the estimate from the words */
function stageMins(d, s) {
  const run = (d.sc.runs || []).find(r => r.scenes && r.scenes[s.key]);
  if (run) return run.scenes[s.key] / 60;
  const r = (d.sc.reads || [])[0];
  if (r && r.scenes && r.scenes[s.key]) return r.scenes[s.key] / 60;
  return F.measure(d.lines.slice(s.line, s.end), d.types.slice(s.line, s.end)).minutes || 1;
}
const toMin = t => { const [a, b] = String(t || '0:0').split(':').map(Number); return (a || 0) * 60 + (b || 0); };
/** each scene on a day: who it needs, who of them is not free, and its rehearsal time */
export function dayPlan(d, day) {
  const reh = rehOf(d.sc);
  return d.scenes.map((s, i) => {
    const need = [...new Set(d.names.filter((n, k) => d.presence[k][i]).map(n => personOf(reh, n)))];
    const out = need.filter(p => (day.free || {})[p] === 'n'), maybe = need.filter(p => (day.free || {})[p] === 'm');
    return { s, i, need, out, maybe, mins: Math.max(5, Math.round(stageMins(d, s) * (+reh.factor || 4) / 5) * 5) };
  });
}
/** the day in order: each chosen scene with its start time, and when each person is first needed */
export function daySchedule(d, day) {
  const plan = dayPlan(d, day), chosen = plan.filter(p => (day.scenes || []).includes(p.s.key));
  let t = toMin(day.from || '10:00');
  const rows = chosen.map(p => { const r = { ...p, from: t, to: t + p.mins }; t = r.to; return r; });
  const calls = {};
  for (const r of rows) for (const p of r.need) if (!(p in calls)) calls[p] = r.from;
  return { rows, calls, end: t, budget: toMin(day.to || '14:00') - toMin(day.from || '10:00') };
}

export function renderRehearsals(box, ctx, d, state) {
  const reh = rehOf(d.sc), save = () => ctx.touch(), redraw = () => renderRehearsals(box, ctx, d, state);
  if (state.notesDay) {
    const day = reh.days.find(x => x.id === state.notesDay);
    if (day) return renderNotes(box, { ...ctx, back: () => { state.notesDay = null; redraw(); } }, d, day, n => personOf(reh, n), state.nt = state.nt || {});
    state.notesDay = null;
  }
  if (!d.scenes.length) return fill(box, h('p', { class: 'bs-empty' }, L('Æfingarnar fylgja atriðunum. Skrifaðu fyrsta atriðið fyrst.', 'Rehearsals follow the scenes. Write the first scene first.')));
  const people = [...new Set(d.names.map(n => personOf(reh, n)))];
  const actors = [...new Set(Object.values(reh.cast).map(x => (x || '').trim()).filter(Boolean))];
  const list = h('datalist', { id: 'bsActors' }, ...actors.map(a => h('option', { value: a })));
  const castBox = h('section', { class: 'bs-reh__cast' }, h('h3', {}, L('Hver leikur hvern', 'Who plays whom')),
    h('p', { class: 'bs-hint' }, L('Netfangið er valfrjálst: þá getur leikarinn fengið boð um æfingarnar í Google dagatal („✉ Senda boð“ hér fyrir neðan).', 'The email is optional: with it the actor can get the rehearsals as Google Calendar invites (“✉ Send invites” below).')),
    h('div', { class: 'bs-reh__castgrid' }, ...d.names.map(n => {
      const p = personOf(reh, n), m = (reh.mail || {})[p] || '';
      const bad = v => !!v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      return h('div', { class: 'bs-f bs-reh__who' }, h('span', {}, n),
        h('input', { type: 'text', list: 'bsActors', value: reh.cast[n] || '', placeholder: L('leikari', 'actor'), 'aria-label': L('Leikari sem leikur ', 'Actor playing ') + n, onchange: e => { reh.cast[n] = e.target.value.trim(); if (!reh.cast[n]) delete reh.cast[n]; save(); redraw(); } }),
        h('input', { type: 'email', class: bad(m) ? 'is-bad' : '', value: m, placeholder: L('netfang (valfrjálst)', 'email (optional)'), autocomplete: 'off', spellcheck: 'false', 'aria-label': L('Netfang ', 'Email for ') + p, onchange: e => { reh.mail = reh.mail || {}; const v = e.target.value.trim(); if (v) reh.mail[p] = v; else delete reh.mail[p]; e.target.classList.toggle('is-bad', bad(v)); save(); } }));
    })), list,
    h('label', { class: 'bs-fx__chk', title: L('Hve lengi atriði er æft, miðað við lengd þess á sviði', 'How long a scene is rehearsed, compared with its length on stage') }, h('span', {}, L('Æfingamínútur á hverja sviðsmínútu', 'Rehearsal minutes per stage minute')), h('input', { type: 'number', min: 1, max: 30, value: reh.factor || 4, onchange: e => { reh.factor = Math.max(1, +e.target.value || 4); save(); redraw(); } })));

  const dayCard = day => {
    const plan = dayPlan(d, day), sch = daySchedule(d, day);
    const cycle = p => { day.free = day.free || {}; const v = day.free[p]; day.free[p] = !v ? 'n' : v === 'n' ? 'm' : undefined; if (!day.free[p]) delete day.free[p]; save(); redraw(); };
    const status = p => p.out.length ? h('span', { class: 'bs-reh__st is-out' }, L('vantar ', 'missing ') + p.out.join(', ')) : p.maybe.length ? h('span', { class: 'bs-reh__st is-maybe' }, L('óvíst: ', 'unsure: ') + p.maybe.join(', ')) : h('span', { class: 'bs-reh__st is-ok' }, L('allir lausir', 'all free'));
    const over = sch.end - toMin(day.from || '10:00') > sch.budget;
    return h('article', { class: 'bs-reh__day' },
      h('header', { class: 'bs-row' },
        h('input', { type: 'date', value: day.date, onchange: e => { day.date = e.target.value; reh.days.sort((a, b) => (a.date || '').localeCompare(b.date || '')); save(); redraw(); } }),
        h('input', { type: 'time', value: day.from || '10:00', onchange: e => { day.from = e.target.value; save(); redraw(); } }), '–',
        h('input', { type: 'time', value: day.to || '14:00', onchange: e => { day.to = e.target.value; save(); redraw(); } }),
        h('input', { class: 'bs-reh__place', type: 'text', value: day.place || '', placeholder: L('hvar', 'where'), onchange: e => { day.place = e.target.value; save(); } }),
        h('button', { class: 'bs-btn', type: 'button', disabled: !(day.scenes || []).length || null, onclick: () => ctx.print(callHTML(d, day), L('Æfing ', 'Rehearsal ') + (day.date || '')) }, L('Prenta boðun', 'Print call sheet')),
        h('button', { class: 'bs-btn is-main', type: 'button', title: L('Skrifa glósur á línur meðan æft er; hver leikari fær sínar á blaði', 'Write notes on lines while you rehearse; each actor gets their own on paper'), onclick: () => { state.notesDay = day.id; state.nt = {}; redraw(); } },
          L('Glósur', 'Notes'), (() => { const n = (reh.notes || []).filter(x => x.day === day.id).length; return n ? h('small', { class: 'mono' }, ' ' + n) : null; })()),
        h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Eyða deginum', 'Delete the day'), onclick: () => { if (!confirm(L('Eyða þessum æfingadegi?', 'Delete this rehearsal day?'))) return; reh.days = reh.days.filter(x => x !== day); save(); redraw(); } }, '✕')),
      h('div', { class: 'bs-reh__free' }, h('span', { class: 'mono' }, L('Hver getur komið', 'Who can come')),
        ...people.map(p => { const v = (day.free || {})[p]; return h('button', { class: 'bs-chip bs-reh__p' + (v === 'n' ? ' is-out' : v === 'm' ? ' is-maybe' : ' is-on'), type: 'button', title: L('Smelltu: laus → ekki laus → óvíst', 'Click: free → not free → unsure'), onclick: () => cycle(p) }, (v === 'n' ? '✕ ' : v === 'm' ? '? ' : '✓ ') + p); })),
      h('ol', { class: 'bs-reh__scenes' }, ...plan.map(p => h('li', { class: p.out.length ? 'is-out' : '' },
        h('label', {}, h('input', { type: 'checkbox', checked: (day.scenes || []).includes(p.s.key) || null, onchange: e => { day.scenes = (day.scenes || []).filter(k => k !== p.s.key); if (e.target.checked) day.scenes.push(p.s.key); day.scenes.sort((a, b) => d.scenes.findIndex(s => s.key === a) - d.scenes.findIndex(s => s.key === b)); save(); redraw(); } }),
          h('span', {}, (p.i + 1) + ' · ' + (p.s.title || ''))),
        h('small', { class: 'bs-dimtxt' }, p.need.join(', ') || '—'), status(p), h('span', { class: 'mono bs-dimtxt' }, p.mins + L(' mín', ' min'))))),
      h('footer', { class: 'bs-row' },
        h('button', { class: 'bs-link', type: 'button', onclick: () => { day.scenes = plan.filter(p => !p.out.length && !p.maybe.length).map(p => p.s.key); save(); redraw(); } }, L('Velja allt sem hægt er', 'Choose everything possible')),
        (day.scenes || []).length ? h('span', { class: 'mono' + (over ? ' bs-warntxt' : '') }, L(`Valið: ${clock(sch.end - toMin(day.from || '10:00'))} af ${clock(sch.budget)}`, `Chosen: ${clock(sch.end - toMin(day.from || '10:00'))} of ${clock(sch.budget)}`) + (over ? L(' — of mikið', ' — too much') : '')) : null));
  };
  const addDay = () => {
    const last = reh.days[reh.days.length - 1];
    const dt = last && last.date ? new Date(last.date + 'T12:00') : new Date(); dt.setDate(dt.getDate() + 1);
    reh.days.push({ id: uid(), date: dt.toISOString().slice(0, 10), from: last ? last.from : '10:00', to: last ? last.to : '14:00', place: last ? last.place : '', free: {}, scenes: [] });
    save(); redraw();
  };
  fill(box, h('div', { class: 'bs-reh' },
    help(L('Skrifaðu hver leikur hvern og hvaða daga er æft. Merktu hver kemst ekki, þá sést hvaða atriði má æfa þann dag (allir í þeim eru lausir). Boðunin segir hverjum hvenær hann á að mæta.', 'Write who plays whom and which days you rehearse. Mark who cannot come, and it shows which scenes can be rehearsed that day (everyone in them is free). The call sheet tells each person when to come.')),
    castBox,
    h('section', {}, h('header', { class: 'bs-row' }, h('h3', {}, L('Æfingadagar', 'Rehearsal days')), h('button', { class: 'bs-btn', type: 'button', onclick: addDay }, L('+ Dagur', '+ Day')),
        ctx.invite ? h('button', { class: 'bs-btn', type: 'button', title: L('Leikararnir fá æfingarnar sem boð í Google dagatal, frá þér', 'The actors get the rehearsals as Google Calendar invites, from you'), onclick: () => ctx.invite() }, L('✉ Senda boð', '✉ Send invites')) : null,
        h('button', { class: 'bs-btn', type: 'button', title: L('Taktu tímann á hverju atriði í rennsli; Kortið sýnir hann við hlið áætlunarinnar', 'Time each scene in a run; the Map shows it beside the estimate'), onclick: () => stopwatch(ctx, d, redraw) }, L('⏱ Taka tímann', '⏱ Time a run'))),
      reh.days.length ? h('div', { class: 'bs-reh__days' }, ...reh.days.map(dayCard)) : h('p', { class: 'bs-empty' }, L('Engir æfingadagar enn.', 'No rehearsal days yet.'))),
    (d.sc.runs || []).length ? h('section', { class: 'bs-reh__runs' }, h('h3', {}, L('Tímatökur', 'Timed runs')),
      h('ul', {}, ...d.sc.runs.map(r => h('li', {},
        h('span', {}, dateLong(new Date(r.at)) + ' · ' + new Date(r.at).toTimeString().slice(0, 5)),
        h('span', { class: 'mono' }, mmss(Object.values(r.scenes).reduce((a, x) => a + x, 0)) + ' · ' + Object.keys(r.scenes).length + L(' atr.', ' sc.')),
        h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Eyða tímatökunni', 'Delete the timing'), onclick: () => { if (!confirm(L('Eyða þessari tímatöku?', 'Delete this timing?'))) return; d.sc.runs = d.sc.runs.filter(x => x !== r); save(); redraw(); } }, '✕'))))) : null));
}

const mmss = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
/** the stopwatch for a run: each scene's own time, kept on the script (sc.runs) for the Map */
function stopwatch(ctx, d, done) {
  document.querySelector('.bs-run')?.remove();
  const sc = d.sc, scenes = d.scenes, secs = {};
  let cur = 0, running = false, since = 0, timer = null;
  const est = scenes.map(s => F.measure(d.lines.slice(s.line, s.end), d.types.slice(s.line, s.end)).minutes * 60);
  const now = () => performance.now() / 1000;
  const bank = () => { if (running) { const t = now(); secs[scenes[cur].key] = (secs[scenes[cur].key] || 0) + (t - since); since = t; } };
  const total = () => Object.values(secs).reduce((a, x) => a + x, 0);
  const big = h('div', { class: 'bs-run__clock mono' }), sub = h('div', { class: 'bs-run__sub mono' }), name = h('div', { class: 'bs-run__name' });
  const go = h('button', { class: 'bs-btn is-main bs-run__go', type: 'button', onclick: () => toggle() });
  const next = h('button', { class: 'bs-btn bs-run__next', type: 'button', onclick: () => step() }, L('Næsta atriði →', 'Next scene →'));
  const list = h('ol', { class: 'bs-run__list' });
  const paint = () => {
    bank();
    const k = scenes[cur].key, t = secs[k] || 0;
    big.textContent = mmss(t);
    sub.textContent = L(`alls ${mmss(total())} · áætlað ${mmss(est[cur])}`, `total ${mmss(total())} · estimated ${mmss(est[cur])}`);
    name.textContent = (cur + 1) + '. ' + (scenes[cur].title || '');
    go.textContent = running ? L('❚❚ Hlé', '❚❚ Pause') : total() ? L('▶ Áfram', '▶ Resume') : L('▶ Byrja', '▶ Start');
    next.disabled = cur >= scenes.length - 1;
    [...list.children].forEach((li, i) => { li.classList.toggle('is-cur', i === cur); li.lastChild.textContent = secs[scenes[i].key] ? mmss(secs[scenes[i].key]) : '·'; });
  };
  const toggle = () => { if (running) { bank(); running = false; clearInterval(timer); } else { running = true; since = now(); timer = setInterval(paint, 250); } paint(); };
  const step = () => { if (cur >= scenes.length - 1) return; bank(); cur++; paint(); };
  const pick = i => { bank(); cur = i; delete secs[scenes[i].key]; since = now(); paint(); };
  scenes.forEach((s, i) => list.append(h('li', { onclick: () => pick(i), title: L('Byrja þetta atriði upp á nýtt', 'Start this scene over') }, h('span', {}, (i + 1) + '. ' + (s.title || '')), h('small', { class: 'mono bs-dimtxt' }, '~' + mmss(est[i])), h('b', { class: 'mono' }, '·'))));
  const close = keep => {
    bank(); running = false; clearInterval(timer); removeEventListener('keydown', key, true);
    if (keep && Object.keys(secs).length) {
      const r = { id: uid(), at: Date.now(), scenes: Object.fromEntries(Object.entries(secs).map(([k, v]) => [k, Math.round(v)])) };
      sc.runs = [r, ...(sc.runs || [])].slice(0, 12); ctx.touch();
    }
    o.remove(); done();
  };
  const key = e => {
    if (e.target.closest && e.target.closest('input,textarea')) return;
    if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggle(); }
    else if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); step(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!Object.keys(secs).length || confirm(L('Hætta án þess að vista tímana?', 'Stop without saving the times?'))) close(false); }
  };
  const o = h('div', { class: 'bs-run', role: 'dialog', 'aria-modal': 'true', 'aria-label': L('Tímataka', 'Stopwatch') },
    h('header', {}, h('b', {}, L('Tímataka', 'Stopwatch')),
      help(L('Bil: byrja og gera hlé. Enter eða →: næsta atriði. Smelltu á atriði til að byrja það upp á nýtt. Tíminn fer á Kortið, við hlið áætlunarinnar og samlestursins, og æfingaplanið notar hann.', 'Space: start and pause. Enter or →: next scene. Click a scene to start it over. The time goes on the Map, beside the estimate and the table read, and the rehearsal plan uses it.')),
      h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => close(true) }, L('Ljúka og vista', 'Finish and save')),
      h('button', { class: 'bs-x', type: 'button', 'aria-label': L('Loka án þess að vista', 'Close without saving'), onclick: () => { if (!Object.keys(secs).length || confirm(L('Hætta án þess að vista tímana?', 'Stop without saving the times?'))) close(false); } }, '✕')),
    h('div', { class: 'bs-run__body' }, h('div', { class: 'bs-run__main' }, name, big, sub, h('div', { class: 'bs-row' }, go, next)), list));
  addEventListener('keydown', key, true);
  document.body.append(o); paint();
}

/** the call sheet: when, where, which scenes in what order, and when each person comes */
export function callHTML(d, day) {
  const reh = rehOf(d.sc), sch = daySchedule(d, day);
  const when = (day.date ? dateLong(new Date(day.date + 'T12:00')) : '') + ` · ${day.from || ''}–${day.to || ''}` + (day.place ? ' · ' + day.place : '');
  const role = p => Object.entries(reh.cast).filter(([, a]) => (a || '').trim() === p).map(([n]) => n).join(', ');
  const calls = Object.entries(sch.calls).sort((a, b) => a[1] - b[1]);
  const notNeeded = [...new Set(d.names.map(n => personOf(reh, n)))].filter(p => !(p in sch.calls));
  return `${docHead(d.sc, L('Æfing — ', 'Rehearsal — ') + when)}
<h2 class="pp-sub">${L('Mæting', 'Calls')}</h2><table class="pp-sheet"><tbody>${calls.map(([p, t]) => `<tr><td class="mono">${clock(t)}</td><td><b>${esc(p)}</b>${role(p) && role(p) !== p ? ` <small>(${esc(role(p))})</small>` : ''}</td></tr>`).join('')}</tbody></table>
${notNeeded.length ? `<p><small>${L('Ekki boðuð:', 'Not called:')} ${esc(notNeeded.join(', '))}</small></p>` : ''}
<h2 class="pp-sub">${L('Atriðin', 'The scenes')}</h2><table class="pp-sheet"><thead><tr><th>${L('Tími', 'Time')}</th><th>${L('Atriði', 'Scene')}</th><th>${L('Hver', 'Who')}</th></tr></thead><tbody>${sch.rows.map(r => `<tr><td class="mono">${range(r.from, r.to)}</td><td><b>${r.i + 1} · ${esc(r.s.title || '')}</b></td><td>${esc(r.need.join(', '))}${r.out.length ? ` <b class="pp-nc">(${L('vantar', 'missing')} ${esc(r.out.join(', '))})</b>` : ''}</td></tr>`).join('')}</tbody></table>
${day.note ? `<p>${esc(day.note)}</p>` : ''}`;
}
