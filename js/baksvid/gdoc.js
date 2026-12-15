/* Baksviðs ↔ Google Docs: the play as a Google Doc for a reader to comment on, and their comments back.
   send()   makes a Google Doc of the script in her Baksviðs folder (Drive turns the HTML into a Doc).
            She shares it from Google Docs herself, with whoever she wants; the studio never shares anything.
   fetch()  reads the comments on that Doc (the studio made it, so drive.file lets it see them).
   place()  finds the line each comment was made on, by the words the reader marked, and puts the
            comment in the script as a [[note]] at the end of that line: it never prints, and she
            deletes it when she is done with it. A comment whose words are not in the script any more
            goes at the end, so nothing is lost. Each comment comes in once (sc.gdoc.seen).
   Kept on the script: sc.gdoc = { id, name, at, seen: [comment id] } — it goes to Drive with the work. */
import * as F from './fountain.js?v=20261215a';

const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
const DOC = 'application/vnd.google-apps.document';
export const docUrl = id => `https://docs.google.com/document/d/${id}/edit`;

/* Google Docs keeps inline styles when it turns HTML into a Doc, not classes: so each kind of line gets its own */
const STYLE = {
  'pp-title': 'text-align:center;margin:0 0 24pt',
  'pp-cast': 'margin:0 0 24pt',
  'pp-act': 'text-align:center;font-size:15pt;font-weight:bold;text-transform:uppercase;margin:24pt 0 12pt',
  'pp-scene': 'font-size:12pt;font-weight:bold;text-transform:uppercase;margin:18pt 0 6pt',
  'pp-char': 'font-weight:bold;text-transform:uppercase;margin:10pt 0 0',
  'pp-line': 'margin:0 0 0 36pt',
  'pp-paren': 'font-style:italic;margin:0 0 0 36pt',
  'pp-lyric': 'font-style:italic;margin:0 0 0 36pt',
  'pp-dir': 'font-style:italic;margin:8pt 0 0 72pt;color:#444444',
  'pp-trans': 'text-align:right;text-transform:uppercase;margin:8pt 0',
  'pp-center': 'text-align:center;margin:8pt 0',
};
export function docHTML(sc, { castList = [] } = {}) {
  const meta = { ...(sc.meta || {}), title: (sc.meta && sc.meta.title) || sc.title || '' };
  let body = F.toHTML(sc.text || '', meta, { castList });
  body = body.replace(/class="([^"]*)"/g, (_, c) => { const k = c.split(' ').find(x => STYLE[x]); return k ? `style="${STYLE[k]}"` : ''; })
    .replace(/<div [^>]*>|<\/div>|<section[^>]*>|<\/section>/g, '')
    .replace(/<span style="[^"]*">\d+<\/span>|<span\s*>[^<]*<\/span>/g, '');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${(sc.title || '').replace(/</g, '&lt;')}</title></head><body style="font-family:'Courier Prime',Courier,monospace;font-size:12pt">${body}</body></html>`;
}

