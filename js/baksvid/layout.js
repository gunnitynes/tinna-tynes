/* Baksviðs — the script laid out as pages, the way script software does it: Courier 12, six lines to the inch,
   every page counted here (not by the browser), so page 23 is page 23 on screen, on paper and in the PDF.
     a speech that runs over a page ends with (MEIRA) and goes on with NAME (FRAMH.)
     a scene heading, an act or a name never stands alone at the foot of a page; no paragraph leaves one line behind
     two speeches at once (the second name ends with ^) stand side by side
     scene numbers in both margins, revision stars in the right one, a revision line in the header
     locked pages: after locking, the page numbers stay; what grows becomes 12A, 12B, what goes away makes "12–13"
   One layout, two ways out: HTML for the browser's print, and a PDF file written here, byte by byte. Pure: no page, no storage. */
import { classify, nameOf, tagOf, TAG_RE, sceneNumbers, SCENE_NO_RE } from './fountain.js?v=20261224f';

export const PAPER = {
  a4: { w: 210, h: 297, ml: 31, mr: 24, mt: 25, mb: 22, cols: 61 },
  letter: { w: 215.9, h: 279.4, ml: 38.1, mr: 25.4, mt: 25.4, mb: 25.4, cols: 60 },
};
const LH = 25.4 / 6, CW = 25.4 / 10;     // one line: 1/6 inch; one character of Courier 12: 1/10 inch
const rowsOf = p => Math.floor((p.h - p.mt - p.mb) / LH);

