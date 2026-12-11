/* Baksviðs — the script format.
   Scripts are kept as Fountain (fountain.io), the plain-text standard most script software reads
   (Highland, Final Draft, WriterSolo, Slugline …), set up for the stage:
     # Fyrsti þáttur          an act           (Fountain "section")
     .ELDHÚSIÐ — KVÖLD        a scene heading  (forced with a dot)
     = what the scene is for  a synopsis line  (shown on the index cards, never printed)
     @Anna                    a character      (the @ lets her type names in any case; printed in capitals)
     (hljótt)                 a parenthetical, inside a speech
     Hún gengur út.           a stage direction (everything else)
     > MYRKUR                 a transition;  >centred<  centred text;  ~ a sung line;  === a page break
     [[a note]]  /* cut, but kept *\/  *italic*  **bold**  _underline_
     {bolli}                  a prop: printed as the word, listed in the props table
     {LX 4: hægt í blátt}     a cue (LX/LJÓS light, SQ/HLJÓÐ sound, AV/MYND video): never printed
                              for the actors, listed in the cue sheet with the line it comes on
   Pure functions only: no page, no storage. The editor, the cards, the stats and the print all
   read the same answer from classify(). */

export const TYPES = ['act', 'scene', 'synopsis', 'character', 'dialogue', 'paren', 'direction', 'transition', 'centered', 'lyric', 'pagebreak', 'note', 'boneyard', 'blank'];

const isCaps = s => /\p{L}/u.test(s) && s === s.toUpperCase();
const SCENE_RE = /^(INT|EXT|EST|INT\.?\/EXT|I\/E)[\.\s]/i;

