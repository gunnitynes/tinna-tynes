/* Baksviðs — the script editor. CodeMirror 6 underneath (the editing itself: undo, selection, Icelandic
   input, search, very long scripts); on top, the play: every line is set as what it is (fountain.js),
   the marks that say so are folded out of sight, and the keys move from one kind of line to the next
   the way script software does:
     Enter   after a name → the speech; after a speech or a direction → the next name;
             on an empty name → a stage direction;  Shift+Enter → just a new line
     Tab     cycles what the line is (name → direction → scene → act → transition);
             inside a speech it puts the line in (brackets) and back
     ⌘⌥1–7   scene · direction · name · speech · (bracket) · transition · act
     ⌘I ⌘B ⌘U  italic, bold, underline   ⌘'  a note to herself   ⌘F  find */

const CM = 'https://esm.sh/';
const D = '?deps=@codemirror/state@6.7.6,@codemirror/view@6.44.2';
const [S, V, C, A, Q] = await Promise.all([
  import(CM + '@codemirror/state@6.7.6'),
  import(CM + '@codemirror/view@6.44.2' + D),
  import(CM + '@codemirror/commands@6.11.2' + D),
  import(CM + '@codemirror/autocomplete@6.20.4' + D),
  import(CM + '@codemirror/search@6.7.3' + D),
]);
import { classify, prefixOf, nameOf, bare, TAG_RE, tagOf, SCENE_NO_RE } from './fountain.js?v=20261211k';
import { EN, LANG } from './ui.js?v=20261211k';

const { EditorState, StateField, StateEffect, RangeSetBuilder, Prec, EditorSelection, Compartment, Annotation } = S;
const fromDrive = Annotation.define();
// lines changed since the revision she marks against (0-based), and the nudge that redraws them
let REV = null;
/* sound cues: what each has on it ({ SQ2: 'Rain' | '' }), and what to do when she clicks the chip */
let SOUNDS = {}, ON_SOUND = null, ON_END = null;
const redraw = StateEffect.define();
/* what she has chosen not to see in the script for now: 'SQ' 'LX' 'AV' (cues), 'note' (comments), 'synopsis', 'boneyard'; only hidden, never removed */
let HIDE = new Set();
/* where each printed page begins (0-based line → '12', '12A') and each scene's number (line → '4', '4A'), from layout.js */
let PG = null, SNO = null, BEATS = null;
const plain = t => String(t || '').toLocaleLowerCase('is').normalize('NFC').replace(/\.(wav|mp3|flac|ogg|aiff?)$/, '').replace(/[^\p{L}\p{N}]+/gu, '');
const { EditorView, Decoration, ViewPlugin, WidgetType, keymap, drawSelection, placeholder } = V;

export const LABEL = EN ? { act: 'Act', scene: 'Scene', synopsis: 'Scene synopsis', character: 'Character', dialogue: 'Speech', paren: '(Parenthetical)', direction: 'Stage direction', transition: 'Transition', centered: 'Centred', lyric: 'Lyric', pagebreak: 'Page break', note: 'Note', boneyard: 'Kept', blank: 'Stage direction' } : { act: 'Þáttur', scene: 'Atriði', synopsis: 'Lýsing á atriði', character: 'Persóna', dialogue: 'Replika', paren: '(Innskot)', direction: 'Sviðslýsing', transition: 'Skipting', centered: 'Miðjað', lyric: 'Söngur', pagebreak: 'Síðuskil', note: 'Athugasemd', boneyard: 'Geymt', blank: 'Sviðslýsing' };

/* ── what every line is, kept beside the text ── */
const typesField = StateField.define({
  create: st => classify(st.doc.toString().split('\n')),
  update: (v, tr) => tr.docChanged ? classify(tr.state.doc.toString().split('\n')) : v,
});
const typeAt = (st, n) => st.field(typesField)[n - 1] || 'blank';

