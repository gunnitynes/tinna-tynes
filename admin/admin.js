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
  const srcUrl = p => !p ? '' : PENDING.has(p) ? PENDING.get(p).url : /^(https?:|data:|blob:)/.test(p) ? p : '../' + p;
  function pickFiles(multiple) {
    return new Promise(res => {
      const inp = $('#fileIn'); inp.multiple = !!multiple; inp.value = '';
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
    if (focus && PROG_V && focus !== 'work') { PROG_V = null; previewReady = false; frame().src = '../?preview'; }
    if (focus) pendingFocus = focus;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (!DRAFT || !frame().contentWindow) return;
      frame().contentWindow.postMessage({ type: 'tt:draft', data: previewData(), focus: pendingFocus, v: PROG_V }, location.origin);
      pendingFocus = null;
    }, focus ? 0 : 140);
  }
  addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.type === 'tt:ready') { previewReady = true; sendPreview(TABS_BY[TAB] && TABS_BY[TAB].focus); } });

  /* ── field builders ────────────────────────────────── */
  function text(path, label, o = {}) {
    const inp = h('input', { type: o.type || 'text', value: get(path) ?? '', placeholder: o.placeholder || '', spellcheck: o.type ? 'false' : 'true' });
    inp.addEventListener('input', () => set(path, inp.value, o));
    return h('label', { class: 'f' + (o.big ? ' f--big' : '') }, h('span', {}, label, o.note ? h('small', {}, o.note) : null), inp, o.hint ? h('p', { class: 'hint', style: { margin: '2px 0 0' } }, o.hint) : null);
  }
  function area(path, label, o = {}) {
    const ta = h('textarea', { rows: o.rows || 4, placeholder: o.placeholder || '' }); ta.value = get(path) ?? '';
    ta.addEventListener('input', () => set(path, ta.value));
    return h('label', { class: 'f' }, h('span', {}, label, o.note ? h('small', {}, o.note) : null), ta, o.hint ? h('p', { class: 'hint', style: { margin: '2px 0 0' } }, o.hint) : null);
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
          h('button', { class: 'mini', title: 'Eyða', onclick: e => { e.stopPropagation(); if (confirm('Eyða þessu?')) { arr.splice(i, 1); openSet.clear(); changed({ instant: true }); draw(); } } }, '✕'));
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
      group('Opnunin', toggle('loader.show', 'Sýna talninguna áður en síðan opnast', { hint: 'Slökkt núna: síðan opnast beint. Kveiktu ef þú vilt talningu upp í 100 og tjald sem fer frá (einu sinni í hverri heimsókn), t.d. ef margar stórar myndir eru á síðunni.' }), text('loader.line', 'Texti meðan talið er')),
    ],
    about: () => [
      h('h2', {}, 'Um mig'), h('p', { class: 'lede' }, 'Settu *stjörnur* utan um orð til að skáletra þau í lit.'),
      group('Fyrirsögn', text('about.cue', 'Merki', { note: 'eins og ljósa-„cue“: Q1' }), text('about.heading', 'Fyrirsögn')),
      group('Texti', area('about.lead', 'Inngangur (stórt letur, lýsist upp orð fyrir orð)', { rows: 3 }), area('about.body', 'Meginmál', { rows: 9, hint: 'Auð lína á milli = ný efnisgrein.' })),
      group('Staðreyndir', list('about.facts', {
        title: f => f.label, sub: f => f.value, blank: () => ({ label: '', value: '' }), addLabel: 'Bæta við línu',
        fields: p => [text(p + '.label', 'Heiti'), text(p + '.value', 'Gildi')],
      })),
      group('Ferilskrá',
        toggle('about.cv', 'Sýna „Ferilskrá“-hnapp', { hint: 'Hnappurinn sækir nýjustu útgáfuna af Google-skjalinu „Ferilskrá — Tinna Tynes“ í Drive-inu þínu sem PDF. Breyttu skjalinu og síðan er alltaf með nýjustu útgáfuna. Þarf Google-tenginguna.' }),
        text('about.cvLabel', 'Texti á hnappi', { placeholder: 'Ferilskrá' })),
    ],
    work: () => [
      h('h2', {}, 'Verk'), h('p', { class: 'lede' }, 'Sýningar og verkefni, eins og leikskrá. Þegar músin fer yfir línu rennur heiti verksins yfir hana.'),
      group('Fyrirsögn', text('work.cue', 'Merki'), text('work.heading', 'Fyrirsögn'), area('work.intro', 'Stuttur inngangur', { rows: 2 })),
      group('Listinn', list('work.items', {
        title: i => i.title, sub: i => [i.year, i.role].filter(Boolean).join(' · '),
        blank: () => ({ year: String(new Date().getFullYear()), title: '', role: '', place: '', link: '' }), addLabel: 'Bæta við verki',
        fields: (p, item, redraw) => [text(p + '.title', 'Heiti verks'), text(p + '.year', 'Ár'), text(p + '.role', 'Hlutverk þitt'), text(p + '.place', 'Staður / leikhús'), text(p + '.link', 'Hlekkur (valfrjálst)', { type: 'url', placeholder: 'https://' }),
          flag(p + '.hidden', 'Fela í Verk-listanum', { hint: 'Verkið sést þá ekki í listanum, en leikskráin þess virkar áfram (t.d. fyrir sýningu sem er ekki komin upp).' }),
          ...programmeFields(p, redraw)],
      })),
    ],
    gallery: () => [
      h('h2', {}, 'Myndir'), h('p', { class: 'lede' }, 'Einu myndirnar á síðunni. Kaflinn birtist þegar fyrsta myndin er komin inn. Dragðu myndir hingað eða smelltu á +, dragðu til að raða, smelltu á mynd til að breyta texta.'),
      group('Fyrirsögn', text('gallery.cue', 'Merki'), text('gallery.heading', 'Fyrirsögn')),
      driveGroup(),
      galleryGrid(),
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
    order: () => [
      h('h2', {}, 'Röð kafla'), h('p', { class: 'lede' }, 'Dragðu kaflana í þá röð sem þú vilt. Slökktu á kafla til að fela hann.'),
      orderList(),
    ],
    look: () => [
      h('h2', {}, 'Útlit'), h('p', { class: 'lede' }, 'Litir og letur.'),
      group('Letur', typeChoices()),
      group('Litir', color('theme.accent', 'Áherslulitur', SWATCH_ACCENT), color('theme.ink', 'Bakgrunnur', ['#0c0a09', '#0a0d14', '#140a0c', '#0b120e', '#17130f']), color('theme.paper', 'Letur', ['#efe7dc', '#ffffff', '#f4efe6', '#e6e1ff'])),
      group('Áferð', toggle('theme.grain', 'Filmukorn yfir öllu')),
    ],
    meta: () => [
      h('h2', {}, 'Leit & deiling'), h('p', { class: 'lede' }, 'Hvernig síðan birtist í Google og þegar henni er deilt.'),
      group('Texti', text('meta.title', 'Titill síðunnar'), area('meta.description', 'Lýsing', { rows: 3 })),
      group('Deilimynd', image('meta.shareImage', 'Mynd sem sést þegar hlekknum er deilt')),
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
        h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' } },
          text('booking.from', 'Fyrsti tími', { type: 'time' }), text('booking.to', 'Síðasti tími endar', { type: 'time' }),
          text('booking.minutes', 'Lengd (mín)', { type: 'number' }), text('booking.gap', 'Bil við aðra viðburði (mín)', { type: 'number' }),
          text('booking.notice', 'Fyrirvari (klst)', { type: 'number' }), text('booking.ahead', 'Hversu langt fram (dagar)', { type: 'number' })),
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
        text('events.heading', 'Fyrirsögn'), area('events.text', 'Texti', { rows: 2 }), text('events.empty', 'Texti þegar ekkert er á dagskrá')),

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
    const ta = h('textarea', { rows: 5 }); ta.value = (get('hero.marquee') || []).join('\n');
    ta.addEventListener('input', () => set('hero.marquee', ta.value.split('\n').map(s => s.trim()).filter(Boolean)));
    return h('label', { class: 'f' }, h('span', {}, 'Orð í borðanum'), ta, h('p', { class: 'hint', style: { margin: '2px 0 0' } }, 'Eitt orð eða orðasamband í hverja línu.'));
  }

  function typeChoices() {
    const cur = get('theme.type') || 'serif';
    const opts = [['serif', 'Aa', 'Klassískt', '"Instrument Serif", serif'], ['grotesk', 'Aa', 'Nútímalegt', '"Space Grotesk", sans-serif'], ['mono', 'Aa', 'Ritvél', '"JetBrains Mono", monospace']];
    const box = h('div', { class: 'choices' });
    opts.forEach(([v, s, l, ff]) => { const b = h('button', { class: v === cur ? 'on' : '', onclick: () => { set('theme.type', v, { instant: true }); $$('button', box).forEach(x => x.classList.toggle('on', x === b)); } }, h('b', { style: { fontFamily: ff } }, s), h('span', {}, l)); box.append(b); });
    if (!document.querySelector('#gfx')) document.head.append(h('link', { id: 'gfx', rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500&display=swap' }));
    return box;
  }

  function orderList() {
    const NAMES = { about: 'Um mig', work: 'Verk', events: 'Á döfinni', gallery: 'Myndir', booking: 'Bókanir', quote: 'Tilvitnun', contact: 'Samband' };
    return list('sections', {
      title: s => NAMES[s.id] || s.id, sub: s => s.show === false ? 'falið' : '', blank: null,
      fields: p => [toggle(p + '.show', 'Sýna þennan kafla')],
    });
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
  function previewProgramme(v) {
    PROG_V = v; previewReady = false;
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
    const out = h('span', { class: 'hint', style: { margin: '0 0 0 10px' } });
    return [head, h('div', { class: 'pg-box' },
      text(p + '.programme.slug', 'Slóð', { placeholder: slugOf(get(p + '.title')), hint: `${SITE}/leikskra/?v=${v} — breyttu bara ef þú vilt aðra slóð; QR-kóðar sem þú hefur prentað vísa á þá gömlu.` }),
      area(p + '.programme.text', 'Texti frá þér', { rows: 6, hint: 'Fyrsta efnisgreinin verður stór. Auð lína = ný efnisgrein. *Stjörnur* lita orð.' }),
      h('div', { class: 'f' }, h('span', {}, 'Myndir', h('small', {}, 'smelltu til að velja, í þeirri röð sem þú vilt')), pool.length ? pics : h('p', { class: 'hint', style: { margin: 0 } }, 'Settu myndir fyrst inn í Myndir; þá getur þú valið þær hér.')),
      h('div', { class: 'f' }, h('span', {}, 'Aðstandendur'), list(p + '.programme.credits', {
        title: c => c.name, sub: c => c.role, blank: () => ({ role: '', name: '' }), addLabel: 'Bæta við línu',
        fields: q => [text(q + '.role', 'Hlutverk', { placeholder: 'Leikstjórn' }), text(q + '.name', 'Nafn / nöfn', { placeholder: 'Nafn · Nafn' })],
      })),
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

  /* pictures from her Drive folder "Vefsíða — myndir": they show on the site by themselves;
     "Sækja inn" copies them into the list here so she can write captions and arrange them */
  function driveGroup() {
    const out = h('span', { class: 'hint', style: { margin: '0 0 0 12px' } });
    const fetchPhotos = async () => {
      const u = (get('google.script') || '').trim();
      if (!SCRIPT_RE.test(u)) throw new Error('nolink');
      const j = await fetch(u + '?a=photos', { cache: 'no-store' }).then(r => r.json());
      if (!j.ok) throw new Error(j.error || 'no');
      try { localStorage.setItem('tt-drive', JSON.stringify(j.photos)); } catch { }
      return j.photos;
    };
    const fail = e => { out.textContent = e.message === 'nolink' ? 'Google-tengingin er ekki komin (sjá Google-flipann).' : 'Náði ekki í möppuna.'; };
    const look = h('button', { class: 'btn btn--small', onclick: async () => {
      out.textContent = 'Sæki…';
      try { const ph = await fetchPhotos(); const have = new Set((get('gallery.items') || []).map(i => i.src)); const n = ph.filter(p => !have.has(p.src)).length;
        out.textContent = `${ph.length} mynd${ph.length % 10 === 1 && ph.length % 100 !== 11 ? '' : 'ir'} í möppunni${n ? `, ${n} ekki í listanum hér` : ''}.`; sendPreview(); } catch (e) { fail(e); }
    } }, 'Skoða möppuna');
    const pull = h('button', { class: 'btn btn--small', onclick: async () => {
      out.textContent = 'Sæki…';
      try {
        const ph = await fetchPhotos(), items = get('gallery.items') || [], have = new Set(items.map(i => i.src));
        const add = ph.filter(p => !have.has(p.src)).map(p => ({ src: p.src, caption: p.caption || '', credit: p.credit || '' }));
        if (!add.length) { out.textContent = 'Allar myndirnar úr möppunni eru þegar hér.'; return; }
        set('gallery.items', [...items, ...add], { instant: true, rerender: true });
        toast(`${add.length} mynd${add.length === 1 ? '' : 'ir'} úr Drive komnar í listann.`);
      } catch (e) { fail(e); }
    } }, 'Sækja inn í listann');
    return group('Úr Google Drive',
      toggle('gallery.drive', 'Sýna myndir úr Drive-möppunni „Vefsíða — myndir“', { hint: 'Settu mynd í möppuna (í símanum eða tölvunni) og hún birtist aftast í Myndum innan 10 mínútna. Nafn skrárinnar verður myndatextinn: „03 Frumsýning — ljósm. Jón Jónsson.jpg“ → texti „Frumsýning“, ljósmyndari Jón Jónsson; talan ræður röðinni. Eyddu mynd úr möppunni og hún hverfur. Viltu raða þeim sjálf eða breyta texta: „Sækja inn í listann“.' }),
      h('div', { style: { margin: '2px 0 4px' } }, look, pull, out));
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
    return [...new Set([...PENDING.keys(), ...(LIB || []), ...used])];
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
    if (token()) out.push(passwordGroup());
    out.push(group('Drög', h('p', { class: 'hint', style: { margin: '0 0 12px' } }, 'Óbirtar breytingar geymast í þessum vafra þar til þú birtir þær.'),
      h('button', { class: 'btn btn--danger', disabled: !dirty() || null, onclick: async () => { if (!confirm('Henda öllum óbirtum breytingum?')) return; store.del(LS.draft); store.del(LS.base); PENDING.clear(); await idb.clear(); await reload(); toast('Drögum hent.'); } }, 'Henda óbirtum breytingum')));
    const o = h('input', { type: 'text', value: R.owner }), rp = h('input', { type: 'text', value: R.repo }), br = h('input', { type: 'text', value: R.branch });
    out.push(h('details', { class: 'group' }, h('summary', { class: 'gh', style: { cursor: 'pointer' } }, 'Ítarlegt'),
      h('label', { class: 'f' }, h('span', {}, 'Eigandi'), o), h('label', { class: 'f' }, h('span', {}, 'Verkefni (repo)'), rp), h('label', { class: 'f' }, h('span', {}, 'Grein'), br),
      h('button', { class: 'btn', onclick: () => { store.set(LS.repo, JSON.stringify({ owner: o.value.trim(), repo: rp.value.trim(), branch: br.value.trim() || 'main' })); location.reload(); } }, 'Vista')));
    return out;
  }

  /* ── tabs ──────────────────────────────────────────── */
  const TABS = [
    { id: 'hero', label: 'Forsíða', focus: 'hero' }, { id: 'about', label: 'Um mig', focus: 'about' }, { id: 'work', label: 'Verk', focus: 'work' },
    { id: 'gallery', label: 'Myndir', focus: 'gallery' }, { id: 'quote', label: 'Tilvitnun', focus: 'quote' }, { id: 'contact', label: 'Samband', focus: 'contact' },
    { id: 'google', label: 'Google', focus: 'booking' },
    null, { id: 'order', label: 'Röð kafla' }, { id: 'look', label: 'Útlit' }, { id: 'meta', label: 'Leit & deiling' }, { id: 'history', label: 'Saga' }, { id: 'account', label: 'Aðgangur' },
  ];
  const TABS_BY = Object.fromEntries(TABS.filter(Boolean).map(t => [t.id, t]));
  function renderTabs() {
    const nav = $('#tabs'); nav.innerHTML = ''; let n = 0;
    TABS.forEach(t => {
      if (!t) return nav.append(h('hr'));
      const num = t.focus ? String(++n).padStart(2, '0') : '';
      nav.append(h('button', { class: t.id === TAB ? 'on' : '', onclick: () => { TAB = t.id; store.set(LS.tab, TAB); renderTabs(); renderPanel(); if (t.focus) sendPreview(t.focus); } }, h('span', { class: 'n' }, num), t.label));
    });
  }
  function renderPanel() {
    const p = $('#panel'); const y = p.scrollTop;
    p.innerHTML = '';
    p.append(...(PANELS[TAB] || PANELS.hero)().flat());
    p.scrollTop = y;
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
      const used = new Set(); json.replace(/"(img\/[^"]+)"/g, (_, p) => used.add(p));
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
      for (const p of PENDING.keys()) if (used.has(p)) (LIB = LIB || []).push(p);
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
    d.quote = d.quote || {}; d.contact = d.contact || { links: [] }; d.theme = d.theme || {}; d.meta = d.meta || {}; d.loader = d.loader || {}; if (d.loader.show !== true) d.loader.show = false;
    delete d.hero.images; delete d.hero.portrait; delete d.about.photo; delete d.about.photoCaption; (d.work.items || []).forEach(i => delete i.image); delete d.footer; delete d.theme.spotlight; delete d.theme.cursor;
    if (!Array.isArray(d.hero.marquee)) d.hero.marquee = [d.hero.role, 'Skrif', 'Leikstjórn', 'Búningar', 'Sviðslistir'].filter(Boolean);
    d.google = d.google || { script: '' };
    d.events = d.events || { heading: 'Á *döfinni*', text: '', empty: 'Ekkert á dagskrá í augnablikinu.' };
    d.booking = { heading: 'Bókaðu *tíma*', text: '', url: '', button: 'Bóka tíma', own: true, title: 'Spjall', minutes: 30, days: [1, 2, 3, 4, 5], from: '10:00', to: '16:00', gap: 15, notice: 24, ahead: 28, meet: true, ...(d.booking || {}) };
    const ids = ['about', 'work', 'events', 'gallery', 'booking', 'quote', 'contact'];
    d.sections = (d.sections || []).filter(s => ids.includes(s.id));
    ids.forEach(id => { if (!d.sections.some(s => s.id === id)) d.sections.push({ id, show: true }); });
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
    try { await reload(); } catch (e) { toast(e.message, true); if (token()) { store.del(LS.token); return showGate(e.message); } }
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
  $$('#device button').forEach(b => b.onclick = () => { $$('#device button').forEach(x => x.classList.toggle('on', x === b)); $('#previewWrap').classList.toggle('phone', b.dataset.d === 'phone'); });
  // small screens: a button to flip to the preview
  const pv = h('button', { class: 'btn', id: 'pvBtn', onclick: () => { const on = $('#app').classList.toggle('show-preview'); pv.textContent = on ? 'Til baka' : 'Forskoða'; } }, 'Forskoða');
  $('.top__tools').insertBefore(pv, $('#publish'));
  const mq = matchMedia('(max-width: 1100px)'); const pvShow = () => { pv.style.display = mq.matches ? '' : 'none'; }; mq.addEventListener('change', pvShow); pvShow();
  addEventListener('beforeunload', e => { if (DRAFT && PENDING.size) { e.preventDefault(); e.returnValue = ''; } });

  getLock().then(L => { LOCK = L; if (token() || store.get(LS.look)) enter(); else showGate(); });
})();
