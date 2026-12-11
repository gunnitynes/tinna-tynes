/* Baksviðs — Final Draft files (.fdx): the XML Final Draft writes and reads, both ways.
   Out: every line as a Final Draft paragraph (Scene Heading, Action, Character, Parenthetical, Dialogue, Transition;
   an act, centred text and songs as General paragraphs set the way they look), the title page, scene numbers,
   the scene's synopsis as its summary, two speaking at once as DualDialogue, bold / italic / underline.
   Light and sound cues and her own [[notes]] stay out (they live in Baksviðs and in the .fountain file).
   In: the same, back to the script's own marks. */
import { classify, nameOf, sceneNumbers, SCENE_NO_RE, prefixOf } from './fountain.js?v=20261211r';
import { runsOf } from './layout.js?v=20261211r';

const x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const style = r => [r.b && 'Bold', r.i && 'Italic', r.u && 'Underline'].filter(Boolean).join('+');
const texts = (runs, base = '') => (runs.length ? runs : [{ t: '' }]).map(r => { const st = [base, style(r)].filter(Boolean).join('+'); return `<Text${st ? ` Style="${st}"` : ''}>${x(r.t)}</Text>`; }).join('');
const para = (type, runs, attr = '', base = '', inner = '') => `    <Paragraph Type="${type}"${attr}>${inner}${texts(runs, base)}</Paragraph>`;