/** what an empty line is about to become, from the line above it */
function intent(st, n) {
  const line = st.doc.line(n), t = typeAt(st, n);
  if (line.length) return t;
  if (n === 1) return 'direction';
  const up = typeAt(st, n - 1), upLine = st.doc.line(n - 1);
  if (upLine.length && (up === 'character' || up === 'dialogue' || up === 'paren' || up === 'lyric')) return 'dialogue';
  return 'direction';
}
/** the type under the cursor, as she would call it */
export function currentType(st) {
  const n = st.doc.lineAt(st.selection.main.head).number;
  return intent(st, n);
}

/* ── the look: a class per line, the marks hidden, *emphasis* and [[notes]] shown as what they are ── */
class SceneNo extends WidgetType {
  constructor(t) { super(); this.t = t; }
  eq(o) { return o.t === this.t; }
  toDOM() { const s = document.createElement('span'); s.className = 'sl-sno'; s.textContent = this.t; s.setAttribute('aria-hidden', 'true'); return s; }
  ignoreEvent() { return true; }
}
class Ghost extends WidgetType {
  constructor(text) { super(); this.text = text; }
  eq(o) { return o.text === this.text; }
  toDOM() { const s = document.createElement('span'); s.className = 'sl-ghost'; s.textContent = this.text; s.setAttribute('aria-hidden', 'true'); return s; }
  ignoreEvent() { return true; }
}
/* the ♪ chip after a sound cue: the sound on it, or an invitation to choose one (only on screen, never printed) */
class SndChip extends WidgetType {
  constructor(key, label, end = false) { super(); this.key = key; this.label = label; this.end = end; }
  eq(o) { return o.key === this.key && o.label === this.label && o.end === this.end; }
  toDOM() {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sl-snd' + (this.label ? ' has-snd' : '') + (this.end ? ' is-end' : '');
    b.textContent = this.end ? '■ ' + (this.label ? (EN ? this.label + ' ends' : this.label + ' endar') : (EN ? 'ends' : 'endar'))
      : '♪ ' + (this.label || (EN ? 'choose a sound' : 'velja hljóð'));
    b.title = this.end ? (EN ? 'The sound fades out here, in the table read and on the soundboard. Click to set the fade.' : 'Hljóðið dofnar út hér, í samlestri og á hljóðborðinu. Smelltu til að stilla.')
      : (EN ? 'The sound the table read and the soundboard play on this cue' : 'Hljóðið sem samlesturinn og hljóðborðið spila á þessu merki');
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', e => { e.preventDefault(); ON_SOUND && ON_SOUND(this.key, false, this.end); });
    return b;
  }
  ignoreEvent() { return true; }
}
const GHOST = EN ? { character: 'NAME', dialogue: 'the line…', scene: 'PLACE — TIME', act: 'Act', transition: 'TRANSITION', synopsis: 'what happens in the scene?' } : { character: 'NAFN', dialogue: 'replikan…', scene: 'STAÐUR — TÍMI', act: 'Þáttur', transition: 'SKIPTING', synopsis: 'hvað gerist í atriðinu?' };

