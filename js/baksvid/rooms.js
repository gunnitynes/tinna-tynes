/* Baksviðs — the rooms beside the script:
   Hugmyndir  the idea box: a line, a photo, a voice memo, from the phone or the desk; tied to a work
              or to nothing yet. #orð in the text become tags. The drawer (Skúffan) keeps what is not
              ready to be thrown away.
   Útlit      boards of looks — set, costume, light: pictures (dragged in, pasted, from the camera),
              links, notes and colours; each picture's colours are read and the board's own palette
              is drawn from all of them.
   Dagbók     the process diary, one page a day, per work (or for nothing in particular). */
import { $, $$, h, fill, when, dialog, grow, today, dayName, dateLong, L, EN, LANG, help } from './ui.js?v=20261217a';
import { items, media, uid } from './store.js?v=20261217a';
import * as M from './media.js?v=20261217a';
import { drawQuestion, transcribe, hasKey, pictureQuestions } from './ask.js?v=20261217a';

export const ROOMS = EN ? { handrit: 'Script', hugmyndir: 'Ideas', utlit: 'Looks', hljod: 'Sounds', dagbok: 'Diary', umsoknir: 'Submissions' } : { handrit: 'Handrit', hugmyndir: 'Hugmyndir', utlit: 'Útlit', hljod: 'Hljóð', dagbok: 'Dagbók', umsoknir: 'Umsóknir' };
// what a board is about is kept in Icelandic (so it is the same on every computer) and shown in her language
const KINDS = ['Leikmynd', 'Búningar', 'Ljós', 'Hljóð', 'Leikmunir', 'Annað'];
const KL = k => EN ? ({ Leikmynd: 'Set', Búningar: 'Costumes', Ljós: 'Light', Hljóð: 'Sound', Leikmunir: 'Props', Annað: 'Other' })[k] || k : k;
const TAG = /(^|\s)#([\p{L}\d_-]{2,})/gu;
const tagsOf = t => [...String(t || '').matchAll(TAG)].map(m => m[2].toLocaleLowerCase('is'));