/** the script → an .fdx file (a string) */
export function toFDX(text, meta = {}, { sceneNums = false } = {}) {
  const lines = text.split('\n'), types = classify(lines), nums = sceneNums ? sceneNumbers(lines, types) : null;
  const out = []; let newPage = false;
  const np = () => { const a = newPage ? ' StartsNewPage="Yes"' : ''; newPage = false; return a; };
  const speech = (i) => {
    const ps = [para('Character', runsOf(lines[i].replace(/^@/, '').replace(/\^\s*$/, '').trim(), { upper: true }), np())];
    let j = i + 1;
    for (; j < lines.length && ['paren', 'dialogue', 'lyric', 'note'].includes(types[j]); j++) {
      if (types[j] === 'note') continue;
      if (types[j] === 'paren') ps.push(para('Parenthetical', runsOf(lines[j])));
      else ps.push(para('Dialogue', runsOf(lines[j].replace(/^\s*~\s*/, '')), '', types[j] === 'lyric' ? 'Italic' : ''));
    }
    return [ps, j - 1];
  };
  for (let i = 0; i < lines.length; i++) {
    const t = types[i], l = lines[i], v = l.slice(prefixOf(l, t).length);
    if (t === 'blank' || t === 'note' || t === 'boneyard') continue;
    if (t === 'pagebreak') { newPage = true; continue; }
    if (t === 'synopsis') continue;   // it goes with its scene heading, below
    if (t === 'character') {
      const [ps, end] = speech(i);
      // the next speech stands beside this one (^): both in one DualDialogue
      let k = end + 1; while (k < lines.length && types[k] === 'blank') k++;
      if (types[k] === 'character' && /\^\s*$/.test(lines[k])) {
        const [ps2, end2] = speech(k);
        out.push(`    <Paragraph><DualDialogue>\n${[...ps, ...ps2].map(p => '  ' + p).join('\n')}\n    </DualDialogue></Paragraph>`);
        i = end2;
      } else { out.push(...ps); i = end; }
      continue;
    }
    if (t === 'scene') {
      let syn = ''; for (let k = i + 1; k < lines.length && types[k] !== 'scene' && types[k] !== 'act'; k++) if (types[k] === 'synopsis') { syn = lines[k].replace(/^\s*=\s*/, ''); break; }
      const no = nums && nums.get(i);
      const props = syn ? `<SceneProperties><Summary><Paragraph><Text>${x(syn)}</Text></Paragraph></Summary></SceneProperties>` : '';
      out.push(para('Scene Heading', runsOf(v.replace(SCENE_NO_RE, ''), { upper: true }), (no ? ` Number="${x(no)}"` : '') + np(), '', props));
    }
    else if (t === 'act') out.push(para('General', runsOf(v, { upper: true }), ' Alignment="Center"' + np(), 'Bold+Underline'));
    else if (t === 'direction') out.push(para('Action', runsOf(v), np()));
    else if (t === 'transition') out.push(para('Transition', runsOf(v, { upper: true }), np()));
    else if (t === 'centered') out.push(para('Action', runsOf(l.trim().replace(/^>\s*|\s*<$/g, '')), ' Alignment="Center"' + np()));
    else if (t === 'lyric') out.push(para('Action', runsOf(v), np(), 'Italic'));
    else out.push(para('Action', runsOf(l), np()));
  }
  const tp = [];
  const c = (s, al = 'Center') => tp.push(`    <Paragraph Alignment="${al}" Type="Action"><Text>${x(s)}</Text></Paragraph>`);
  if (meta.title) { for (let k = 0; k < 14; k++) c(''); c(String(meta.title)); c(''); }
  if (meta.credit || meta.author) { c(meta.credit || 'Höfundur'); c(''); }
  String(meta.author || '').split('\n').filter(Boolean).forEach(a => c(a));
  if (meta.source) { c(''); String(meta.source).split('\n').forEach(a => c(a)); }
  if (meta.contact || meta.draft) { for (let k = 0; k < 12; k++) c(''); }
  String(meta.draft || '').split('\n').filter(Boolean).forEach(a => c(a, 'Right'));
  String(meta.contact || '').split('\n').filter(Boolean).forEach(a => c(a, 'Left'));
  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <Content>
${out.join('\n')}
  </Content>
  <TitlePage>
    <Content>
${tp.join('\n')}
    </Content>
  </TitlePage>
</FinalDraft>
`;
}

/** an .fdx file → { text, meta } in the script's own marks */
export function fromFDX(xml) {
  const doc = new DOMParser().parseFromString(String(xml), 'application/xml');
  if (doc.querySelector('parsererror') || !doc.querySelector('FinalDraft')) throw new Error('not fdx');
  const md = el => [...el.querySelectorAll(':scope > Text')].map(t => {
    let s = t.textContent || ''; const st = t.getAttribute('Style') || '';
    if (!s.trim()) return s;
    const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0]; s = s.trim();
    if (/Underline/.test(st)) s = '_' + s + '_';
    if (/Bold/.test(st) && /Italic/.test(st)) s = '***' + s + '***'; else if (/Bold/.test(st)) s = '**' + s + '**'; else if (/Italic/.test(st)) s = '*' + s + '*';
    return lead + s + tail;
  }).join('');
  const plain = el => [...el.querySelectorAll(':scope > Text')].map(t => t.textContent).join('').trim();
  const out = [];
  const blank = () => { if (out.length && out[out.length - 1] !== '') out.push(''); };
  let inSpeech = false, dualSecond = false;
  const walk = (p) => {
    const dd = p.querySelector(':scope > DualDialogue');
    if (dd) { let first = true; [...dd.querySelectorAll(':scope > Paragraph')].forEach(q => { if (q.getAttribute('Type') === 'Character') { dualSecond = !first; first = false; } walk(q); }); dualSecond = false; return; }
    const type = p.getAttribute('Type') || 'Action', al = p.getAttribute('Alignment') || '';
    const raw = plain(p), txt = md(p);
    if (p.getAttribute('StartsNewPage') === 'Yes') { blank(); out.push('==='); }
    if (type === 'Character') { blank(); out.push('@' + raw.toLocaleUpperCase('is') + (dualSecond ? ' ^' : '')); inSpeech = true; return; }
    if (inSpeech && (type === 'Dialogue' || type === 'Parenthetical' || type === 'Lyrics')) {
      if (type === 'Parenthetical') out.push(/^\(.*\)$/.test(raw) ? raw : `(${raw})`);
      else out.push((type === 'Lyrics' ? '~' : '') + txt.trim());
      return;
    }
    inSpeech = false;
    if (!raw) return;
    blank();
    if (type === 'Scene Heading') {
      const no = p.getAttribute('Number');
      out.push('.' + raw.toLocaleUpperCase('is') + (no ? ` #${no}#` : ''));
      const sum = p.querySelector('SceneProperties Summary');
      if (sum && sum.textContent.trim()) { out.push(''); out.push('= ' + sum.textContent.trim().replace(/\s+/g, ' ')); }
    }
    else if (type === 'Transition') out.push('> ' + raw.toLocaleUpperCase('is'));
    else if (/^(New Act|End of Act|Act Break)$/i.test(type) || (type === 'General' && al === 'Center' && raw === raw.toLocaleUpperCase('is'))) out.push('# ' + raw);
    else if (al === 'Center') out.push('>' + txt.trim() + '<');
    else if (type === 'Lyrics') out.push('~' + txt.trim());
    else out.push('!' + txt.trim());   // Action, General, Shot, Cast List …: a direction, kept one even if it is in capitals
  };
  doc.querySelectorAll('FinalDraft > Content > Paragraph').forEach(walk);
  // the title page: the first centred lines are the title, by, the author; right is the draft, left the contact
  const meta = {};
  const tps = [...doc.querySelectorAll('TitlePage Paragraph')].map(p => ({ t: plain(p), al: p.getAttribute('Alignment') || 'Left' })).filter(p => p.t);
  const mid = tps.filter(p => p.al === 'Center').map(p => p.t);
  if (mid.length) { meta.title = mid[0]; const by = mid.findIndex((s, k) => k > 0 && /^(eftir|by|written by|skrifað af)$/i.test(s)); if (by > 0) { meta.credit = mid[by]; meta.author = mid.slice(by + 1).join('\n'); } else if (mid[1]) meta.author = mid.slice(1).join('\n'); }
  const right = tps.filter(p => p.al === 'Right').map(p => p.t), left = tps.filter(p => p.al === 'Left').map(p => p.t);
  if (right.length) meta.draft = right.join('\n'); if (left.length) meta.contact = left.join('\n');
  // directions that do not need the ! (not in capitals, not looking like a name) lose it, so the file reads as she would write it
  const lines = out.map(l => l.startsWith('!') && !/^\s*$/.test(l.slice(1)) && l.slice(1) !== l.slice(1).toLocaleUpperCase('is') && !/^[.#=>~@]/.test(l.slice(1)) ? l.slice(1) : l);
  return { text: lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/\s+$/, '') + '\n', meta };
}
export const fdxName = nameOf;