function build(view) {
  const st = view.state, types = st.field(typesField);
  const deco = new RangeSetBuilder(), hidden = new RangeSetBuilder();
  const cursorLine = st.doc.lineAt(st.selection.main.head).number;
  let goneBefore = false, blankBefore = true;
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = st.doc.lineAt(pos), n = line.number, t = types[n - 1] || 'blank';
      const shown = !line.length ? intent(st, n) : t;
      const pre = prefixOf(line.text, t).length;
      const marks = [];
      const off = (a, z) => marks.push([a, z, Decoration.replace({})]);
      if (pre) marks.push([line.from, line.from + pre, Decoration.replace({})]);
      // a locked scene number at the end of the heading is the margin's business; so is the ^ of two speaking at once
      if (t === 'scene') { const m = line.text.match(SCENE_NO_RE); if (m) marks.push([line.from + m.index, line.to, Decoration.replace({})]); }
      if (t === 'scene' && SNO && SNO.has(n - 1)) marks.push([line.from, line.from, Decoration.widget({ widget: new SceneNo(SNO.get(n - 1)), side: -1 })]);
      const dual = t === 'character' && /\^\s*$/.test(line.text);
      if (dual) { const k = line.text.lastIndexOf('^'); marks.push([line.from + k, line.to, Decoration.replace({})]); }
      if (n === cursorLine && line.length === pre && GHOST[t]) marks.push([line.to, line.to, Decoration.widget({ widget: new Ghost(GHOST[t]), side: 1 })]);
      else if (n === cursorLine && !line.length && shown === 'dialogue') marks.push([line.to, line.to, Decoration.widget({ widget: new Ghost(GHOST.dialogue), side: 1 })]);
      if (t !== 'boneyard' && line.length > pre) {
        const body = line.text;
        for (const m of body.matchAll(/\[\[[\s\S]*?\]\]/g)) HIDE.has('note') ? off(line.from + m.index, line.from + m.index + m[0].length) : marks.push([line.from + m.index, line.from + m.index + m[0].length, Decoration.mark({ class: 'sl-note' })]);
        if (t !== 'note') for (const m of body.matchAll(TAG_RE)) {
          const g = tagOf(m[1]), a = line.from + m.index, z = a + m[0].length;
          if (g.kind === 'cue' && HIDE.has(g.dept)) { off(a, z); continue; }
          // a sound cue whose words are just the name of its sound: the name shows once, in the ♪ chip ({HLJÓÐ 1} ♪ Rain)
          const snd = g.kind === 'cue' && g.dept === 'SQ' && g.num && !g.end && (SOUNDS['SQ' + g.num] || '');
          const same = snd && g.note && plain(g.note) === plain(snd) && m[0].match(/^(\{[^:}]*?)(\s*[:—–-]\s*[^}]*)(\})$/);
          if (same) {
            marks.push([a, a + same[1].length, Decoration.mark({ class: 'sl-cue sl-cue--SQ sl-cue--a' })], [a + same[1].length, z - 1, Decoration.replace({})], [z - 1, z, Decoration.mark({ class: 'sl-cue sl-cue--SQ sl-cue--z' })]);
          } else marks.push([a, z, Decoration.mark({ class: g.kind === 'cue' ? 'sl-cue sl-cue--' + g.dept + (g.end ? ' sl-cue--end' : '') : 'sl-prop' })]);
          // an empty cue she is writing in: a faint word saying what goes there
          if (g.kind === 'cue' && !g.end && g.num && !g.note && /:\s*\}$/.test(m[0])) { const c = st.selection.main.head; if (c > a && c < z) marks.push([z - 1, z - 1, Decoration.widget({ widget: new Ghost(EN ? 'description…' : 'lýsing…'), side: -1 })]); }
          if (g.kind === 'cue' && g.dept === 'SQ' && g.num && ON_SOUND) marks.push([z, z, Decoration.widget({ widget: new SndChip('SQ' + g.num, (SOUNDS['SQ' + g.num] || '').replace(/^(þögn|silence)$/, ''), !!g.end), side: 1 })]);
        }
        for (const m of body.matchAll(/(\*\*\*|\*\*|\*|_)(?=\S)(.+?)(?<=\S)\1/g)) {
          if (m.index < pre) continue;
          const k = m[1] === '_' ? 'u' : m[1].length === 3 ? 'bi' : m[1].length === 2 ? 'b' : 'i';
          const a = line.from + m.index, z = a + m[0].length, w = m[1].length;
          marks.push([a, a + w, Decoration.mark({ class: 'sl-mk' })], [a + w, z - w, Decoration.mark({ class: 'sl-' + k })], [z - w, z, Decoration.mark({ class: 'sl-mk' })]);
        }
      }
      // a line with nothing left once the hidden things are out (or a hidden kind of line) folds away; not the line she is on
      let gone = false;
      if (n !== cursorLine && line.length) {
        if ((t === 'note' && HIDE.has('note')) || (t === 'synopsis' && HIDE.has('synopsis')) || (t === 'boneyard' && HIDE.has('boneyard'))) gone = true;
        else if (HIDE.size && marks.some(x => !x[2].spec.class && x[2].spec.widget === undefined && x[1] > x[0] && x[0] > line.from + pre - 1)) {
          let rest = line.text.slice(pre);
          for (const [a, z, d] of [...marks].sort((x, y) => y[0] - x[0])) if (!d.spec.class && d.spec.widget === undefined && a >= line.from + pre) rest = rest.slice(0, a - line.from - pre) + rest.slice(z - line.from - pre);
          gone = !rest.trim();
        }
      }
      // and the empty line after it, when there is an empty line before it too (no double gap)
      const fold = gone || (!line.length && goneBefore && blankBefore && n !== cursorLine);
      const pg = PG && PG.get(n - 1);
      deco.add(line.from, line.from, Decoration.line({ class: 'sl sl-' + (line.length ? t : 'empty sl-' + shown) + (REV && REV.has(n - 1) ? ' sl-rev' : '') + (fold ? ' sl-gone' : '') + (dual ? ' sl-dual' : '') + (t === 'synopsis' && BEATS && BEATS.has(n - 1) ? ' sl-beat' : '') + (pg && !fold ? ' sl-pg' : ''), attributes: pg && !fold ? { 'data-pg': pg } : {} }));
      if (fold) goneBefore = true; else { blankBefore = !line.length; goneBefore = false; }
      marks.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      let last = -1;
      for (const [a, z, d] of marks) {
        if (a < last && !(a === z && d.spec.widget)) continue;  // overlapping marks (a note inside emphasis): the first one wins; a point widget may sit inside a mark
        deco.add(a, z, d);
        if (d.spec.widget === undefined && !d.spec.class && a < z) hidden.add(a, z, Decoration.replace({}));
        if (a < z) last = z; else last = Math.max(last, a);
      }
      pos = line.to + 1;
    }
  }
  return { deco: deco.finish(), hidden: hidden.finish() };
}
const look = ViewPlugin.fromClass(class {
  constructor(v) { Object.assign(this, build(v)); }
  update(u) { if (u.docChanged || u.viewportChanged || u.selectionSet || u.transactions.some(t => t.effects.some(e => e.is(redraw)))) Object.assign(this, build(u.view)); }
}, {
  decorations: p => p.deco,
  provide: p => EditorView.atomicRanges.of(v => { const x = v.plugin(p); return x ? x.hidden : Decoration.none; }),
});

