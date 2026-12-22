/* Stjórnborð — edits data/site.json + pictures, previews live, publishes as ONE commit to GitHub.
   Token lives in localStorage only. Drafts survive reloads (text in localStorage, new pictures in IndexedDB). */
(() => {
  const DEFAULT_REPO = { owner: 'gunnitynes', repo: 'tinna-tynes', branch: 'main' };
  const LS = { token: 'tt.token', repo: 'tt.repo', draft: 'tt.draft', base: 'tt.base', tab: 'tt.tab', look: 'tt.look' };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { } }, del: k => { try { localStorage.removeItem(k); } catch { } } };

  let DRAFT = null, BASE = '', BASE_SHA = null, TAB = store.get(LS.tab) || 'hero';
  const PENDING = new Map();            // path → { blob, url, b64 }
  let LIB = null;                       // images already in the repo
  const UNDO = [], REDO = [];
  let lastSnap = '', undoTimer = null;

  /* ── tiny DOM helper ───────────────────────────────── */
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
    return el;
  }
  const toast = (msg, bad) => { const t = $('#toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), bad ? 5000 : 2600); };

  /* ── data paths ─────────────────────────────────────── */
  const get = (p, o = DRAFT) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  function set(p, v, opts = {}) {
    const ks = p.split('.'); let o = DRAFT;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = v;
    changed(opts);
  }
  function changed(opts = {}) {
    // group keystrokes into one undo step
    if (!undoTimer) { UNDO.push(lastSnap); if (UNDO.length > 120) UNDO.shift(); REDO.length = 0; }
    clearTimeout(undoTimer); undoTimer = setTimeout(() => { undoTimer = null; }, opts.instant ? 0 : 700);
    lastSnap = JSON.stringify(DRAFT);
    saveDraft(); sendPreview(); status(); tools();
    if (opts.rerender) renderPanel();
  }
  function undo() { if (!UNDO.length) return; REDO.push(JSON.stringify(DRAFT)); DRAFT = JSON.parse(UNDO.pop()); lastSnap = JSON.stringify(DRAFT); afterJump(); }
  function redo() { if (!REDO.length) return; UNDO.push(JSON.stringify(DRAFT)); DRAFT = JSON.parse(REDO.pop()); lastSnap = JSON.stringify(DRAFT); afterJump(); }
  function afterJump() { clearTimeout(undoTimer); undoTimer = null; saveDraft(); sendPreview(); status(); tools(); renderPanel(); }
  function tools() { $('#undo').disabled = !UNDO.length; $('#redo').disabled = !REDO.length; }

  const dirty = () => JSON.stringify(DRAFT) !== BASE || PENDING.size > 0;
  function status() {
    const s = $('#status');
    if (dirty()) { s.textContent = PENDING.size ? `Óbirtar breytingar · ${PENDING.size} ný mynd${PENDING.size > 1 ? 'ir' : ''}` : 'Óbirtar breytingar'; s.classList.add('dirty'); }
    else { s.textContent = BASE_SHA ? 'Allt birt' : (token() ? 'Allt birt' : 'Prufuhamur — ekki innskráð'); s.classList.remove('dirty'); }
    $('#publish').disabled = !dirty();
  }
  function saveDraft() {
    if (dirty()) { store.set(LS.draft, JSON.stringify(DRAFT)); store.set(LS.base, BASE); }
    else { store.del(LS.draft); store.del(LS.base); }
  }

  /* ── IndexedDB for new pictures (so a reload keeps them) ── */
  const idb = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('tt-admin', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
    const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('files', mode); const out = fn(t.objectStore('files')); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); };
    return {
      put: (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => { }),
      del: k => tx('readwrite', s => s.delete(k)).catch(() => { }),
      clear: () => tx('readwrite', s => s.clear()).catch(() => { }),
      all: async () => { try { const db = await open(); return await new Promise(res => { const out = []; const c = db.transaction('files').objectStore('files').openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out.push([cur.key, cur.value]); cur.continue(); } else res(out); }; c.onerror = () => res(out); }); } catch { return []; } },
    };
  })();

  /* ── pictures ──────────────────────────────────────── */
  const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[þÞ]/g, 'th').replace(/[ðÐ]/g, 'd').replace(/[æÆ]/g, 'ae').replace(/[öÖ]/g, 'o').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const blobB64 = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(b); });
  async function shrink(file) {
    if (/svg|gif/.test(file.type)) return { blob: file, ext: file.type.includes('svg') ? 'svg' : 'gif' };
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#0c0a09'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .86));
    return { blob, ext: 'jpg' };
  }
  async function addFile(file) {
    if (!file || !/^image\//.test(file.type)) { toast('Þetta er ekki mynd.', true); return null; }
    if (file.size > 40e6) { toast('Myndin er of stór (yfir 40 MB).', true); return null; }
    const { blob, ext } = await shrink(file);
    const base = slug(file.name.replace(/\.[^.]+$/, '')) || 'mynd';
    const taken = p => PENDING.has(p) || (LIB || []).includes(p) || JSON.stringify(DRAFT).includes(`"${p}"`);
    let path = `img/${base}.${ext}`, n = 2;
    while (taken(path)) path = `img/${base}-${n++}.${ext}`;
    PENDING.set(path, { blob, url: URL.createObjectURL(blob), b64: await blobB64(blob) });
    await idb.put(path, blob);
    return path;
  }
  // a sound file for a Hljóð chapter: kept as it is (no shrinking), in audio/
  async function addAudio(file) {
    if (!file || !(/^audio\//.test(file.type) || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i.test(file.name))) { toast('Þetta er ekki hljóðskrá.', true); return null; }
    if (file.size > 20e6) { toast('Skráin er of stór (yfir 20 MB). Vistaðu hana sem mp3, eða settu hana á SoundCloud og límdu hlekkinn.', true); return null; }
    const ext = ((file.name.match(/\.(\w+)$/) || [, 'mp3'])[1]).toLowerCase();
    const base = slug(file.name.replace(/\.[^.]+$/, '')) || 'hljod';
    const taken = p => PENDING.has(p) || JSON.stringify(DRAFT).includes(`"${p}"`);
    let path = `audio/${base}.${ext}`, n = 2;
    while (taken(path)) path = `audio/${base}-${n++}.${ext}`;
    PENDING.set(path, { blob: file, url: URL.createObjectURL(file), b64: await blobB64(file) });
    await idb.put(path, file);
    return path;
  }
  const srcUrl = p => !p ? '' : PENDING.has(p) ? PENDING.get(p).url : /^(https?:|data:|blob:)/.test(p) ? p : '../' + p;
  function pickFiles(multiple, accept) {
    return new Promise(res => {
      const inp = $('#fileIn'); inp.multiple = !!multiple; inp.value = ''; inp.accept = accept || 'image/*';
      inp.onchange = () => res([...inp.files]); inp.click();
    });
  }

  /* ── live preview ──────────────────────────────────── */
  const frame = () => $('#frame');
  let previewTimer = null, previewReady = false, pendingFocus = null;
  function previewData() {
    let s = JSON.stringify(DRAFT);
    for (const [p, v] of PENDING) s = s.split(`"${p}"`).join(`"${v.url}"`);
    return JSON.parse(s);
  }
  function sendPreview(focus) {
    if (focus && ((PROG_V && focus !== 'work') || FOLIO_M || CV_ON)) { PROG_V = null; FOLIO_M = null; CV_ON = false; previewReady = false; frame().src = '../?preview'; }
    if (focus) pendingFocus = focus;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (!DRAFT || !frame().contentWindow) return;
      frame().contentWindow.postMessage({ type: 'tt:draft', data: previewData(), focus: pendingFocus, v: PROG_V, m: FOLIO_M, lang: (typeof EDIT_LANG !== 'undefined' && EDIT_LANG === 'en' && english()) ? 'en' : 'is' }, location.origin);
      pendingFocus = null;
    }, focus ? 0 : 140);
  }
  addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.type === 'tt:ready') { previewReady = true; sendPreview(TABS_BY[TAB] && TABS_BY[TAB].focus); } });

  /* ── field builders ────────────────────────────────── */
  // English mode: words are written into "x_en" beside "x"; links, e-mails and numbers stay shared
  let EDIT_LANG = 'is';
  const english = () => !!(DRAFT && DRAFT.meta && DRAFT.meta.english);
  const inEn = o => EDIT_LANG === 'en' && english() && !o.type && !o.shared;
  const enTag = () => h('em', { class: 'en-tag' }, 'EN');
  function text(path, label, o = {}) {
    const en = inEn(o), p = en ? path + '_en' : path;
    const inp = h('input', { type: o.type || 'text', value: get(p) ?? '', placeholder: en ? (get(path) || '') : (o.placeholder || ''), spellcheck: o.type ? 'false' : 'true', lang: en ? 'en' : 'is' });
    inp.addEventListener('input', () => set(p, inp.value, o));
    return h('label', { class: 'f' + (o.big ? ' f--big' : '') + (en ? ' f--en' : '') }, h('span', {}, label, en ? enTag() : null, o.note ? h('small', {}, o.note) : null), inp, o.hint ? h('p', { class: 'hint', style: { margin: '2px 0 0' } }, o.hint) : null);
  }
  function area(path, label, o = {}) {
    const en = inEn(o), p = en ? path + '_en' : path;
    const ta = h('textarea', { rows: o.rows || 4, placeholder: en ? (get(path) || '') : (o.placeholder || ''), lang: en ? 'en' : 'is' }); ta.value = get(p) ?? '';
    ta.addEventListener('input', () => set(p, ta.value));
    return h('label', { class: 'f' + (en ? ' f--en' : '') }, h('span', {}, label, en ? enTag() : null, o.note ? h('small', {}, o.note) : null), ta, o.hint ? h('p', { class: 'hint', style: { margin: '2px 0 0' } }, o.hint) : null);
  }
  function langSeg() {
    const seg = $('#lang'); if (!seg) return;
    seg.hidden = !english();
    if (!english() && EDIT_LANG === 'en') EDIT_LANG = 'is';
    $$('button', seg).forEach(b => b.classList.toggle('on', b.dataset.l === EDIT_LANG));
    document.body.classList.toggle('edit-en', EDIT_LANG === 'en');
  }
  function toggle(path, label, o = {}) {
    const cb = h('input', { type: 'checkbox' }); cb.checked = o.invert ? get(path) === false : get(path) !== false;
    cb.addEventListener('change', () => set(path, o.invert ? !cb.checked : cb.checked, { instant: true }));
    return h('label', { class: 'toggle' }, h('span', {}, label, o.hint ? h('div', { class: 'hint', style: { margin: '2px 0 0' } }, o.hint) : null), cb, h('i'));
  }
  function color(path, label, swatches = []) {
    const v = get(path) || '#000000';
    const pick = h('input', { type: 'color', value: v });
    const txt = h('input', { type: 'text', value: v, spellcheck: 'false', style: { fontFamily: 'var(--mono)' } });
    const apply = c => { pick.value = c; txt.value = c; set(path, c); };
    pick.addEventListener('input', () => apply(pick.value));
    txt.addEventListener('change', () => /^#[0-9a-f]{6}$/i.test(txt.value) ? apply(txt.value) : toast('Litur þarf að vera á forminu #ff5a36', true));
    const sw = swatches.length ? h('div', { class: 'swatches' }, swatches.map(c => h('button', { style: { background: c }, title: c, onclick: () => apply(c) }))) : null;
    return h('div', {}, h('label', { class: 'f' }, h('span', {}, label), h('div', { class: 'color' }, pick, txt)), sw);
  }
  function image(path, label, o = {}) {
    const wrap = h('div', { class: 'img' });
    const draw = () => {
      const v = get(path);
      wrap.innerHTML = '';
      const thumb = h('div', { class: 'img__thumb', style: v ? { backgroundImage: `url("${srcUrl(v)}")`, borderStyle: 'solid' } : {} }, v ? '' : '+');
      wrap.append(thumb, h('div', { class: 'img__side' },
        h('span', { class: 'lbl' }, label),
        h('div', { class: 'img__btns' },
          h('button', { class: 'btn btn--small', onclick: async () => { const [f] = await pickFiles(); if (f) { const p = await addFile(f); if (p) { set(path, p, { instant: true }); draw(); } } } }, v ? 'Skipta um mynd' : 'Velja mynd'),
          h('button', { class: 'btn btn--small', onclick: () => library(p => { set(path, p, { instant: true }); draw(); }) }, 'Úr safni'),
          v && !o.required ? h('button', { class: 'btn btn--small btn--danger', onclick: () => { set(path, '', { instant: true }); draw(); } }, 'Fjarlægja') : null),
        h('span', { class: 'img__path' }, v ? (PENDING.has(v) ? v + ' · ný, óbirt' : v) : (o.empty || 'Engin mynd'))));
      thumb.onclick = () => wrap.querySelector('.btn').click();
    };
    ['dragenter', 'dragover'].forEach(ev => wrap.addEventListener(ev, e => { e.preventDefault(); wrap.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(ev => wrap.addEventListener(ev, e => { e.preventDefault(); wrap.classList.remove('drag'); }));
    wrap.addEventListener('drop', async e => { const f = e.dataTransfer.files[0]; if (f) { const p = await addFile(f); if (p) { set(path, p, { instant: true }); draw(); } } });
    draw();
    return wrap;
  }
  function group(title, ...kids) { return h('div', { class: 'group' }, h('div', { class: 'gh' }, title), ...kids); }

  // repeater: collapsible cards, drag (or arrows) to reorder
  function list(path, o) {
    const box = h('div', { class: 'list' });
    const openSet = o._open || (o._open = new Set());
    const draw = () => {
      const arr = get(path) || [];
      box.innerHTML = '';
      arr.forEach((item, i) => {
        const card = h('div', { class: 'item' + (openSet.has(i) ? '' : ' closed'), draggable: 'true' });
        const head = h('div', { class: 'item__head' },
          h('span', { class: 'handle', title: 'Draga til að raða' }, '⋮⋮'),
          o.thumb && o.thumb(item) ? h('span', { class: 'thumb', style: { backgroundImage: `url("${srcUrl(o.thumb(item))}")` } }) : null,
          h('span', { class: 't' }, o.title(item, i) || 'Nýtt', o.sub ? h('small', {}, o.sub(item)) : null),
          h('button', { class: 'mini', title: 'Upp', onclick: e => { e.stopPropagation(); move(i, i - 1); } }, '↑'),
          h('button', { class: 'mini', title: 'Niður', onclick: e => { e.stopPropagation(); move(i, i + 1); } }, '↓'),
          o.noDelete ? null : h('button', { class: 'mini', title: 'Eyða', onclick: e => { e.stopPropagation(); if (confirm('Eyða þessu?')) { const [gone] = arr.splice(i, 1); o.onremove && o.onremove(gone); openSet.clear(); changed({ instant: true }); draw(); } } }, '✕'));
        head.addEventListener('click', () => { openSet.has(i) ? openSet.delete(i) : openSet.add(i); card.classList.toggle('closed'); });
        const body = h('div', { class: 'item__body' }, o.fields(`${path}.${i}`, item, () => draw()));
        card.append(head, body);
        card.addEventListener('dragstart', e => { if (e.target !== card) return; card.classList.add('dragging'); e.dataTransfer.setData('text/plain', String(i)); });
        card.addEventListener('dragend', () => card.classList.remove('dragging'));
        card.addEventListener('dragover', e => { e.preventDefault(); card.classList.add('over'); });
        card.addEventListener('dragleave', () => card.classList.remove('over'));
        card.addEventListener('drop', e => { e.preventDefault(); card.classList.remove('over'); const from = +e.dataTransfer.getData('text/plain'); if (!isNaN(from)) move(from, i); });
        // inputs inside a draggable card must stay selectable
        body.addEventListener('mousedown', () => card.setAttribute('draggable', 'false'));
        body.addEventListener('mouseup', () => card.setAttribute('draggable', 'true'));
        box.append(card);
      });
    };
    function move(a, b) {
      const arr = get(path); if (b < 0 || b >= arr.length || a === b) return;
      const [x] = arr.splice(a, 1); arr.splice(b, 0, x); openSet.clear(); changed({ instant: true }); draw();
    }
    draw();
    if (!o.blank) return box;
    const add = h('button', { class: 'btn', onclick: () => { const arr = get(path) || []; arr.push(o.blank()); if (!get(path)) set(path, arr); openSet.clear(); openSet.add(arr.length - 1); changed({ instant: true }); draw(); } }, '+ ' + (o.addLabel || 'Bæta við'));
    return h('div', {}, box, add);
  }

  /* ── panels ────────────────────────────────────────── */
  const SWATCH_ACCENT = ['#ff5a36', '#e8c547', '#7cc6fe', '#c792ea', '#5eead4', '#ff7eb6', '#f2efe8'];
  const PANELS = {
    hero: () => [
      h('h2', {}, 'Forsíða'), h('p', { class: 'lede' }, 'Opnunin er ferðalag: gangur úr orðum (veggir, gólf og loft) sem maður flýgur eftir með því að skruna. Nafnið þitt er við innganginn, orð línunnar þinnar hanga í loftinu á leiðinni og fyrsti kaflinn bíður í dyrunum við endann.'),
      group('Nafn', text('hero.first', 'Fyrri lína', { big: true }), text('hero.last', 'Seinni lína', { big: true, note: 'skáletrað' })),
      group('Undir nafninu',
        text('hero.role', 'Starfsheiti', { placeholder: 'Sviðshöfundur' }),
        text('hero.place', 'Staður', { placeholder: 'Reykjavík' }),
        area('hero.line', 'Línan þín (birtist orð fyrir orð)', { rows: 3, hint: 'Hvert orð hangir eitt og sér á leiðinni, til skiptis vinstra og hægra megin. Settu *stjörnur* utan um orð til að lita það og stækka. 8–16 orð er fallegast; fleiri orð = lengra ferðalag.' })),
      group('Orðin í veggjunum og borðanum', marqueeField()),
      group('Leiðbeining', flag('hero.hint', 'Sýna „Skrunaðu ↓ eða smelltu“ og „Sleppa“', { hint: 'Litlu orðin neðst á opnuninni: vísbending um að skruna, og hnappur sem stekkur beint á Um mig.' })),
    ],
    about: () => [
      h('h2', {}, 'Um mig'), h('p', { class: 'lede' }, 'Settu *stjörnur* utan um orð til að skáletra þau í lit.'),
      group('Fyrirsögn', text('about.cue', 'Merki', { note: 'eins og ljósa-„cue“: Q1' }), text('about.heading', 'Fyrirsögn')),
      group('Texti', area('about.lead', 'Inngangur (stórt letur, lýsist upp orð fyrir orð)', { rows: 3 }), area('about.body', 'Meginmál', { rows: 9, hint: 'Auð lína á milli = ný efnisgrein.' })),
      group('Staðreyndir', list('about.facts', {
        title: f => f.label, sub: f => f.value, blank: () => ({ label: '', value: '' }), addLabel: 'Bæta við línu',
        fields: p => [text(p + '.label', 'Heiti'), text(p + '.value', 'Gildi')],
      })),
      h('p', { class: 'hint' }, 'Ferilskráin (hnappurinn undir textanum) er í sínum eigin flipa: „Ferilskrá“.'),
    ],
    cv: () => cvPanel(),
    folios: () => folioPanel(),
    work: () => [
      h('h2', {}, 'Verk'), h('p', { class: 'lede' }, 'Sýningar og verkefni, eins og leikskrá. Þegar músin fer yfir línu rennur heiti verksins yfir hana.'),
      group('Fyrirsögn', text('work.cue', 'Merki'), text('work.heading', 'Fyrirsögn'), area('work.intro', 'Stuttur inngangur', { rows: 2 })),
      group('Sýnishorn (showreel)', text('work.reel', 'Hlekkur á myndband', { type: 'url', placeholder: 'https://youtu.be/… eða https://vimeo.com/…', hint: 'YouTube eða Vimeo. Þá birtist hnappur við Verk og myndbandið spilast beint á síðunni.' }), text('work.reelLabel', 'Texti á hnappi', { placeholder: 'Sýnishorn' })),
      group('Úr dagatalinu', pastShows()),
      group('Listinn', list('work.items', {
        title: i => i.title, sub: i => [i.year, i.role].filter(Boolean).join(' · '),
        blank: () => ({ year: String(new Date().getFullYear()), title: '', role: '', place: '', link: '' }), addLabel: 'Bæta við verki',
        fields: (p, item, redraw) => [text(p + '.title', 'Heiti verks'), text(p + '.year', 'Ár'), text(p + '.role', 'Hlutverk þitt'), text(p + '.place', 'Staður / leikhús'), text(p + '.link', 'Hlekkur (valfrjálst)', { type: 'url', placeholder: 'https://', hint: 'Verkið opnast á síðunni þegar smellt er á það; hlekkurinn er neðst í því.' }),
          text(p + '.video', 'Myndband (valfrjálst)', { type: 'url', placeholder: 'https://youtu.be/…', hint: 'YouTube eða Vimeo: „Horfa“ spilar það beint á síðunni (og í leikskránni ef hún er á).' }),
          flag(p + '.hidden', 'Fela í Verk-listanum', { hint: 'Verkið sést þá ekki í listanum, en leikskráin þess virkar áfram (t.d. fyrir sýningu sem er ekki komin upp).' }),
          text(p + '.from', 'Birta frá (valfrjálst)', { type: 'date', hint: 'Verkið birtist í Verk þennan dag, t.d. daginn sem það er tilkynnt. Forskoðunin sýnir það alltaf. Ekki leyndarmál: það er samt í gögnum síðunnar.' }),
          ...workPageFields(p, redraw),
          ...scriptFields(p, redraw),
          ...programmeFields(p, redraw),
          ...corridorFields(p, redraw)],
      })),
    ],
    gallery: () => [
      h('h2', {}, 'Myndir'), h('p', { class: 'lede' }, 'Einu myndirnar á síðunni. Kaflinn birtist þegar fyrsta myndin er komin inn. Dragðu myndir hingað eða smelltu á +, dragðu til að raða, smelltu á mynd til að breyta texta.'),
      group('Fyrirsögn', text('gallery.cue', 'Merki'), text('gallery.heading', 'Fyrirsögn')),
      driveGroup(),
      galleryGrid(),
    ],
    reviews: () => [
      h('h2', {}, 'Umsagnir'), h('p', { class: 'lede' }, 'Það sem hefur verið skrifað um verkin þín: gagnrýni, umsagnir, orð frá fólki. Kaflinn birtist þegar fyrsta umsögnin er komin inn. Stutt umsögn verður stærri.'),
      group('Fyrirsögn', text('reviews.cue', 'Merki'), text('reviews.heading', 'Fyrirsögn'), area('reviews.intro', 'Stuttur inngangur (valfrjálst)', { rows: 2 })),
      group('Umsagnirnar', list('reviews.items', {
        title: r => (r.quote || '').replace(/\*/g, '').slice(0, 60), sub: r => [r.source, r.work].filter(Boolean).join(' · '),
        blank: () => ({ quote: '', source: '', work: '', link: '' }), addLabel: 'Bæta við umsögn',
        fields: p => [area(p + '.quote', 'Umsögnin', { rows: 3, hint: '*Stjörnur* lita orð.' }), text(p + '.source', 'Hver / hvar', { placeholder: 'Morgunblaðið — Jón Jónsson' }),
          choice(p + '.work', 'Um verkið', [['', '— ekkert sérstakt —'], ...((get('work.items') || []).filter(i => i.title).map(i => [String(i.title).replace(/\*/g, ''), String(i.title).replace(/\*/g, '')]))], { hint: 'Umsögnin birtist líka í leikskrá verksins.' }),
          text(p + '.link', 'Hlekkur á greinina (valfrjálst)', { type: 'url', placeholder: 'https://' })],
      })),
    ],
    quote: () => [
      h('h2', {}, 'Tilvitnun'), h('p', { class: 'lede' }, 'Stór setning sem lýsist upp orð fyrir orð þegar skrunað er.'),
      group('Setningin', area('quote.text', 'Texti', { rows: 4 }), text('quote.by', 'Eftir')),
    ],
    contact: () => [
      h('h2', {}, 'Samband'), h('p', { class: 'lede' }, 'Fyrirsögnin verður stór hlekkur: á netfangið, eða á fyrsta hlekkinn ef ekkert netfang er. Það sem er autt birtist ekki.'),
      ...(!get('contact.email') && !(get('contact.links') || []).some(l => /^https?:\/\/[^/]+\/[^/\s]+/.test(l.url || '')) ? [h('p', { class: 'warn' }, 'Hvorki netfang né hlekkur er komið inn, svo enginn getur haft samband ennþá.')] : []),
      group('Fyrirsögn', text('contact.cue', 'Merki'), text('contact.heading', 'Fyrirsögn'), area('contact.text', 'Texti', { rows: 3 })),
      group('Leiðir', text('contact.email', 'Netfang', { type: 'email', placeholder: 'nafn@dæmi.is' }), text('contact.phone', 'Sími (valfrjálst)', { placeholder: '+354 …' })),
      group('Hlekkir', h('p', { class: 'hint', style: { margin: '0 0 12px' } }, 'Instagram, TikTok, hvað sem er. Settu alla slóðina, t.d. https://www.instagram.com/notandanafn'),
        list('contact.links', {
          title: l => l.label, sub: l => (l.url || '').replace(/^https?:\/\/(www\.)?/, ''), blank: () => ({ label: '', url: 'https://' }), addLabel: 'Bæta við hlekk',
          fields: p => [text(p + '.label', 'Heiti', { placeholder: 'Instagram' }), text(p + '.url', 'Slóð', { type: 'url' }), ...(/instagram\.com\/?$/.test(get(p + '.url') || '') ? [h('p', { class: 'warn' }, 'Vantar notandanafnið aftan við slóðina — annars er hlekkurinn falinn.')] : [])],
        })),
    ],
    google: () => googlePanel(),
    stats: () => statsPanel(),
    chapters: () => chaptersPanel(),
    order: () => [
      h('h2', {}, 'Röð kafla'), h('p', { class: 'lede' }, 'Dragðu kaflana í þá röð sem þú vilt. Slökktu á kafla til að fela hann.'),
      orderList(),
    ],
    look: () => [
      h('h2', {}, 'Útlit'), h('p', { class: 'lede' }, 'Litir og letur.'),
      group('Letur', typeChoices()),
      group('Litir', color('theme.accent', 'Áherslulitur', SWATCH_ACCENT), color('theme.ink', 'Bakgrunnur', ['#0c0a09', '#0a0d14', '#140a0c', '#0b120e', '#17130f']), color('theme.paper', 'Letur', ['#efe7dc', '#ffffff', '#f4efe6', '#e6e1ff'])),
      group('Áferð', toggle('theme.grain', 'Filmukorn yfir öllu')),
      group('Valmyndin efst',
        toggle('theme.calmLink', 'Sýna „Kyrr útgáfa“ neðst á síðunni', { hint: 'Gestir geta slökkt á hreyfingunum (ganginum, orðunum sem fljúga) og fengið síðuna kyrra. Tæki sem biðja um minni hreyfingu fá hana alltaf kyrra.' }),
        toggle('theme.solidBar', 'Svartur borði undir valmyndinni', { hint: 'Eftir opnunina fær valmyndin svartan grunn svo hún blandist ekki textanum fyrir neðan. Slökktu til að hafa hana gegnsæja alla leið.' }),
        h('p', { class: 'hint', style: { margin: '10px 0 0' } }, 'Hvaða kaflar eru í valmyndinni velurðu undir Röð kafla.')),
    ],
    meta: () => [
      h('h2', {}, 'Leit & deiling'), h('p', { class: 'lede' }, 'Hvernig síðan birtist í Google og þegar henni er deilt.'),
      group('Texti', text('meta.title', 'Titill síðunnar'), area('meta.description', 'Lýsing', { rows: 3 })),
      group('Deilimynd', h('p', { class: 'hint', style: { margin: '0 0 10px' } }, 'Þessi mynd sést þegar hlekknum er deilt (Messenger, Facebook, iMessage, Slack).'), h('img', { src: '../img/share.png', alt: '', style: { width: '100%', borderRadius: '8px', display: 'block' } })),
      group('Enska',
        h('p', { class: 'hint', style: { margin: '0 0 10px' } }, 'Þegar kveikt er á þessu birtist ÍS | EN efst í stjórnborðinu. Veldu EN og skrifaðu enskan texta í sömu reiti. Þar sem enginn enskur texti er, sést íslenski textinn. Gestir fá EN-hnapp efst á síðunni.'),
        flag('meta.english', 'Síðan er líka á ensku', { onchange: () => { langSeg(); renderPanel(); sendPreview(); } }),
        h('p', { class: 'hint', style: { margin: '8px 0 0' } }, 'Tölvupóstar til gesta (staðfestingar, þakkir) eru áfram á íslensku.')),
      group('Sýnileiki', toggle('meta.indexable', 'Leyfa leitarvélum að finna síðuna', { hint: 'Slökkt þangað til þú ert tilbúin. Síðan er samt opin öllum sem hafa hlekkinn.' })),
    ],
    history: () => [h('h2', {}, 'Saga'), h('p', { class: 'lede' }, 'Allar útgáfur sem hafa verið birtar. Þú getur alltaf farið til baka.'), historyList()],
    account: () => accountPanel(),
  };

  /* ── Google ─────────────────────────────────────────
     Three things run on her Google account: a booking calendar (appointment schedule),
     upcoming shows (a calendar called "Sýningar") and the contact form (messages to Gmail
     plus a Sheet). The last two go through one small Apps Script: google/Code.gs. */
  const SCRIPT_RE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
  const BOOK_RE = /^https:\/\/(calendar\.google\.com\/calendar\/appointments\/|calendar\.app\.google\/)/;
  const CODE_URL = 'https://raw.githubusercontent.com/gunnitynes/tinna-tynes/main/google/Code.gs';
  function steps(...items) { return h('ol', { class: 'steps' }, ...items.map(t => h('li', {}, ...(Array.isArray(t) ? t : [t])))); }
  function guide(title, ...kids) { return h('details', { class: 'guide' }, h('summary', {}, title), ...kids); }
  const ext = (href, label) => h('a', { href, target: '_blank', rel: 'noopener' }, label);
  function state(ok, yes, no) { return h('p', { class: ok ? 'okay' : 'warn' }, (ok ? '● ' : '○ ') + (ok ? yes : no)); }

  function googlePanel() {
    const script = (get('google.script') || '').trim(), book = (get('booking.url') || '').trim();
    const testOut = h('span', { class: 'hint', style: { margin: '0 0 0 12px' } });
    const test = h('button', { class: 'btn btn--small', onclick: async () => {
      const u = (get('google.script') || '').trim();
      if (!SCRIPT_RE.test(u)) { testOut.textContent = 'Slóðin á að enda á /exec'; return; }
      testOut.textContent = 'Prófa…';
      try {
        const j = await fetch(u + '?a=events').then(r => r.json());
        testOut.textContent = j.ok ? `Virkar ✓ — ${j.events.length} viðburð${j.events.length === 1 ? 'ur' : 'ir'} á dagskrá` : 'Svarar, en eitthvað er að: ' + (j.error || '');
      } catch { testOut.textContent = 'Nær ekki sambandi. Er „Who has access“ stillt á „Anyone“?'; }
    } }, 'Prófa tenginguna');
    const copyCode = h('button', { class: 'btn btn--small', onclick: async () => {
      try { const code = await fetch(CODE_URL, { cache: 'no-store' }).then(r => r.text()); await navigator.clipboard.writeText(code); toast('Kóðinn er afritaður — límdu hann inn í Apps Script.'); }
      catch { open(CODE_URL, '_blank'); }
    } }, 'Afrita kóðann');

    return [
      h('h2', {}, 'Google'),
      h('p', { class: 'lede' }, 'Síðan getur tengst Google-aðganginum þínum (tinnatynes@tinnatynes.com): fólk bókar tíma beint í dagatalið þitt, sýningarnar þínar birtast sjálfkrafa úr Google Calendar og skilaboð af síðunni koma í Gmail. Allt er valfrjálst; það sem er ekki tengt birtist ekki.'),
      group('Staðan',
        state(BOOK_RE.test(book), 'Bókanir eru tengdar', 'Bókanir eru ekki tengdar (skref 1)'),
        state(SCRIPT_RE.test(script), 'Google-tengingin er komin (sýningar og skilaboðaform)', 'Google-tengingin er ekki komin (skref 2)')),

      group('1 · Bókanir — tími beint í dagatalið',
        h('p', { class: 'hint', style: { margin: '0 0 12px' } }, 'Google Calendar sér um bókanirnar: lausa tíma, árekstra við aðra viðburði, staðfestingarpóst og Google Meet-hlekk. Síðan sýnir bara bókunarsíðuna.'),
        guide('Svona setur þú það upp (5 mín)',
          steps(
            ['Opnaðu ', ext('https://calendar.google.com/calendar/u/0/r/appointment', 'Google Calendar'), ' skráð inn sem tinnatynes@tinnatynes.com.'],
            'Smelltu á „Búa til“ (+ Create) → „Tímaáætlun fyrir bókanir“ (Appointment schedule).',
            'Gefðu henni nafn (t.d. „Spjall“), veldu lengd (t.d. 30 mín) og hvenær þú ert laus. Hakaðu við „Google Meet“ ef fundirnir mega vera á netinu.',
            'Vista. Smelltu svo á bókunina í dagatalinu → „Deila“ (Share) → „Vefsíðu-innfelling“ (Website embed) → „Innbyggt dagatal“ (Inline) → afritaðu slóðina sem byrjar á https://calendar.google.com/calendar/appointments/…',
            'Límdu hana hér fyrir neðan. Bókunarsíðan birtist þá á vefnum, og allar bókanir fara beint í dagatalið þitt.')),
        toggle('booking.own', 'Nota bókunardagatal síðunnar', { hint: 'Fallegra og í stíl við síðuna. Þarf Google-tenginguna (skref 2). Lausir tímar koma úr reglunum hér fyrir neðan, mínus allt sem er þegar í dagatalinu þínu. Bókun fer beint í dagatalið þitt og gesturinn fær boð frá Google.' }),
        daysField(),
        toggle('booking.holidays', 'Lokað á frídögum', { hint: 'Rauðir dagar á Íslandi, aðfangadagur og gamlársdagur detta út af sjálfu sér. Aðra daga lokar þú með viðburði í dagatalinu þínu.' }),
        h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' } },
          text('booking.from', 'Fyrsti tími', { type: 'time' }), text('booking.to', 'Síðasti tími endar', { type: 'time' }),
          text('booking.minutes', 'Lengd (mín)', { type: 'number' }), text('booking.gap', 'Bil við aðra viðburði (mín)', { type: 'number' }),
          text('booking.notice', 'Fyrirvari (klst)', { type: 'number' }), text('booking.ahead', 'Hversu langt fram (dagar)', { type: 'number', hint: 'Mest 400. 390 dagar er rúmt ár.' })),
        text('booking.title', 'Heiti viðburðarins í dagatalinu'),
        toggle('booking.meet', 'Google Meet-hlekkur í boðinu'),
        text('booking.url', 'Varaleið: slóð á bókunarsíðu Google', { type: 'url', placeholder: 'https://calendar.google.com/calendar/appointments/schedules/…', hint: 'Löng slóð = bókunarsíðan birtist inni á vefnum. Stutt slóð (calendar.app.google/…) = hnappur sem opnar hana.' }),
        ...(book && !BOOK_RE.test(book) ? [h('p', { class: 'warn' }, 'Þetta lítur ekki út eins og bókunarslóð frá Google Calendar.')] : []),
        text('booking.heading', 'Fyrirsögn'), area('booking.text', 'Texti', { rows: 2 }), text('booking.button', 'Texti á hnappi (ef stutt slóð)')),

      group('2 · Google-tengingin — sýningar og skilaboð',
        h('p', { class: 'hint', style: { margin: '0 0 12px' } }, 'Lítið forrit (Apps Script) sem keyrir á Google-aðganginum þínum. Það les sýningarnar úr dagatalinu „Sýningar“ og tekur við skilaboðum af síðunni. Það sendir póst á þig, og staðfestingu til þeirra sem taka frá sæti.'),
        guide('Svona setur þú það upp (10 mín, einu sinni)',
          steps(
            ['Opnaðu ', ext('https://script.google.com/home/projects/create', 'script.google.com'), ' skráð inn sem tinnatynes@tinnatynes.com. Nýtt verkefni opnast.'],
            ['Eyddu því sem stendur í Code.gs, ', copyCode, ' og límdu hann inn. Gefðu verkefninu nafn efst (t.d. „Vefsíðan“) og vistaðu (⌘S).'],
            'Veldu „setup“ í fellilistanum efst og ýttu á ▶ Run. Google biður um leyfi: Review permissions → veldu aðganginn → Allow. Þetta býr til dagatalið „Sýningar“ og skjalið „Vefsíða — skilaboð“ í Drive.',
            'Deploy (efst til hægri) → New deployment → tannhjólið → Web app. Execute as: Me. Who has access: Anyone. → Deploy.',
            'Afritaðu „Web app URL“ (endar á /exec) og límdu hér fyrir neðan. Ýttu svo á „Prófa tenginguna“.',
            'Ef þú breytir kóðanum seinna: Deploy → Manage deployments → blýantur → Version: New version → Deploy. Slóðin helst sú sama.')),
        text('google.script', 'Slóð á Google-tenginguna', { type: 'url', placeholder: 'https://script.google.com/macros/s/…/exec' }),
        h('div', { style: { margin: '-4px 0 14px' } }, test, testOut),
        ...(script && !SCRIPT_RE.test(script) ? [h('p', { class: 'warn' }, 'Slóðin á að byrja á https://script.google.com/macros/s/ og enda á /exec')] : [])),

      group('3 · Á döfinni — sýningarnar úr dagatalinu',
        h('p', { class: 'hint', style: { margin: '0 0 12px' } }, 'Settu sýningar og viðburði í dagatalið „Sýningar“ í Google Calendar (í tölvunni eða símanum). Heiti, tími og staður birtast á síðunni innan 5 mínútna. Settu hlekk (t.d. á miða) í lýsinguna og hann verður „Nánar“-hnappur. Liðnir viðburðir hverfa sjálfir.'),
        h('p', { class: 'hint', style: { margin: '0 0 12px' } }, 'Sætapantanir: skrifaðu línuna „Sæti: 40“ (eða hvaða fjölda sem er) í lýsingu viðburðarins. Þá birtist „Taka frá sæti“ á síðunni og hve mörg sæti eru laus. Hver gestur getur tekið frá 1–6 sæti; þú færð póst við hverja pöntun, gesturinn fær staðfestingu, og allar pantanir safnast í flipann „Sætapantanir“ í skjalinu „Vefsíða — skilaboð“. Þegar sætin klárast stendur „Uppselt“. Línan sjálf sést ekki á síðunni.'),
        text('events.heading', 'Fyrirsögn'), area('events.text', 'Texti', { rows: 2 }), text('events.empty', 'Texti þegar ekkert er á dagskrá'),
        h('p', { class: 'hint', style: { margin: '6px 0 12px' } }, 'Við hverja sýningu eru hnapparnir „+ Í dagatalið“ og „Deila“. Þegar uppselt er geta gestir skráð sig á biðlista: þú færð póst, og nöfnin safnast í flipann „Biðlisti“.'),
        toggle('events.notify', '„Láttu mig vita“ — fólk skilur eftir netfang', { hint: 'Netföngin safnast í flipann „Póstlisti“ í skjalinu „Vefsíða — skilaboð“. Þegar ný sýning kemur: afritaðu netföngin í BCC og sendu einn póst.' }),
        text('events.notifyText', 'Textinn við reitinn', { placeholder: 'Viltu vita þegar *næsta sýning* kemur á dagskrá?' })),

      group('4 · Skilaboðaform',
        toggle('contact.form', 'Sýna skilaboðaform í Samband', { hint: 'Virkar þegar skref 2 er komið. Skilaboðin koma í Gmail (svaraðu beint til að svara sendandanum) og safnast í skjalið „Vefsíða — skilaboð“.' })),

      group('5 · Lénið tinnatynes.com',
        h('p', { class: 'hint', style: { margin: 0 } }, 'Síðan er á tinnatynes.com. Lénið er skráð hjá Porkbun; þar eru líka póststillingarnar (MX, SPF, DKIM, DMARC). Ekki breyta þeim nema þú vitir hvað þú ert að gera. Nánar í google/LEIÐBEININGAR.md.')),
    ];
  }

  // booking days: seven toggles, stored as weekday numbers (0 = sunday)
  function daysField() {
    const names = ['Mán', 'Þri', 'Mið', 'Fim', 'Fös', 'Lau', 'Sun'], nums = [1, 2, 3, 4, 5, 6, 0];
    const cur = () => (Array.isArray(get('booking.days')) ? get('booking.days') : [1, 2, 3, 4, 5]).map(Number);
    return h('div', { class: 'f' }, h('span', {}, 'Dagar sem má bóka'),
      h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, ...nums.map((n, i) => h('button', {
        class: 'btn btn--small' + (cur().includes(n) ? ' btn--accent' : ''), type: 'button',
        onclick: () => { const c = cur(); set('booking.days', c.includes(n) ? c.filter(x => x !== n) : [...c, n].sort()); renderPanel(); },
      }, names[i]))));
  }

  // marquee is stored as an array; edited as one word per line
  function marqueeField() {
    const en = inEn({}), p = en ? 'hero.marquee_en' : 'hero.marquee';
    const ta = h('textarea', { rows: 5, placeholder: en ? (get('hero.marquee') || []).join('\n') : '' }); ta.value = (get(p) || []).join('\n');
    ta.addEventListener('input', () => set(p, ta.value.split('\n').map(s => s.trim()).filter(Boolean)));
    return h('label', { class: 'f' + (en ? ' f--en' : '') }, h('span', {}, 'Orð í borðanum', en ? enTag() : null), ta, h('p', { class: 'hint', style: { margin: '2px 0 0' } }, 'Eitt orð eða orðasamband í hverja línu.'));
  }

  function typeChoices() {
    const cur = get('theme.type') || 'serif';
    const opts = [['serif', 'Aa', 'Klassískt', '"Instrument Serif", serif'], ['grotesk', 'Aa', 'Nútímalegt', '"Space Grotesk", sans-serif'], ['mono', 'Aa', 'Ritvél', '"JetBrains Mono", monospace']];
    const box = h('div', { class: 'choices' });
    opts.forEach(([v, s, l, ff]) => { const b = h('button', { class: v === cur ? 'on' : '', onclick: () => { set('theme.type', v, { instant: true }); $$('button', box).forEach(x => x.classList.toggle('on', x === b)); } }, h('b', { style: { fontFamily: ff } }, s), h('span', {}, l)); box.append(b); });
    if (!document.querySelector('#gfx')) document.head.append(h('link', { id: 'gfx', rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500&display=swap' }));
    return box;
  }

  /* ── her own chapters: she can grow the site ── */
  const CHAP_TYPES = { text: 'Texti', image: 'Texti og mynd', statement: 'Stór setning', list: 'Listi', video: 'Myndband', audio: 'Hljóð' };
  const CHAP_HINTS = {
    text: 'Fyrirsögn og texti. Gott fyrir t.d. Kennsla, Nám, Um verkefnið.',
    image: 'Mynd á annarri hliðinni, texti á hinni.',
    statement: 'Ein setning, stór, sem lýsist upp orð fyrir orð (eins og tilvitnunin).',
    list: 'Lína fyrir línu með ári: t.d. Verðlaun, Námskeið, Sýningar í vinnslu, Fjölmiðlar.',
    video: 'YouTube- eða Vimeo-myndband með texta undir.',
    audio: 'Hljóðverk, upplestur, útvarpsleikrit: þín eigin skrá (spilast í spilara í stíl síðunnar), eða SoundCloud / Spotify.',
  };
  const plain = s => String(s || '').replace(/\*/g, '').trim();
  function addChapter(type) {
    const id = 'k-' + Math.random().toString(36).slice(2, 7);
    const c = { id, type, cue: '', heading: type === 'statement' ? '' : CHAP_TYPES[type], intro: '', text: '' };
    if (type === 'list') c.items = [{ year: '', title: '', text: '', link: '' }];
    if (type === 'audio') c.tracks = [{ title: '', src: '', note: '' }];
    if (!Array.isArray(DRAFT.chapters)) DRAFT.chapters = [];
    DRAFT.chapters.push(c);
    const at = DRAFT.sections.findIndex(s => s.id === 'contact');
    DRAFT.sections.splice(at < 0 ? DRAFT.sections.length : at, 0, { id, show: true });
    CHAP_OPEN.clear(); CHAP_OPEN.add(DRAFT.chapters.length - 1);
    changed({ instant: true }); renderPanel(); sendPreview(id);
    toast('Nýr kafli bættist við, rétt fyrir ofan Samband. Færðu hann til undir Röð kafla.');
  }
  const CHAP_OPEN = new Set();
  function chapterFields(p, c) {
    const t = c.type || 'text', si = (get('sections') || []).findIndex(s => s.id === c.id);
    const button = () => group('Hnappur (valfrjálst)', text(p + '.button.label', 'Texti á hnappi', { placeholder: 't.d. Lesa meira' }), text(p + '.button.url', 'Slóð', { type: 'url', placeholder: 'https://' }));
    const out = [
      h('p', { class: 'hint', style: { margin: '0 0 10px' } }, CHAP_TYPES[t] + ': ' + CHAP_HINTS[t]),
      si >= 0 ? toggle(`sections.${si}.show`, 'Sýna þennan kafla') : null,
      si >= 0 && t !== 'statement' ? toggle(`sections.${si}.nav`, 'Í valmyndinni efst') : null,
      text(p + '.cue', 'Merki', { note: 'eins og ljósa-„cue“, t.d. Q7 (autt = sjálfvirkt)' }),
      text(p + '.heading', t === 'statement' ? 'Smá fyrirsögn (valfrjálst)' : 'Fyrirsögn', { big: t !== 'statement', hint: t === 'statement' ? null : '*Stjörnur* utan um orð lita þau.' }),
      t !== 'statement' ? text(p + '.menuLabel', 'Styttra heiti í valmyndinni (valfrjálst)') : null,
      t !== 'statement' ? text(p + '.intro', 'Undirfyrirsögn (valfrjálst)', { hint: 'Ein lína við hlið fyrirsagnarinnar.' }) : null,
    ];
    if (t === 'statement') out.push(area(p + '.text', 'Setningin', { rows: 3, hint: '*Stjörnur* utan um orð lita þau.' }), text(p + '.by', 'Eftir (valfrjálst)'));
    if (t === 'text') out.push(area(p + '.text', 'Texti', { rows: 8, hint: 'Auð lína á milli = ný efnisgrein.' }), flag(p + '.wide', 'Tveir dálkar (fyrir langan texta)'), button());
    if (t === 'image') out.push(image(p + '.image', 'Mynd'), text(p + '.caption', 'Myndatexti (valfrjálst)'), area(p + '.text', 'Texti', { rows: 6 }), flag(p + '.flip', 'Myndin hægra megin'), button());
    if (t === 'list') out.push(area(p + '.text', 'Texti fyrir ofan listann (valfrjálst)', { rows: 3 }),
      group('Línur', list(p + '.items', {
        title: i => plain(i.title), sub: i => i.year || '', blank: () => ({ year: '', title: '', text: '', link: '' }), addLabel: 'Bæta við línu',
        fields: q => [text(q + '.year', 'Ár eða merki', { placeholder: '2026' }), text(q + '.title', 'Heiti'), area(q + '.text', 'Lýsing (valfrjálst)', { rows: 2 }), text(q + '.link', 'Hlekkur (valfrjálst)', { type: 'url', placeholder: 'https://' })],
      })), button());
    if (t === 'audio') out.push(area(p + '.text', 'Texti fyrir ofan (valfrjálst)', { rows: 3 }),
      group('Hljóðin', list(p + '.tracks', {
        title: x => plain(x.title) || (x.src ? String(x.src).split('/').pop() : ''), sub: x => /soundcloud/i.test(x.src || '') ? 'SoundCloud' : /spotify/i.test(x.src || '') ? 'Spotify' : /^audio\//.test(x.src || '') ? 'þín skrá' : '',
        blank: () => ({ title: '', src: '', note: '' }), addLabel: 'Bæta við hljóði',
        fields: q => [text(q + '.title', 'Heiti'), audioField(q + '.src'), area(q + '.note', 'Lýsing (valfrjálst)', { rows: 2 })],
      })), button());
    if (t === 'video') out.push(text(p + '.video', 'Slóð myndbandsins', { type: 'url', placeholder: 'https://www.youtube.com/watch?v=…', hint: 'YouTube eða Vimeo. Afritaðu slóðina úr vafranum.' }), area(p + '.text', 'Texti undir (valfrjálst)', { rows: 3 }), button());
    out.push(text(p + '.from', 'Birta frá (valfrjálst)', { type: 'date', hint: 'Kaflinn birtist á síðunni þennan dag. Forskoðunin sýnir hann alltaf. Ekki leyndarmál: hann er samt í gögnum síðunnar.' }));
    out.push(h('div', { style: { display: 'flex', gap: '8px', marginTop: '12px' } }, h('button', { class: 'btn btn--small', onclick: () => sendPreview(c.id) }, 'Sjá á síðunni →')));
    return out.filter(Boolean);
  }
  // a sound: a link (SoundCloud, Spotify, a file somewhere) or her own file, uploaded with the site
  function audioField(path) {
    const wrap = h('div', {});
    const draw = () => {
      const cur = get(path) || '';
      wrap.innerHTML = '';
      wrap.append(text(path, 'Hljóðið', { shared: true, placeholder: 'https://soundcloud.com/… eða Spotify-hlekkur', hint: 'Límdu hlekk á SoundCloud eða Spotify, eða hladdu upp þinni eigin skrá (mp3, m4a eða wav, mest 20 MB).' }),
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', margin: '-4px 0 14px' } },
          h('button', { class: 'btn btn--small', onclick: async () => { const [f] = await pickFiles(false, 'audio/*,.mp3,.m4a,.wav,.aac,.ogg'); if (!f) return; const p = await addAudio(f); if (p) { set(path, p, { instant: true }); draw(); } } }, cur && /^audio\//.test(cur) ? 'Skipta um skrá' : 'Hlaða upp skrá'),
          PENDING.has(cur) ? h('span', { class: 'hint', style: { margin: 0 } }, 'ný skrá · fer upp þegar þú birtir') : null));
    };
    draw();
    return wrap;
  }
  /* ── from Baksviðs: drafts she made backstage. The studio is on this same site, so its storage is
     this browser's too. A draft goes in as a HIDDEN chapter in this draft: nothing shows on the site
     until she switches it on and publishes. */
  function fromBaksvid() {
    const box = h('div', {});
    import('../js/baksvid/store.js?v=20261222c').then(async S => {
      const list = (await S.items.all('post')).filter(p => !p.trashed && p.status !== 'taken');
      if (!list.length) return;
      box.append(group('Úr Baksviðs', h('p', { class: 'hint', style: { margin: '0 0 10px' } }, 'Drög sem þú gerðir baksviðs, úr dagbókinni eða handriti. Þau fara inn sem falinn kafli: ekkert sést á síðunni fyrr en þú kveikir á kaflanum og birtir.'),
        ...list.map(p => h('div', { class: 'bak-draft' },
          h('b', {}, p.title || 'Án fyrirsagnar'),
          h('p', { class: 'hint', style: { margin: '2px 0 8px' } }, String(p.text || '').slice(0, 160) + (String(p.text || '').length > 160 ? '…' : '')),
          h('button', { class: 'btn btn--small', onclick: async () => {
            const id = 'k-' + Math.random().toString(36).slice(2, 7);
            if (!Array.isArray(DRAFT.chapters)) DRAFT.chapters = [];
            DRAFT.chapters.push({ id, type: 'text', cue: '', heading: p.title || '', intro: '', text: p.text || '' });
            const at = DRAFT.sections.findIndex(s => s.id === 'contact');
            DRAFT.sections.splice(at < 0 ? DRAFT.sections.length : at, 0, { id, show: false });
            p.status = 'taken'; p.taken = Date.now(); p.updated = Date.now();
            await S.items.put(p);
            CHAP_OPEN.clear(); CHAP_OPEN.add(DRAFT.chapters.length - 1);
            changed({ instant: true }); renderPanel();
            toast('Kominn inn sem falinn kafli. Kveiktu á „Sýna þennan kafla“ þegar hann er tilbúinn, og birtu.');
          } }, 'Setja inn sem falinn kafla')))));
    }).catch(() => { });
    return box;
  }
  function chaptersPanel() {
    return [
      h('h2', {}, 'Nýir kaflar'),
      h('p', { class: 'lede' }, 'Hér stækkarðu síðuna. Veldu tegund og nýr kafli birtist, með sama útliti og hinir. Þú raðar honum og felur undir Röð kafla, og getur alltaf eytt honum (✕).'),
      fromBaksvid(),
      group('Bæta við kafla', h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } },
        Object.entries(CHAP_TYPES).map(([k, l]) => h('button', { class: 'btn', title: CHAP_HINTS[k], onclick: () => addChapter(k) }, '+ ' + l)))),
      (get('chapters') || []).length
        ? group('Þínir kaflar', list('chapters', {
          _open: CHAP_OPEN,
          title: c => plain(c.heading) || plain(c.text).slice(0, 40) || 'Nýr kafli', sub: c => CHAP_TYPES[c.type] + ((get('sections') || []).some(s => s.id === c.id && s.show === false) ? ' · falinn' : c.from && c.from > new Date().toISOString().slice(0, 10) ? ` · birtist ${c.from.slice(8, 10)}.${c.from.slice(5, 7)}.` : ''),
          thumb: c => c.type === 'image' && c.image ? c.image : null,
          blank: null, fields: (p, c) => chapterFields(p, c),
          onremove: c => { DRAFT.sections = DRAFT.sections.filter(s => s.id !== c.id); setTimeout(() => { renderPanel(); sendPreview(); }, 0); },
        }))
        : h('p', { class: 'hint' }, 'Engir nýir kaflar enn.'),
    ];
  }

  function orderList() {
    const NAMES = { about: 'Um mig', work: 'Verk', reviews: 'Umsagnir', events: 'Á döfinni', gallery: 'Myndir', booking: 'Bókanir', quote: 'Tilvitnun', contact: 'Samband' };
    const chapName = id => { const c = (get('chapters') || []).find(c => c.id === id); return c ? (plain(c.heading) || CHAP_TYPES[c.type] || 'Nýr kafli') + ' · þinn kafli' : null; };
    return h('div', {}, list('sections', {
      noDelete: true, title: s => NAMES[s.id] || chapName(s.id) || s.id,
      sub: s => s.show === false ? 'falið' : s.nav === false && s.id !== 'quote' ? 'ekki í valmynd' : '', blank: null,
      fields: (p, s) => [toggle(p + '.show', 'Sýna þennan kafla'), s.id === 'quote' ? null : toggle(p + '.nav', 'Í valmyndinni efst', { hint: 'Slökktu til að kaflinn sé á síðunni en ekki í valmyndinni.' })].filter(Boolean),
    }), h('p', { class: 'hint', style: { margin: '14px 0 0' } }, 'Viltu fleiri kafla? Farðu í Nýir kaflar.'));
  }

  // a drop-down
  function choice(path, label, options, o = {}) {
    const cur = get(path) ?? '';
    const sel = h('select', {}, ...options.map(([v, l]) => { const op = h('option', { value: v }, l); if (v === cur) op.selected = true; return op; }));
    if (cur && !options.some(([v]) => v === cur)) sel.prepend(h('option', { value: cur, selected: true }, cur));
    sel.addEventListener('change', () => set(path, sel.value, { instant: true }));
    return h('label', { class: 'f' }, h('span', {}, label), sel, o.hint ? h('p', { class: 'hint', style: { margin: '2px 0 0' } }, o.hint) : null);
  }

  // a checkbox that is on only when the value is true (missing = off)
  function flag(path, label, o = {}) {
    const cb = h('input', { type: 'checkbox' }); cb.checked = get(path) === true;
    cb.addEventListener('change', () => { set(path, cb.checked, { instant: true }); o.onchange && o.onchange(cb.checked); });
    return h('label', { class: 'toggle' }, h('span', {}, label, o.hint ? h('div', { class: 'hint', style: { margin: '2px 0 0' } }, o.hint) : null), cb, h('i'));
  }

  /* ── programmes (leikskrá): a page per work, for the audience, reached by a QR code ── */
  const SITE = 'https://tinnatynes.com';
  const SLUG_MAP = { 'þ': 'th', 'æ': 'ae', 'ð': 'd', 'ö': 'o', 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ý': 'y' };
  const slugOf = s => String(s || '').toLowerCase().replace(/\*/g, '').replace(/[þæðöáéíóúý]/g, c => SLUG_MAP[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const progSlugAt = p => get(p + '.programme.slug') || slugOf(get(p + '.title'));
  let PROG_V = null;   // the preview shows this programme instead of the front page
  let FOLIO_M = null;  // …or this portfolio (Möppur)
  function previewWork(v) {
    PROG_V = v; FOLIO_M = null; previewReady = false;
    frame().src = '../verk/?preview&v=' + encodeURIComponent(v);
  }
  // shows in her calendar that have ended, not yet in Verk: one click makes each a line
  let PAST = null, drawPast = null;   // drawPast: only this box is drawn again when the shows arrive, so an open card below stays open
  function pastShows() {
    const box = h('div', {});
    const u = (get('google.script') || '').trim();
    if (!SCRIPT_RE.test(u)) return h('p', { class: 'hint', style: { margin: 0 } }, 'Þegar Google-tengingin er komin finnur stjórnborðið hér sýningar sem eru liðnar og býðst til að setja þær í Verk.');
    const MON = ['jan.', 'feb.', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'sept.', 'okt.', 'nóv.', 'des.'];
    const when = s => { const [y, m] = s.split('-'); return `${MON[+m - 1]} ${y}`; };
    const draw = () => {
      box.innerHTML = '';
      if (PAST === 'wait') return box.append(h('p', { class: 'hint', style: { margin: 0 } }, 'Sæki liðnar sýningar úr dagatalinu…'));
      if (!Array.isArray(PAST)) return box.append(h('p', { class: 'hint', style: { margin: 0 } }, PAST && PAST.error === 'unknown' ? 'Þetta þarf nýjustu útgáfuna af Google-tengingunni.' : 'Gat ekki sótt sýningarnar núna.'));
      const items = get('work.items') || [], ks = new Set(items.flatMap(i => [slugOf(i.title), i.programme && i.programme.slug].filter(Boolean))), gone = get('work.dismissed') || [];
      const fresh = PAST.filter(s => !ks.has(slugOf(s.title)) && !(s.prog && ks.has(s.prog)) && !gone.includes(slugOf(s.title)));
      if (!fresh.length) return box.append(h('p', { class: 'hint', style: { margin: 0 } }, 'Allar liðnar sýningar í dagatalinu „Sýningar“ eru komnar í Verk.'));
      box.append(h('p', { class: 'hint', style: { margin: '0 0 10px' } }, 'Sýningar í dagatalinu „Sýningar“ sem eru búnar. Einn smellur setur verkið efst í Verk, með ári, heiti og stað; þú bætir hlutverkinu við.'));
      fresh.forEach(s => box.append(h('div', { class: 'past' },
        h('div', { class: 'past__t' }, h('b', {}, s.title), h('small', {}, [s.count === 1 ? '1 sýning' : `${s.count} sýningar`, s.first.slice(0, 7) === s.last.slice(0, 7) ? when(s.last) : `${when(s.first)} – ${when(s.last)}`, s.place].filter(Boolean).join(' · '))),
        h('button', { class: 'btn btn--small btn--accent', onclick: () => {
          const y1 = s.first.slice(0, 4), y2 = s.last.slice(0, 4);
          const arr = get('work.items') || [];
          arr.unshift({ year: y1 === y2 ? y2 : `${y1}–${y2.slice(2)}`, title: s.title, role: '', place: s.place || '', link: '' });
          if (!get('work.items')) set('work.items', arr, { instant: true }); else changed({ instant: true });
          toast(`„${s.title}“ er komið efst í Verk. Bættu hlutverkinu þínu við.`); renderPanel();
        } }, '+ Í Verk'),
        h('button', { class: 'btn btn--small', title: 'Ekki bjóða þessa sýningu aftur', onclick: () => { set('work.dismissed', [...gone, slugOf(s.title)], { instant: true }); draw(); } }, 'Hunsa'))));
    };
    drawPast = draw;
    if (PAST == null) {
      PAST = 'wait';
      fetch(u + '?a=past', { cache: 'no-store' }).then(r => r.json()).then(j => { PAST = j && j.ok ? j.shows : { error: (j && j.error) || 'no' }; })
        .catch(() => { PAST = { error: 'net' }; }).then(() => { if (TAB === 'work' && drawPast) drawPast(); });
    }
    draw();
    return box;
  }
  function previewProgramme(v) {
    PROG_V = v; FOLIO_M = null; previewReady = false;
    frame().src = '../leikskra/?preview&v=' + encodeURIComponent(v);
  }
  function loadScript(src) {
    return new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
  }
  // a QR code to print for the theatre: black on white (scanners like it best), with the title under it
  async function qrPng(url, title) {
    await loadScript('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js');
    const q = window.qrcode(0, 'M'); q.addData(url); q.make();
    const n = q.getModuleCount(), cell = Math.floor(1000 / (n + 8)), size = cell * (n + 8);
    const cv = document.createElement('canvas'); cv.width = size; cv.height = size + 230;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + 4) * cell, (r + 4) * cell, cell, cell);
    await document.fonts.load('italic 64px "Instrument Serif"').catch(() => { });
    g.textAlign = 'center';
    g.font = '500 26px "JetBrains Mono", monospace'; g.fillText('LEIKSKRÁ', size / 2, size + 40);
    g.font = 'italic 64px "Instrument Serif", Georgia, serif'; g.fillText(String(title).replace(/\*/g, ''), size / 2, size + 120, size - 80);
    g.font = '24px "JetBrains Mono", monospace'; g.fillStyle = '#555'; g.fillText(url.replace(/^https:\/\//, ''), size / 2, size + 180, size - 80);
    return new Promise(r => cv.toBlob(r, 'image/png'));
  }
  function programmeFields(p, redraw) {
    const on = get(p + '.programme.on') === true;
    const head = flag(p + '.programme.on', 'Leikskrá — sér síða fyrir þetta verk', {
      hint: 'Síða fyrir áhorfendur: texti frá þér, aðstandendur, myndir og gestabók. Prentaðu QR-kóðann og settu hann í salinn. Í Verk-listanum verður hnappurinn „Leikskrá“.',
      onchange: v => { if (v && !get(p + '.programme.slug')) set(p + '.programme.slug', slugOf(get(p + '.title')), { instant: true }); redraw(); },
    });
    if (!on) return [head];
    const v = progSlugAt(p), url = `${SITE}/leikskra/?v=${v}`;
    const out = h('span', { class: 'hint', style: { margin: '0 0 0 10px' } });
    return [head, h('div', { class: 'pg-box' },
      text(p + '.programme.slug', 'Slóð', { placeholder: slugOf(get(p + '.title')), hint: `${SITE}/leikskra/?v=${v} — breyttu bara ef þú vilt aðra slóð; QR-kóðar sem þú hefur prentað vísa á þá gömlu. Síða verksins notar sömu slóð: /verk/?v=${v}` }),
      area(p + '.programme.text', 'Texti frá þér', { rows: 6, hint: 'Fyrir áhorfendur í salnum. Fyrsta efnisgreinin verður stór. Auð lína = ný efnisgrein. *Stjörnur* lita orð. Myndirnar og aðstandendurnir koma af síðu verksins hér fyrir ofan.' }),
      toggle(p + '.programme.guestbook', 'Gestabók („Orð úr salnum“)', { hint: 'Áhorfendur skilja eftir orð sem birtast strax. Þú færð póst við hvert. Til að fela eitt: flipinn „Gestabók“ í skjalinu „Vefsíða — skilaboð“ → taktu hakið úr „Birta“.' }),
      h('p', { class: 'hint', style: { margin: '4px 0 10px' } }, 'Sýningar í dagatalinu „Sýningar“ tengjast leikskránni sjálfar ef heitið byrjar eins og heiti verksins (eða með línunni „Leikskrá: ' + v + '“ í lýsingunni). Þá birtist næsta sýning í leikskránni, og daginn eftir fá þau sem tóku frá sæti þakkarpóst með hlekk á gestabókina.'),
      h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
        h('button', { class: 'btn btn--small', onclick: () => previewProgramme(v) }, 'Forskoða leikskrána'),
        h('a', { class: 'btn btn--small', href: url, target: '_blank', rel: 'noopener' }, 'Opna ↗'),
        h('button', { class: 'btn btn--small', onclick: async () => {
          out.textContent = 'Bý til…';
          try { const blob = await qrPng(url, get(p + '.title')); const a = h('a', { href: URL.createObjectURL(blob), download: `leikskra-${v}-qr.png` }); document.body.append(a); a.click(); a.remove(); out.textContent = 'QR-kóðinn er kominn í niðurhal. Birtu síðuna áður en þú prentar.'; }
          catch { out.textContent = 'Tókst ekki að búa til QR-kóða.'; }
        } }, 'Sækja QR-kóða'), out))];
  }

  // an excerpt from the script on the work's page, set as script pages
  function scriptFields(p, redraw) {
    const head = flag(p + '.script.on', 'Úr handritinu — kafli til að lesa', { hint: 'Brot úr handritinu birtist á síðu verksins eins og á handritssíðu, með hnappi til að biðja um handritið í heild.', onchange: redraw });
    if (get(p + '.script.on') !== true) return [head];
    const v = progSlugAt(p);
    return [head, h('div', { class: 'pg-box' },
      area(p + '.script.note', 'Inngangur (valfrjálst)', { rows: 2, placeholder: 'Annað atriði. Eldhúsið, um nótt.' }),
      area(p + '.script.text', 'Kaflinn', { rows: 14, placeholder: '.Eldhúsið. Nótt.\n\nLjós kviknar í ísskápnum.\n\n@ANNA\n(hvíslar)\nErtu vakandi?', hint: 'Afritaðu beint úr Baksviðs. Annars: punktur fremst = atriði, @NAFN = persóna, línurnar undir nafninu = það sem persónan segir, (svigar) = hvernig. Athugasemdir og merki birtast ekki.' }),
      h('p', { class: 'warn' }, 'Settu bara inn það sem má lesa: textinn verður opinber um leið og þú birtir. Það er erfiðara að afrita hann af síðunni, en ekki ómögulegt.'),
      h('button', { class: 'btn btn--small', onclick: () => previewWork(v) }, 'Forskoða síðuna'))];
  }
  // the opening takes the show's words while it is coming up
  function corridorFields(p, redraw) {
    const head = flag(p + '.corridor.on', 'Gangurinn fylgir sýningunni', { hint: 'Fyrir sýningu fær gangurinn á forsíðunni heiti verksins, orðin þín og dagsetninguna á veggina, og neðst stendur hve langt er í hana. Eftir síðustu sýningu verður hann aftur eins og hann var.', onchange: redraw });
    if (get(p + '.corridor.on') !== true) return [head];
    return [head, h('div', { class: 'pg-box' },
      text(p + '.corridor.words', 'Orð á veggina', { placeholder: 'myrkur, síminn hringir, systur', hint: 'Fjögur til sex stutt orð úr heimi verksins, með kommu á milli.' }),
      text(p + '.corridor.weeks', 'Byrjar svona mörgum vikum fyrir sýningu', { type: 'number', placeholder: '4' }),
      h('p', { class: 'hint', style: { margin: 0 } }, 'Dagsetningarnar koma úr dagatalinu „Sýningar“: heiti viðburðarins þarf að byrja eins og heiti verksins. Forskoðunin sýnir ganginn alltaf svona; á síðunni sjálfri breytist hann bara þegar sýning er fram undan.'))];
  }
  // a work's own page (verk/?v=slug): her words about it, the photos, the credits; video and reviews come from elsewhere
  function workPageFields(p, redraw) {
    const v = progSlugAt(p);
    // photos: chosen from the pictures in Myndir (and any already chosen)
    const chosen = () => get(p + '.programme.photos') || [];
    const pool = [...new Set([...(get('gallery.items') || []).map(i => i.src).filter(Boolean), ...chosen()])];
    const pics = h('div', { class: 'pg-pick' }, ...pool.map(src => {
      const b = h('button', { class: 'pg-pick__i' + (chosen().includes(src) ? ' on' : ''), style: { backgroundImage: `url("${srcUrl(src)}")` }, title: 'Velja / afvelja',
        onclick: () => { const c = chosen(); set(p + '.programme.photos', c.includes(src) ? c.filter(x => x !== src) : [...c, src], { instant: true }); b.classList.toggle('on'); b.dataset.n = ''; num(); } });
      return b;
    }));
    const num = () => { const c = chosen(); [...pics.children].forEach((b, k) => { const i = c.indexOf(pool[k]); b.dataset.n = i < 0 ? '' : String(i + 1); }); };
    num();
    return [h('div', { class: 'pg-box pg-box--work' },
      h('div', { class: 'pg-box__h' }, 'Síða verksins'),
      toggle(p + '.page', 'Sér síða fyrir verkið', { hint: `Þegar eitthvað er komið hér (texti, myndir, aðstandendur), myndband eða umsögn um verkið, fær það sína eigin síðu: ${SITE}/verk/${v}/ (nokkrum mínútum eftir að þú birtir). Línan í Verk opnar hana. Þegar hlekknum er deilt (Messenger, Instagram, tölvupóstur) birtist spjald með fyrstu myndinni og heiti verksins.` }),
      area(p + '.text', 'Um verkið', { rows: 5, hint: 'Fyrsta efnisgreinin verður stór. Auð lína = ný efnisgrein. *Stjörnur* lita orð.' }),
      h('div', { class: 'f' }, h('span', {}, 'Myndir', h('small', {}, 'smelltu til að velja, í þeirri röð sem þú vilt')), pool.length ? pics : h('p', { class: 'hint', style: { margin: 0 } }, 'Settu myndir fyrst inn í Myndir; þá getur þú valið þær hér.')),
      h('div', { class: 'f' }, h('span', {}, 'Aðstandendur'), list(p + '.programme.credits', {
        title: c => c.name, sub: c => c.role, blank: () => ({ role: '', name: '' }), addLabel: 'Bæta við línu',
        fields: q => [text(q + '.role', 'Hlutverk', { placeholder: 'Leikstjórn' }), text(q + '.name', 'Nafn / nöfn', { placeholder: 'Nafn · Nafn' }),
          text(q + '.link', 'Hlekkur (valfrjálst)', { shared: true, placeholder: 'https://… eða @nafn', hint: 'Nafnið verður hlekkur: vefsíða, eða @nafn á Instagram. Settu eitt nafn í hverja línu ef hvert á að fá sinn hlekk.' })],
      })),
      h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
        h('button', { class: 'btn btn--small', onclick: () => previewWork(v) }, 'Forskoða síðuna'),
        h('a', { class: 'btn btn--small', href: `${SITE}/verk/?v=${v}`, target: '_blank', rel: 'noopener' }, 'Opna ↗')))];
  }

  /* pictures from her Drive folder "Vefsíða — myndir": a GitHub job copies them into the site
     once a day (img/drive + data/drive.json) and takes away the ones she removes, so they
     show by themselves and load as fast as the rest of the site */
  function driveGroup() {
    const out = h('span', { class: 'hint', style: { margin: '0 0 0 12px' } });
    const plural = n => `${n} mynd${n % 10 === 1 && n % 100 !== 11 ? '' : 'ir'}`;
    const look = h('button', { class: 'btn btn--small', onclick: async () => {
      out.textContent = 'Sæki…';
      try {
        const u = (get('google.script') || '').trim();
        if (!SCRIPT_RE.test(u)) throw new Error('nolink');
        const [j, here] = await Promise.all([
          fetch(u + '?a=photos', { cache: 'no-store' }).then(r => r.json()),
          fetch('../data/drive.json', { cache: 'no-store' }).then(r => (r.ok ? r.json() : { photos: [] })).catch(() => ({ photos: [] })),
        ]);
        if (!j.ok) throw new Error(j.error || 'no');
        const n = j.photos.length, on = (here.photos || []).length;
        out.textContent = `${plural(n)} í möppunni, ${plural(on)} á síðunni${n !== on ? ' — hitt kemur í næstu uppfærslu (einu sinni á dag)' : ''}.`;
      } catch (e) { out.textContent = e.message === 'nolink' ? 'Google-tengingin er ekki komin (sjá Google-flipann).' : 'Náði ekki í möppuna.'; }
    } }, 'Skoða möppuna');
    return group('Úr Google Drive',
      toggle('gallery.drive', 'Sýna myndir úr Drive-möppunni „Vefsíða — myndir“', { hint: 'Settu mynd í möppuna (í símanum eða tölvunni) og hún birtist aftast í Myndum innan sólarhrings; síðan geymir sitt eigið afrit svo hún opnast hratt. Nafn skrárinnar verður myndatextinn: „03 Frumsýning — ljósm. Jón Jónsson.jpg“ → texti „Frumsýning“, ljósmyndari Jón Jónsson; talan ræður röðinni. Eyddu mynd úr möppunni og hún hverfur af síðunni innan sólarhrings. Myndir sem þú vilt raða sjálf eða skrifa texta við setur þú beint inn hér fyrir neðan.' }),
      h('div', { style: { margin: '2px 0 4px' } }, look, out));
  }

  function galleryGrid() {
    const wrap = h('div', { class: 'group' });
    let sel = -1, dragFrom = null;
    const draw = () => {
      const items = get('gallery.items') || [];
      wrap.innerHTML = '';
      wrap.append(h('div', { class: 'gh' }, `${items.length} myndir`));
      // how the pictures sit on the page: a sideways run, or wherever she puts them
      const free = get('gallery.layout') === 'free';
      const seg = h('div', { class: 'seg', style: { marginBottom: '12px' } },
        h('button', { class: free ? '' : 'on', onclick: () => { set('gallery.layout', 'run', { instant: true }); draw(); } }, 'Röð til hliðar'),
        h('button', { class: free ? 'on' : '', onclick: () => { set('gallery.layout', 'free', { instant: true }); draw(); } }, 'Frjálst — raðaðu sjálf'));
      wrap.append(seg);
      if (free && items.length) wrap.append(board(items));
      const grid = h('div', { class: 'gal' });
      items.forEach((it, i) => {
        const t = h('div', { class: 'gal__tile' + (i === sel ? ' sel' : ''), draggable: 'true', style: { backgroundImage: `url("${srcUrl(it.src)}")` }, title: it.caption || '' },
          h('span', { class: 'no' }, String(i + 1).padStart(2, '0')), PENDING.has(it.src) ? h('span', { class: 'pend' }, 'NÝ') : null);
        t.onclick = () => { sel = sel === i ? -1 : i; draw(); };
        t.ondragstart = e => { dragFrom = i; e.dataTransfer.effectAllowed = 'move'; };
        t.ondragover = e => e.preventDefault();
        t.ondrop = e => { e.preventDefault(); if (e.dataTransfer.files.length) return; if (dragFrom == null || dragFrom === i) return; const [x] = items.splice(dragFrom, 1); items.splice(i, 0, x); sel = i; dragFrom = null; changed({ instant: true }); draw(); };
        grid.append(t);
      });
      const add = h('button', { class: 'gal__add', onclick: async () => addMany(await pickFiles(true)) }, '+ Bæta við myndum\neða draga hingað');
      grid.append(add);
      ['dragenter', 'dragover'].forEach(ev => grid.addEventListener(ev, e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); grid.classList.add('drag'); } }));
      grid.addEventListener('dragleave', () => grid.classList.remove('drag'));
      grid.addEventListener('drop', e => { grid.classList.remove('drag'); if (e.dataTransfer.files.length) { e.preventDefault(); addMany([...e.dataTransfer.files]); } });
      wrap.append(grid);
      if (sel >= 0 && items[sel]) {
        const p = `gallery.items.${sel}`;
        wrap.append(h('div', { class: 'item' }, h('div', { class: 'item__body', style: { borderTop: 0, paddingTop: '14px' } },
          image(p + '.src', `Mynd ${String(sel + 1).padStart(2, '0')}`, { required: true }),
          text(p + '.caption', 'Myndatexti'), text(p + '.credit', 'Ljósmyndari (valfrjálst)'),
          h('div', { style: { display: 'flex', gap: '8px', marginBottom: '12px' } },
            h('button', { class: 'btn btn--small', onclick: () => { if (sel > 0) { const [x] = items.splice(sel, 1); items.splice(--sel, 0, x); changed({ instant: true }); draw(); } } }, '← Fyrr'),
            h('button', { class: 'btn btn--small', onclick: () => { if (sel < items.length - 1) { const [x] = items.splice(sel, 1); items.splice(++sel, 0, x); changed({ instant: true }); draw(); } } }, 'Síðar →'),
            h('button', { class: 'btn btn--small btn--danger', style: { marginLeft: 'auto' }, onclick: () => { if (confirm('Taka þessa mynd út?')) { items.splice(sel, 1); sel = -1; changed({ instant: true }); draw(); } } }, 'Taka út')))));
      }
    };
    // the board: drag a picture anywhere, pull its corner to resize; it lands on the site the same way
    function board(items) {
      const box = h('div', { class: 'board' });
      // first learn every picture's real shape, so the first arrangement doesn't overlap
      const need = items.filter(it => !(it.pos && it.pos.r));
      if (need.length) {
        box.append(h('p', { class: 'hint' }, 'Sæki myndirnar…'));
        Promise.all(need.map(it => new Promise(res => { const im = new Image(); im.onload = () => { if (im.naturalWidth) it.pos = { ...(it.pos || {}), r: +(im.naturalHeight / im.naturalWidth).toFixed(4) }; res(); }; im.onerror = res; im.src = srcUrl(it.src); })))
          .then(() => { need.forEach(it => { if (!(it.pos && it.pos.r)) it.pos = { ...(it.pos || {}), r: .75 }; }); changed({ instant: true }); draw(); });
        return box;
      }
      const stage = h('div', { class: 'board__stage' });
      box.append(h('p', { class: 'hint', style: { margin: '0 0 10px' } }, 'Dragðu myndirnar þangað sem þú vilt hafa þær og togaðu í hornið til að stækka eða minnka. Myndin sem þú snertir síðast fer efst. Í síma raðast þær í röð frá vinstri efst og niður.'), stage,
        h('div', { style: { display: 'flex', gap: '8px', marginTop: '10px' } },
          h('button', { class: 'btn btn--small', onclick: () => { if (confirm('Raða öllum myndunum upp á nýtt?')) { items.forEach(it => { if (it.pos) it.pos = { r: it.pos.r }; }); changed({ instant: true }); draw(); } } }, 'Raða upp á nýtt')));
      const P = Collage.place(items);
      const tiles = [];
      const fit = () => { stage.style.height = `calc(${(Collage.height(P) + 12).toFixed(2)} * 1cqw)`; };
      const put = (t, p) => { t.style.left = p.x + 'cqw'; t.style.top = p.y + 'cqw'; t.style.width = p.w + 'cqw'; t.style.height = (p.w * p.r) + 'cqw'; t.style.zIndex = Math.round(p.z) || 1; };
      const commit = () => { items.forEach((it, i) => { it.pos = { x: +P[i].x.toFixed(2), y: +P[i].y.toFixed(2), w: +P[i].w.toFixed(2), r: +P[i].r.toFixed(4), z: P[i].z }; }); changed({ instant: true }); };
      items.forEach((it, i) => {
        const t = h('div', { class: 'board__pic' + (i === sel ? ' sel' : ''), style: { backgroundImage: `url("${srcUrl(it.src)}")` } }, h('span', { class: 'no' }, String(i + 1).padStart(2, '0')), h('i', { class: 'board__size', title: 'Stærð' }));
        put(t, P[i]); tiles.push(t); stage.append(t);
        t.addEventListener('pointerdown', e => {
          e.preventDefault(); t.setPointerCapture(e.pointerId);
          const resize = e.target.classList.contains('board__size');
          const bw = stage.clientWidth / 100, sx = e.clientX, sy = e.clientY, p0 = { ...P[i] };
          P[i].z = Math.max(...P.map(p => p.z || 1)) + 1; put(t, P[i]);
          let moved = false;
          const move = ev => {
            const dx = (ev.clientX - sx) / bw, dy = (ev.clientY - sy) / bw;
            if (Math.abs(dx) + Math.abs(dy) > .4) moved = true;
            if (resize) P[i].w = Math.min(100 - p0.x, Math.max(8, p0.w + dx));
            else { P[i].x = Math.min(100 - p0.w, Math.max(0, p0.x + dx)); P[i].y = Math.max(0, p0.y + dy); }
            put(t, P[i]); fit();
          };
          const up = () => {
            t.removeEventListener('pointermove', move); t.removeEventListener('pointerup', up); t.removeEventListener('pointercancel', up);
            commit();
            if (!moved && !resize) { sel = sel === i ? -1 : i; draw(); }
          };
          t.addEventListener('pointermove', move); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up);
        });
      });
      fit();
      return box;
    }
    async function addMany(files) {
      const items = get('gallery.items') || [];
      let n = 0;
      for (const f of files) { const p = await addFile(f); if (p) { items.push({ src: p, caption: '', credit: '' }); n++; } }
      if (!get('gallery.items')) DRAFT.gallery.items = items;
      if (n) { changed({ instant: true }); toast(`${n} mynd${n > 1 ? 'ir' : ''} bætt við`); draw(); }
    }
    draw();
    return wrap;
  }

  function library(onPick) {
    const dlg = h('dialog');
    const grid = h('div', { class: 'lib' }, h('p', { class: 'hint' }, 'Sæki…'));
    dlg.append(h('h3', {}, 'Myndasafn'), grid, h('div', { style: { display: 'flex', justifyContent: 'flex-end', marginTop: '14px' } }, h('button', { class: 'btn', onclick: () => dlg.close() }, 'Loka')));
    document.body.append(dlg); dlg.showModal();
    dlg.addEventListener('close', () => dlg.remove());
    loadLibrary().then(paths => {
      grid.innerHTML = '';
      if (!paths.length) grid.append(h('p', { class: 'hint' }, 'Engar myndir enn.'));
      paths.forEach(p => grid.append(h('button', { title: p, style: { backgroundImage: `url("${srcUrl(p)}")` }, onclick: () => { onPick(p); dlg.close(); } })));
    });
  }
  async function loadLibrary() {
    const used = new Set();
    JSON.stringify(DRAFT).replace(/"(img\/[^"]+)"/g, (_, p) => used.add(p));
    if (token() && !LIB) { try { const r = await gh(`/contents/img?ref=${repo().branch}`); LIB = r.filter(f => f.type === 'file' && /\.(jpe?g|png|gif|webp|svg|avif)$/i.test(f.name)).map(f => f.path); } catch { LIB = []; } }
    return [...new Set([...[...PENDING.keys()].filter(p => p.startsWith('img/')), ...(LIB || []), ...used])];
  }

  function historyList() {
    const box = h('div', { class: 'hist' }, h('p', { class: 'hint' }, token() ? 'Sæki söguna…' : 'Skráðu þig inn til að sjá söguna.'));
    if (!token()) return box;
    gh(`/commits?path=data/site.json&sha=${repo().branch}&per_page=25`).then(cs => {
      box.innerHTML = '';
      const fmt = new Intl.DateTimeFormat('is-IS', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      cs.forEach((c, i) => box.append(h('div', { class: 'hist__row' },
        h('div', { class: 'm' }, h('b', {}, c.commit.message.split('\n')[0]), h('span', {}, fmt.format(new Date(c.commit.author.date)) + (i === 0 ? ' · núverandi' : ''))),
        i === 0 ? null : h('button', { class: 'btn btn--small', onclick: () => restore(c.sha) }, 'Sækja þessa'))));
    }).catch(e => { box.innerHTML = ''; box.append(h('p', { class: 'warn' }, 'Gat ekki sótt söguna: ' + e.message)); });
    return box;
  }
  async function restore(sha) {
    try {
      const r = await gh(`/contents/data/site.json?ref=${sha}`);
      UNDO.push(JSON.stringify(DRAFT)); REDO.length = 0;
      DRAFT = normalize(JSON.parse(b64utf8(r.content))); lastSnap = JSON.stringify(DRAFT);
      saveDraft(); sendPreview(); status(); tools(); renderPanel();
      toast('Eldri útgáfa sótt í drögin. Ýttu á Birta til að setja hana í loftið.');
    } catch (e) { toast('Tókst ekki: ' + e.message, true); }
  }

  function accountPanel() {
    const R = repo();
    const out = [h('h2', {}, 'Aðgangur')];
    out.push(h('p', { class: 'lede' }, token() ? `Innskráð. Breytingar fara í ${R.owner}/${R.repo}.` : 'Ekki innskráð — þú getur prófað allt, en ekki birt.'));
    const tIn = h('input', { type: 'password', placeholder: 'github_pat_…', value: token() });
    out.push(group('Lykill', h('label', { class: 'f' }, h('span', {}, 'GitHub token'), tIn),
      h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
        h('button', { class: 'btn btn--accent', onclick: async () => { store.set(LS.token, tIn.value.trim()); try { await check(); toast('Lykillinn virkar.'); LIB = null; await reload(); } catch (e) { toast(e.message, true); } } }, 'Vista lykil'),
        token() ? h('button', { class: 'btn btn--danger', onclick: () => { store.del(LS.token); location.reload(); } }, 'Skrá út') : null)));
    if (token()) out.push(passwordGroup(), bakPasswordGroup());
    out.push(group('Hringferð', h('p', { class: 'hint', style: { margin: '0 0 12px' } }, 'Stutt kynning á stjórnborðinu, sú sama og birtist í fyrsta skiptið.'),
      h('button', { class: 'btn', onclick: () => tour() }, 'Sýna hringferðina aftur')));
    out.push(group('Drög', h('p', { class: 'hint', style: { margin: '0 0 12px' } }, 'Óbirtar breytingar geymast í þessum vafra þar til þú birtir þær.'),
      h('button', { class: 'btn btn--danger', disabled: !dirty() || null, onclick: async () => { if (!confirm('Henda öllum óbirtum breytingum?')) return; store.del(LS.draft); store.del(LS.base); PENDING.clear(); await idb.clear(); await reload(); toast('Drögum hent.'); } }, 'Henda óbirtum breytingum')));
    const o = h('input', { type: 'text', value: R.owner }), rp = h('input', { type: 'text', value: R.repo }), br = h('input', { type: 'text', value: R.branch });
    out.push(h('details', { class: 'group' }, h('summary', { class: 'gh', style: { cursor: 'pointer' } }, 'Ítarlegt'),
      h('label', { class: 'f' }, h('span', {}, 'Eigandi'), o), h('label', { class: 'f' }, h('span', {}, 'Verkefni (repo)'), rp), h('label', { class: 'f' }, h('span', {}, 'Grein'), br),
      h('button', { class: 'btn', onclick: () => { store.set(LS.repo, JSON.stringify({ owner: o.value.trim(), repo: rp.value.trim(), branch: br.value.trim() || 'main' })); location.reload(); } }, 'Vista')));
    return out;
  }

  /* ── visits: totals from her own script, no cookies, nothing about anyone ── */
  /* ── portfolios (mappa/?m=id): works picked for one application, with a letter; she sees when it is opened ── */
  /* ── ferilskrá: a one-page CV made from the site plus what only a CV needs ── */
  let CV_ON = false;
  function previewCV() { PROG_V = null; FOLIO_M = null; CV_ON = true; previewReady = false; frame().src = '../ferilskra/?preview'; }
  function cvPanel() {
    if (!CV_ON) previewCV();
    return [
      h('h2', {}, 'Ferilskrá'),
      h('p', { class: 'lede' }, 'Eins síðu ferilskrá (A4) sem er sett saman úr vefnum: nafnið, samband, inngangurinn úr Um mig og öll verkin. Hér bætirðu við því sem á bara heima í ferilskrá. Á síðunni er hnappur sem vistar hana sem PDF, til að senda með umsóknum.'),
      group('Hnappurinn á vefnum',
        toggle('about.kit', 'Sýna „Ferilskrá“-hnapp undir Um mig'),
        text('about.kitLabel', 'Texti á hnappi', { placeholder: 'Ferilskrá' }),
        h('p', { class: 'hint' }, 'Slóðin er tinnatynes.com/ferilskra — hana má líka senda beint.')),
      group('Efst',
        text('cv.title', 'Starfsheiti', { placeholder: get('hero.role') || 'Sviðshöfundur', hint: 'Autt = það sama og á forsíðunni.' }),
        area('cv.profile', 'Stutt kynning', { rows: 4, hint: 'Autt = inngangurinn og fyrsta efnisgreinin úr Um mig. 2–3 setningar eru bestar.' }),
        image('cv.photo', 'Andlitsmynd (valfrjálst, skorin 4:5)')),
      group('Menntun', list('cv.education', {
        title: x => x.title || x.place, sub: x => [x.year, x.place].filter(Boolean).join(' · '), blank: () => ({ year: '', title: '', place: '' }), addLabel: 'Bæta við námi',
        fields: p => [text(p + '.year', 'Ár', { placeholder: '2024–' }), text(p + '.title', 'Nám', { placeholder: 'Sviðshöfundabraut, BA' }), text(p + '.place', 'Skóli', { placeholder: 'Listaháskóli Íslands' })],
      })),
      group('Verk og reynsla',
        toggle('cv.works', 'Taka verkin af vefnum með', { hint: 'Öll verkin úr „Verk“ birtast, nýjust efst. Falin verk eru ekki með.' }),
        text('cv.worksHeading', 'Fyrirsögn', { placeholder: 'Verk og reynsla' }),
        h('p', { class: 'hint', style: { margin: '10px 0 6px' } }, 'Önnur reynsla sem á ekki heima á vefnum (vinna, námskeið, aðstoð …) raðast inn eftir árum:'),
        list('cv.extra', {
          title: x => x.title, sub: x => [x.year, x.role].filter(Boolean).join(' · '), blank: () => ({ year: '', title: '', role: '', place: '' }), addLabel: 'Bæta við reynslu',
          fields: p => [text(p + '.year', 'Ár'), text(p + '.title', 'Heiti'), text(p + '.role', 'Hlutverk'), text(p + '.place', 'Staður')],
        })),
      group('Hæfni', list('cv.skills', {
        title: x => x.text, blank: () => ({ text: '' }), addLabel: 'Bæta við',
        fields: p => [text(p + '.text', 'Hæfni', { placeholder: 'Handritaskrif' })],
      })),
      group('Tungumál', list('cv.languages', {
        title: x => x.name, sub: x => x.level, blank: () => ({ name: '', level: '' }), addLabel: 'Bæta við tungumáli',
        fields: p => [text(p + '.name', 'Tungumál'), text(p + '.level', 'Kunnátta', { placeholder: 'Móðurmál / Mjög góð / Góð' })],
      })),
      group('Annað',
        area('cv.other', 'Annað (valfrjálst)', { rows: 3, hint: 'Ökuréttindi, viðurkenningar, meðmælendur „gefnir upp ef óskað er“ …' }),
        toggle('cv.quotes', 'Sýna tvær umsagnir neðst', { hint: 'Fyrstu tvær úr „Umsagnir“.' })),
      group('Google-skjalið (eldri leið)',
        flag('about.cv', 'Sýna líka hnapp sem sækir Google-skjalið „Ferilskrá — Tinna Tynes“', { hint: 'Ef þú vilt frekar skrifa ferilskrána sjálf í Google Docs: hnappurinn sækir nýjustu útgáfuna sem PDF. Þarf Google-tenginguna.' }),
        text('about.cvLabel', 'Texti á þeim hnappi', { placeholder: 'Ferilskrá' })),
    ];
  }
  function previewFolio(id) { CV_ON = false; PROG_V = null; FOLIO_M = id; previewReady = false; frame().src = '../mappa/?preview&m=' + encodeURIComponent(id); }
  const folioId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
  let OPENS = null;
  function opensOf(id) { return OPENS && OPENS.m ? OPENS.m[id] || null : null; }
  function openedText(id) {
    const o = opensOf(id);
    if (!OPENS) return '';
    if (!o) return 'Ekki opnuð enn';
    const d = new Date(o.last), MON = ['jan.', 'feb.', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'sept.', 'okt.', 'nóv.', 'des.'];
    return `Opnuð ${o.n}× · síðast ${d.getDate()}. ${MON[d.getMonth()]} kl. ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  function folioPanel() {
    const url = ((DRAFT.google || {}).script || '').trim();
    const box = h('div', {});
    const out = [h('h2', {}, 'Möppur'),
      h('p', { class: 'lede' }, 'Úrval verka fyrir eina umsókn: hátíð, styrk, leikhús, prufu. Þú velur verkin og skrifar nokkur orð, og færð hlekk til að senda. Þú sérð hér þegar mappan er opnuð.'),
      h('p', { class: 'hint' }, 'Mappan er hvergi á síðunni og leitarvélar sjá hana ekki, en hver sem fær hlekkinn getur opnað hann. Skrifaðu ekkert í hana sem má ekki sjást. Hlekkurinn virkar þegar þú hefur ýtt á Birta.'),
      box];
    const draw = () => {
      box.innerHTML = '';
      box.append(list('folios', {
        title: f => f.title || (f.to ? 'Fyrir ' + f.to : 'Ný mappa'),
        sub: f => [f.on === false ? 'Lokuð' : f.until && String(f.until) < new Date().toISOString().slice(0, 10) ? 'Útrunnin' : '', openedText(f.id)].filter(Boolean).join(' · '),
        blank: () => ({ id: folioId(), title: '', to: '', note: '', works: [], lang: 'is', until: '', on: true }), addLabel: 'Ný mappa',
        fields: (p, f) => {
          if (!f.id) set(p + '.id', folioId(), { instant: true });
          const link = `${SITE}/mappa/?m=${get(p + '.id')}`;
          const items = (get('work.items') || []).filter(i => i && i.title);
          const chosen = () => get(p + '.works') || [];
          const picks = h('div', { class: 'fo-pick' }, ...items.map(i => {
            const v = (i.programme && i.programme.slug) || slugOf(i.title);
            const b = h('button', { class: 'fo-pick__i' + (chosen().includes(v) ? ' on' : ''), type: 'button',
              onclick: () => { const c = chosen(); set(p + '.works', c.includes(v) ? c.filter(x => x !== v) : [...c, v], { instant: true }); num(); } },
              h('b', {}, String(i.title).replace(/\*/g, '')), h('small', {}, [i.year, i.role].filter(Boolean).join(' · ') + (i.hidden ? ' · falið' : '')));
            b.dataset.v = v; return b;
          }));
          const num = () => { const c = chosen(); [...picks.children].forEach(b => { const k = c.indexOf(b.dataset.v); b.classList.toggle('on', k >= 0); b.dataset.n = k < 0 ? '' : String(k + 1); }); };
          num();
          const o = opensOf(get(p + '.id'));
          const copy = h('button', { class: 'btn btn--small', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(link); toast('Hlekkurinn er afritaður.'); } catch { prompt('Afritaðu hlekkinn:', link); } } }, 'Afrita hlekk');
          return [
            o ? h('p', { class: 'okay' }, `● Opnuð ${o.n} sinnum${o.phone ? ` (${o.phone} í síma)` : ''}. Fyrst ${new Date(o.first).toLocaleString('is-IS', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}, síðast ${new Date(o.last).toLocaleString('is-IS', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`)
              : OPENS ? h('p', { class: 'hint' }, '○ Ekki opnuð enn.') : null,
            text(p + '.title', 'Heiti (bara fyrir þig)', { placeholder: 'Umsókn — Listahátíð 2027', shared: true }),
            text(p + '.to', 'Fyrir hvern', { placeholder: 'Listahátíð í Reykjavík', shared: true, hint: 'Stendur efst: „Fyrir Listahátíð í Reykjavík“. Má vera autt.' }),
            area(p + '.note', 'Bréfið', { rows: 6, shared: true, hint: 'Nokkur orð til þeirra sem lesa: af hverju þessi verk, af hverju þau. Fyrsta efnisgreinin verður stór. *Stjörnur* lita orð.' }),
            h('div', { class: 'f' }, h('span', {}, 'Verkin', h('small', {}, 'smelltu til að velja, í þeirri röð sem þú vilt')), items.length ? picks : h('p', { class: 'hint', style: { margin: 0 } }, 'Settu verk inn í Verk fyrst.')),
            h('p', { class: 'hint' }, 'Úr hverju verki kemur fyrsta efnisgreinin af „Um verkið“, fyrsta myndin (eða myndbandið) og fyrsta umsögnin. Því meira sem er komið í Verk, því betri verður mappan.'),
            area(p + '.bio', 'Um mig (valfrjálst)', { rows: 4, shared: true, hint: 'Autt = inngangurinn og fyrsta efnisgreinin úr Um mig. Skrifaðu annað hér ef þessi umsókn þarf aðra kynningu.' }),
            toggle(p + '.about', 'Sýna „Um mig“'),
            toggle(p + '.cv', 'Hnappur fyrir ferilskrána', { hint: 'Ef ferilskráin er á í Um mig og Google-tengingin komin.' }),
            toggle(p + '.kit', 'Hlekkur á ferilskrána'),
            choice(p + '.lang', 'Tungumál', [['is', 'Íslenska'], ['en', 'Enska']], { hint: 'Á ensku notar mappan ensku textana úr síðunni (þar sem þeir eru til).' }),
            text(p + '.until', 'Opin til (valfrjálst)', { type: 'date', hint: 'Eftir þennan dag segir mappan að hún sé lokuð.' }),
            toggle(p + '.on', 'Opin'),
            h('div', { class: 'f' }, h('span', {}, 'Hlekkurinn'), h('code', { class: 'fo-link' }, link)),
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, copy,
              h('button', { class: 'btn btn--small', type: 'button', onclick: () => previewFolio(get(p + '.id')) }, 'Forskoða'),
              h('a', { class: 'btn btn--small', href: link, target: '_blank', rel: 'noopener' }, 'Opna ↗')),
          ];
        },
      }));
    };
    draw();
    if (SCRIPT_RE.test(url) && !OPENS) fetch(url + '?a=opens').then(r => r.json()).then(j => { if (j && j.ok && j.m) { OPENS = j; if (TAB === 'folios') renderPanel(); } }).catch(() => { });
    if (!SCRIPT_RE.test(url)) out.push(h('p', { class: 'hint' }, 'Þegar Google-tengingin er komin sérðu hér hvenær hver mappa er opnuð.'));
    return out;
  }

  function statsPanel() {
    const out = [h('h2', {}, 'Tölfræði'), h('p', { class: 'lede' }, 'Hve margir koma á síðuna, síðustu 30 daga. Talið án vafrakaka: bara síðan, hvaðan fólk kom, sími eða tölva og tungumál. Ekkert sem segir hver kom.')];
    const url = ((DRAFT.google || {}).script || '').trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) { out.push(h('p', { class: 'warn' }, 'Google-tengingin þarf að vera komin inn (flipinn Google) til að telja heimsóknir.')); return out; }
    const box = h('div', { class: 'stats' }, h('p', { class: 'hint' }, 'Sæki tölurnar…'));
    out.push(box);
    fetch(url + '?a=stats').then(r => r.json()).then(j => {
      box.innerHTML = '';
      if (!j || !j.ok) throw new Error((j && j.error) || 'tókst ekki');
      const max = Math.max(1, ...j.days.map(d => d[1]));
      const fmt = s => { const [, m, d] = s.split('-'); return +d + '.' + +m + '.'; };
      const week = j.days.slice(-7).reduce((a, d) => a + d[1], 0);
      box.append(
        h('div', { class: 'stats__big' },
          h('div', {}, h('b', {}, String(j.total)), h('span', {}, 'heimsóknir · 30 dagar')),
          h('div', {}, h('b', {}, String(week)), h('span', {}, 'síðustu 7 daga')),
          h('div', {}, h('b', {}, String(j.list || 0)), h('span', {}, 'á póstlistanum'))),
        h('div', { class: 'stats__chart', role: 'img', 'aria-label': 'Heimsóknir á dag síðustu 30 daga' },
          j.days.map(([d, n]) => h('i', { style: { height: Math.max(2, n / max * 100) + '%' }, title: fmt(d) + ' — ' + n }))),
        h('div', { class: 'stats__axis mono' }, h('span', {}, fmt(j.days[0][0])), h('span', {}, 'í dag')));
      const table = (title, rows, name) => rows.length ? group(title, h('div', { class: 'stats__rows' }, rows.map(([k, n]) => h('div', {}, h('span', {}, name ? name(k) : k), h('b', { class: 'mono' }, String(n)))))) : null;
      const pageName = p => p.indexOf('/mappa/') === 0 ? 'Mappa · ' + (((DRAFT.folios || []).find(f => f.id === p.slice(7)) || {}).title || p.slice(7)) : p === '/' ? 'Forsíðan' : p.indexOf('/leikskra/') === 0 ? 'Leikskrá · ' + p.slice(10) : p === '/kynning' || p === '/ferilskra' ? 'Ferilskrá' : p;
      [table('Síður', j.pages, pageName), table('Komu frá', j.refs),
       group('Tæki & mál', h('div', { class: 'stats__rows' },
         h('div', {}, h('span', {}, 'Sími'), h('b', { class: 'mono' }, String(j.dev['sími'] || 0))), h('div', {}, h('span', {}, 'Tölva'), h('b', { class: 'mono' }, String(j.dev['tölva'] || 0))),
         h('div', {}, h('span', {}, 'Á íslensku'), h('b', { class: 'mono' }, String(j.lang.is || 0))), h('div', {}, h('span', {}, 'Á ensku'), h('b', { class: 'mono' }, String(j.lang.en || 0)))))]
        .forEach(g => g && box.append(g));
      box.append(h('p', { class: 'hint' }, 'Tölurnar uppfærast á 10 mínútna fresti. Hver heimsókn er líka lína í skjalinu „Vefsíða — skilaboð“, flipanum Heimsóknir.'));
    }).catch(e => { box.innerHTML = ''; box.append(h('p', { class: 'warn' }, 'Gat ekki sótt tölurnar: ' + e.message + '. Ef Google-tengingin var uppfærð nýlega þarf að gefa út nýja útgáfu (Deploy → Manage deployments → New version).')); });
    const cb = h('input', { type: 'checkbox' }); cb.checked = localStorage.getItem('tt.nocount') === '1';
    cb.addEventListener('change', () => { cb.checked ? localStorage.setItem('tt.nocount', '1') : localStorage.setItem('tt.nocount', '0'); toast(cb.checked ? 'Þessi vafri er ekki talinn.' : 'Þessi vafri er talinn aftur.'); });
    out.push(group('Þínar heimsóknir', h('label', { class: 'toggle' }, h('span', {}, 'Ekki telja heimsóknir úr þessum vafra', h('div', { class: 'hint', style: { margin: '2px 0 0' } }, 'Kveikt sjálfkrafa þegar þú skráir þig inn hér. Gerðu þetta líka í símanum þínum: opnaðu stjórnborðið þar einu sinni.')), cb, h('i'))));
    return out;
  }

  /* ── the guided tour: runs once, the first time she comes in; again from Aðgangur ── */
  const TOUR = [
    { t: 'Velkomin, Tinna', b: 'Þetta er stjórnborðið þitt. Hér breytir þú öllu á síðunni sjálf: textum, verkum, myndum, litum. Stutt hringferð, um það bil mínúta.' },
    { el: '#tabs', t: 'Kaflarnir', b: 'Hver flipi er einn hluti síðunnar, í sömu röð og á síðunni. Neðst eru stillingar: röð kafla, útlit, saga.' },
    { el: '#panel', tab: 'hero', t: 'Hér skrifar þú', b: 'Breyttu texta og hann breytist strax í forskoðuninni. Settu *stjörnur* utan um orð til að skáletra þau.' },
    { el: '#previewWrap', t: 'Forskoðun', b: 'Svona lítur síðan út með breytingunum þínum, áður en nokkur annar sér þær. Hún fylgir flipanum sem þú ert á.' },
    { el: '#device', t: 'Tölva eða sími', b: 'Flestir koma í síma. Kíktu reglulega á hvernig síðan lítur út þar.' },
    { el: '#tabs', tab: 'work', t: 'Verk', b: 'Hvert verk getur fengið sína eigin leikskrá með QR-kóða fyrir salinn, myndband og gestabók. Settu líka inn sýnishorn (showreel) ef þú átt.' },
    { el: '#tabs', tab: 'gallery', t: 'Myndir', b: 'Settu myndir í möppuna „Vefsíða — myndir“ í Google Drive og þær birtast á síðunni. Nafn skrárinnar verður myndatextinn.' },
    { el: '#tabs', tab: 'reviews', t: 'Umsagnir', b: 'Þegar einhver skrifar eða segir eitthvað fallegt um verkin þín, settu bestu setninguna hér. Hún birtist líka í leikskrá verksins.' },
    { el: '#tabs', tab: 'google', t: 'Google', b: 'Sýningar koma úr dagatalinu „Sýningar“. Bókanir, sætapantanir, biðlisti, póstlisti og skilaboð fara öll í Google-ið þitt.' },
    { el: '#tabs', tab: 'stats', t: 'Tölfræði', b: 'Hve margir koma á síðuna og hvaðan, án vafrakaka. Þínar eigin heimsóknir eru ekki taldar.' },
    { el: '#publish', t: 'Birta', b: 'Ekkert fer á netið fyrr en þú ýtir hér. Þangað til eru breytingarnar drög í þessum vafra. Undir „Saga“ getur þú alltaf farið til baka.' },
    { t: 'Góða skemmtun', b: 'Þú getur farið aftur í þessa hringferð undir „Aðgangur“. Síðan er þín.' },
  ];
  function tour() {
    let i = 0;
    const veil = h('div', { class: 'tour' }), hole = h('div', { class: 'tour__hole' }), card = h('div', { class: 'tour__card', role: 'dialog', 'aria-live': 'polite' });
    veil.append(hole, card); document.body.append(veil);
    const end = () => { veil.remove(); removeEventListener('resize', draw); removeEventListener('keydown', key); try { localStorage.setItem('tt.tour', '1'); } catch (e) { } };
    const visible = s => { if (!s.el) return true; const el = $(s.el); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none'; };
    function go(n) {
      const dir = n >= i ? 1 : -1; i = n;
      while (TOUR[i] && !visible(TOUR[i]) && i > 0 && i < TOUR.length - 1) i += dir;
      const s = TOUR[i];
      if (s.tab && TABS_BY[s.tab]) { TAB = s.tab; store.set(LS.tab, TAB); renderTabs(); renderPanel(); if (TABS_BY[s.tab].focus) sendPreview(TABS_BY[s.tab].focus); }
      card.innerHTML = '';
      card.append(
        h('p', { class: 'tour__n mono' }, (i + 1) + ' / ' + TOUR.length),
        h('h3', {}, s.t), h('p', { html: s.b.replace(/\*([^*]+)\*/g, '<em>$1</em>') }),
        h('div', { class: 'tour__btns' },
          i < TOUR.length - 1 ? h('button', { class: 'btn btn--small tour__skip', onclick: end }, 'Sleppa') : h('span'),
          h('span', { style: { flex: 1 } }),
          i > 0 ? h('button', { class: 'btn btn--small', onclick: () => go(i - 1) }, '←') : null,
          h('button', { class: 'btn btn--small btn--accent', onclick: () => i < TOUR.length - 1 ? go(i + 1) : end() }, i < TOUR.length - 1 ? 'Áfram →' : 'Byrja')));
      draw();
      card.querySelector('.btn--accent').focus();
    }
    function draw() {
      const s = TOUR[i];
      const target = s.el === '#tabs' && s.tab ? $$('#tabs button').find(b => b.classList.contains('on')) : s.el ? $(s.el) : null;
      if (!target) { hole.style.cssText = 'left:50%;top:42%;width:0;height:0'; card.style.cssText = 'left:50%;top:50%;transform:translate(-50%,-50%)'; return; }
      const r = target.getBoundingClientRect(), pad = 6;
      hole.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`;
      const W = Math.min(340, innerWidth - 24), cw = card.offsetWidth || W, ch = card.offsetHeight || 200;
      let x, y;
      if (r.right + 18 + cw < innerWidth) { x = r.right + 18; y = Math.min(Math.max(12, r.top), innerHeight - ch - 12); }
      else if (r.left - 18 - cw > 0) { x = r.left - 18 - cw; y = Math.min(Math.max(12, r.top), innerHeight - ch - 12); }
      else { x = Math.min(Math.max(12, r.left), innerWidth - cw - 12); y = r.bottom + 14 + ch < innerHeight ? r.bottom + 14 : Math.max(12, r.top - ch - 14); }
      card.style.cssText = `left:${x}px;top:${y}px`;
    }
    const key = e => { if (e.key === 'Escape') end(); else if (e.key === 'ArrowRight') TOUR[i + 1] ? go(i + 1) : end(); else if (e.key === 'ArrowLeft' && i > 0) go(i - 1); };
    addEventListener('resize', draw); addEventListener('keydown', key);
    go(0); requestAnimationFrame(draw);
  }

  /* ── tabs ──────────────────────────────────────────── */
  const TABS = [
    { id: 'hero', label: 'Forsíða', focus: 'hero' }, { id: 'about', label: 'Um mig', focus: 'about' }, { id: 'work', label: 'Verk', focus: 'work' }, { id: 'reviews', label: 'Umsagnir', focus: 'reviews' },
    { id: 'gallery', label: 'Myndir', focus: 'gallery' }, { id: 'quote', label: 'Tilvitnun', focus: 'quote' }, { id: 'contact', label: 'Samband', focus: 'contact' },
    { id: 'google', label: 'Google', focus: 'booking' },
    { id: 'chapters', label: 'Nýir kaflar' }, { id: 'cv', label: 'Ferilskrá' }, { id: 'folios', label: 'Möppur' },
    null, { id: 'order', label: 'Röð kafla' }, { id: 'look', label: 'Útlit' }, { id: 'meta', label: 'Leit & deiling' }, { id: 'stats', label: 'Tölfræði' }, { id: 'history', label: 'Saga' }, { id: 'account', label: 'Aðgangur' },
  ];
  const TABS_BY = Object.fromEntries(TABS.filter(Boolean).map(t => [t.id, t]));
  function renderTabs() {
    const nav = $('#tabs'); nav.innerHTML = ''; let n = 0;
    TABS.forEach(t => {
      if (!t) return nav.append(h('hr'));
      const num = t.focus ? String(++n).padStart(2, '0') : '';
      nav.append(h('button', { class: t.id === TAB ? 'on' : '', onclick: () => { TAB = t.id; store.set(LS.tab, TAB); renderTabs(); renderPanel(); if (t.focus) sendPreview(t.focus); } }, h('span', { class: 'n' }, num), t.label));
    });
    const on = $('.on', nav); if (on && matchMedia('(max-width: 720px)').matches) requestAnimationFrame(() => on.scrollIntoView({ inline: 'center', block: 'nearest' }));
  }
  function renderPanel() {
    const p = $('#panel'); const y = p.scrollTop;
    p.innerHTML = '';
    p.append(...(PANELS[TAB] || PANELS.hero)().flat());
    p.scrollTop = y; langSeg();
  }

  /* ── GitHub ────────────────────────────────────────── */
  function repo() { try { return { ...DEFAULT_REPO, ...JSON.parse(store.get(LS.repo) || '{}') }; } catch { return DEFAULT_REPO; } }
  function token() { return store.get(LS.token) || ''; }
  async function gh(path, opt = {}) {
    const R = repo();
    const r = await fetch(`https://api.github.com/repos/${R.owner}/${R.repo}${path}`, {
      ...opt, cache: 'no-store',
      headers: { Authorization: `Bearer ${token()}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', ...(opt.headers || {}) },
    });
    if (!r.ok) {
      const msg = (await r.json().catch(() => ({}))).message || r.statusText;
      if (r.status === 401) throw new Error('Lykillinn virkar ekki (útrunninn eða rangur).');
      if (r.status === 403 || r.status === 404) throw new Error(`Lykillinn hefur ekki aðgang að ${R.owner}/${R.repo} (${msg}).`);
      throw new Error(`${r.status} ${msg}`);
    }
    return r.status === 204 ? null : r.json();
  }
  const b64utf8 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), c => c.charCodeAt(0)));
  const utf8b64 = s => { const b = new TextEncoder().encode(s); let out = ''; for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(out); };
  async function check() {
    const R = repo();
    const r = await gh('');
    if (r.permissions && !r.permissions.push) throw new Error('Lykillinn getur lesið en ekki vistað (vantar Contents: Read and write).');
    return r;
  }

  /* ── password lock ──────────────────────────────────
     The GitHub key, encrypted with her password (PBKDF2-SHA256 → AES-256-GCM), lives in
     admin/lock.json. The file is public; without the password it is useless. Signing in
     with the password decrypts the key in the browser — nothing is sent anywhere. */
  let LOCK = null;
  const ITER = 600000;
  const u8b64 = u => { let s = ''; u.forEach(c => s += String.fromCharCode(c)); return btoa(s); };
  const b64u8 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function pwKey(pw, salt, iter) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function lockToken(pw, tok) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await pwKey(pw, salt, ITER), new TextEncoder().encode(tok));
    return { v: 1, kdf: 'PBKDF2-SHA256', iter: ITER, salt: u8b64(salt), iv: u8b64(iv), data: u8b64(new Uint8Array(ct)) };
  }
  async function unlockToken(pw, L) {
    const key = await pwKey(pw, b64u8(L.salt), L.iter);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u8(L.iv) }, key, b64u8(L.data));
    return new TextDecoder().decode(pt);
  }
  async function getLock() {
    try { const r = await fetch('lock.json', { cache: 'no-store' }); if (!r.ok) return null; const j = await r.json(); return j && j.data ? j : null; } catch { return null; }
  }
  async function putFile(path, text, message) {
    const R = repo(); let sha;
    try { sha = (await gh(`/contents/${path}?ref=${R.branch}`)).sha; } catch { }
    return gh(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: utf8b64(text), branch: R.branch, ...(sha ? { sha } : {}) }) });
  }
  function passwordGroup() {
    const a = h('input', { type: 'password', autocomplete: 'new-password' }), b = h('input', { type: 'password', autocomplete: 'new-password' });
    const btn = h('button', { class: 'btn btn--accent', onclick: async () => {
      const pw = a.value;
      if (pw.length < 10) return toast('Lykilorðið þarf að vera að minnsta kosti 10 stafir. Nokkur orð saman eru best.', true);
      if (pw !== b.value) return toast('Lykilorðin eru ekki eins.', true);
      btn.disabled = true; btn.textContent = 'Vista…';
      try {
        const L = await lockToken(pw, token());
        if (await unlockToken(pw, L) !== token()) throw new Error('dulkóðunin stóðst ekki prófun');
        await putFile('admin/lock.json', JSON.stringify(L, null, 2) + '\n', 'Stjórnborð: nýtt lykilorð');
        LOCK = L; a.value = b.value = '';
        toast('Lykilorðið er vistað. Það virkar á öllum tækjum eftir u.þ.b. mínútu.');
        renderPanel();
      } catch (e) { toast('Tókst ekki: ' + e.message, true); }
      btn.disabled = false; btn.textContent = 'Vista lykilorð';
    } }, 'Vista lykilorð');
    return group('Lykilorð',
      h('p', { class: 'hint', style: { margin: '0 0 12px' } }, LOCK
        ? 'Stjórnborðið er læst með lykilorði: á hvaða tæki sem er opnar þú tinnatynes.com/admin og skráir þig inn með því. Hér getur þú skipt um lykilorð (það gamla hættir þá að virka).'
        : 'Settu lykilorð, þá er hægt að skrá sig inn á hvaða tæki sem er með lykilorðinu einu, án GitHub-lykilsins. Veldu eitthvað langt sem þú manst, t.d. nokkur orð saman.'),
      h('label', { class: 'f' }, h('span', {}, LOCK ? 'Nýtt lykilorð' : 'Lykilorð'), a),
      h('label', { class: 'f' }, h('span', {}, 'Aftur, til öryggis'), b),
      btn);
  }

  /* Baksviðs (/bak/) has a door of its own: bak/lock.json holds a known text encrypted with
     its password, the same way as above. Removing the password writes an empty lock. */
  let BAKLOCK;
  function bakPasswordGroup() {
    const box = h('div');
    const draw = () => {
      const a = h('input', { type: 'password', autocomplete: 'new-password' }), b = h('input', { type: 'password', autocomplete: 'new-password' });
      const write = async (text, msg, ok) => {
        try { await putFile('bak/lock.json', text, msg); toast(ok); } catch (e) { toast('Tókst ekki: ' + e.message, true); }
      };
      const save = h('button', { class: 'btn btn--accent', onclick: async () => {
        const pw = a.value;
        if (pw.length < 6) return toast('Lykilorðið þarf að vera að minnsta kosti 6 stafir.', true);
        if (pw !== b.value) return toast('Lykilorðin eru ekki eins.', true);
        save.disabled = true; save.textContent = 'Vista…';
        const L = await lockToken(pw, 'baksvid:ok');
        if (await unlockToken(pw, L) !== 'baksvid:ok') { save.disabled = false; return toast('Dulkóðunin stóðst ekki prófun.', true); }
        await write(JSON.stringify(L, null, 2) + '\n', 'Baksviðs: nýtt lykilorð', 'Baksviðs er læst. Lykilorðið gildir á öllum tækjum eftir u.þ.b. mínútu.');
        BAKLOCK = L; draw();
      } }, BAKLOCK ? 'Skipta um lykilorð' : 'Læsa Baksviðs');
      const off = BAKLOCK ? h('button', { class: 'btn btn--danger', onclick: async () => {
        if (!confirm('Taka lykilorðið af Baksviðs? Þá opnast það án lykilorðs fyrir hvern sem fer á slóðina.')) return;
        await write('{}\n', 'Baksviðs: lykilorð tekið af', 'Lykilorðið er farið af Baksviðs.');
        BAKLOCK = null; draw();
      } }, 'Taka lykilorðið af') : null;
      box.replaceChildren(
        h('p', { class: 'hint', style: { margin: '0 0 12px' } }, BAKLOCK
          ? 'Baksviðs (tinnatynes.com/bak) spyr um lykilorð þegar það opnast. Hér getur þú skipt um það; þá þarf nýja lykilorðið á öllum tækjum, líka þeim sem mundu það gamla.'
          : 'Baksviðs (tinnatynes.com/bak) er opið hverjum sem veit slóðina. Settu lykilorð og þá spyr það um það áður en nokkuð sést. Verkin sjálf eru aldrei á vefnum, bara í vafranum þínum og Drive.'),
        h('label', { class: 'f' }, h('span', {}, BAKLOCK ? 'Nýtt lykilorð fyrir Baksviðs' : 'Lykilorð fyrir Baksviðs'), a),
        h('label', { class: 'f' }, h('span', {}, 'Aftur, til öryggis'), b),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } }, save, off));
    };
    if (BAKLOCK === undefined) {
      box.replaceChildren( h('p', { class: 'hint' }, 'Athuga …'));
      fetch('../bak/lock.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null).then(j => { BAKLOCK = j && j.data ? j : null; draw(); });
    } else draw();
    return group('Baksviðs', box);
  }

  const clean = d => JSON.parse(JSON.stringify(d));
  async function publish() {
    if (!token()) { TAB = 'account'; renderTabs(); renderPanel(); return toast('Skráðu þig inn með lykli fyrst.', true); }
    const msg = prompt('Örfá orð um breytinguna (fyrir söguna):', 'Breytingar á síðunni');
    if (msg === null) return;
    const btn = $('#publish'); btn.disabled = true; btn.textContent = 'Birti…';
    try {
      const R = repo();
      const ref = await gh(`/git/ref/heads/${R.branch}`);
      const head = ref.object.sha;
      const remote = await gh(`/contents/data/site.json?ref=${head}`);
      if (BASE_SHA && remote.sha !== BASE_SHA && !confirm('Síðunni var breytt annars staðar síðan þú opnaðir stjórnborðið. Viltu samt birta þína útgáfu (hin hverfur, en er áfram í Sögu)?')) throw new Error('hætt við — engu var breytt');
      const commit = await gh(`/git/commits/${head}`);
      const json = JSON.stringify(clean(DRAFT), null, 2) + '\n';
      const used = new Set(); json.replace(/"((?:img|audio)\/[^"]+)"/g, (_, p) => used.add(p));
      const tree = [];
      for (const [path, p] of PENDING) {
        if (!used.has(path)) continue; // picked then removed again: don't upload
        const blob = await gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: p.b64, encoding: 'base64' }) });
        tree.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
      }
      const dataBlob = await gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: utf8b64(json), encoding: 'base64' }) });
      tree.push({ path: 'data/site.json', mode: '100644', type: 'blob', sha: dataBlob.sha });
      const nt = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: commit.tree.sha, tree }) });
      const nc = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: msg.trim() || 'Breytingar á síðunni', tree: nt.sha, parents: [head] }) });
      await gh(`/git/refs/heads/${R.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: nc.sha }) });
      BASE_SHA = dataBlob.sha; BASE = JSON.stringify(DRAFT);
      for (const p of PENDING.keys()) if (used.has(p) && p.startsWith('img/')) (LIB = LIB || []).push(p);
      PENDING.clear(); await idb.clear();
      saveDraft(); status();
      toast('Birt! Síðan uppfærist eftir u.þ.b. mínútu.');
      if (TAB === 'history') renderPanel();
    } catch (e) { toast('Ekki birt: ' + e.message, true); status(); }
    btn.textContent = 'Birta';
  }

  /* ── load ──────────────────────────────────────────── */
  function normalize(d) {
    d.hero = d.hero || {}; d.about = d.about || {}; d.work = d.work || { items: [] }; d.gallery = d.gallery || { items: [] };
    d.quote = d.quote || {}; d.contact = d.contact || { links: [] }; d.theme = d.theme || {}; d.meta = d.meta || {}; d.loader = d.loader || {}; if (d.loader.show !== false) d.loader.show = true;
    delete d.hero.images; delete d.hero.portrait; delete d.about.photo; delete d.about.photoCaption; (d.work.items || []).forEach(i => delete i.image); delete d.footer; delete d.theme.spotlight; delete d.theme.cursor;
    if (!Array.isArray(d.hero.marquee)) d.hero.marquee = [d.hero.role, 'Skrif', 'Leikstjórn', 'Búningar', 'Sviðslistir'].filter(Boolean);
    d.google = d.google || { script: '' };
    d.events = d.events || { heading: 'Á *döfinni*', text: '', empty: 'Ekkert á dagskrá í augnablikinu.' };
    d.booking = { heading: 'Bókaðu *tíma*', text: '', url: '', button: 'Bóka tíma', own: true, title: 'Spjall', minutes: 30, days: [1, 2, 3, 4, 5], from: '10:00', to: '16:00', gap: 15, notice: 24, ahead: 390, meet: true, ...(d.booking || {}) };
    d.reviews = d.reviews || { cue: '', heading: 'Umsagnir', intro: '', items: [] };
    const ids = ['about', 'work', 'reviews', 'events', 'gallery', 'booking', 'quote', 'contact'];
    d.chapters = (Array.isArray(d.chapters) ? d.chapters : []).filter(c => c && /^k-/.test(c.id));
    const mine = d.chapters.map(c => c.id);
    d.sections = (d.sections || []).filter(s => ids.includes(s.id) || mine.includes(s.id));
    mine.forEach(id => { if (!d.sections.some(s => s.id === id)) { const at = d.sections.findIndex(s => s.id === 'contact'); d.sections.splice(at < 0 ? d.sections.length : at, 0, { id, show: true }); } });
    ids.forEach((id, k) => { if (d.sections.some(s => s.id === id)) return; const before = ids[k - 1], at = d.sections.findIndex(s => s.id === before); d.sections.splice(at < 0 ? d.sections.length : at + 1, 0, { id, show: true }); });
    return d;
  }
  async function reload() {
    let data;
    if (token()) {
      const r = await gh(`/contents/data/site.json?ref=${repo().branch}`);
      BASE_SHA = r.sha; data = JSON.parse(b64utf8(r.content));
    } else {
      data = await fetch('../data/site.json', { cache: 'no-store' }).then(r => r.json());
      BASE_SHA = null;
    }
    data = normalize(data);
    BASE = JSON.stringify(data);
    DRAFT = data;
    // bring back unpublished work
    const saved = store.get(LS.draft);
    if (saved) {
      for (const [path, blob] of await idb.all()) PENDING.set(path, { blob, url: URL.createObjectURL(blob), b64: await blobB64(blob) });
      try {
        DRAFT = normalize(JSON.parse(saved));
        if (store.get(LS.base) && store.get(LS.base) !== BASE) toast('Óbirt drög endurheimt. Athugaðu: síðunni hefur líka verið breytt annars staðar síðan.');
        else if (dirty()) toast('Óbirtu breytingarnar þínar eru hér enn.');
      } catch { }
    }
    lastSnap = JSON.stringify(DRAFT); UNDO.length = 0; REDO.length = 0;
    status(); tools(); renderTabs(); renderPanel(); sendPreview(TABS_BY[TAB] && TABS_BY[TAB].focus);
  }

  async function enter() {
    $('#gate').hidden = true; $('#app').hidden = false;
    try { if (localStorage.getItem('tt.nocount') !== '0') localStorage.setItem('tt.nocount', '1'); } catch (e) { }
    try { await reload(); } catch (e) { toast(e.message, true); if (token()) { store.del(LS.token); return showGate(e.message); } }
    try { if (!localStorage.getItem('tt.tour')) setTimeout(tour, 700); } catch (e) { }
  }
  function showGate(err) {
    $('#app').hidden = true; $('#gate').hidden = false; $('#gateErr').textContent = err || '';
    if (LOCK) { // a password is set: that is the way in; the raw GitHub key folds away
      $('#gatePw').hidden = false;
      $('#gateLede').textContent = 'Hér breytir þú öllum texta, myndum og útliti síðunnar. Skráðu þig inn með lykilorðinu þínu.';
      $('#gateHelpSum').textContent = 'Nota GitHub-lykil í staðinn';
      $('#gateHelpSum').after($('#gateTok'));
      setTimeout(() => $('#pwIn').focus(), 50);
    }
  }

  // wire up
  $('#signIn').onclick = async () => {
    const t = $('#tokenIn').value.trim(); if (!t) return ($('#gateErr').textContent = 'Límdu lykilinn í reitinn.');
    store.set(LS.token, t); $('#gateErr').textContent = 'Athuga…';
    try { await check(); enter(); } catch (e) { store.del(LS.token); $('#gateErr').textContent = e.message; }
  };
  $('#tokenIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('#signIn').click(); });
  $('#gatePw').addEventListener('submit', async () => {
    const pw = $('#pwIn').value; if (!pw) return ($('#gateErr').textContent = 'Sláðu inn lykilorðið.');
    const b = $('#pwSignIn'); b.disabled = true; $('#gateErr').textContent = 'Athuga…';
    let t;
    try { t = await unlockToken(pw, LOCK); } catch { b.disabled = false; $('#pwIn').select(); return ($('#gateErr').textContent = 'Rangt lykilorð.'); }
    store.set(LS.token, t);
    try { await check(); $('#pwIn').value = ''; enter(); }
    catch (e) { store.del(LS.token); $('#gateErr').textContent = e.message + ' Biddu Gunnar um nýjan lykil.'; }
    b.disabled = false;
  });
  $$('.lookOnly').forEach(b => b.onclick = () => { store.set(LS.look, '1'); enter(); });
  $('#publish').onclick = publish;
  $('#undo').onclick = undo; $('#redo').onclick = redo;
  addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || e.target.closest('input,textarea')) return;
    e.preventDefault(); e.shiftKey ? redo() : undo();
  });
  addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (dirty()) publish(); } });
  $$('#lang button').forEach(b => b.onclick = () => { EDIT_LANG = b.dataset.l; langSeg(); renderPanel(); sendPreview(); });
  $$('#device button').forEach(b => b.onclick = () => { $$('#device button').forEach(x => x.classList.toggle('on', x === b)); $('#previewWrap').classList.toggle('phone', b.dataset.d === 'phone'); });
  // small screens: a button to flip to the preview
  const pv = h('button', { class: 'btn', id: 'pvBtn', onclick: () => { const on = $('#app').classList.toggle('show-preview'); pv.textContent = on ? 'Til baka' : 'Forskoða'; } }, 'Forskoða');
  $('.top__tools').insertBefore(pv, $('#publish'));
  const mq = matchMedia('(max-width: 1100px)'); const pvShow = () => { pv.style.display = mq.matches ? '' : 'none'; }; mq.addEventListener('change', pvShow); pvShow();
  addEventListener('beforeunload', e => { if (DRAFT && PENDING.size) { e.preventDefault(); e.returnValue = ''; } });

  getLock().then(L => { LOCK = L; if (token() || store.get(LS.look)) enter(); else showGate(); });
})();