/** the hidden mark at the start of a line, by type: what the editor folds away */
export function prefixOf(line, type) {
  if (type === 'act') return (line.match(/^\s*#+\s*/) || [''])[0];
  if (type === 'scene') return line.startsWith('.') ? '.' : '';
  if (type === 'synopsis') return (line.match(/^\s*=\s*/) || [''])[0];
  if (type === 'character') return line.startsWith('@') ? '@' : '';
  if (type === 'transition') return (line.match(/^\s*>\s*/) || [''])[0];
  if (type === 'direction') return line.startsWith('!') ? '!' : '';
  if (type === 'lyric') return (line.match(/^\s*~\s*/) || [''])[0];
  return '';
}

/** is an open [[ on line i closed further down (before another [[ opens)? */
function closesBelow(lines, i) {
  for (let j = i + 1; j < lines.length && j < i + 200; j++) { const l = lines[j]; const c = l.indexOf(']]'), o = l.indexOf('[['); if (c >= 0 && (o < 0 || c < o)) return true; if (o >= 0) return false; }
  return false;
}
/** one type per line. Context matters (a name is only a name when a speech follows), so it is the whole text at once. */
export function classify(lines) {
  const out = new Array(lines.length);
  let inBone = false, inSpeech = false, inNote = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], t = raw.trim();
    const prevBlank = i === 0 || !lines[i - 1].trim();
    const next = i + 1 < lines.length ? lines[i + 1].trim() : '';
    // a [[note]] that goes over several lines: every line of it is a note, down to the ]] (only once the ]] is there,
    // so a [[ she is still typing does not swallow the rest of the play)
    if (inNote) { out[i] = 'note'; if (t.includes(']]')) inNote = false; continue; }
    const opens = /\[\[(?![\s\S]*\]\])/.test(t) && closesBelow(lines, i);
    if (opens && t.startsWith('[[')) { out[i] = 'note'; inNote = true; inSpeech = false; continue; }
    if (opens) inNote = true;   // it starts after some words: the words stay what they are, the lines under it are the note
    if (inBone) { out[i] = 'boneyard'; if (t.includes('*/')) inBone = false; inSpeech = false; continue; }
    if (t.startsWith('/*')) { out[i] = 'boneyard'; inBone = !t.includes('*/', 2); inSpeech = false; continue; }
    if (!t) { out[i] = 'blank'; inSpeech = false; continue; }
    // a line that is nothing but a [[note]] is a note, whatever mark is in front of it (@ . > # ! = ~), in a speech too
    if (/^[@.!#=>~]*\s*\[\[(?:(?!\]\])[\s\S])*\]\]\s*<?$/.test(t)) { out[i] = 'note'; continue; }
    if (inSpeech) {
      out[i] = /^\(.*\)$/.test(t) || (t.startsWith('(') && !t.includes(')')) ? 'paren' : t.startsWith('~') ? 'lyric' : 'dialogue';
      continue;
    }
    if (/^={3,}$/.test(t)) { out[i] = 'pagebreak'; continue; }
    if (/^\[\[[\s\S]*\]\]$/.test(t)) { out[i] = 'note'; continue; }
    if (t.startsWith('#')) { out[i] = 'act'; continue; }
    if (t.startsWith('=')) { out[i] = 'synopsis'; continue; }
    if (raw.startsWith('!')) { out[i] = 'direction'; continue; }
    if (raw.startsWith('.') && !raw.startsWith('..')) { out[i] = 'scene'; continue; }
    if (t.startsWith('>') && t.endsWith('<') && t.length > 1) { out[i] = 'centered'; continue; }
    if (t.startsWith('>')) { out[i] = 'transition'; continue; }
    if (t.startsWith('~')) { out[i] = 'lyric'; continue; }
    if (raw.startsWith('@')) { out[i] = 'character'; inSpeech = true; continue; }
    if (prevBlank && SCENE_RE.test(t)) { out[i] = 'scene'; continue; }
    if (prevBlank && isCaps(t) && /TO:$/.test(t) && !next) { out[i] = 'transition'; continue; }
    // a line in capitals, after a blank line, with words right under it: a name
    if (prevBlank && next && isCaps(t.replace(/\(.*?\)|\^$/g, '')) && t.length <= 60 && !/[.!?:]$/.test(t.replace(/\(.*?\)|\^$/g, '').trim())) { out[i] = 'character'; inSpeech = true; continue; }
    out[i] = 'direction';
  }
  return out;
}

/** the name in a character line, without @, extension or dual mark, in capitals */
export function nameOf(line) {
  return line.replace(/\[\[[\s\S]*?\]\]/g, '').replace(TAG_RE, '').trim().replace(/^@/, '').replace(/\^\s*$/, '').replace(/\(.*?\)/g, '').trim().toLocaleUpperCase('is');
}

/* ── {props} and {cues} ── */
export const TAG_RE = /\{([^{}\n]+)\}/g;
const DEPT = { LX: 'LX', LQ: 'LX', 'LJÓS': 'LX', LJOS: 'LX', SQ: 'SQ', SND: 'SQ', 'HLJÓÐ': 'SQ', HLJOD: 'SQ', AV: 'AV', VIDEO: 'AV', MYND: 'AV' };
const CUE_RE = /^(LX|LQ|LJÓS|LJOS|SQ|SND|HLJÓÐ|HLJOD|AV|VIDEO|MYND)(?=[\s\d:.—–-]|$)\s*([\d]+(?:[.,]\d+)?[a-zA-Z]?)?\s*[:—–-]?\s*(.*)$/iu;
export const END_RE = /^(út|ut|out|endar|ends|end|stopp|stop|off)[.!]?$/iu;
export const endWord = en => en ? 'OUT' : 'ÚT';
/** what is inside a {…}: a cue (dept, number, what happens) or a prop */
export function tagOf(inner) {
  const t = String(inner).trim(), m = t.match(CUE_RE);
  if (m) {
    const dept = DEPT[m[1].toLocaleUpperCase('is')] || 'LX', num = (m[2] || '').replace(',', '.'), note = m[3].trim();
    // {HLJÓÐ 2 ÚT} / {SQ 2 OUT}: where sound cue 2 ends (it fades out there)
    if (dept === 'SQ' && num && END_RE.test(note)) return { kind: 'cue', dept, num, note: '', end: true };
    return { kind: 'cue', dept, num, note };
  }
  // {bolla|bolli}: the word as it stands in the sentence | the thing's own name, for the list
  const [w, n] = t.split('|');
  return { kind: 'prop', name: (n || w).trim(), word: w.trim() };
}
/** a line with its marks read: cues gone, props as their word */
const untag = s => String(s).replace(TAG_RE, (_, x) => { const g = tagOf(x); return g.kind === 'cue' ? '' : g.word; }).replace(/[ \t]{2,}/g, ' ');

/* ── scene numbers: Fountain keeps a locked number at the end of the heading, #12# or #12A# ── */
export const SCENE_NO_RE = /\s*#([\p{L}\p{N}.\-]+)#\s*$/u;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** every scene heading's number (line → '12', '12A'): in order while none is locked; once they are, a new scene
    takes the number before it and a letter (12A, 12B), and one before the first takes A1 */
export function sceneNumbers(lines, types = classify(lines)) {
  const out = new Map(), at = [];
  types.forEach((t, i) => { if (t === 'scene') at.push(i); });
  const fixed = at.map(i => (lines[i].match(SCENE_NO_RE) || [])[1] || null);
  if (!fixed.some(Boolean)) { at.forEach((i, k) => out.set(i, String(k + 1))); return out; }
  const first = fixed.find(Boolean); let base = null, k = 0, pre = 0;
  at.forEach((i, n) => {
    if (fixed[n]) { base = fixed[n]; k = 0; out.set(i, base); }
    else if (base == null) out.set(i, LETTERS[pre++ % 26] + first);
    else out.set(i, base + LETTERS[k++ % 26]);
  });
  return out;
}
export const lockedNumbers = text => SCENE_NO_RE.test(text) && text.split('\n').some(l => /^\..*#[\p{L}\p{N}.\-]+#\s*$/u.test(l));

/** what is said or shown, without marks: for counting words */
export const bare = s => untag(s).replace(SCENE_NO_RE, '').replace(/\[\[[\s\S]*?\]\]/g, '').replace(/\[\[[\s\S]*$/, '').replace(/[*_]/g, '').replace(/^[@.!#=>~\s]+/, '').replace(/<\s*$/, '').trim();
const words = s => (bare(s).match(/[\p{L}\p{N}'’-]+/gu) || []).length;

/** acts and scenes, with where they start and how long they are */
export function outline(lines, types = classify(lines)) {
  const parts = [];
  let cur = null;
  types.forEach((t, i) => {
    if (t === 'act' || t === 'scene') {
      cur = { type: t, line: i, title: bare(lines[i]), synopsis: '', words: 0, speakers: new Set(), body: false };
      parts.push(cur);
    } else if (cur) {
      if (t === 'synopsis' && !cur.synopsis && !cur.body) cur.synopsis = bare(lines[i]);
      if (t !== 'blank' && t !== 'synopsis' && t !== 'note' && t !== 'boneyard') cur.body = true;
      if (t === 'dialogue' || t === 'direction') cur.words += words(lines[i]);
      if (t === 'character') cur.speakers.add(nameOf(lines[i]));
    }
  });
  parts.forEach((p, k) => { p.end = k + 1 < parts.length ? parts[k + 1].line : lines.length; p.speakers = [...p.speakers]; });
  return parts;
}

/** the turning points inside a scene: a = line once the scene has begun (the = right under the heading is
    the scene's synopsis, a = further down is a beat) → [{ line, text, scene }] */
export function beats(lines, types = classify(lines)) {
  const out = []; let scene = -1, body = false;
  types.forEach((t, i) => {
    if (t === 'scene' || t === 'act') { scene = t === 'scene' ? i : -1; body = false; return; }
    if (t === 'synopsis') { if (scene >= 0 && body) out.push({ line: i, text: bare(lines[i]).trim(), scene }); return; }
    if (t !== 'blank' && t !== 'note' && t !== 'boneyard') body = true;
  });
  return out;
}

/** who speaks, how often, how much, and in which scenes */
export function cast(lines, types = classify(lines)) {
  const m = new Map();
  let who = null, scene = 0;
  types.forEach((t, i) => {
    if (t === 'scene' || t === 'act') scene = i;
    if (t === 'character') {
      const n = nameOf(lines[i]);
      if (!n) { who = null; return; }
      who = m.get(n) || { name: n, speeches: 0, words: 0, scenes: new Set(), first: i };
      who.speeches++; who.scenes.add(scene); m.set(n, who);
    } else if (t === 'dialogue' && who) who.words += words(lines[i]);
    else if (t !== 'paren' && t !== 'lyric') who = null;
  });
  return [...m.values()].map(c => ({ ...c, scenes: c.scenes.size })).sort((a, b) => b.words - a.words || a.first - b.first);
}

/* pages and time. A printed A4 page in the stage layout holds about 44 lines (measured on the print), and every act after the first starts a new page; a speech wraps at about
   60 characters, a direction (set in from the left) at about 45. Spoken words go at about 130 a minute,
   directions are slower than they read (something has to happen): about 70 a minute. */
const WRAP = { dialogue: 60, paren: 48, lyric: 56, direction: 45, centered: 50, synopsis: 0, note: 0, boneyard: 0 };
const PER = 44;
const BEFORE = { character: 1, direction: 1, scene: 2, act: 3, transition: 1, centered: 1 };
export function measure(lines, types = classify(lines)) {
  let rows = 0, spoken = 0, shown = 0;
  types.forEach((t, i) => {
    if (t === 'blank' || t === 'synopsis' || t === 'note' || t === 'boneyard') return;
    if (t === 'pagebreak' || (t === 'act' && rows > 0)) rows = Math.ceil(rows / PER) * PER;
    if (t === 'pagebreak') return;
    const w = WRAP[t];
    rows += (BEFORE[t] || 0) + (w ? Math.max(1, Math.ceil(bare(lines[i]).length / w)) : 1);
    if (t === 'dialogue' || t === 'lyric') spoken += words(lines[i]);
    if (t === 'direction') shown += words(lines[i]);
  });
  return { pages: rows / PER, minutes: spoken / 130 + shown / 70, words: spoken + shown, spoken };
}
/** the page a line falls on (from 1), for the navigator */
export function pageAt(lines, line, types = classify(lines)) {
  return Math.floor(measure(lines.slice(0, line), types.slice(0, line)).pages) + 1;
}

/* the title page lives beside the script, not in it; it is written into the file only when it leaves */
const TITLE_KEYS = [['title', 'Title'], ['credit', 'Credit'], ['author', 'Author'], ['source', 'Source'], ['draft', 'Draft date'], ['contact', 'Contact']];

/** for other software: plain Fountain, names in capitals (an @ only where a name needs it) */
export function toFountain(text, meta = {}) {
  const lines = text.split('\n'), types = classify(lines);
  const body = lines.map((l, i) => {
    if (types[i] !== 'character') return l;
    const up = l.replace(/^@/, '').toLocaleUpperCase('is');
    // without the @ a name must stand alone in capitals, after a blank line
    return (i === 0 || !lines[i - 1].trim()) && !/[.!?:]$/.test(up.trim()) ? up : '@' + up;
  }).join('\n');
  const head = TITLE_KEYS.filter(([k]) => meta[k]).map(([k, K]) => {
    const v = String(meta[k]).split('\n');
    return v.length > 1 ? `${K}:\n${v.map(x => '   ' + x).join('\n')}` : `${K}: ${v[0]}`;
  }).join('\n');
  return (head ? head + '\n\n' : '') + body.replace(/\s+$/, '') + '\n';
}

/** from a .fountain file: the title page apart, and names given an @ so they stay names while she edits */
export function fromFountain(src) {
  let text = String(src).replace(/\r\n?/g, '\n').replace(/^﻿/, '');
  const meta = {};
  const m = text.match(/^((?:[A-Za-z][A-Za-z ]*:[^\n]*\n(?:(?: {3}|\t)[^\n]*\n)*)+)\n/);
  if (m && /^(Title|Credit|Author|Authors|Source|Draft date|Contact|Notes|Copyright)\s*:/im.test(m[1])) {
    let key = null;
    m[1].split('\n').forEach(l => {
      const kv = l.match(/^([A-Za-z][A-Za-z ]*):\s*(.*)$/);
      if (kv) { key = (TITLE_KEYS.find(([, K]) => K.toLowerCase() === kv[1].trim().toLowerCase().replace(/^authors$/, 'author')) || [kv[1].trim().toLowerCase()])[0]; meta[key] = kv[2].trim(); }
      else if (key && l.trim()) meta[key] = (meta[key] ? meta[key] + '\n' : '') + l.trim();
    });
    text = text.slice(m[0].length);
  }
  const lines = text.split('\n'), types = classify(lines);
  text = lines.map((l, i) => types[i] === 'character' && !l.startsWith('@') ? '@' + l.trim() : l).join('\n');
  return { text: text.replace(/\s+$/, '') + '\n', meta };
}

/* ── print: the script as pages ── */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** *italic*, **bold**, _underline_; notes and the cut parts left out */
export function inline(s, cues = false) {
  let src = String(s).replace(/\[\[[\s\S]*?\]\]/g, '').replace(/\[\[[\s\S]*$/, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(SCENE_NO_RE, '');
  const keep = [];
  src = src.replace(TAG_RE, (_, x) => { const g = tagOf(x); if (g.kind === 'prop') return g.word; if (!cues) return ''; keep.push(g); return '\u0001' + (keep.length - 1) + '\u0001'; }).replace(/[ \t]{2,}/g, ' ');
  return inlineMarks(src).replace(/\u0001(\d+)\u0001/g, (_, k) => `<span class="pp-cue pp-cue--${keep[k].dept}">${esc((cues[keep[k].dept] || keep[k].dept) + ' ' + keep[k].num + (keep[k].end ? ' ' + (cues.SQ === 'HLJÓÐ' ? 'ÚT' : 'OUT') : ''))}</span>`);
}
function inlineMarks(src) {
  return esc(src)
    .replace(/\\\*/g, '&#42;')
    .replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>')
    .replace(/(^|[^\w])_(.+?)_(?=[^\w]|$)/g, '$1<u>$2</u>').trim();
}

/** the pages, as HTML for the print view: title page, the cast list (if asked), then the play */
export function toHTML(text, meta = {}, opt = {}) {
  const lines = text.split('\n'), types = classify(lines);
  const out = [];
  const T = opt.labels || { by: 'Höfundur', cast: 'Persónur' };
  if (meta.title || meta.author) {
    out.push(`<section class="pp-title"><div class="pp-title__mid"><h1>${inline(meta.title || '')}</h1>${meta.credit ? `<p>${esc(meta.credit)}</p>` : meta.author ? `<p>${esc(T.by)}</p>` : ''}${meta.author ? `<p class="pp-title__by">${esc(meta.author)}</p>` : ''}${meta.source ? `<p>${esc(meta.source)}</p>` : ''}</div><div class="pp-title__foot"><p>${esc(meta.contact || '').replace(/\n/g, '<br>')}</p><p>${esc(meta.draft || '')}</p></div></section>`);
  }
  if (opt.castList && opt.castList.length) {
    out.push(`<section class="pp-cast"><h2>${esc(T.cast)}</h2><dl>${opt.castList.map(c => `<div><dt>${esc(c.name)}</dt><dd>${esc(c.desc || '')}</dd></div>`).join('')}</dl></section>`);
  }
  out.push('<section class="pp-play">');
  /* opt.keep: [from, to) line ranges to print (an actor's sides, the changed scenes); the rest is a gap
     opt.hl: a name whose speeches are marked;  opt.changed: Set of lines changed since a revision
     opt.pageOf(line): the page in the whole script, shown on each scene heading;  opt.cues: show cues */
  const inKeep = i => !opt.keep || opt.keep.some(([a, z]) => i >= a && i < z);
  const rev = i => opt.changed && opt.changed.has(i) ? ' pp-rev' : '';
  const il = l => inline(l, opt.cues || false);
  let speech = null, gap = false;
  const close = () => { if (speech) { out.push(speech.join('') + '</div>'); speech = null; } };
  types.forEach((t, i) => {
    const l = lines[i];
    if (!inKeep(i)) { if (!gap && opt.keep) { close(); out.push('<div class="pp-gap">⋯</div>'); gap = true; } return; }
    gap = false;
    if (t === 'note' || t === 'boneyard' || t === 'synopsis') return;   // never on paper, and a speech goes on past them
    if (t === 'character') {
      close(); const dual = /\^\s*$/.test(l), who = nameOf(l);
      speech = [`<div class="pp-speech${dual ? ' is-dual' : ''}${opt.hl && who === opt.hl ? ' is-hl' : ''}"><p class="pp-char${rev(i)}">${il(l.replace(/^@/, '').replace(/\^\s*$/, '').trim())}</p>`]; return;
    }
    if (speech && (t === 'dialogue' || t === 'paren' || t === 'lyric')) {
      speech.push(`<p class="pp-${t === 'dialogue' ? 'line' : t}${rev(i)}">${il(t === 'lyric' ? l.replace(/^\s*~\s*/, '') : l)}</p>`); return;
    }
    close();
    const v = il(l.slice(prefixOf(l, t).length));
    if (t === 'act') out.push(`<h2 class="pp-act${rev(i)}">${v}</h2>`);
    else if (t === 'scene') out.push(`<h3 class="pp-scene${rev(i)}">${v}${opt.pageOf ? `<span class="pp-pg">${esc(opt.pageLabel || '')}${opt.pageOf(i)}</span>` : ''}</h3>`);
    else if (t === 'direction') { if (v) out.push(`<p class="pp-dir${rev(i)}">${v}</p>`); }
    else if (t === 'transition') out.push(`<p class="pp-trans${rev(i)}">${v}</p>`);
    else if (t === 'centered') out.push(`<p class="pp-center${rev(i)}">${il(l.trim().replace(/^>\s*|\s*<$/g, ''))}</p>`);
    else if (t === 'lyric') out.push(`<p class="pp-lyric${rev(i)}">${v}</p>`);
    else if (t === 'pagebreak') out.push('<div class="pp-break"></div>');
    else if (t === 'blank' && opt.changed && opt.changed.has(i)) out.push('<p class="pp-dir pp-rev pp-revgap"></p>');
  });
  close();
  out.push('</section>');
  return out.join('\n');
}

/** every {prop} and {cue} in the script, with where it stands: scene, the speaker, the words it comes on */
export function tags(lines, types = classify(lines)) {
  const out = [];
  let scene = -1, sceneTitle = '', who = null, lastSpeech = null;
  types.forEach((t, i) => {
    if (t === 'scene' || t === 'act') { scene = t === 'scene' ? i : scene; sceneTitle = t === 'scene' ? bare(lines[i]) : sceneTitle; lastSpeech = null; }
    if (t === 'character') who = nameOf(lines[i]);
    else if (t !== 'dialogue' && t !== 'paren' && t !== 'lyric') who = null;
    if (t === 'boneyard' || t === 'note' || t === 'synopsis') return;
    const l = lines[i];
    for (const m of l.matchAll(TAG_RE)) {
      const g = tagOf(m[1]);
      // the words it comes on: in a speech, what is said up to the mark; in a direction, the end of the last speech
      const before = bare(l.slice(0, m.index)).split(/\s+/).filter(Boolean);
      const on = (t === 'dialogue' || t === 'lyric') && before.length ? { who, words: before.slice(-8).join(' ') }
        : lastSpeech ? { who: lastSpeech.who, words: lastSpeech.words, after: true } : null;
      out.push({ ...g, line: i, type: t, scene, sceneTitle, who: (t === 'dialogue' || t === 'paren') ? who : null, text: bare(l), on, at: m.index });
    }
    if ((t === 'dialogue' || t === 'lyric') && who) { const w = bare(l).split(/\s+/).filter(Boolean); if (w.length) lastSpeech = { who, words: w.slice(-8).join(' ') }; }
  });
  return out;
}

/** scenes as movable blocks, for the index cards: [preamble, ...one block per act or scene] */
export function blocks(text) {
  const lines = text.split('\n'), parts = outline(lines);
  if (!parts.length) return { head: text, items: [] };
  return {
    head: lines.slice(0, parts[0].line).join('\n'),
    items: parts.map(p => ({ ...p, text: lines.slice(p.line, p.end).join('\n') })),
  };
}
export function joinBlocks(head, items) {
  const body = items.map(b => b.text.replace(/\n+$/, '')).join('\n\n');
  return (head && head.trim() ? head.replace(/\n+$/, '') + '\n\n' : '') + body + '\n';
}