/* typing at the very start of a marked line goes after the hidden mark, not before it */
const keepMarks = EditorState.transactionFilter.of(tr => {
  if (!tr.docChanged || !tr.isUserEvent('input')) return tr;
  const st = tr.startState;
  let moved = null;
  tr.changes.iterChanges((fa, ta, fb, tb, ins) => {
    if (moved !== null || fa !== ta) return;
    const line = st.doc.lineAt(fa);
    const pre = prefixOf(line.text, typeAt(st, line.number)).length;
    if (pre && fa === line.from) moved = { from: line.from + pre, insert: ins.toString() };
  });
  if (!moved) return tr;
  return { changes: moved, selection: EditorSelection.cursor(moved.from + moved.insert.length), userEvent: 'input.type', scrollIntoView: true };
});

/* ── turning a line into another kind of line ── */
const MARK = { character: '@', scene: '.', act: '# ', transition: '> ', synopsis: '= ', direction: '', dialogue: '', paren: '' };
function setType(view, to) {
  const st = view.state, line = st.doc.lineAt(st.selection.main.head), n = line.number;
  const from = typeAt(st, n), pre = prefixOf(line.text, from).length;
  let body = line.text.slice(pre);
  if (from === 'paren') body = body.replace(/^\(|\)$/g, '');
  const changes = [];
  let text;
  if (to === 'paren') text = '(' + body + ')';
  else text = MARK[to] + body;
  // a direction that would read as something else is forced with !
  if (to === 'direction' && body && classify(['', body, 'x'])[1] !== 'direction') text = '!' + body;
  // everything but a speech needs an empty line above it, and a speech needs the name right above it
  const prev = n > 1 ? st.doc.line(n - 1) : null;
  const inSpeech = to === 'dialogue' || to === 'paren';
  if (!inSpeech && prev && prev.length) changes.push({ from: line.from, insert: '\n' });
  changes.push({ from: line.from, to: line.to, insert: text });
  const caret = line.from + (!inSpeech && prev && prev.length ? 1 : 0) + text.length - (to === 'paren' ? 1 : 0);
  view.dispatch({ changes, selection: EditorSelection.cursor(caret), scrollIntoView: true, userEvent: 'input.type' });
  return true;
}
const CYCLE = ['character', 'direction', 'scene', 'act', 'transition'];
function cycle(view, dir) {
  const st = view.state, n = st.doc.lineAt(st.selection.main.head).number, t = intent(st, n);
  if (t === 'dialogue' || t === 'paren') return setType(view, t === 'paren' ? 'dialogue' : 'paren');
  const i = CYCLE.indexOf(t);
  return setType(view, CYCLE[((i < 0 ? (dir > 0 ? -1 : 0) : i) + dir + CYCLE.length) % CYCLE.length]);
}