/** a new Google Doc of the script in `parent` (her Baksviðs folder). api.gapi(url, opt) is a Google call with her pass. */
export async function send(api, sc, { parent, name, castList } = {}) {
  const meta = { name, mimeType: DOC, ...(parent ? { parents: [parent] } : {}), appProperties: { baksvid: 'doc', work: sc.id } };
  const b = 'bs' + Math.random().toString(36).slice(2);
  const payload = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n${docHTML(sc, { castList })}\r\n--${b}--`;
  const r = await api.gapi(`${UP}/files?uploadType=multipart&fields=id,name`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: payload });
  if (!r.ok) throw new Error('Docs ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return r.json();
}

/** every comment on the Doc, with its replies: [{ id, who, text, quote, replies:[{who,text}], resolved, at }]. null when the Doc is gone. */
export async function fetchComments(api, id) {
  const out = []; let page = '';
  const fields = 'nextPageToken,comments(id,content,quotedFileContent,author(displayName),resolved,deleted,createdTime,replies(content,author(displayName),deleted))';
  do {
    const r = await api.gapi(`${API}/files/${id}/comments?pageSize=100&fields=${encodeURIComponent(fields)}${page ? '&pageToken=' + page : ''}`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Docs ' + r.status + ': ' + (await r.text()).slice(0, 200));
    const j = await r.json();
    for (const c of j.comments || []) if (!c.deleted) out.push({
      id: c.id, who: (c.author && c.author.displayName) || '', text: (c.content || '').trim(),
      quote: (c.quotedFileContent && c.quotedFileContent.value) || '', resolved: !!c.resolved, at: c.createdTime || '',
      replies: (c.replies || []).filter(x => !x.deleted && (x.content || '').trim()).map(x => ({ who: (x.author && x.author.displayName) || '', text: x.content.trim() })),
    });
    page = j.nextPageToken || '';
  } while (page);
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

const norm = s => String(s || '').toLocaleLowerCase('is').replace(/&[a-z]+;/g, ' ').replace(/[“”„"'’‘]/g, '').replace(/\s+/g, ' ').trim();
/** the line a quote is from: the first whole-line match, else the first line containing it (or its first piece), else -1 */
export function lineFor(lines, types, quote) {
  const parts = String(quote || '').split(/\n+/).map(norm).filter(Boolean);
  if (!parts.length) return -1;
  const skip = new Set(['note', 'boneyard', 'blank', 'pagebreak']);
  const txt = lines.map((l, i) => skip.has(types[i]) ? '' : norm(F.bare(l)));
  for (const q of parts) { const i = txt.findIndex(t => t && t === q); if (i >= 0) return i; }
  for (const q of parts) { const i = txt.findIndex(t => t && t.includes(q)); if (i >= 0) return i; }
  // a quote that runs over two lines of the script: its start
  const q = parts[0].slice(0, 24);
  return q.length >= 8 ? txt.findIndex(t => t && t.includes(q)) : -1;
}
/** a comment as a [[note]]: who said it, what, and the replies */
export const noteOf = (c, L) => '[[' + [`${c.who || L('Lesandi', 'Reader')}: ${c.text}`, ...c.replies.map(r => `${r.who || L('Svar', 'Reply')}: ${r.text}`)].join(' — ').replace(/\]\]/g, '] ]').replace(/\s*\n\s*/g, ' ') + ']]';

/**
 * where the new comments go: [{ c, line, note }] (line -1: not found, goes at the end).
 * `seen`: the comment ids already brought in.
 */
export function place(text, comments, seen, L) {
  const lines = text.split('\n'), types = F.classify(lines), old = new Set(seen || []);
  return comments.filter(c => !old.has(c.id) && c.text).map(c => ({ c, line: lineFor(lines, types, c.quote), note: noteOf(c, L) }));
}
/** the script with the notes in it. A speech or a direction gets the note at the end of the line; a name,
    a (parenthetical), a transition or a centred line keeps its shape, so the note goes on a line of its own
    just under it (a line that is only a note never breaks a speech). Comments whose words were not found
    go in a block at the end. Each placed comment gets p.at, the 0-based line it is on afterwards. */
export function applyNotes(text, placed, L) {
  const lines = text.split('\n'), types = F.classify(lines), lost = [];
  const inline = new Set(['dialogue', 'direction', 'scene', 'act', 'lyric', 'synopsis']);
  const own = new Map();   // line → notes that go on lines of their own under it
  for (const p of placed) {
    if (p.line < 0 || p.line >= lines.length) { lost.push(p); continue; }
    if (inline.has(types[p.line])) lines[p.line] = lines[p.line].replace(/\s*$/, '') + ' ' + p.note;
    else own.set(p.line, [...(own.get(p.line) || []), p]);
  }
  const out = [], at = new Map();
  lines.forEach((l, i) => {
    at.set(i, out.length); out.push(l);
    for (const p of own.get(i) || []) { p.at = out.length; out.push(p.note); }
  });
  for (const p of placed) if (p.line >= 0 && p.at == null) p.at = at.get(p.line);
  let res = out.join('\n');
  if (lost.length) {
    res = res.replace(/\s*$/, '') + '\n\n[[' + L('Úr Google Docs, orðin fundust ekki í handritinu:', 'From Google Docs, the words were not found in the script:') + ']]';
    for (const p of lost) { p.at = res.split('\n').length; res += '\n' + (p.c.quote ? `[[„${p.c.quote.replace(/\s+/g, ' ').replace(/\]\]/g, '] ]').slice(0, 80)}“]] ` : '') + p.note; }
    res += '\n';
  }
  return res;
}