/* ── inline marks → runs of text with a style ── */
const B0 = '\u0010', B1 = '\u0011', I0 = '\u0012', I1 = '\u0013', U0 = '\u0014', U1 = '\u0015', CUE = '\u0016';
/** the words of a line as runs: [{ t, b, i, u, cue }]; notes, cut parts and cues (unless asked) left out, props as their word */
export function runsOf(s, { cues = false, italic = false, upper = false } = {}) {
  let src = String(s).replace(/\[\[[\s\S]*?\]\]/g, '').replace(/\[\[[\s\S]*$/, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(SCENE_NO_RE, '');
  const keep = [];
  src = src.replace(TAG_RE, (_, x) => {
    const g = tagOf(x); if (g.kind === 'prop') return g.word; if (!cues) return '';
    keep.push(`[${(cues[g.dept] || g.dept)} ${g.num}${g.end ? ' ' + (cues.SQ === 'HLJÓÐ' ? 'ÚT' : 'OUT') : ''}]`.replace(/\s+\]/, ']'));
    return CUE + (keep.length - 1) + CUE;
  }).replace(/[ \t]{2,}/g, ' ').trim();
  src = src.replace(/\\\*/g, '\u0001')
    .replace(/\*\*\*(.+?)\*\*\*/g, B0 + I0 + '$1' + I1 + B1).replace(/\*\*(.+?)\*\*/g, B0 + '$1' + B1).replace(/\*(.+?)\*/g, I0 + '$1' + I1)
    .replace(/(^|[^\p{L}\p{N}])_(.+?)_(?=[^\p{L}\p{N}]|$)/gu, '$1' + U0 + '$2' + U1).replace(/\u0001/g, '*');
  const out = []; let b = false, i = false, u = false, buf = '';
  const flush = (cue) => { if (buf) out.push({ t: upper ? buf.toLocaleUpperCase('is') : buf, b, i: i !== italic, u }); buf = ''; if (cue != null) out.push({ t: keep[cue], b: true, i: false, u: false, cue: true }); };
  for (let k = 0; k < src.length; k++) {
    const c = src[k];
    if (c === B0 || c === B1) { flush(); b = c === B0; }
    else if (c === I0 || c === I1) { flush(); i = c === I0; }
    else if (c === U0 || c === U1) { flush(); u = c === U0; }
    else if (c === CUE) { const z = src.indexOf(CUE, k + 1); flush(+src.slice(k + 1, z)); k = z; }
    else buf += c;
  }
  flush();
  return out;
}
const lenOf = runs => runs.reduce((n, r) => n + r.t.length, 0);
const textOf = runs => runs.map(r => r.t).join('');

/** word-wrap runs to a width (in characters): spaces at a break are dropped, a hyphen or dash may end a line */
export function wrap(runs, width) {
  const ch = []; runs.forEach(r => { for (const c of r.t) ch.push([c, r]); });
  const lines = []; let s = 0;
  while (s < ch.length) {
    while (s < ch.length && ch[s][0] === ' ') s++;
    if (s >= ch.length) break;
    let end = ch.length, next = ch.length;
    if (ch.length - s > width) {
      end = -1;
      for (let k = s + width; k > s; k--) {
        if (ch[k] && ch[k][0] === ' ') { end = k; next = k + 1; break; }
        if (k < s + width + 1 && /[-—–]/.test(ch[k - 1][0]) && k - s <= width && k - 1 > s) { end = k; next = k; break; }
      }
      if (end < 0) { end = s + width; next = end; }
    }
    let z = end; while (z > s && ch[z - 1][0] === ' ') z--;
    const line = []; for (let k = s; k < z; k++) { const [c, r] = ch[k], last = line[line.length - 1]; if (last && last.src === r) last.t += c; else line.push({ t: c, b: r.b, i: r.i, u: r.u, cue: r.cue, src: r }); }
    lines.push(line.map(({ src, ...r }) => r));
    s = next;
  }
  return lines.length ? lines : [[]];
}

/* ── the blocks of the play, before they are put on pages ── */
const ROW = (x, runs, o = {}) => ({ x, runs, ...o });
function blocksOf(text, types, P, opt) {
  const lines = text.split('\n'), W = P.cols, out = [];
  const cues = opt.cues || false, nums = opt.sceneNums ? sceneNumbers(lines, types) : null;
  const centre = (runs, x0, w, o) => wrap(runs, w).map(r => ROW(x0 + Math.max(0, Math.floor((w - lenOf(r)) / 2)), r, o));
  const para = (s, x0, w, o, ro = {}) => wrap(runsOf(s, { cues, ...ro }), w).map(r => ROW(x0, r, o));
  const speechRows = (sp, x0, w) => {
    const rows = [];
    const head = runsOf(sp.head, { cues, upper: true });
    rows.push(...centre(head, x0, w, { src: sp.line, kind: 'char' }));
    sp.body.forEach(([t, i, l]) => {
      if (t === 'paren') rows.push(...para(l, x0 + Math.min(7, Math.floor(w / 8)), w - 2 * Math.min(7, Math.floor(w / 8)), { src: i, kind: 'paren' }, { italic: true }));
      else rows.push(...para(t === 'lyric' ? l.replace(/^\s*~\s*/, '') : l, x0, w, { src: i, kind: 'line' }, { italic: t === 'lyric' }));
    });
    return rows;
  };
  for (let i = 0; i < lines.length; i++) {
    const t = types[i], l = lines[i];
    if (t === 'blank' || t === 'note' || t === 'boneyard' || t === 'synopsis') continue;
    if (t === 'pagebreak') { out.push({ kind: 'break' }); continue; }
    if (t === 'character') {
      const sp = { line: i, name: nameOf(l), head: l.replace(/^@/, '').replace(/\^\s*$/, '').trim(), dual: /\^\s*$/.test(l), body: [] };
      while (i + 1 < lines.length && ['paren', 'dialogue', 'lyric', 'note'].includes(types[i + 1])) { i++; if (types[i] !== 'note') sp.body.push([types[i], i, lines[i]]); }
      const prev = out[out.length - 1];
      if (sp.dual && prev && prev.kind === 'speech') {
        const half = Math.floor((W - 3) / 2);
        out[out.length - 1] = { kind: 'dual', before: prev.before, src: prev.src, a: prev.sp, b: sp, left: speechRows(prev.sp, 0, half), right: speechRows(sp, W - half, half) };
        continue;
      }
      out.push({ kind: 'speech', before: 1, src: i, sp, name: sp.name, rows: speechRows(sp, 0, W) });
      continue;
    }
    if (t === 'act') out.push({ kind: 'act', newPage: true, before: 0, keep: true, src: i, rows: [...centre(runsOf(l.replace(/^\s*#+\s*/, ''), { cues, upper: true }).map(r => ({ ...r, u: true })), 0, W, { src: i })] });
    else if (t === 'scene') out.push({ kind: 'scene', before: 2, keep: true, src: i, rows: centre(runsOf(l.replace(/^\./, ''), { cues, upper: true }), 0, W, { src: i, sceneNo: nums && nums.get(i) }) });
    else if (t === 'direction') out.push({ kind: 'dir', before: 1, src: i, rows: para(l.replace(/^!/, ''), 18, W - 18, { src: i }, { italic: true }) });
    else if (t === 'transition') out.push({ kind: 'trans', before: 1, src: i, rows: wrap(runsOf(l.replace(/^\s*>\s*/, ''), { cues, upper: true }), W).map(r => ROW(W - lenOf(r), r, { src: i })) });
    else if (t === 'centered') out.push({ kind: 'centered', before: 1, src: i, rows: centre(runsOf(l.trim().replace(/^>\s*|\s*<$/g, ''), { cues }), 0, W, { src: i }) });
    else if (t === 'lyric') out.push({ kind: 'dir', before: 1, src: i, rows: para(l.replace(/^\s*~\s*/, ''), 0, W, { src: i }, { italic: true }) });
    else if (t === 'dialogue' || t === 'paren') out.push({ kind: 'dir', before: 1, src: i, rows: para(l, 0, W, { src: i }) });
  }
  return out;
}

/* a speech cut in two: (MEIRA) under the first part, NAME (FRAMH.) over the second */
function cutSpeech(b, k, W, words) {
  const ch = b.rows[0], body = b.rows.slice(1), x0 = 0;
  const more = `(${words.more})`, cont = runsOf(b.sp.head.replace(/\s*\((?:framh|cont)[^)]*\)\s*$/i, '') + ` (${words.cont})`, { upper: true });
  const a = { ...b, rows: [ch, ...body.slice(0, k), ROW(x0 + Math.floor((W - more.length) / 2), [{ t: more }], { src: body[k - 1].src, kind: 'more' })] };
  const z = { ...b, before: 0, cont: true, rows: [ROW(Math.max(0, Math.floor((W - lenOf(cont)) / 2)), cont, { src: body[k].src, kind: 'char', framh: true }), ...body.slice(k)] };
  return [a, z];
}
function cutPara(b, k) { return [{ ...b, rows: b.rows.slice(0, k) }, { ...b, before: 0, newPage: false, rows: b.rows.slice(k) }]; }

/* ── lines old → new, by their text (for locked pages) ── */
function lineMap(a, b) {
  const A = a.split('\n'), B = b.split('\n'), map = new Int32Array(A.length).fill(-1);
  let s = 0; while (s < A.length && s < B.length && A[s] === B[s]) { map[s] = s; s++; }
  let e = 0; while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) { map[A.length - 1 - e] = B.length - 1 - e; e++; }
  const a2 = A.slice(s, A.length - e), b2 = B.slice(s, B.length - e), n = a2.length, m = b2.length;
  if (n && m && n * m <= 4e6) {
    const T = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = a2[i] === b2[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) { if (a2[i] === b2[j]) { map[s + i] = s + j; i++; j++; } else if (T[i + 1][j] >= T[i][j + 1]) i++; else j++; }
  }
  return map;
}

/**
 * The play as pages.
 * opt: { paper: 'a4'|'letter', sceneNums, cues, changed: Set(line), hl: NAME, words: { more, cont },
 *        lock: { text, starts: [{ src, off }] } }
 * → { pages: [{ label, lines: [{ y, x, runs, src, star, hl, sceneNo, kind }], from, to, changed }], P, cap, labelAt(line) }
 */
export function layout(text, opt = {}) {
  const P = PAPER[opt.paper] || PAPER.a4, W = P.cols, cap = rowsOf(P);
  const words = opt.words || { more: 'MEIRA', cont: 'FRAMH.' };
  const lines = text.split('\n'), types = opt.types && opt.types.length === lines.length ? opt.types : classify(lines);
  let blocks = blocksOf(text, types, P, opt);

  // locked pages: where each locked page began, found again in today's text
  let forced = null;
  if (opt.lock && opt.lock.starts && opt.lock.starts.length) {
    const map = lineMap(opt.lock.text, text), fwd = i => { for (let k = i; k < map.length; k++) if (map[k] >= 0) return map[k]; return lines.length; };
    const same = (i, j) => opt.lock.text.split('\n')[i] === lines[j];
    forced = opt.lock.starts.map((s, n) => { const j = fwd(s.src); return { n: n + 1, src: j, off: map[s.src] === j && same(s.src, j) ? s.off : 0 }; });
  }
  // a locked page start inside a block cuts the block there
  if (forced) {
    const at = new Map(); forced.forEach(f => { const k = f.src + ':' + f.off; at.set(k, [...(at.get(k) || []), f.n]); });
    const nb = [];
    for (let b of blocks) {
      if (!b.rows) { nb.push(b); continue; }
      // where in this block a locked page begins (row indexes of the block as it is now)
      const offs = new Map(), hits = [];
      b.rows.forEach((row, r) => {
        if (row.framh || row.kind === 'more') return;
        const o = offs.get(row.src) || 0; offs.set(row.src, o + 1);
        const hit = at.get(row.src + ':' + o);
        if (hit) hits.push([r, hit]);
      });
      let shift = 0;   // rows the earlier cuts added or took away
      for (const [r0, hit] of hits) {
        const r = r0 + shift;
        if (r <= 0 || (b.cont && r === 1 && b.rows[0].framh)) { b = { ...b, locked: hit }; continue; }
        if (b.kind === 'speech' && r >= 2) { const [x, y] = cutSpeech(b, r - 1, W, words); nb.push(x); b = { ...y, locked: hit }; shift = 1 - r0; continue; }
        if (b.kind === 'speech' && r === 1) { b = { ...b, locked: hit }; continue; }
        if (b.kind !== 'speech' && b.kind !== 'dual') { const [x, y] = cutPara(b, r); nb.push(x); b = { ...y, locked: hit }; shift = -r0; }
      }
      nb.push(b);
    }
    blocks = nb;
  }

  const pages = []; let page = null, used = 0, lockN = 0, sub = 0;
  const letter = k => String.fromCharCode(64 + k);
  const open = (locked) => {
    let label;
    if (forced) {
      if (locked) { lockN = Math.max(...locked); sub = 0; label = locked.length > 1 ? locked[0] + '–' + locked[locked.length - 1] : String(lockN); }
      else if (!pages.length) { lockN = lockN || 1; label = String(lockN); }
      else { sub++; label = lockN + letter(sub); }
    } else label = String(pages.length + 1);
    page = { label, lines: [], from: Infinity, to: -1, changed: false }; pages.push(page); used = 0;
  };
  const empty = () => !page || !page.lines.length;
  const put = row => {
    if (!row.blank) {
      page.lines.push({ ...row, y: used, star: !!(opt.changed && row.src != null && opt.changed.has(row.src)), hl: !!(opt.hl && row.name === opt.hl) });
      if (row.src != null) { page.from = Math.min(page.from, row.src); page.to = Math.max(page.to, row.src); }
      if (opt.changed && opt.changed.has(row.src)) page.changed = true;
    }
    used++;
  };
  const peek = i => { const n = blocks[i]; if (!n || !n.rows && n.kind !== 'dual') return 0; const h = n.kind === 'dual' ? Math.max(n.left.length, n.right.length) : n.rows.length; return n.before + Math.min(h, n.kind === 'speech' ? 3 : 2); };

  open(forced && forced[0] && forced[0].src === 0 ? [1] : null);
  for (let i = 0; i < blocks.length; i++) {
    let b = blocks[i];
    if (b.kind === 'break') { if (!empty()) open(null); continue; }
    if (b.locked && !(empty() && pages.length === 1 && page.label === String(b.locked[0]))) {
      if (empty() && pages.length > 1) { pages.pop(); if (sub) sub--; }   // a page break just before a locked page: that page is the new one, no blank 27A between
      open(b.locked);
    }
    else if (b.newPage && !empty()) open(null);
    if (b.kind === 'speech' || b.kind === 'dual') { const tag = r => ({ ...r, name: b.kind === 'speech' ? b.name : null }); if (b.rows) b = { ...b, rows: b.rows.map(tag) }; }
    for (;;) {
      const gap = empty() ? 0 : b.before;
      if (b.kind === 'dual') {
        const h = Math.max(b.left.length, b.right.length);
        if (used + gap + h > cap && !empty()) open(null);
        const g = empty() ? 0 : b.before; for (let k = 0; k < g; k++) put({ blank: true });
        const y0 = used, hl = r => ({ ...r, name: opt.hl && (r.src >= b.b.line ? b.b.name : b.a.name) });
        b.left.forEach((r, k) => { used = y0 + k; put(hl(r)); }); b.right.forEach((r, k) => { used = y0 + k; put(hl(r)); });
        used = y0 + h; break;
      }
      const h = b.rows.length, need = gap + h + (b.keep ? peek(i + 1) : 0);
      if (used + need <= cap) { for (let k = 0; k < gap; k++) put({ blank: true }); b.rows.forEach(put); break; }
      const avail = cap - used - gap;
      let parts = null;
      if (b.kind === 'speech' && h >= 5) {
        let k = Math.min(avail - 2, h - 1 - 2);
        while (k >= 2 && b.rows[k].kind === 'paren') k--;
        if (k >= 2) parts = cutSpeech(b, k, W, words);
      } else if (b.kind === 'dir' && h >= 4) {
        const k = Math.min(avail, h - 2); if (k >= 2) parts = cutPara(b, k);
      }
      if (!parts && empty()) {   // taller than a whole page: cut it where the page ends
        if (b.kind === 'speech' && h > 3) parts = cutSpeech(b, Math.max(1, cap - 2), W, words); else if (h > cap) parts = cutPara(b, cap);
        else { b.rows.forEach(put); break; }
      }
      if (parts) { for (let k = 0; k < gap; k++) put({ blank: true }); parts[0].rows.forEach(put); open(null); b = parts[1]; continue; }
      open(null);
    }
  }
  // locked pages whose words are all gone: the page before carries their number too ("12–13")
  if (forced) {
    const seen = new Set(pages.map(p => p.label.split('–')).flat().map(x => parseInt(x)));
    for (const f of forced) if (!seen.has(f.n)) { const p = [...pages].reverse().find(p => parseInt(p.label) < f.n); if (p && !/[A-Z]/.test(p.label)) p.label = p.label.split('–')[0] + '–' + f.n; }
  }
  if (pages.length > 1 && empty()) pages.pop();
  pages.forEach(p => { if (p.to < 0) { p.from = p.to = -1; } });
  // a line's page: the last page that starts at or before it
  const starts = pages.map(p => p.from).map((f, k, a) => f >= 0 ? f : (a[k - 1] ?? 0));
  const labelAt = line => { let k = 0; for (let j = 0; j < starts.length; j++) if (starts[j] <= line) k = j; else break; return pages[k] ? pages[k].label : '1'; };
  return { pages, P, cap, labelAt };
}

/** where each page begins (for locking): [{ src, off }] — off counts the rows of that line already on the page before */
export function pageStarts(res) {
  const seen = new Map();
  return res.pages.map(p => {
    const ls = [...p.lines].sort((a, b) => a.y - b.y || a.x - b.x);
    // a page that begins "NAME (FRAMH.)": the place is the first line of words under it
    const first = (ls[0] && ls[0].kind === 'char' && ls[1] && ls[1].src === ls[0].src ? ls[1] : ls[0]) || { src: 0 };
    const src = first.src ?? 0, off = seen.get(src) || 0;
    ls.forEach(l => { if (l.src != null && l.kind !== 'more' && !l.framh) seen.set(l.src, (seen.get(l.src) || 0) + 1); });
    return { src, off };
  });
}

let CACHE = { key: null, res: null };
/** the same layout again while nothing has changed (the editor asks often) */
export function layoutCached(text, opt = {}) {
  const key = text.length + '|' + JSON.stringify({ p: opt.paper, l: opt.lock && opt.lock.at, s: !!opt.sceneNums });
  if (CACHE.key === key && CACHE.text === text) return CACHE.res;
  const res = layout(text, opt); CACHE = { key, text, res }; return res;
}

/* ── title page and the list of characters, as pages of lines too ── */
export function frontPages(meta, castList, P, T) {
  const W = P.cols, cap = rowsOf(P), out = [];
  const mid = (s, o = {}) => { const r = runsOf(s, o); return ROW(Math.max(0, Math.floor((W - lenOf(r)) / 2)), r); };
  if (meta.title || meta.author) {
    const lines = []; let y = Math.floor(cap * 0.34);
    const add = (row, dy = 1) => { lines.push({ ...row, y }); y += dy; };
    wrap(runsOf(meta.title || '', { upper: true }).map(r => ({ ...r, b: true, u: true })), W).forEach(r => add(ROW(Math.floor((W - lenOf(r)) / 2), r)));
    y += 2;
    if (meta.credit || meta.author) add(mid(meta.credit || T.by), 2);
    if (meta.author) String(meta.author).split('\n').forEach(a => add(mid(a)));
    if (meta.source) { y += 2; String(meta.source).split('\n').forEach(a => add(mid(a))); }
    const contact = String(meta.contact || '').split('\n').filter(Boolean), draft = String(meta.draft || '').split('\n').filter(Boolean);
    contact.forEach((c, k) => lines.push({ ...ROW(0, runsOf(c)), y: cap - contact.length + k }));
    draft.forEach((c, k) => { const r = runsOf(c); lines.push({ ...ROW(W - lenOf(r), r), y: cap - draft.length + k }); });
    out.push({ label: null, front: true, lines });
  }
  if (castList && castList.length) {
    const lines = []; let y = 0;
    const head = runsOf(T.cast, { upper: true }).map(r => ({ ...r, u: true }));
    lines.push({ ...ROW(Math.floor((W - lenOf(head)) / 2), head), y }); y += 3;
    castList.forEach(c => {
      const desc = c.desc ? c.desc.trim().split(/\n+/).flatMap(p => wrap(runsOf(p, { italic: true }), W - 22)) : [[]];   // each paragraph of a long description on its own line
      if (y + desc.length > cap) { out.push({ label: null, front: true, lines: lines.splice(0) }); y = 0; }
      lines.push({ ...ROW(0, runsOf(c.name, { upper: true })), y });
      desc.forEach((r, k) => lines.push({ ...ROW(22, r), y: y + k }));
      y += desc.length + 1;
    });
    out.push({ label: null, front: true, lines });
  }
  return out;
}

/* ── out as HTML (the browser's print) ── */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const runHTML = r => { let s = esc(r.t); if (r.cue) return `<span class="pp-cuebox">${s}</span>`; if (r.u) s = `<u>${s}</u>`; if (r.i) s = `<i>${s}</i>`; if (r.b) s = `<b>${s}</b>`; return s; };
/** page CSS for printing these pages (the sheet itself is the page: no margins from the browser) */
export const pageCSS = paper => { const P = PAPER[paper] || PAPER.a4; return `@page { size: ${P.w}mm ${P.h}mm; margin: 0; @top-right { content: none; } } @page :first { margin: 0; @top-right { content: none; } }`; };
/**
 * pages → HTML. o: { paper, watermark, rev: { label, colour }, numbers: true }
 */
export function pagesHTML(pages, o = {}) {
  const P = PAPER[o.paper] || PAPER.a4, W = P.cols, mm = v => v.toFixed(2) + 'mm';
  const X = c => mm(P.ml + c * CW), Y = r => mm(P.mt + r * LH);
  return `<div class="pp-pages" data-paper="${o.paper || 'a4'}">` + pages.map(p => {
    const parts = [];
    if (o.watermark) parts.push(`<div class="pp-wm">${esc(o.watermark)}</div>`);
    if (p.label && o.numbers !== false) parts.push(`<div class="pp-l pp-num" style="top:${mm(12.7)};left:${X(W - (p.label.length + 1))}">${esc(p.label)}.</div>`);
    if (o.rev && p.changed) parts.push(`<div class="pp-l pp-revhead" style="top:${mm(12.7)};left:${X(0)}">${esc(o.rev.label)}</div>`);
    for (const l of p.lines) {
      const w = lenOf(l.runs);
      if (l.hl) parts.push(`<div class="pp-hlbar" style="top:${Y(l.y)};left:${X(l.x - 1.2)};width:${mm((w + 0.4) * CW + 1.2 * CW)};height:${mm(LH)}"></div>`);
      parts.push(`<div class="pp-l${l.hl ? ' is-hl' : ''}"${l.src != null ? ` data-src="${l.src}"` : ''} style="top:${Y(l.y)};left:${X(l.x)}">${l.runs.map(runHTML).join('')}</div>`);
      if (l.star) parts.push(`<div class="pp-l pp-star" style="top:${Y(l.y)};left:${X(W + 2)}">*</div>`);
      if (l.sceneNo) {
        parts.push(`<div class="pp-l" style="top:${Y(l.y)};left:${X(-(l.sceneNo.length + 4))}">${esc(l.sceneNo)}</div>`);
        parts.push(`<div class="pp-l" style="top:${Y(l.y)};left:${X(W + 4)}">${esc(l.sceneNo)}</div>`);
      }
    }
    return `<section class="pp-pg"${p.label ? ` data-label="${esc(p.label)}"` : ''} style="width:${mm(P.w)};height:${mm(P.h)}">${parts.join('')}</section>`;
  }).join('') + `</div>`;
}

/* ── out as a PDF file: Courier and its three cuts (every PDF reader has them), WinAnsi letters (Icelandic is all there) ── */
const WIN = { '€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, '‡': 135, 'ˆ': 136, '‰': 137, 'Š': 138, '‹': 139, 'Œ': 140, 'Ž': 142, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '˜': 152, '™': 153, 'š': 154, '›': 155, 'œ': 156, 'ž': 158, 'Ÿ': 159 };
const enc = s => { let o = ''; for (const c of s.normalize('NFC')) { const k = c.codePointAt(0); const b = WIN[c] ?? (k < 256 && !(k >= 128 && k < 160) ? k : 63); o += String.fromCharCode(b); } return o.replace(/[\\()]/g, '\\$&'); };
/**
 * pages → a PDF (Uint8Array). o: as pagesHTML, plus title
 */
export function pagesPDF(pages, o = {}) {
  const P = PAPER[o.paper] || PAPER.a4, W = P.cols, pt = v => v * 72 / 25.4;
  const PW = pt(P.w), PH = pt(P.h), fx = c => pt(P.ml + c * CW), fy = r => PH - pt(P.mt + r * LH) - 9.4;
  const f = r => r.b && r.i ? 'F4' : r.b ? 'F2' : r.i ? 'F3' : 'F1';
  const n2 = v => (Math.round(v * 100) / 100).toString();
  const txt = (font, size, x, y, s) => `BT /${font} ${size} Tf ${n2(x)} ${n2(y)} Td (${enc(s)}) Tj ET\n`;
  const streams = pages.map(p => {
    let s = '';
    if (o.watermark) {
      const size = Math.min(72, 900 / Math.max(6, o.watermark.length)), w = o.watermark.length * size * 0.6, c = Math.SQRT1_2;
      const dx = -w / 2, dy = -size * 0.35, cx = PW / 2, cy = PH / 2;
      s += `q 0.86 g BT /F5 ${n2(size)} Tf ${n2(c)} ${n2(c)} ${n2(-c)} ${n2(c)} ${n2(cx + dx * c - dy * c)} ${n2(cy + dx * c + dy * c)} Tm (${enc(o.watermark)}) Tj ET Q\n`;
    }
    if (p.label && o.numbers !== false) s += txt('F1', 12, fx(W - (p.label.length + 1)), PH - pt(12.7) - 9.4, p.label + '.');
    if (o.rev && p.changed) s += txt('F1', 12, fx(0), PH - pt(12.7) - 9.4, o.rev.label);
    for (const l of p.lines) {
      const y = fy(l.y);
      if (l.hl) s += `0.88 g ${n2(fx(l.x - 1.2))} ${n2(y - 3)} ${n2(pt((lenOf(l.runs) + 1.6) * CW))} ${n2(pt(LH))} re f 0 g\n`;
      let c = l.x;
      for (const r of l.runs) {
        if (r.t) s += txt(f(r), 12, fx(c), y, r.t);
        if (r.u || r.cue) s += `0.6 w ${n2(fx(c))} ${n2(y - 1.6)} m ${n2(fx(c + r.t.length))} ${n2(y - 1.6)} l S\n`;
        c += r.t.length;
      }
      if (l.star) s += txt('F2', 12, fx(W + 2), y, '*');
      if (l.sceneNo) { s += txt('F1', 12, fx(-(l.sceneNo.length + 4)), y, l.sceneNo); s += txt('F1', 12, fx(W + 4), y, l.sceneNo); }
    }
    return s;
  });
  // objects: 1 catalog, 2 pages, 3–7 fonts, 8 info, then a page and its content for each page
  const obj = [];
  const fonts = ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique', 'Helvetica-Bold'];
  const kids = streams.map((_, k) => `${9 + k * 2} 0 R`).join(' ');
  obj[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  obj[2] = `<< /Type /Pages /Kids [${kids}] /Count ${streams.length} >>`;
  fonts.forEach((b, k) => { obj[3 + k] = `<< /Type /Font /Subtype /Type1 /BaseFont /${b} /Encoding /WinAnsiEncoding >>`; });
  obj[8] = `<< /Title (${enc(o.title || '')}) /Creator (${enc('Baksviðs')}) >>`;
  streams.forEach((s, k) => {
    obj[9 + k * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(PW)} ${n2(PH)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R /F5 7 0 R >> >> /Contents ${10 + k * 2} 0 R >>`;
    obj[10 + k * 2] = `<< /Length ${s.length} >>\nstream\n${s}endstream`;
  });
  let out = '%PDF-1.4\n%âãÏÓ\n'; const offs = [];
  for (let k = 1; k < obj.length; k++) { offs[k] = out.length; out += `${k} 0 obj\n${obj[k]}\nendobj\n`; }
  const x = out.length;
  out += `xref\n0 ${obj.length}\n0000000000 65535 f \n` + offs.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${obj.length} /Root 1 0 R /Info 8 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length); for (let k = 0; k < out.length; k++) bytes[k] = out.charCodeAt(k) & 255;
  return bytes;
}
export { textOf, lenOf };

/** the settings a script is laid out with, wherever its pages are counted */
export const printOpts = (sc, types) => ({ paper: (sc.print && sc.print.paper) || 'a4', lock: sc.lock || null, sceneNums: !!sc.sceneNums, types });

/**
 * the whole printed document: front pages and the play, cut to what is asked for.
 * o: { meta, castList, T: { by, cast }, words, cues, changed, hl, keep: [[from, to)], onlyChanged, front }
 */
export function scriptDoc(sc, types, o = {}) {
  const base = printOpts(sc, types), P = PAPER[base.paper];
  const res = layout(sc.text, { ...base, cues: o.cues, changed: o.changed, hl: o.hl, words: o.words });
  let pages = res.pages;
  if (o.keep) pages = pages.filter(p => p.from >= 0 && o.keep.some(([a, z]) => p.from < z && p.to >= a));
  if (o.onlyChanged) pages = pages.filter(p => p.changed);
  const front = o.front === false ? [] : frontPages(o.meta || {}, o.castList || [], P, o.T || { by: 'Höfundur', cast: 'Persónur' });
  return { pages: [...front, ...pages], paper: base.paper, count: res.pages.length };
}