function enter(view) {
  const st = view.state, sel = st.selection.main;
  if (!sel.empty) return false;
  const line = st.doc.lineAt(sel.head), n = line.number, t = typeAt(st, n);
  const pre = prefixOf(line.text, t).length, empty = line.length <= pre;
  if (sel.head !== line.to) return false;  // in the middle of a line: an ordinary new line
  const put = (insert, extra = 0) => { view.dispatch({ changes: { from: sel.head, insert }, selection: EditorSelection.cursor(sel.head + insert.length + extra), scrollIntoView: true, userEvent: 'input' }); return true; };
  if (t === 'character') return empty ? setType(view, 'direction') : put('\n');
  if (!line.length) {
    const want = intent(st, n);
    if (want === 'dialogue') {  // an empty speech: the name was a mistake or the speech is over
      view.dispatch({ changes: { from: line.from, insert: '\n' }, selection: EditorSelection.cursor(line.from + 1), scrollIntoView: true, userEvent: 'input' });
      return true;
    }
    return false;
  }
  if (t === 'dialogue' || t === 'paren' || t === 'lyric' || t === 'direction') return put('\n\n@');
  if (t === 'act') return put('\n\n.');
  if (t === 'scene' || t === 'synopsis' || t === 'transition' || t === 'centered' || t === 'pagebreak' || t === 'note') return put('\n\n');
  return false;
}

/* *emphasis* and [[notes]] around the selection (or a pair to type into) */
function wrap(view, a, z = a) {
  view.dispatch(view.state.changeByRange(r => ({
    changes: [{ from: r.from, insert: a }, { from: r.to, insert: z }],
    range: r.empty ? EditorSelection.cursor(r.from + a.length) : EditorSelection.range(r.from + a.length, r.to + a.length),
  })));
  return true;
}