/** ctx: { works(): [{id,title}], openWork(id), changed(), forget(id, mediaIds) } */
export function createRooms(ctx) {
  let room = 'handrit', IT = [];
  const S = { f: 'all', q: '', board: null, dwork: undefined, sf: 'all' };   // what each room is looking at
  const timers = new Map();

  const load = async () => { IT = await items.all(); };
  const live = kind => IT.filter(i => i.kind === kind && !i.trashed);
  const title = id => (ctx.works().find(w => w.id === id) || {}).title || '';

  async function put(it, { quiet = false } = {}) {
    it.updated = Date.now();
    await items.put(it);
    const i = IT.findIndex(x => x.id === it.id); if (i >= 0) IT[i] = it; else IT.unshift(it);
    ctx.changed();
    if (!quiet) renderSide();
  }
  // typing: saved half a second after the last key
  const later = it => { clearTimeout(timers.get(it.id)); timers.set(it.id, setTimeout(() => put(it, { quiet: true }), 500)); };
  const flush = () => { for (const [id, t] of timers) { clearTimeout(t); const it = IT.find(x => x.id === id); if (it) put(it, { quiet: true }); } timers.clear(); };
  addEventListener('beforeunload', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  const workSelect = (value, onchange, none = L('Ekkert verk', 'No work')) => h('select', { class: 'bs-sel', onchange: e => onchange(e.target.value || null) },
    h('option', { value: '' }, none), ...ctx.works().map(w => h('option', { value: w.id, selected: w.id === value }, w.title || L('Án titils', 'Untitled'))));

  /* pictures: in through the button, a drop, or a paste */
  let reading = Promise.resolve();
  function takeImages(files, done) { const p = readImages(files, done); reading = reading.then(() => p); return p; }
  async function readImages(files, done) {
    const out = [];
    for (const f of [...files].filter(f => /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name))) {
      try { out.push(await M.addImage(f)); } catch (e) { alert(e.message); }
    }
    if (out.length) done(out);
  }
  const picker = (done, multiple = true) => {
    const i = h('input', { type: 'file', accept: 'image/*', multiple, hidden: true, onchange: () => { takeImages(i.files, done); i.remove(); } });
    document.body.append(i); i.click();
  };
  async function thumb(id, cls = 'bs-thumb', onclick) {
    const img = h('img', { class: cls, alt: '', loading: 'lazy', decoding: 'async' });
    img.src = await M.url(id);
    if (onclick) { img.addEventListener('click', onclick); img.style.cursor = 'zoom-in'; }
    return img;
  }
  async function lightbox(id, extra = [], about = '') {
    const m = await M.meta(id) || {};
    // the dramaturg looks at the picture with her: questions only, kept as ideas if she wants
    const askBox = h('div', { class: 'bs-light__ask' });
    if (hasKey()) askBox.append(h('button', { class: 'bs-btn', type: 'button', onclick: async e => {
      e.target.disabled = true; fill(askBox, h('p', { class: 'bs-ask__wait mono' }, L('Gemini horfir …', 'Gemini is looking …')));
      try {
        const full = await media.get(id);
        const w = ctx.works().find(x => x.id === ctx.current());
        const qs = await pictureQuestions({ play: (w && w.title) || '', blob: full.blob, about });
        fill(askBox, qs.length ? h('ol', { class: 'bs-qs' }, ...qs.map(q => h('li', {}, h('span', {}, q), h('button', { class: 'bs-link', type: 'button', onclick: async ev => { await put({ id: uid(), kind: 'idea', text: q + L(' #spurning', ' #question'), media: [id], work: ctx.current() || null, created: Date.now() }); ev.target.textContent = L('Geymt ✓', 'Kept ✓'); ev.target.disabled = true; } }, L('Geyma', 'Keep'))))) : h('p', { class: 'bs-hint' }, L('Engin spurning kom til baka.', 'No question came back.')));
      } catch (err) { fill(askBox, h('p', { class: 'bs-ask__err' }, err.message)); }
    } }, L('Spyrja um myndina', 'Ask about the picture')));
    const sw = (m.colors || []).map(c => h('button', { class: 'bs-swatch', type: 'button', title: c + L(' — afrita', ' — copy'), style: `background:${c}`, onclick: e => { navigator.clipboard && navigator.clipboard.writeText(c); e.currentTarget.dataset.copied = '✓'; } }, h('span', { class: 'mono' }, c)));
    const d = dialog('', [h('img', { class: 'bs-light__img', src: await M.url(id), alt: '' }), sw.length ? h('div', { class: 'bs-swatches' }, ...sw) : null, ...extra, askBox], [], 'bs-light');
    return d;
  }

  /* ═════════ Hugmyndir ═════════ */
  let pend = { media: [], audio: null, rec: null, timer: null };
  function capture() {
    const t = grow(h('textarea', { class: 'bs-capture__t', rows: 2, placeholder: L('Hvað datt þér í hug?', 'What came to mind?'), spellcheck: 'true', lang: LANG,
      onkeydown: e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); keep(); } } }));
    const strip = h('div', { class: 'bs-capture__strip' });
    let work = S.f.startsWith('w:') ? S.f.slice(2) : null;
    const showPend = async () => fill(strip, ...(await Promise.all(pend.media.map(async m => h('span', { class: 'bs-pend' }, await thumb(m.id),
      h('button', { type: 'button', class: 'bs-pend__x', 'aria-label': L('Taka út', 'Take out'), onclick: () => { pend.media = pend.media.filter(x => x !== m); showPend(); } }, '✕'))))),
      pend.audio ? h('span', { class: 'bs-pend bs-pend--audio' }, h('audio', { controls: true, src: URL.createObjectURL(pend.audio.blob) }),
        h('button', { type: 'button', class: 'bs-pend__x', 'aria-label': L('Taka upptökuna út', 'Take the recording out'), onclick: () => { pend.audio = null; showPend(); } }, '✕')) : null);
    const mic = h('button', { class: 'bs-tool', type: 'button', title: L('Taka upp rödd', 'Record your voice'), hidden: !M.canRecord(), onclick: async () => {
      if (pend.rec) {
        const r = await pend.rec.stop(); clearInterval(pend.timer); pend.rec = null;
        mic.classList.remove('is-rec'); mic.lastChild.textContent = L('Rödd', 'Voice');
        const a = await M.addAudio(r.blob, 'hugmynd-' + today()); pend.audio = { id: a.id, blob: r.blob }; showPend();
        return;
      }
      try {
        const before = t.value.replace(/\s*$/, '');
        pend.rec = await M.record({ onText: s => { t.value = (before ? before + '\n' : '') + s; t.dispatchEvent(new Event('input')); } });
        mic.classList.add('is-rec');
        pend.timer = setInterval(() => { mic.lastChild.textContent = '■ ' + pend.rec.seconds() + ' s'; }, 500);
      } catch { alert(L('Fékk ekki aðgang að hljóðnemanum.', 'Could not get the microphone.')); }
    } }, icon('mic'), h('span', {}, L('Rödd', 'Voice')));
    async function keep() {
      if (pend.rec) return;
      await reading;   // a picture still being read comes along
      const text = t.value.trim();
      if (!text && !pend.media.length && !pend.audio) return t.focus();
      const it = { id: uid(), kind: 'idea', text, media: pend.media.map(m => m.id), audio: pend.audio && pend.audio.id, work, created: Date.now() };
      pend = { media: [], audio: null };
      await put(it); t.value = ''; t.dispatchEvent(new Event('input')); showPend(); renderIdeas(); t.focus();
    }
    const form = h('div', { class: 'bs-capture' }, t, strip,
      h('div', { class: 'bs-capture__row' },
        h('button', { class: 'bs-tool', type: 'button', title: L('Mynd eða ljósmynd', 'Picture or photo'), onclick: () => picker(ms => { pend.media.push(...ms); showPend(); }) }, icon('photo'), h('span', {}, L('Mynd', 'Picture'))),
        mic,
        h('button', { class: 'bs-tool', type: 'button', title: L('Spurning úr stokknum, þegar ekkert kemur', 'A question from the deck, for when nothing comes'), onclick: () => { const q = drawQuestion(); t.value = (t.value ? t.value.replace(/\s*$/, '') + '\n' : '') + q + ' '; t.dispatchEvent(new Event('input')); t.focus(); } }, icon('q'), h('span', {}, L('Spurning', 'Question'))),
        workSelect(work, v => { work = v; }),
        h('button', { class: 'bs-btn is-main', type: 'button', onclick: keep, title: '⌘ Enter' }, L('Geyma', 'Keep'))));
    form.addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); takeImages(f, ms => { pend.media.push(...ms); showPend(); }); } });
    showPend();
    return form;
  }

  function ideaCard(it) {
    const t = grow(h('textarea', { class: 'bs-idea__t', rows: 1, spellcheck: 'true', lang: LANG, placeholder: '…', oninput: e => { it.text = e.target.value; later(it); } }, it.text || ''));
    const pics = h('div', { class: 'bs-idea__pics' });
    (it.media || []).forEach(async id => pics.append(await thumb(id, 'bs-thumb', () => lightbox(id, [h('button', { class: 'bs-link is-bad', type: 'button', onclick: e => { it.media = it.media.filter(x => x !== id); put(it); e.target.closest('dialog').close(); renderIdeas(); } }, L('Taka myndina úr hugmyndinni', 'Take the picture out of the idea'))]))));
    const audio = h('div', { class: 'bs-idea__audio' });
    if (it.audio) M.url(it.audio).then(u => { if (u) audio.append(h('audio', { controls: true, preload: 'none', src: u })); });
    const tags = tagsOf(it.text);
    return h('article', { class: 'bs-idea' + (it.pinned ? ' is-pinned' : '') + (it.drawer ? ' is-drawer' : '') },
      pics, audio, t,
      it.audio && !(it.text || '').trim() && hasKey() ? h('button', { class: 'bs-link', type: 'button', onclick: async e => {
        e.target.textContent = L('Skrifa upp…', 'Writing out…');
        try { const m = await import('./store.js?v=20261217a').then(s => s.media.get(it.audio)); it.text = await transcribe(m.blob); t.value = it.text; t.dispatchEvent(new Event('input')); put(it); }
        catch (err) { alert(err.message); } e.target.remove();
      } }, L('Skrifa upptökuna upp', 'Write out the recording')) : null,
      h('footer', {},
        h('span', { class: 'mono bs-idea__when' }, when(it.created)),
        tags.length ? h('span', { class: 'bs-idea__tags' }, ...tags.map(g => h('button', { class: 'bs-tag', type: 'button', onclick: () => { S.f = '#' + g; renderRoom(); } }, '#' + g))) : null,
        workSelect(it.work, v => { it.work = v; put(it); }, '—'),
        h('span', { class: 'bs-idea__acts' },
          h('button', { class: 'bs-mini' + (it.pinned ? ' is-on' : ''), type: 'button', title: it.pinned ? L('Losa', 'Unpin') : L('Festa efst', 'Pin to the top'), onclick: () => { it.pinned = !it.pinned; put(it); renderIdeas(); } }, icon('pin')),
          h('button', { class: 'bs-mini' + (it.drawer ? ' is-on' : ''), type: 'button', title: it.drawer ? L('Úr skúffunni', 'Out of the drawer') : L('Í skúffuna (ekki tilbúið, ekki hent)', 'Into the drawer (not ready, not thrown away)'), onclick: () => { it.drawer = !it.drawer; put(it); renderIdeas(); } }, icon('drawer')),
          h('button', { class: 'bs-mini', type: 'button', title: L('Henda (í ruslafötuna)', 'Throw away (into the bin)'), onclick: () => { it.trashed = true; put(it); renderIdeas(); } }, icon('trash')))));
  }

  function ideaList() {
    const q = S.q.trim().toLocaleLowerCase('is');
    let list = IT.filter(i => i.kind === 'idea');
    if (S.f === 'bin') list = list.filter(i => i.trashed);
    else {
      list = list.filter(i => !i.trashed);
      if (S.f === 'drawer') list = list.filter(i => i.drawer);
      else {
        list = list.filter(i => !i.drawer);
        if (S.f === 'pinned') list = list.filter(i => i.pinned);
        if (S.f === 'none') list = list.filter(i => !i.work);
        if (S.f.startsWith('w:')) list = list.filter(i => i.work === S.f.slice(2));
        if (S.f.startsWith('#')) list = list.filter(i => tagsOf(i.text).includes(S.f.slice(1)));
      }
    }
    if (q) list = list.filter(i => (i.text || '').toLocaleLowerCase('is').includes(q));
    return list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.created - a.created);
  }
  function renderIdeas() {
    const grid = $('#bsIdeas'); if (!grid) return;
    const list = ideaList();
    const label = (EN ? { all: 'All ideas', pinned: 'Pinned', drawer: 'The drawer', bin: 'The bin', none: 'Not tied to a work' } : { all: 'Allar hugmyndir', pinned: L('Festar', 'Pinned'), drawer: L('Skúffan', 'The drawer'), bin: L('Ruslafatan', 'The bin'), none: L('Ekki tengdar verki', 'Not tied to a work') })[S.f] || (S.f.startsWith('#') ? S.f : L('Fyrir „' + title(S.f.slice(2)) + '“', 'For “' + title(S.f.slice(2)) + '”'));
    $('#bsIdeasHead').textContent = `${label} · ${list.length}`;
    fill(grid, list.length ? null : h('p', { class: 'bs-empty' }, S.f === 'drawer' ? L('Skúffan er tóm. Það sem er ekki tilbúið en of gott til að henda fer hingað.', 'The drawer is empty. What isn’t ready but is too good to throw away goes here.') : S.f === 'bin' ? L('Ruslafatan er tóm.', 'The bin is empty.') : L('Engar hugmyndir hér enn.', 'No ideas here yet.')),
      ...list.map(it => S.f === 'bin' ? h('article', { class: 'bs-idea is-binned' }, h('p', {}, (it.text || L('(mynd / upptaka)', '(picture / recording)')).slice(0, 200)),
        h('footer', {}, h('button', { class: 'bs-link', type: 'button', onclick: () => { it.trashed = false; put(it); renderIdeas(); } }, L('Sækja', 'Restore')),
          h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => destroy(it, renderIdeas) }, L('Eyða alveg', 'Delete forever')))) : ideaCard(it)));
  }
  async function destroy(it, then) {
    if (!confirm(L('Eyða þessu fyrir fullt og allt, með myndum og upptökum sem ekkert annað notar? Það er ekki hægt að afturkalla.', 'Delete this for good, with the pictures and recordings nothing else uses? This cannot be undone.'))) return;
    const gone = await items.destroy(it.id);
    IT = IT.filter(x => x.id !== it.id);
    ctx.forget(it.id, gone);
    renderSide(); then && then();
  }

  /* ═════════ Útlit ═════════ */
  function boardSide() {
    const boards = live('board'), bin = IT.filter(i => i.kind === 'board' && i.trashed);
    const byWork = new Map(); boards.forEach(b => { const k = b.work || ''; byWork.set(k, [...(byWork.get(k) || []), b]); });
    return [
      h('h2', { class: 'mono bs-h-help' }, L('Borðin', 'Boards'), help(L('Eitt borð fyrir hvert útlit: leikmynd, búninga persónu, ljós …', 'One board for each look: a set, a character’s costumes, light …'))),

      ...[...byWork].map(([w, list]) => h('div', { class: 'bs-group' }, h('small', { class: 'mono' }, w ? title(w) || L('Án titils', 'Untitled') : L('Ekkert verk', 'No work')),
        ...list.map(b => {
          const btn = h('button', { class: 'bs-work bs-boardlink' + (b.id === S.board ? ' is-on' : ''), type: 'button', onclick: () => { S.board = b.id; renderRoom(); } },
            h('i', { class: 'bs-boardlink__img' }), h('span', {}, b.title || L('Án titils', 'Untitled')), h('small', { class: 'mono' }, [KL(b.about), b.for, (b.cards || []).length + L(' atr.', ' items')].filter(Boolean).join(' · ')));
          const first = (b.cards || []).find(c => c.media);
          if (first) M.url(first.media).then(u => { btn.firstChild.style.backgroundImage = `url(${u})`; });
          else if ((b.cards || []).find(c => c.color)) btn.firstChild.style.background = b.cards.find(c => c.color).color;
          return btn;
        }))),
      h('button', { class: 'bs-btn bs-btn--wide', type: 'button', onclick: () => newBoard() }, L('+ Nýtt borð', '+ New board')),
      binBlock(bin, b => { S.board = b.id; }),
    ];
  }
  async function newBoard(kind = 'Leikmynd') {
    const it = { id: uid(), kind: 'board', title: L('Nýtt borð', 'New board'), about: kind, work: ctx.current() || null, cards: [], created: Date.now() };
    await put(it); S.board = it.id; renderRoom();
    requestAnimationFrame(() => { const i = $('.bs-boardhead__t'); i && (i.focus(), i.select()); });
  }
  function renderBoard() {
    const box = $('#bsRoom');
    const boards = live('board');
    // the board she was on last time, or the newest
    if (!boards.find(i => i.id === S.board)) S.board = (boards.find(i => i.id === localStorage.getItem('bs.board')) || boards[0] || {}).id || null;
    if (S.board) localStorage.setItem('bs.board', S.board);
    const b = boards.find(i => i.id === S.board);
    if (!b) {
      return fill(box, h('div', { class: 'bs-room__empty' },
        h('h1', { class: 'bs-h-help' }, L('Útlit', 'Looks'), help(L('Borð fyrir það sem verkið á að líta út fyrir: myndir, efni, liti, hlekki, orð. Hvert borð les litina úr myndunum og dregur fram litaspjald borðsins.', 'Boards for how the work should look: pictures, fabrics, colours, links, words. Each board reads the colours from its pictures and draws out the board’s own palette.'))),
        h('div', { class: 'bs-row bs-row--wrap' }, ...['Leikmynd', 'Búningar', 'Ljós'].map(k => h('button', { class: 'bs-btn', type: 'button', onclick: () => newBoard(k) }, '+ ' + KL(k))))));
    }
    const pal = M.boardPalette(b.cards.map(c => c.colors || (c.color ? [c.color] : [])));
    const gal = h('div', { class: 'bs-gallery' });
    let drag = null;
    const add = cards => { b.cards.push(...cards); put(b); renderBoard(); };
    const fromImages = ms => add(ms.map(m => ({ id: uid(), media: m.id, a: +(m.w / m.h).toFixed(3), colors: m.colors, size: 1 })));
    b.cards.forEach((c, i) => {
      const a = c.a || (c.color ? .8 : c.note && !c.media && !c.url ? 1.3 : 1.4), s = c.size || 1;
      const el = h('figure', { class: 'bs-tile' + (c.note && !c.media && !c.url ? ' bs-tile--note' : '') + (c.color ? ' bs-tile--color' : ''), draggable: 'true', style: `flex:${a * s} 1 ${Math.round(a * s * 250)}px;--a:${a}` });
      if (c.media) thumb(c.media, 'bs-tile__img', () => openCard(b, c)).then(img => el.prepend(img));
      else if (c.url) el.append(/\.(jpe?g|png|gif|webp|avif)(\?|$)/i.test(c.url) ? h('img', { class: 'bs-tile__img', src: c.url, alt: '', referrerpolicy: 'no-referrer', onclick: () => openCard(b, c), onload: e => { if (!c.a) { c.a = +(e.target.naturalWidth / e.target.naturalHeight).toFixed(3); later(b); el.style.flex = `${c.a * s} 1 ${Math.round(c.a * s * 250)}px`; } } })
        : h('a', { class: 'bs-tile__link', href: c.url, target: '_blank', rel: 'noopener noreferrer' }, h('span', { class: 'mono' }, new URL(c.url).hostname.replace(/^www\./, '')), h('b', {}, c.title || c.url)));
      else if (c.color) el.append(h('div', { class: 'bs-tile__color', style: `background:${c.color}`, onclick: () => openCard(b, c) }, h('span', { class: 'mono' }, c.color)));
      else el.append(h('div', { class: 'bs-tile__note', onclick: () => openCard(b, c) }, c.note));
      if (c.note && (c.media || c.url || c.color)) el.append(h('figcaption', {}, c.note));
      el.append(h('div', { class: 'bs-tile__acts' },
        h('button', { class: 'bs-mini', type: 'button', title: s > 1 ? L('Minnka', 'Smaller') : L('Stækka', 'Bigger'), onclick: () => { c.size = s > 1 ? 1 : 2; put(b); renderBoard(); } }, icon(s > 1 ? 'shrink' : 'grow')),
        h('button', { class: 'bs-mini', type: 'button', title: L('Taka af borðinu', 'Take off the board'), onclick: () => { b.cards.splice(i, 1); put(b); renderBoard(); } }, icon('trash'))));
      el.addEventListener('dragstart', e => { drag = i; el.classList.add('is-drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-bs', String(i)); });
      el.addEventListener('dragend', () => el.classList.remove('is-drag'));
      el.addEventListener('dragover', e => { if (drag != null) { e.preventDefault(); el.classList.add('is-over'); } });
      el.addEventListener('dragleave', () => el.classList.remove('is-over'));
      el.addEventListener('drop', e => { if (drag == null) return; e.preventDefault(); e.stopPropagation(); const [x] = b.cards.splice(drag, 1); b.cards.splice(i, 0, x); drag = null; put(b); renderBoard(); });
      gal.append(el);
    });
    gal.append(h('i', { class: 'bs-gallery__end' }));
    const urlBox = h('input', { type: 'url', class: 'bs-urlbox', placeholder: L('Líma hlekk eða myndslóð og Enter', 'Paste a link or picture address and press Enter'), onkeydown: e => {
      if (e.key !== 'Enter') return; const u = e.target.value.trim(); if (!/^https?:\/\//.test(u)) return;
      add([{ id: uid(), url: u, size: 1 }]);
    } });
    fill(box, h('div', { class: 'bs-boardroom' },
      h('header', { class: 'bs-boardhead' },
        h('input', { class: 'bs-boardhead__t', value: b.title || '', 'aria-label': L('Heiti borðsins', 'Name of the board'), spellcheck: 'true', lang: LANG, oninput: e => { b.title = e.target.value; later(b); }, onchange: () => renderSide() }),
        h('div', { class: 'bs-boardhead__meta' },
          h('select', { class: 'bs-sel', onchange: e => { b.about = e.target.value; put(b); } }, ...KINDS.map(k => h('option', { value: k, selected: k === b.about }, KL(k)))),
          workSelect(b.work, v => { b.work = v; put(b); }),
          h('input', { class: 'bs-sel bs-sel--text', placeholder: L('fyrir … (t.d. Anna, 2. þáttur)', 'for … (e.g. Anna, Act 2)'), value: b.for || '', oninput: e => { b.for = e.target.value; later(b); } }))),
      pal.length ? h('div', { class: 'bs-palette' },
        h('span', { class: 'bs-palette__lab' }, L('Litir borðsins', 'The board’s colours'), help(L('Litirnir sem eru mest áberandi í myndunum á borðinu, lesnir sjálfkrafa. Þeir breytast þegar þú bætir við eða tekur myndir.', 'The colours that stand out most in the pictures on the board, read automatically. They change when you add or take away pictures.'), L('Smelltu á lit til að afrita litakóðann, t.d. til að senda hönnuði eða nota í leikskránni.', 'Click a colour to copy its code, e.g. to send to a designer or use in the programme.'))),
        ...pal.map(c => h('button', { class: 'bs-palette__c', type: 'button', 'aria-label': L('Afrita litakóðann ', 'Copy the colour code ') + c, onclick: e => { navigator.clipboard && navigator.clipboard.writeText(c); const b = e.currentTarget; b.classList.add('is-copied'); setTimeout(() => b.classList.remove('is-copied'), 1600); } },
          h('i', { style: `background:${c}` }), h('span', { class: 'mono' }, c)))) : null,
      h('div', { class: 'bs-boardtools' },
        h('button', { class: 'bs-tool', type: 'button', onclick: () => picker(fromImages) }, icon('photo'), h('span', {}, L('Myndir', 'Pictures'))),
        h('button', { class: 'bs-tool', type: 'button', onclick: () => { const n = { id: uid(), note: '', size: 1 }; b.cards.push(n); put(b); openCard(b, n); } }, icon('note'), h('span', {}, L('Texti', 'Text'))),
        h('label', { class: 'bs-tool', title: L('Litur', 'Colour') }, icon('drop'), h('span', {}, L('Litur', 'Colour')), h('input', { type: 'color', value: pal[0] || '#ff5a36', onchange: e => add([{ id: uid(), color: e.target.value, size: 1 }]) })),
        urlBox,
        h('span', { class: 'bs-hint bs-boardtools__hint' }, L('Dragðu myndir hingað eða límdu (⌘V). Dragðu til að raða.', 'Drag pictures here or paste (⌘V). Drag to arrange.'))),
      b.cards.length ? gal : h('div', { class: 'bs-drop' }, h('p', {}, L('Dragðu myndir hingað, límdu þær inn, eða smelltu á „Myndir“. Í símanum geturðu tekið mynd beint.', 'Drag pictures here, paste them in, or click “Pictures”. On the phone you can take a photo straight away.'))),
      h('footer', { class: 'bs-boardfoot' }, h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => { if (!confirm(L(`Setja „${b.title}“ í ruslafötuna?`, `Put “${b.title}” in the bin?`))) return; b.trashed = true; put(b); S.board = null; renderRoom(); } }, L('Henda borðinu', 'Throw the board away')))));
    const room = $('.bs-boardroom');
    room.addEventListener('dragover', e => { if (drag == null && [...(e.dataTransfer.types || [])].includes('Files')) { e.preventDefault(); room.classList.add('is-dropping'); } });
    room.addEventListener('dragleave', e => { if (e.target === room) room.classList.remove('is-dropping'); });
    room.addEventListener('drop', e => {
      room.classList.remove('is-dropping');
      if (drag != null) return;
      e.preventDefault();
      if (e.dataTransfer.files.length) return takeImages(e.dataTransfer.files, fromImages);
      const u = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
      if (/^https?:\/\//.test(u)) add([{ id: uid(), url: u.split('\n')[0].trim(), size: 1 }]);
    });
  }
  async function openCard(b, c) {
    const note = grow(h('textarea', { class: 'bs-light__note', rows: 2, placeholder: L('Orð um þetta: efni, áferð, hvers vegna …', 'Words about this: fabric, texture, why …'), spellcheck: 'true', lang: LANG, oninput: e => { c.note = e.target.value; later(b); } }, c.note || ''));
    const i = b.cards.indexOf(c);
    const move = d => { const j = i + d; if (j < 0 || j >= b.cards.length) return; b.cards.splice(i, 1); b.cards.splice(j, 0, c); put(b); dlg.close(); };
    const extra = [note, h('div', { class: 'bs-row bs-row--end' },
      h('button', { class: 'bs-link', type: 'button', onclick: () => move(-1) }, L('← Færa fyrr', '← Move earlier')),
      h('button', { class: 'bs-link', type: 'button', onclick: () => move(1) }, L('Færa aftar →', 'Move later →')),
      c.url ? h('a', { class: 'bs-link', href: c.url, target: '_blank', rel: 'noopener noreferrer' }, L('Opna hlekkinn', 'Open the link')) : null)];
    let dlg;
    if (c.media) dlg = await lightbox(c.media, extra, [b.title, KL(b.about), b.for, c.note].filter(Boolean).join(' · '));
    else dlg = dialog(c.color ? c.color : '', [c.color ? h('div', { class: 'bs-light__color', style: `background:${c.color}` }) : null, c.url && !c.media ? h('img', { class: 'bs-light__img', src: c.url, alt: '', referrerpolicy: 'no-referrer' }) : null, ...extra], [], 'bs-light');
    dlg.addEventListener('close', () => renderBoard());
    if (!c.media && !c.url && !c.color) note.focus();
  }

  /* ═════════ Dagbók ═════════ */
  // the first time: the diary that has something in it (the general one, if it does)
  function pickDiary() { if (S.dwork === undefined) { const all = live('diary').filter(d => (d.text || '').trim() || (d.media || []).length); S.dwork = all.length && !all.some(d => !d.work) ? all.sort((a, b) => b.day.localeCompare(a.day))[0].work || '' : ''; } }
  function renderDiary() {
    const box = $('#bsRoom');
    pickDiary();
    const w = S.dwork || '';
    const others = live('diary').filter(d => (d.work || '') !== w).length;
    const list = live('diary').filter(d => (d.work || '') === w).sort((a, b) => b.day.localeCompare(a.day) || b.created - a.created);
    const ask = EN ? ['What happened today?', 'What surprised you?', 'What do you need to remember for next time?', 'What didn’t work, and why?', 'Who said something that stayed with you?'] : ['Hvað gerðist í dag?', 'Hvað kom á óvart?', 'Hvað þarf að muna fyrir næst?', 'Hvað virkaði ekki, og af hverju?', 'Hver sagði eitthvað sem situr í þér?'];
    const page = d => {
      const pics = h('div', { class: 'bs-idea__pics' });
      const showPics = () => { pics.replaceChildren(); (d.media || []).forEach(async id => pics.append(await thumb(id, 'bs-thumb', () => lightbox(id)))); };
      showPics();
      return h('article', { class: 'bs-day' },
        h('header', {}, h('h3', {}, dayName(d.day)), h('span', { class: 'mono' }, d.day),
          h('span', { class: 'bs-idea__acts' },
            h('button', { class: 'bs-mini', type: 'button', title: L('Bæta við mynd', 'Add a picture'), onclick: () => picker(ms => { d.media = [...(d.media || []), ...ms.map(m => m.id)]; put(d); showPics(); }) }, icon('photo')),
            h('button', { class: 'bs-mini', type: 'button', title: L('Gera drög fyrir vefinn úr þessari færslu', 'Make a draft for the website from this entry'), onclick: () => { flush(); postDlg({ title: d.work ? title(d.work) + ' — ' + dayName(d.day) : dayName(d.day), text: d.text || '', work: d.work || null, from: { kind: 'diary', id: d.id } }); } }, icon('web')),
            h('button', { class: 'bs-mini', type: 'button', title: L('Henda (í ruslafötuna)', 'Throw away (into the bin)'), onclick: () => { if (!(d.text || '').trim() || confirm(L('Henda þessari færslu í ruslafötuna?', 'Throw this entry in the bin?'))) { d.trashed = true; put(d); renderDiary(); } } }, icon('trash')))),
        grow(h('textarea', { class: 'bs-day__t', rows: 4, placeholder: ask[Math.abs(hash(d.id)) % ask.length], spellcheck: 'true', lang: LANG, oninput: e => { d.text = e.target.value; later(d); } }, d.text || '')),
        pics);
    };
    const hasToday = list.find(d => d.day === today());
    fill(box, h('div', { class: 'bs-diary' },
      h('header', { class: 'bs-diary__head' },
        h('h1', { class: 'bs-h-help' }, w ? title(w) || L('Án titils', 'Untitled') : L('Dagbók', 'Diary'), help(w ? L('Dagbók verksins: æfingar, fundir, það sem gerðist og það sem þarf að muna. Getur seinna orðið ferlisskrif á vefnum.', 'The work’s diary: rehearsals, meetings, what happened and what to remember. Can later become process writing on the website.') : L('Dagbók án verks: dagar, hugsanir, það sem kemur ekki inn í neitt annað enn.', 'A diary without a work: days, thoughts, what doesn’t belong anywhere else yet.'))),
        h('button', { class: 'bs-btn is-main', type: 'button', onclick: async () => {
          if (hasToday) { $('.bs-day__t').focus(); return; }
          const d = { id: uid(), kind: 'diary', work: w || null, day: today(), text: '', media: [], created: Date.now() };
          await put(d); renderDiary(); requestAnimationFrame(() => $('.bs-day__t') && $('.bs-day__t').focus());
        } }, hasToday ? L('Í dag ↓', 'Today ↓') : L('+ Færsla í dag', '+ Entry for today'))),
      list.length ? h('div', { class: 'bs-days' }, ...list.map(page)) : h('p', { class: 'bs-empty' }, others ? L('Engar færslur í þessari dagbók enn. Hinar dagbækurnar eru í listanum til vinstri.', 'No entries in this diary yet. The other diaries are in the list on the left.') : L('Engar færslur enn.', 'No entries yet.'))));
  }

  /* ═════════ the side, per room ═════════ */
  function binBlock(bin, onBack) {
    if (!bin.length) return null;
    return h('details', { class: 'bs-bin' }, h('summary', { class: 'mono' }, L(`Ruslafata (${bin.length})`, `Bin (${bin.length})`)),
      ...bin.map(b => h('div', { class: 'bs-bin__row' }, h('span', {}, b.title || b.to || (b.text || '').slice(0, 40) || dayName(b.day || today())),
        h('button', { class: 'bs-link', type: 'button', onclick: () => { b.trashed = false; put(b); onBack && onBack(b); renderRoom(); } }, L('Sækja', 'Restore')),
        h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => destroy(b, renderRoom) }, L('Eyða alveg', 'Delete forever')))));
  }
  function renderSide() {
    const box = $('#bsRoomSide'); if (!box || room === 'handrit' || room === 'hljod') return;
    const f = (key, label, n) => h('button', { class: 'bs-filter' + (S.f === key ? ' is-on' : ''), type: 'button', onclick: () => { S.f = key; renderIdeas(); renderSide(); } }, h('span', {}, label), n != null ? h('small', { class: 'mono' }, String(n)) : null);
    if (room === 'hugmyndir') {
      const all = IT.filter(i => i.kind === 'idea');
      const on = all.filter(i => !i.trashed && !i.drawer);
      const tags = new Map(); on.forEach(i => tagsOf(i.text).forEach(t => tags.set(t, (tags.get(t) || 0) + 1)));
      const works = ctx.works().map(w => [w, on.filter(i => i.work === w.id).length]).filter(([, n]) => n);
      fill(box,
        h('input', { class: 'bs-search', type: 'search', placeholder: L('Leita í hugmyndum', 'Search ideas'), value: S.q, oninput: e => { S.q = e.target.value; renderIdeas(); } }),
        h('div', { class: 'bs-filters' }, f('all', L('Allar', 'All'), on.length), f('pinned', L('Festar', 'Pinned'), on.filter(i => i.pinned).length), f('none', L('Ekki tengdar verki', 'Not tied to a work'), on.filter(i => !i.work).length)),
        works.length ? h('h2', { class: 'mono' }, L('Eftir verkum', 'By work')) : null,
        works.length ? h('div', { class: 'bs-filters' }, ...works.map(([w, n]) => f('w:' + w.id, w.title || L('Án titils', 'Untitled'), n))) : null,
        tags.size ? h('h2', { class: 'mono' }, L('Merki', 'Tags')) : null,
        tags.size ? h('div', { class: 'bs-tags' }, ...[...tags].sort((a, b) => b[1] - a[1]).map(([t, n]) => h('button', { class: 'bs-tag' + (S.f === '#' + t ? ' is-on' : ''), type: 'button', onclick: () => { S.f = '#' + t; renderIdeas(); renderSide(); } }, '#' + t, h('small', {}, ' ' + n)))) : null,
        h('div', { class: 'bs-filters bs-filters--low' }, f('drawer', L('Skúffan', 'The drawer'), all.filter(i => !i.trashed && i.drawer).length), f('bin', L('Ruslafatan', 'The bin'), all.filter(i => i.trashed).length)),
        h('p', { class: 'bs-hint' }, L('Skrifaðu #orð í hugmynd til að merkja hana.', 'Write #word in an idea to tag it.')));
    }
    if (room === 'utlit') fill(box, ...boardSide());
    if (room === 'umsoknir') fill(box, ...subSide());
    if (room === 'dagbok') {
      const days = live('diary');
      pickDiary();
      const row = (w, label) => h('button', { class: 'bs-filter' + ((S.dwork || '') === w ? ' is-on' : ''), type: 'button', onclick: () => { S.dwork = w; renderRoom(); } }, h('span', {}, label), h('small', { class: 'mono' }, String(days.filter(d => (d.work || '') === w).length)));
      fill(box, h('h2', { class: 'mono' }, L('Dagbækur', 'Diaries')), h('div', { class: 'bs-filters' }, row('', L('Almennt', 'General')), ...ctx.works().map(w => row(w.id, w.title || L('Án titils', 'Untitled')))),
        postsBlock(),
        binBlock(IT.filter(i => i.kind === 'diary' && i.trashed)));
    }
  }

  /* ═════════ Umsóknir: where the work is sent, the grants, and when they are due ═════════
     { kind:'sub', type, to, work, what, deadline, sent, answerBy, status, amount, link, note }
     type and status are kept in Icelandic, shown in her language */
  const SUB_TYPES = ['Leikhús', 'Keppni', 'Styrkur', 'Hátíð', 'Annað'];
  const ST = ['Hugmynd', 'Í vinnslu', 'Send', 'Já', 'Biðlisti', 'Nei'];
  const TL = k => EN ? ({ Leikhús: 'Theatre', Keppni: 'Competition', Styrkur: 'Grant', Hátíð: 'Festival', Annað: 'Other', Hugmynd: 'Idea', 'Í vinnslu': 'Working on it', Send: 'Sent', Já: 'Yes', Biðlisti: 'Waiting list', Nei: 'No' })[k] || k : k;
  const dayDiff = d => Math.round((new Date(d + 'T12:00') - new Date(today() + 'T12:00')) / 864e5);
  const notSent = x => ['Hugmynd', 'Í vinnslu'].includes(x.status || 'Hugmynd');
  const dueText = n => n < 0 ? L(`fresturinn rann út fyrir ${-n} ${-n === 1 ? 'degi' : 'dögum'}`, `deadline passed ${-n} ${-n === 1 ? 'day' : 'days'} ago`) : n === 0 ? L('skilafrestur í dag', 'due today') : n === 1 ? L('skilafrestur á morgun', 'due tomorrow') : L(`eftir ${n} daga`, `in ${n} days`);
  const fmtDay = d => d ? dateLong(new Date(d + 'T12:00')) : '';
  function ics(x) {
    // a calendar file for her own calendar, with reminders a week and a day before
    const d = x.deadline.replace(/-/g, ''), e = new Date(new Date(x.deadline + 'T12:00').getTime() + 864e5).toISOString().slice(0, 10).replace(/-/g, '');
    const t = s => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
    const what = L('Skilafrestur: ', 'Deadline: ') + (x.to || '') + (x.what ? ' — ' + x.what : '');
    const alarm = tr => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t(what), 'TRIGGER:' + tr, 'END:VALARM'];
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Baksvids//IS', 'BEGIN:VEVENT', 'UID:' + x.id + '@baksvid', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      'DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + e, 'SUMMARY:' + t(what), 'DESCRIPTION:' + t([x.note, x.link].filter(Boolean).join('\n')), ...(x.link ? ['URL:' + x.link] : []),
      ...alarm('-P7D'), ...alarm('-P1D'), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  }
  function subDlg(x) {
    const isNew = !IT.includes(x);
    const f = (k, label, type = 'text', o = {}) => h('label', { class: 'bs-f' + (o.half ? ' bs-f--half' : '') }, h('span', {}, label),
      o.area ? grow(h('textarea', { rows: 3, spellcheck: 'true', lang: LANG, oninput: e => { x[k] = e.target.value; } }, x[k] || ''))
        : h('input', { type, value: x[k] || '', placeholder: o.ph || '', oninput: e => { x[k] = e.target.value; } }));
    const sel = (k, list, label) => h('label', { class: 'bs-f bs-f--half' }, h('span', {}, label), h('select', { class: 'bs-sel', onchange: e => { x[k] = e.target.value; if (k === 'status' && e.target.value === 'Send' && !x.sent) { x.sent = today(); } } }, ...list.map(v => h('option', { value: v, selected: v === x[k] }, TL(v)))));
    const d = dialog(isNew ? L('Ný umsókn', 'New submission') : (x.to || L('Umsókn', 'Submission')), [
      f('to', L('Hvert', 'Where to'), 'text', { ph: L('t.d. Þjóðleikhúsið, Leiklistarráð, Grímuhátíðin …', 'e.g. a theatre, a fund, a festival …') }),
      h('div', { class: 'bs-f2' }, sel('type', SUB_TYPES, L('Hvers konar', 'Kind')), sel('status', ST, L('Staða', 'Status'))),
      h('label', { class: 'bs-f' }, h('span', {}, L('Verk', 'Work')), workSelect(x.work, v => { x.work = v; })),
      f('what', L('Hvað er sent', 'What is sent'), 'text', { ph: L('t.d. handrit + ferilskrá, umsókn um ritlaun …', 'e.g. script + CV, application for a writing grant …') }),
      h('div', { class: 'bs-f2' }, f('deadline', L('Skilafrestur', 'Deadline'), 'date', { half: true }), f('sent', L('Sent', 'Sent'), 'date', { half: true })),
      h('div', { class: 'bs-f2' }, f('answerBy', L('Svar væntanlegt', 'Answer expected'), 'date', { half: true }), f('amount', L('Upphæð (styrkir)', 'Amount (grants)'), 'text', { half: true, ph: L('t.d. 500.000 kr.', 'e.g. £2,000') })),
      f('link', L('Hlekkur', 'Link'), 'url', { ph: 'https://' }),
      f('note', L('Athugasemd', 'Note'), 'text', { area: true }),
    ], [
      !isNew ? h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => { if (!confirm(L('Setja í ruslafötuna?', 'Put in the bin?'))) return; x.trashed = true; put(x); d.close(); renderRoom(); } }, L('Henda', 'Throw away')) : null,
      h('button', { class: 'bs-btn is-main', type: 'button', onclick: async () => { if (!String(x.to || '').trim()) return alert(L('Skrifaðu hvert umsóknin fer.', 'Write where it goes.')); await put(x, { quiet: true }); d.close(); renderRoom(); } }, L('Vista', 'Save')),
    ].filter(Boolean));
    d.querySelector('input').focus();
  }
  function renderSubs() {
    const all = live('sub').filter(x => S.sf === 'all' || !S.sf || (S.sf === 'grants' ? x.type === 'Styrkur' : S.sf === 'w:' ? false : S.sf.startsWith('w:') ? x.work === S.sf.slice(2) : true));
    const coming = all.filter(notSent).sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
    const waiting = all.filter(x => x.status === 'Send').sort((a, b) => (a.answerBy || '9999').localeCompare(b.answerBy || '9999'));
    const answered = all.filter(x => ['Já', 'Nei', 'Biðlisti'].includes(x.status)).sort((a, b) => (b.updated || 0) - (a.updated || 0));
    const card = x => {
      const n = x.deadline ? dayDiff(x.deadline) : null, wait = x.status === 'Send' && x.answerBy ? dayDiff(x.answerBy) : null;
      const urgent = notSent(x) && n != null && n <= 7;
      const w = x.work && title(x.work);
      return h('article', { class: 'bs-sub' + (urgent ? ' is-urgent' : '') + ' is-' + (x.status || 'Hugmynd').replace(/\s/g, '').toLowerCase() },
        h('button', { class: 'bs-sub__main', type: 'button', onclick: () => subDlg(x) },
          h('span', { class: 'bs-sub__type mono' }, TL(x.type || 'Annað') + (w ? ' · ' + w : '')),
          h('b', {}, x.to || '—'),
          x.what ? h('span', { class: 'bs-sub__what' }, x.what) : null,
          h('span', { class: 'bs-sub__meta mono' }, [
            notSent(x) && x.deadline ? fmtDay(x.deadline) + ' — ' + dueText(n) : null,
            x.status === 'Send' ? L('Sent ', 'Sent ') + fmtDay(x.sent) + (x.answerBy ? (wait < 0 ? L(' · svar átti að koma ', ' · answer was due ') : L(' · svar um ', ' · answer around ')) + fmtDay(x.answerBy) : '') : null,
            ['Já', 'Nei', 'Biðlisti'].includes(x.status) ? TL(x.status) + (x.amount ? ' · ' + x.amount : '') : null].filter(Boolean).join(' '))),
        h('div', { class: 'bs-sub__acts' },
          notSent(x) && x.deadline ? h('button', { class: 'bs-link', type: 'button', title: L('Sækir dagatalsskrá með áminningu viku og degi fyrir', 'Downloads a calendar file with a reminder a week and a day before'), onclick: () => { const u = URL.createObjectURL(new Blob([ics(x)], { type: 'text/calendar' })); const a = h('a', { href: u, download: (x.to || 'umsokn').replace(/[\\/:*?"<>|]+/g, '') + '.ics' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); } }, L('Í dagatalið', 'To my calendar')) : null,
          x.work ? h('button', { class: 'bs-link', type: 'button', title: L('Lýsing, staðreyndir, persónur, sýnishorn og um þig, í einni útprentun', 'Description, facts, characters, sample scenes and about you, in one printout'), onclick: () => ctx.pack(x, () => put(x, { quiet: true })) }, L('Umsóknarpakki', 'Application package')) : null,
          notSent(x) ? h('button', { class: 'bs-link', type: 'button', onclick: () => { x.status = 'Send'; x.sent = x.sent || today(); put(x); renderRoom(); } }, L('Merkja sem sent', 'Mark as sent')) : null,
          x.status === 'Send' ? h('span', { class: 'bs-sub__ans' }, L('Svar: ', 'Answer: '), ...['Já', 'Biðlisti', 'Nei'].map(v => h('button', { class: 'bs-link', type: 'button', onclick: () => { x.status = v; x.answered = today(); put(x); renderRoom(); } }, TL(v)))) : null,
          x.link ? h('a', { class: 'bs-link', href: x.link, target: '_blank', rel: 'noopener noreferrer' }, L('Opna', 'Open')) : null));
    };
    const col = (t, list, hint) => h('section', { class: 'bs-subs__col' }, h('h3', { class: 'mono' }, t, h('small', {}, ' ' + list.length)), ...(list.length ? list.map(card) : [h('p', { class: 'bs-hint' }, hint)]));
    fill($('#bsRoom'), h('div', { class: 'bs-subs' },
      h('div', { class: 'bs-cards__head' },
        help(L('Hvert verkin fara og styrkirnir sem sótt er um: skilafrestir, hvað var sent, hvenær svar kemur. Fresturinn sést á hnappnum vinstra megin viku áður.', 'Where the work goes and the grants you apply for: deadlines, what was sent, when an answer is due. A deadline shows on the button on the left a week before.')),
        h('button', { class: 'bs-btn is-main', type: 'button', onclick: () => subDlg({ id: uid(), kind: 'sub', type: 'Leikhús', status: 'Hugmynd', work: S.sf && S.sf.startsWith('w:') ? S.sf.slice(2) : (ctx.current() || null), created: Date.now() }) }, L('+ Ný umsókn', '+ New submission'))),
      h('div', { class: 'bs-subs__cols' },
        col(L('Framundan', 'Coming up'), coming, L('Ekkert framundan. Skrifaðu niður næsta frest um leið og þú heyrir af honum.', 'Nothing coming up. Write down the next deadline as soon as you hear of it.')),
        col(L('Sent, bíður svars', 'Sent, waiting'), waiting, L('Ekkert sem bíður.', 'Nothing waiting.')),
        col(L('Svör', 'Answers'), answered, L('Engin svör enn.', 'No answers yet.')))));
  }
  function subSide() {
    const all = live('sub'), f = (key, label, n) => h('button', { class: 'bs-filter' + ((S.sf || 'all') === key ? ' is-on' : ''), type: 'button', onclick: () => { S.sf = key; renderRoom(); } }, h('span', {}, label), h('small', { class: 'mono' }, String(n)));
    const year = String(new Date().getFullYear()), sentYear = all.filter(x => (x.sent || '').startsWith(year)), yes = sentYear.filter(x => x.status === 'Já');
    const works = ctx.works().map(w => [w, all.filter(x => x.work === w.id).length]).filter(([, n]) => n);
    return [
      h('div', { class: 'bs-filters' }, f('all', L('Allt', 'All'), all.length), f('grants', L('Styrkir', 'Grants'), all.filter(x => x.type === 'Styrkur').length)),
      works.length ? h('h2', { class: 'mono' }, L('Eftir verkum', 'By work')) : null,
      works.length ? h('div', { class: 'bs-filters' }, ...works.map(([w, n]) => f('w:' + w.id, w.title || L('Án titils', 'Untitled'), n))) : null,
      h('p', { class: 'bs-hint' }, L(`Árið ${year}: ${sentYear.length} send, ${yes.length} já.`, `${year}: ${sentYear.length} sent, ${yes.length} yes.`)),
      binBlock(IT.filter(i => i.kind === 'sub' && i.trashed)),
    ];
  }

  /* ═════════ drafts for the website: kind 'post' ═════════
     Made here from a diary page or a scene; /admin (same site, same browser) shows them under
     Nýir kaflar → Úr Baksviðs, and puts one in as a HIDDEN chapter in its own draft. Nothing reaches
     the site until she switches the chapter on and publishes there herself. */
  async function postDlg(p) {
    const x = p.id ? p : { id: uid(), kind: 'post', status: 'draft', created: Date.now(), ...p };
    const t = h('input', { type: 'text', value: x.title || '', spellcheck: 'true', lang: LANG });
    const body = grow(h('textarea', { rows: 10, spellcheck: 'true', lang: LANG }, x.text || ''));
    const d = dialog(L('Drög fyrir vefinn', 'A draft for the website'), [
      h('p', { class: 'bs-hint' }, L('Þetta fer ekki á vefinn. Það bíður í stjórnborðinu (/admin → Nýir kaflar → Úr Baksviðs) þar sem þú getur sett það inn sem falinn kafla, lagað og birt þegar þú vilt.', 'This does not go on the website. It waits in the admin (/admin → New chapters → From Baksviðs), where you can put it in as a hidden chapter, work on it, and publish when you want.')),
      h('label', { class: 'bs-f' }, h('span', {}, L('Fyrirsögn', 'Heading')), t),
      h('label', { class: 'bs-f' }, h('span', {}, L('Texti', 'Text')), body),
      h('p', { class: 'bs-hint' }, L('Auð lína á milli = ný efnisgrein. *Stjörnur* utan um orð lita þau á vefnum.', 'A blank line = a new paragraph. *Stars* round words colour them on the site.')),
    ], [
      x.status === 'taken' ? h('span', { class: 'bs-hint' }, L('Þegar sett inn í /admin.', 'Already put in at /admin.')) : null,
      h('button', { class: 'bs-btn is-main', type: 'button', onclick: async () => { x.title = t.value.trim(); x.text = body.value; await put(x, { quiet: true }); d.close(); renderSide(); flash(L('Drögin bíða í /admin', 'The draft waits in /admin')); } }, L('Geyma sem drög', 'Keep as a draft')),
    ].filter(Boolean));
    t.focus();
  }
  const flash = msg => { const n = h('div', { class: 'bs-flash', role: 'status' }, msg); document.body.append(n); setTimeout(() => n.remove(), 3200); };
  function postsBlock() {
    const ps = live('post');
    if (!ps.length) return null;
    return h('details', { class: 'bs-bin', open: true }, h('summary', { class: 'mono' }, L(`Drög fyrir vefinn (${ps.length})`, `Drafts for the website (${ps.length})`)),
      ...ps.map(x => h('div', { class: 'bs-bin__row' }, h('span', {}, x.title || L('Án fyrirsagnar', 'No heading'), h('small', { class: 'mono' }, ' · ' + (x.status === 'taken' ? L('komið í /admin', 'in /admin') : L('bíður', 'waiting')))),
        h('button', { class: 'bs-link', type: 'button', onclick: () => postDlg(x) }, L('Opna', 'Open')),
        h('button', { class: 'bs-link is-bad', type: 'button', onclick: () => { if (!confirm(L('Henda drögunum? (Það sem er komið inn í /admin verður þar áfram.)', 'Throw the draft away? (Whatever is already in /admin stays there.)'))) return; x.trashed = true; put(x); } }, L('Henda', 'Throw away')))));
  }

  function renderRoom() {
    if (room === 'hljod') return ctx.sounds.show();
    renderSide();
    if (room === 'umsoknir') renderSubs();
    if (room === 'hugmyndir') {
      fill($('#bsRoom'), h('div', { class: 'bs-ideasroom' }, capture(), h('p', { class: 'mono bs-ideas__head', id: 'bsIdeasHead' }), h('div', { class: 'bs-ideas', id: 'bsIdeas' })));
      renderIdeas();
    }
    if (room === 'utlit') renderBoard();
    if (room === 'dagbok') renderDiary();
  }

  return {
    get room() { return room; },
    async show(r) {
      flush();
      if (room === 'hljod' && r !== 'hljod') ctx.sounds.hide();
      room = r;
      if (r !== 'handrit') { await load(); renderRoom(); }
    },
    /** something came from Drive */
    async reload() { if (room === 'hljod') return ctx.sounds.reload(); await load(); if (room !== 'handrit' && !document.activeElement?.matches('textarea, input')) renderRoom(); else renderSide(); },
    /** a few lines added to today's page in a work's diary (a new page if there is none yet) */
    async appendDiary(text, work) {
      await load();
      const d = live('diary').find(x => x.day === today() && (x.work || null) === (work || null));
      if (d) { d.text = (d.text || '').replace(/\s+$/, '') + (d.text ? '\n\n' : '') + text; await put(d, { quiet: true }); }
      else await put({ id: uid(), kind: 'diary', work: work || null, day: today(), text, media: [], created: Date.now() }, { quiet: true });
    },
    /** what is due within a week and not yet sent (for the badge on the room button) */
    async dueSoon() { const all = (await items.all('sub')).filter(x => !x.trashed && notSent(x) && x.deadline); return all.map(x => ({ to: x.to, days: dayDiff(x.deadline), demo: !!x.demo })).filter(x => x.days <= 7).sort((a, b) => a.days - b.days); },
    /** a draft for the website, from anywhere (a scene from the script) */
    async newPost(p) { await load(); postDlg(p); },
    /** open this board when Útlit is shown next */
    pickBoard(id) { S.board = id; },
    /** a question from the dramaturg, kept as an idea for its work */
    async keepIdea(text, work) { await put({ id: uid(), kind: 'idea', text, media: [], work: work || null, created: Date.now() }); },
    flush,
  };
}

const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
const ICONS = {
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-9 8"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  q: '<path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><circle cx="12" cy="17.5" r=".6"/><circle cx="12" cy="12" r="9"/>',
  pin: '<path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/>',
  drawer: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 12h18M10 15.5h4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4M8 9h8M8 12.5h6"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  grow: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
  shrink: '<path d="M4 14h6v6M20 10h-6V4M10 14l-6 6M14 10l6-6"/>',
};
export const icon = n => h('i', { class: 'bs-ic', 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${ICONS[n] || ''}</svg>` });