/* names she has used, and places, offered as she types them */
function completions(names) {
  return ctx => {
    const st = ctx.state, line = st.doc.lineAt(ctx.pos), t = typeAt(st, line.number);
    if (t === 'character' && line.text.startsWith('@')) {
      const typed = line.text.slice(1, ctx.pos - line.from);
      if (/[(^]/.test(typed)) return null;
      const here = nameOf(line.text);
      const list = [...new Set(names())].filter(x => x && x !== here);
      if (!list.length) return null;
      return { from: line.from + 1, to: line.to, options: list.map(nm => ({ label: nm, type: 'text', apply: nm })), validFor: /^[^\n(]*$/, filter: true };
    }
    if (t === 'scene' && line.text.startsWith('.')) {
      const places = [...new Set(st.field(typesField).map((x, i) => x === 'scene' && i !== line.number - 1 ? bare(st.doc.line(i + 1).text).toLocaleUpperCase('is') : null).filter(Boolean))];
      if (!places.length || ctx.pos - line.from < 2) return null;
      return { from: line.from + 1, to: line.to, options: places.map(p => ({ label: p, type: 'text' })), filter: true };
    }
    return null;
  };
}

/* ── {props} and {cues}: wrap the word, or drop in the next cue number ── */
function tag(view, kind) {
  const st = view.state, r = st.selection.main;
  if (kind === 'prop') {
    const t = st.sliceDoc(r.from, r.to);
    view.dispatch({ changes: { from: r.from, to: r.to, insert: '{' + t + '}' }, selection: t ? EditorSelection.cursor(r.from + t.length + 2) : EditorSelection.cursor(r.from + 1), userEvent: 'input' });
    return true;
  }
  let max = 0;
  for (const m of st.doc.toString().matchAll(TAG_RE)) { const g = tagOf(m[1]); if (g.kind === 'cue' && g.dept === kind && !g.end) max = Math.max(max, Math.floor(parseFloat(g.num) || 0)); }
  const word = { LX: EN ? 'LX' : 'LJÓS', SQ: EN ? 'SQ' : 'HLJÓÐ', AV: EN ? 'AV' : 'MYND' }[kind];
  const before = r.from > 0 && !/\s/.test(st.sliceDoc(r.from - 1, r.from)) ? ' ' : '';
  const ins = `${before}{${word} ${max + 1}: }`;
  view.dispatch({ changes: { from: r.from, to: r.to, insert: ins }, selection: EditorSelection.cursor(r.from + ins.length - 1), userEvent: 'input' });
  // a new sound cue asks for its sound straight away (she can close the window and choose later)
  if (kind === 'SQ' && ON_SOUND) setTimeout(() => ON_SOUND('SQ' + (max + 1), true));
  return kind + (max + 1);
}

/* ── the editor ── */
export function createEditor({ parent, doc = '', names = () => [], onChange = () => { }, onMove = () => { }, typewriter = false }) {
  const tw = new Compartment();
  let twOn = false;
  // typewriter: the line being written stays in the middle of the screen
  const typewriterExt = on => on ? EditorView.updateListener.of(u => {
    if ((u.selectionSet || u.docChanged) && u.state.selection.main.empty) {
      const pos = u.state.selection.main.head;
      requestAnimationFrame(() => u.view.dispatch({ effects: EditorView.scrollIntoView(pos, { y: 'center' }) }));
    }
  }) : [];
  const keys = [
    { key: 'Enter', run: enter },
    { key: 'Shift-Enter', run: v => { v.dispatch(v.state.replaceSelection('\n'), { scrollIntoView: true, userEvent: 'input' }); return true; } },
    { key: 'Tab', run: v => cycle(v, 1), shift: v => cycle(v, -1) },
    { key: 'Mod-Alt-1', run: v => setType(v, 'scene') }, { key: 'Mod-Alt-2', run: v => setType(v, 'direction') },
    { key: 'Mod-Alt-3', run: v => setType(v, 'character') }, { key: 'Mod-Alt-4', run: v => setType(v, 'dialogue') },
    { key: 'Mod-Alt-5', run: v => setType(v, 'paren') }, { key: 'Mod-Alt-6', run: v => setType(v, 'transition') },
    { key: 'Mod-Alt-7', run: v => setType(v, 'act') }, { key: 'Mod-Alt-8', run: v => setType(v, 'synopsis') },
    { key: 'Mod-i', run: v => wrap(v, '*') }, { key: 'Mod-b', run: v => wrap(v, '**') }, { key: 'Mod-u', run: v => wrap(v, '_') },
    { key: "Mod-'", run: v => wrap(v, '[[', ']]') },
    { key: 'Mod-Shift-o', run: v => tag(v, 'prop') }, { key: 'Mod-Shift-l', run: v => tag(v, 'LX') }, { key: 'Mod-Shift-k', run: v => tag(v, 'SQ') },
    { key: 'Mod-Shift-j', run: () => { if (ON_END) ON_END(); return true; } },
  ];
  const extensions = [
        typesField, look, keepMarks,
        C.history(), drawSelection(), EditorView.lineWrapping,
        A.autocompletion({ override: [completions(names)], icons: false, defaultKeymap: true }),
        Q.search({ top: true }),
        EN ? [] : EditorState.phrases.of({ 'Find': 'Finna', 'Replace': 'Skipta út fyrir', 'next': 'næsta', 'previous': 'fyrri', 'all': 'allt', 'match case': 'há- og lágstafir', 'regexp': 'reglusegð', 'by word': 'heil orð', 'replace': 'skipta', 'replace all': 'skipta öllu', 'close': 'loka', 'current match': 'þetta', 'replaced $ matches': 'skipti $ sinnum', 'replaced match on line $': 'skipti í línu $', 'on line': 'í línu', 'Go to line': 'Fara í línu', 'go': 'fara' }),
        Prec.high(keymap.of(keys)),
        keymap.of([...C.defaultKeymap, ...C.historyKeymap, ...Q.searchKeymap]),
        tw.of(typewriterExt(false)),
        placeholder(EN ? 'Start writing. Enter goes to the next line as in script software, Tab changes what kind of line it is.' : 'Byrjaðu að skrifa. Enter fer í næstu línu eins og í handritaforritum, Tab skiptir um gerð línunnar.'),
        EditorView.contentAttributes.of({ spellcheck: 'true', lang: LANG, autocorrect: 'off', autocapitalize: 'sentences', 'aria-label': EN ? 'Script' : 'Handrit' }),
        EditorView.updateListener.of(u => {
          if (u.docChanged && !u.transactions.some(t => t.annotation(fromDrive))) onChange(u.state.doc.toString(), u);
          if (u.docChanged || u.selectionSet) onMove(currentType(u.state), u.state.doc.lineAt(u.state.selection.main.head).number, u);
        }),
  ];
  const view = new EditorView({ parent, state: EditorState.create({ doc, extensions }) });
  return {
    view,
    setType: t => { setType(view, t); view.focus(); },
    /** another script: a fresh undo history, the cursor at the top */
    load: text => { view.setState(EditorState.create({ doc: text, extensions })); if (twOn) view.dispatch({ effects: tw.reconfigure(typewriterExt(true)) }); },
    replaceAll: text => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }),
    /** the same script, changed on another computer */
    setQuietly: text => {
      const old = view.state.doc.toString();
      if (old === text) return;
      let a = 0; while (a < old.length && a < text.length && old[a] === text[a]) a++;
      let z = 0; while (z < old.length - a && z < text.length - a && old[old.length - 1 - z] === text[text.length - 1 - z]) z++;
      view.dispatch({ changes: { from: a, to: old.length - z, insert: text.slice(a, text.length - z) }, annotations: [fromDrive.of(true), S.Transaction.addToHistory.of(false)] });
    },
    goto: lineNo => {
      const l = view.state.doc.line(Math.min(Math.max(1, lineNo), view.state.doc.lines));
      view.dispatch({ selection: EditorSelection.cursor(l.to), effects: EditorView.scrollIntoView(l.from, { y: 'start', yMargin: 80 }) });
      view.focus();
    },
    typewriter: on => { twOn = on; view.dispatch({ effects: tw.reconfigure(typewriterExt(on)) }); },
    types: () => view.state.field(typesField),
    /** show or hide kinds of marks in the script (nothing is removed from it) */
    hide: kinds => { HIDE = new Set(kinds || []); view.dispatch({ effects: redraw.of(null) }); },
    wrap: (a, z) => { wrap(view, a, z); view.focus(); },
    tag: kind => { const k = tag(view, kind); view.focus(); return k; },
    /** sound cues: their labels, and what a click on the ♪ chip does */
    sounds: (labels, onSound, onEnd) => { SOUNDS = labels || {}; if (onSound) ON_SOUND = onSound; if (onEnd) ON_END = onEnd; view.dispatch({ effects: redraw.of(null) }); },
    /** the sound cues before the cursor that have not ended yet there (newest first) */
    openSounds: () => {
      const st = view.state, at = st.selection.main.from, open = [];
      for (const m of st.doc.toString().matchAll(TAG_RE)) {
        if (m.index >= at) break;
        const g = tagOf(m[1]); if (g.kind !== 'cue' || g.dept !== 'SQ' || !g.num) continue;
        const k = 'SQ' + g.num, i = open.indexOf(k);
        if (i >= 0) open.splice(i, 1);
        if (!g.end) open.push(k);
      }
      return open.reverse();
    },
    /** put {HLJÓÐ 2 ÚT} at the cursor */
    endSound: key => {
      const st = view.state, r = st.selection.main;
      const before = r.from > 0 && !/\s/.test(st.sliceDoc(r.from - 1, r.from)) ? ' ' : '';
      const ins = `${before}{${EN ? 'SQ' : 'HLJÓÐ'} ${key.slice(2)} ${EN ? 'OUT' : 'ÚT'}}`;
      view.dispatch({ changes: { from: r.from, to: r.to, insert: ins }, selection: EditorSelection.cursor(r.from + ins.length), userEvent: 'input' });
      view.focus();
    },
    /** take {HLJÓÐ 2 ÚT} out again */
    dropEnd: key => {
      const doc = view.state.doc.toString(), changes = [];
      for (const m of doc.matchAll(TAG_RE)) { const g = tagOf(m[1]); if (g.end && 'SQ' + g.num === key) { const sp = m.index > 0 && doc[m.index - 1] === ' ' ? 1 : 0; changes.push({ from: m.index - sp, to: m.index + m[0].length }); } }
      if (changes.length) view.dispatch({ changes, userEvent: 'delete' });
    },
    /** write what a cue is into an empty {HLJÓÐ 3: } (the sound's name), so the script says it too */
    noteCue: (key, note) => {
      const doc = view.state.doc.toString();
      for (const m of doc.matchAll(TAG_RE)) {
        const g = tagOf(m[1]);
        if (g.kind !== 'cue' || g.end || g.dept + g.num !== key || g.note) continue;
        const inner = m[1].replace(/\s*$/, '') + ' ' + note;
        view.dispatch({ changes: { from: m.index + 1, to: m.index + 1 + m[1].length, insert: inner.replace(/:\s+/, ': ') }, userEvent: 'input' });
        return;
      }
    },
    /** the lines to mark as changed since a revision (a Set of 0-based line numbers, or null) */
    revision: set => { REV = set; view.dispatch({ effects: redraw.of(null) }); },
    /** printed pages and scene numbers, to show in the margin (Maps of 0-based line → label, or null) */
    paging: (pages, nums, beats) => { PG = pages; SNO = nums; BEATS = beats || null; view.dispatch({ effects: redraw.of(null) }); },
    /** the find-and-replace bar */
    find: () => { Q.openSearchPanel(view); return true; },
    /** two speaking at once: the speech the cursor is in gets (or loses) the ^ that sets it beside the one before */
    dual: () => {
      const st = view.state, types = st.field(typesField); let n = st.doc.lineAt(st.selection.main.head).number;
      while (n > 1 && ['dialogue', 'paren', 'lyric', 'note'].includes(types[n - 1])) n--;
      if (types[n - 1] !== 'character') return false;
      const line = st.doc.line(n), m = line.text.match(/\s*\^\s*$/);
      view.dispatch(m ? { changes: { from: line.from + m.index, to: line.to } } : { changes: { from: line.to, insert: ' ^' } });
      return true;
    },
  };
}
