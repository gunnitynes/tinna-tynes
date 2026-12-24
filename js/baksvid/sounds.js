/* Baksviðs — Hljóð: a bank of sounds and atmospheres, to think with and to show a sound designer.
   Where they come from:
   - Openverse (api.openverse.org, open, no key): Freesound and Wikimedia sounds, searched from here.
     By default only CC0 and CC BY, which may be used in a real production (CC BY with a credit);
     "also non-commercial" widens it, and those are marked: sketches and demos only.
   - Her own: a file, or a recording from the microphone.
   - The BBC Sound Effects archive: only to listen to on the BBC's own site and keep a LINK to.
     Its licence (RemArc) is for non-commercial, personal or research use, and the files may not be
     passed on; for a production they are bought through Pro Sound Effects.
   A kept sound is an item { kind:'sound', title, media:[id] (none for a BBC link), src:'openverse'|'own'|'bbc',
   by, license, licenseUrl, page, credit, tags, note, work, secs, nc } — it syncs to Drive like the rest.
   The cue player below plays them for the table read: a sound on {HLJÓÐ 2: …}, a tint on {LJÓS 4: …}. */
import { h, fill, L, EN, LANG, dialog, grow, help, when } from './ui.js?v=20261224f';
import { items, media, uid } from './store.js?v=20261224f';
import * as M from './media.js?v=20261224f';
import { hasKey, soundWords } from './ask.js?v=20261224f';

/* shelves to start from: Icelandic names, English searches (the libraries are in English) */
export const SHELVES = [
  ['Rigning', 'Rain', 'rain'], ['Rigning á glugga', 'Rain on a window', 'rain window'], ['Vindur', 'Wind', 'wind howling'], ['Stormur', 'Storm', 'storm thunder'],
  ['Sjór og öldur', 'Sea and waves', 'sea waves shore'], ['Höfn', 'Harbour', 'harbour boats gulls'], ['Fuglar í dögun', 'Birds at dawn', 'dawn chorus birds'], ['Hrafn', 'Raven', 'raven'],
  ['Snjór og ís', 'Snow and ice', 'footsteps snow'], ['Ís brestur', 'Ice cracking', 'ice cracking'], ['Hverir', 'Hot springs', 'bubbling mud geyser'], ['Eldur', 'Fire', 'fireplace crackle'],
  ['Kirkjuklukkur', 'Church bells', 'church bells'], ['Borg að nóttu', 'City at night', 'city night ambience'], ['Kaffihús', 'Café', 'cafe ambience'], ['Eldhús', 'Kitchen', 'kitchen ambience'],
  ['Tómt herbergi', 'Empty room', 'room tone'], ['Klukka tifar', 'Clock ticking', 'clock ticking'], ['Hurð', 'Door', 'door creak close'], ['Fótatak', 'Footsteps', 'footsteps wooden floor'],
  ['Bíll fer hjá', 'Car passing', 'car pass by'], ['Gamall sími', 'Old telephone', 'old telephone ring'], ['Útvarp', 'Radio', 'radio static tuning'], ['Lest', 'Train', 'train passing'],
  ['Leikvöllur', 'Playground', 'children playground'], ['Hjartsláttur', 'Heartbeat', 'heartbeat'], ['Andardráttur', 'Breathing', 'breathing'], ['Myrkur drón', 'Dark drone', 'dark drone ambient'],
];
const FREE = 'cc0,by', WIDE = 'cc0,by,by-sa,by-nc,by-nc-sa,sampling+,nc-sampling+';
const NC = l => /nc|sampling/.test(l || '');
const LIC = l => ({ cc0: 'CC0', by: 'CC BY', 'by-sa': 'CC BY-SA', 'by-nc': 'CC BY-NC', 'by-nc-sa': 'CC BY-NC-SA', 'sampling+': 'Sampling+', 'nc-sampling+': 'NC Sampling+' })[l] || (l || '').toUpperCase();
const mmss = s => { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const bbcSearch = q => 'https://sound-effects.bbcrewind.co.uk/search?q=' + encodeURIComponent(q || '');

/** Openverse: 20 at a time; anonymous use is limited, so nothing searches by itself while she types */
export async function search(q, { wide = false, page = 1 } = {}) {
  const u = new URL('https://api.openverse.org/v1/audio/');
  u.search = new URLSearchParams({ q, page_size: 20, page, license: wide ? WIDE : FREE, source: 'freesound,wikimedia_audio' });
  const r = await fetch(u);
  if (r.status === 429) throw new Error(L('Of margar leitir í bili. Bíddu mínútu og reyndu aftur.', 'Too many searches for now. Wait a minute and try again.'));
  if (!r.ok) throw new Error(L('Leitin svaraði ekki', 'The search did not answer') + ' (' + r.status + ').');
  const j = await r.json();
  return { count: j.result_count || 0, pages: j.page_count || 1, results: (j.results || []).filter(x => x.url).map(x => ({
    oid: x.id, title: (x.title || '').replace(/\.(wav|mp3|flac|ogg|aiff?)$/i, ''), by: x.creator || '', license: x.license, licenseUrl: x.license_url || '',
    page: x.foreign_landing_url || '', url: x.url, secs: (x.duration || 0) / 1000, credit: x.attribution || '', tags: (x.tags || []).map(t => t.name).slice(0, 8), provider: x.provider,
  })) };
}

/* one sound at a time while listening in the bank */
let preview = null, previewBtn = null;
function listen(btn, src) {
  if (preview && previewBtn === btn) { preview.pause(); preview = null; btn.classList.remove('is-on'); btn.textContent = '▶'; return; }
  if (preview) { preview.pause(); previewBtn.classList.remove('is-on'); previewBtn.textContent = '▶'; }
  preview = new Audio(src); previewBtn = btn; btn.classList.add('is-on'); btn.textContent = '■';
  preview.onended = () => { btn.classList.remove('is-on'); btn.textContent = '▶'; preview = null; };
  preview.play().catch(() => { });
}
export const stopListening = () => { if (preview) { preview.pause(); preview = null; if (previewBtn) { previewBtn.classList.remove('is-on'); previewBtn.textContent = '▶'; } } };

/** a sound item's own address to play (the stored file), or '' for a link-only sound */
export const srcOf = async it => (it.media && it.media[0]) ? M.url(it.media[0]) : '';

/** keep a found sound: the file is fetched and stored, so it plays offline and syncs → the item */
export async function keepFound(r, work) {
  const res = await fetch(r.url); if (!res.ok) throw new Error(res.status);
  const blob = await res.blob();
  const m = { id: uid(), type: blob.type || 'audio/mpeg', blob, name: (r.title || 'hljod').slice(0, 60) + '.mp3', created: Date.now() };
  await media.put(m);
  const it = { id: uid(), kind: 'sound', src: 'openverse', oid: r.oid, title: r.title, by: r.by, license: r.license, licenseUrl: r.licenseUrl, page: r.page, credit: r.credit,
    tags: r.tags, secs: r.secs, nc: NC(r.license), media: [m.id], note: '', work: work || null, created: Date.now(), updated: Date.now() };
  await items.put(it); return it;
}
/** her own file or recording → the item */
export async function addOwnSound(blob, name, work) {
  const m = await M.addAudio(blob, name);
  const secs = await new Promise(ok => { const a = new Audio(URL.createObjectURL(blob)); a.onloadedmetadata = () => ok(isFinite(a.duration) ? a.duration : 0); a.onerror = () => ok(0); });
  const it = { id: uid(), kind: 'sound', src: 'own', title: name.replace(/\.[^.]+$/, ''), by: L('ég', 'me'), license: 'own', media: [m.id], secs, note: '', tags: [], work: work || null, created: Date.now(), updated: Date.now() };
  await items.put(it); return it;
}

/** ctx: { works(), current(), changed(), usage(id) → ['HLJÓÐ 2 · Verk', …] } */
export function createSoundRoom(ctx) {
  const S = { q: '', wide: false, res: null, page: 1, busy: false, err: '', f: 'all', words: '' };
  let ALL = [];
  const load = async () => { ALL = await allSounds(); };
  const live = () => ALL.filter(x => !x.trashed);
  async function put(it) { it.updated = Date.now(); await items.put(it); const i = ALL.findIndex(x => x.id === it.id); if (i >= 0) ALL[i] = it; else ALL.unshift(it); ctx.changed(); }
  const keptOid = oid => live().find(x => x.oid === oid);

  async function keep(r, btn) {
    btn.disabled = true; btn.textContent = L('Sæki …', 'Fetching …');
    try {
      await put(await keepFound(r, ctx.current()));
      // the whole room again (the results stay as they were, now marked), keeping her place on the page
      const desk = document.querySelector('.bs-desk'), y = desk ? desk.scrollTop : 0;
      render(); if (desk) desk.scrollTop = y;
    } catch (e) { btn.disabled = false; btn.textContent = L('Geyma', 'Keep'); alert(L('Náði ekki í hljóðið: ', 'Could not fetch the sound: ') + e.message); }
  }
  async function addOwn(blob, name) {
    await put(await addOwnSound(blob, name, ctx.current()));
  }
  function bbcDlg() {
    const t = h('input', { type: 'text', placeholder: L('t.d. Rigning á bárujárn', 'e.g. Rain on a tin roof') }), u = h('input', { type: 'url', placeholder: 'https://sound-effects.bbcrewind.co.uk/…' });
    const d = dialog(L('Hlekkur á BBC-hljóð', 'A link to a BBC sound'), [
      h('p', { class: 'bs-hint' }, L('BBC-hljóðin má hlusta á og nota persónulega, ekki í sýningu og ekki senda áfram. Hér geymirðu hlekkinn, svo þú og hljóðhönnuðurinn finnið það aftur; til notkunar í sýningu fæst leyfi hjá Pro Sound Effects (hnappurinn „Buy sound“ á síðu hljóðsins).', 'BBC sounds may be listened to and used personally, not in a show and not passed on. Here you keep the link, so you and the sound designer can find it again; for use in a show, a licence comes from Pro Sound Effects (the “Buy sound” button on the sound’s page).')),
      h('label', { class: 'bs-f' }, h('span', {}, L('Hvað er það', 'What it is')), t), h('label', { class: 'bs-f' }, h('span', {}, L('Hlekkurinn', 'The link')), u)],
      [h('button', { class: 'bs-btn', type: 'button', onclick: async () => {
        if (!/^https:\/\/sound-effects\.bbcrewind\.co\.uk\//.test(u.value.trim())) return alert(L('Settu inn hlekk af sound-effects.bbcrewind.co.uk.', 'Paste a link from sound-effects.bbcrewind.co.uk.'));
        await put({ id: uid(), kind: 'sound', src: 'bbc', title: t.value.trim() || 'BBC', by: 'BBC', license: 'bbc', page: u.value.trim(), media: [], note: '', tags: [], nc: true, work: ctx.current() || null, created: Date.now() });
        d.close(); render(); } }, L('Geyma hlekkinn', 'Keep the link'))]);
    t.focus();
  }

  async function run(q, page = 1) {
    S.q = q; S.page = page; S.busy = true; S.err = ''; S.words = ''; render();
    try {
      let words = q;
      // a search in Icelandic becomes English words for the libraries (only with the key; never her text)
      if (hasKey() && (!EN || /[^\x00-\x7f]/.test(q)) && !SHELVES.some(s => s[2] === q)) { try { words = await soundWords(q); S.words = words; } catch { words = q; } }
      S.res = await search(words, { wide: S.wide, page });
    } catch (e) { S.err = e.message; S.res = null; }
    S.busy = false; render();
  }

  const badge = it => h('span', { class: 'bs-lic' + (it.nc || NC(it.license) || it.license === 'bbc' ? ' is-nc' : it.license === 'own' ? ' is-own' : ''), title: it.license === 'bbc' ? L('BBC RemArc: bara persónulega, ekki í sýningu', 'BBC RemArc: personal only, not in a show') : NC(it.license) ? L('Bara fyrir skissur og prufur, ekki í sýningu', 'Sketches and demos only, not in a show') : it.license === 'by' ? L('Má nota, líka í sýningu, ef höfundar er getið', 'May be used, in a show too, with a credit') : it.license === 'cc0' ? L('Má nota að vild', 'Free to use') : '' },
    it.license === 'own' ? L('í banka', 'in the bank') : it.license === 'bbc' ? 'BBC' : LIC(it.license));

  function resultRow(r) {
    const have = keptOid(r.oid);
    return h('li', { class: 'bs-snd' },
      h('button', { class: 'bs-snd__play', type: 'button', 'aria-label': L('Hlusta', 'Listen'), onclick: e => listen(e.currentTarget, r.url) }, '▶'),
      h('div', { class: 'bs-snd__txt' }, h('b', {}, r.title || '—'), h('small', {}, [r.by, mmss(r.secs), r.tags.slice(0, 4).join(', ')].filter(Boolean).join(' · '))),
      badge(r),
      h('a', { class: 'bs-link', href: r.page, target: '_blank', rel: 'noopener noreferrer' }, L('Uppruni', 'Source')),
      have ? h('span', { class: 'bs-dimtxt mono' }, L('í bankanum', 'in the bank')) : h('button', { class: 'bs-btn', type: 'button', onclick: e => keep(r, e.currentTarget) }, L('Geyma', 'Keep')));
  }
  function keptRow(it) {
    const note = grow(h('textarea', { class: 'bs-snd__note', rows: 1, spellcheck: 'true', lang: LANG, placeholder: L('Til hvers? (t.d. „regnið í 2. atriði, en fjær“)', 'What for? (e.g. “the rain in scene 2, but further away”)'),
      oninput: e => { it.note = e.target.value; clearTimeout(it._t); it._t = setTimeout(() => put(it), 500); } }, it.note || ''));
    const used = ctx.usage(it.id);
    return h('li', { class: 'bs-snd is-kept' },
      it.media && it.media.length ? h('button', { class: 'bs-snd__play', type: 'button', 'aria-label': L('Hlusta', 'Listen'), onclick: async e => listen(e.currentTarget, await srcOf(it)) }, '▶')
        : h('a', { class: 'bs-snd__play', href: it.page, target: '_blank', rel: 'noopener noreferrer', title: L('Opna hjá BBC', 'Open at the BBC') }, '↗'),
      h('div', { class: 'bs-snd__txt' }, h('b', {}, it.title || '—'), h('small', {}, [it.by, it.secs ? mmss(it.secs) : '', used.length ? L('á ', 'on ') + used.join(', ') : ''].filter(Boolean).join(' · ')), note),
      badge(it),
      it.page && it.src !== 'bbc' ? h('a', { class: 'bs-link', href: it.page, target: '_blank', rel: 'noopener noreferrer' }, L('Uppruni', 'Source')) : h('span'),
      h('button', { class: 'bs-link', type: 'button', onclick: async () => { it.trashed = Date.now(); await put(it); render(); } }, L('Henda', 'Bin')));
  }

  function render() {
    const box = document.querySelector('#bsRoom'); if (!box) return;
    const q = h('input', { type: 'search', class: 'bs-snd__q', value: S.q, placeholder: L('Hvaða hljóð? t.d. „fjarlægur hundur gelta í snjó“', 'What sound? e.g. “a distant dog barking in snow”'), onkeydown: e => { if (e.key === 'Enter' && q.value.trim()) run(q.value.trim()); } });
    const kept = live().filter(x => S.f === 'all' || (S.f === 'w' ? x.work === ctx.current() : x.src === S.f));
    const file = h('input', { type: 'file', accept: 'audio/*', multiple: true, hidden: true, onchange: async () => { for (const f of file.files) await addOwn(f, f.name); render(); } });
    let rec = null, timer = null;
    const mic = h('button', { class: 'bs-btn', type: 'button', hidden: !M.canRecord(), onclick: async () => {
      if (rec) { const r = await rec.stop(); clearInterval(timer); rec = null; await addOwn(r.blob, L('Upptaka ', 'Recording ') + when(Date.now()).slice(0, 17)); render(); return; }
      try { rec = await M.record({}); mic.classList.add('is-rec'); timer = setInterval(() => { mic.textContent = '■ ' + rec.seconds() + ' s'; }, 500); }
      catch { alert(L('Fékk ekki aðgang að hljóðnemanum.', 'Could not get the microphone.')); }
    } }, L('Taka upp', 'Record'));
    fill(box, h('div', { class: 'bs-sounds' },
      h('div', { class: 'bs-snd__search' }, help(L('Hljóð og andrúmsloft til að hugsa með, og prufur handa hljóðhönnuði. Það sem þú geymir fer í bankann.', 'Sounds and atmospheres to think with, and demos for a sound designer. What you keep goes in the bank.'),
        h('p', {}, h('b', {}, L('Hljóð í handritið: ', 'A sound in the script: ')), L('settu bendilinn þar sem hljóðið á að koma, ýttu á ♪ Hljóð neðst til vinstri (eða ⌘⇧K) og veldu hljóð. Þá spilar samlesturinn það.', 'put the cursor where the sound comes, press ♪ Sound at the bottom left (or ⌘⇧K) and choose a sound. Then the table read plays it.')),
        h('p', {}, h('b', {}, L('Hvar það endar: ', 'Where it ends: ')), L('hljóð endar sjálfkrafa þegar nýtt atriði byrjar. Viltu að það hætti fyrr, eða haldi áfram yfir í næsta atriði? Settu bendilinn þar sem það á að hætta og ýttu á ■ Hljóð endar (eða ⌘⇧J). Þar dofnar það út. Smelltu á ■ til að stilla hve hægt, eða láta hljóðið endurtaka sig fram að því.', 'a sound ends by itself when a new scene starts. Want it to stop sooner, or carry on into the next scene? Put the cursor where it should stop and press ■ Sound ends (or ⌘⇧J). It fades out there. Click the ■ to set how slowly, or to let the sound repeat until then.')),
        h('p', {}, h('b', {}, L('Á æfingu: ', 'In rehearsal: ')), L('Hljóðborðið (efst, við hlið Þýðingar) spilar merkin eitt af öðru og stemningar, brellur og tónlist þegar þú vilt.', 'the Soundboard (at the top, next to Translation) plays the cues one by one, and moods, effects and music when you want.'))), q,
        h('button', { class: 'bs-btn', type: 'button', onclick: () => q.value.trim() && run(q.value.trim()) }, L('Leita', 'Search')),
        h('label', { class: 'bs-snd__wide', title: L('Líka hljóð sem má ekki nota í sýningu (merkt rautt): fyrir skissur og prufur', 'Also sounds that may not be used in a show (marked red): for sketches and demos') },
          h('input', { type: 'checkbox', checked: S.wide || null, onchange: e => { S.wide = e.target.checked; if (S.q) run(S.q); } }), h('span', {}, L('Líka óviðskiptaleg', 'Also non-commercial'))),
        h('a', { class: 'bs-btn', href: bbcSearch(S.words || S.q), target: '_blank', rel: 'noopener noreferrer', title: L('Opnar BBC-safnið (33.000 hljóð). Bara til að hlusta; geymdu hlekkinn hér.', 'Opens the BBC archive (33,000 sounds). Listening only; keep the link here.') }, L('Á BBC ↗', 'At the BBC ↗'))),
      h('div', { class: 'bs-chips bs-snd__shelves' }, ...SHELVES.map(([is, en, w]) => h('button', { class: 'bs-chip' + (S.q === w ? ' is-on' : ''), type: 'button', onclick: () => run(w) }, EN ? en : is))),
      S.busy ? h('p', { class: 'bs-ask__wait mono' }, L('Leita …', 'Searching …')) : null,
      S.err ? h('p', { class: 'bs-ask__err' }, S.err) : null,
      S.res && !S.busy ? h('section', { class: 'bs-snd__res' },
        h('p', { class: 'mono bs-ideas__head' }, (S.words && S.words !== S.q ? L(`Leitað að „${S.words}“ · `, `Searched for “${S.words}” · `) : '') + L(`${S.res.count >= 240 ? '240+' : S.res.count} hljóð`, `${S.res.count >= 240 ? '240+' : S.res.count} sounds`)),
        S.res.results.length ? h('ol', { class: 'bs-snd__list' }, ...S.res.results.map(resultRow)) : h('p', { class: 'bs-empty' }, L('Ekkert fannst. Prófaðu færri eða önnur orð (á ensku finnst mest).', 'Nothing found. Try fewer or other words.')),
        S.res.pages > 1 ? h('div', { class: 'bs-row' },
          S.page > 1 ? h('button', { class: 'bs-btn', type: 'button', 'aria-label': L('Fyrri síða', 'Previous page'), onclick: () => run(S.q, S.page - 1) }, '←') : null,
          h('span', { class: 'mono' }, S.page + ' / ' + Math.min(12, S.res.pages)),
          S.page < Math.min(12, S.res.pages) ? h('button', { class: 'bs-btn', type: 'button', 'aria-label': L('Næsta síða', 'Next page'), onclick: () => run(S.q, S.page + 1) }, '→') : null) : null) : null,
      h('section', { class: 'bs-snd__bank' },
        h('header', { class: 'bs-row' }, h('h2', {}, L('Bankinn þinn', 'Your bank'), h('small', { class: 'mono' }, ' ' + live().length)),
          h('span', { class: 'bs-row' }, h('button', { class: 'bs-btn', type: 'button', onclick: () => file.click() }, L('Hlaða upp hljóði', 'Upload a sound')), mic,
            h('button', { class: 'bs-btn', type: 'button', onclick: bbcDlg }, L('+ BBC-hlekkur', '+ BBC link')),
            live().length ? h('button', { class: 'bs-btn', type: 'button', onclick: () => ctx.print(creditsHTML(live().filter(x => S.f !== 'w' || x.work === ctx.current()), ctx), L('Hljóðlisti', 'Sound list')) }, L('Prenta hljóðlista', 'Print sound list')) : null, file)),
        kept.length ? h('ol', { class: 'bs-snd__list' }, ...kept.map(keptRow)) : h('p', { class: 'bs-empty' }, L('Ekkert í bankanum enn. Leitaðu, hlustaðu og ýttu á „Geyma“.', 'Nothing in the bank yet. Search, listen and press “Keep”.')))));
    renderSide();
  }
  function renderSide() {
    const box = document.querySelector('#bsRoomSide'); if (!box) return;
    const n = f => live().filter(x => f === 'all' || (f === 'w' ? x.work === ctx.current() : x.src === f)).length;
    const f = (k, label) => h('button', { class: 'bs-filter' + (S.f === k ? ' is-on' : ''), type: 'button', onclick: () => { S.f = k; render(); } }, h('span', {}, label), h('small', { class: 'mono' }, String(n(k))));
    const bin = ALL.filter(x => x.trashed);
    fill(box, h('h2', { class: 'mono' }, L('Bankinn', 'The bank')),
      f('all', L('Öll hljóð', 'All sounds')), ctx.current() ? f('w', L('Í þessu verki', 'In this work')) : null,
      f('openverse', L('Úr safninu', 'From the library')), f('own', L('Mín eigin', 'My own')), f('bbc', L('BBC-hlekkir', 'BBC links')),
      h('h2', { class: 'mono' }, L('Leyfin', 'The licences')),
      h('p', { class: 'bs-hint' }, h('span', { class: 'bs-lic' }, 'CC0'), L(' má nota að vild. ', ' free to use. '), h('span', { class: 'bs-lic' }, 'CC BY'), L(' má nota, líka í sýningu, ef höfundar er getið (hljóðlistinn gerir það). ', ' may be used, in a show too, with a credit (the sound list does it). '), h('span', { class: 'bs-lic is-nc' }, 'NC · BBC'), L(' bara fyrir skissur og prufur.', ' sketches and demos only.')),
      bin.length ? h('details', { class: 'bs-bin' }, h('summary', { class: 'mono' }, L('Ruslafata ', 'Bin ') + bin.length),
        ...bin.map(it => h('div', { class: 'bs-row' }, h('span', {}, it.title),
          h('button', { class: 'bs-link', type: 'button', onclick: async () => { delete it.trashed; await put(it); render(); } }, L('Til baka', 'Restore')),
          h('button', { class: 'bs-link', type: 'button', onclick: async () => { if (!confirm(L(`Eyða „${it.title}“ fyrir fullt og allt? Það er ekki hægt að afturkalla.`, `Delete “${it.title}” for good? This cannot be undone.`))) return; const gone = await items.destroy(it.id); ALL = ALL.filter(x => x.id !== it.id); ctx.forget && ctx.forget(it.id, gone); render(); } }, L('Eyða', 'Delete'))))) : null);
  }
  return {
    async show() { await load(); render(); },
    async reload() { await load(); if (!document.activeElement?.matches('textarea, input')) render(); },
    hide: stopListening,
  };
}

/** all kept sounds (for choosing one for a cue) */
// the demo's sounds once carried a line saying where they came from; browsers that already have them drop it here
async function allSounds() {
  const all = await items.all('sound');
  for (const x of all) if (x.demo && /^Búið til í Baksviðs/.test(x.note || '')) x.note = '';
  return all;
}
export const bank = async () => (await allSounds()).filter(x => !x.trashed);

/** choose a sound for a cue or a pad → the item id, null to take it off, undefined if nothing changed.
    The bank first; below it she can search the library or upload a file without leaving the script. */
export function pickSound(current, { title = L('Veldu hljóð', 'Choose a sound'), hint = '', work = null, allowOff = true } = {}) {
  return new Promise(async done => {
    const all = (await bank()).filter(x => x.media && x.media.length); let chosen, settled = false;
    const finish = v => { if (settled) return; settled = true; stopListening(); done(v); };
    const pick = id => { chosen = id; finish(id); d.close(); };
    const row = (it, act) => h('li', { class: 'bs-snd' + (it.id === current ? ' is-on' : '') },
      h('button', { class: 'bs-snd__play', type: 'button', 'aria-label': L('Hlusta', 'Listen'), onclick: async e => listen(e.currentTarget, it.url || await srcOf(it)) }, '▶'),
      h('div', { class: 'bs-snd__txt' }, h('b', {}, it.title || '—'), h('small', {}, [it.by, mmss(it.secs), it.note].filter(Boolean).join(' · '))), act);
    const mine = all.length ? h('ol', { class: 'bs-snd__list' }, ...all.map(it => row(it, h('button', { class: 'bs-btn', type: 'button', onclick: () => pick(it.id) }, L('Velja', 'Choose')))))
      : h('p', { class: 'bs-empty' }, L('Bankinn er tómur enn. Leitaðu hér fyrir neðan, eða hladdu upp þínu eigin hljóði.', 'The bank is empty so far. Search below, or upload your own sound.'));
    const out = h('div', { class: 'bs-pick__res' });
    const q = h('input', { type: 'search', class: 'bs-snd__q', placeholder: L('Finna nýtt hljóð, t.d. „rigning á glugga“', 'Find a new sound, e.g. “rain on a window”'), onkeydown: e => { if (e.key === 'Enter') find(q.value.trim()); } });
    async function find(text) {
      if (!text) return q.focus();
      fill(out, h('p', { class: 'bs-ask__wait mono' }, L('Leita …', 'Searching …')));
      try {
        let words = text;
        if (hasKey() && /[^\x00-\x7f]/.test(text) && !SHELVES.some(s => s[2] === text)) { try { words = await soundWords(text); } catch { } }
        const r = await search(words);
        fill(out, r.results.length ? h('ol', { class: 'bs-snd__list' }, ...r.results.slice(0, 12).map(x => row(x, h('button', { class: 'bs-btn', type: 'button', onclick: async e => {
          const b = e.currentTarget; b.disabled = true; b.textContent = L('Sæki …', 'Fetching …');
          try { const it = await keepFound(x, work); pick(it.id); } catch (err) { b.disabled = false; b.textContent = L('Nota', 'Use'); alert(L('Náði ekki í hljóðið: ', 'Could not fetch the sound: ') + err.message); }
        } }, L('Nota', 'Use'))))) : h('p', { class: 'bs-empty' }, L('Ekkert fannst. Prófaðu önnur orð.', 'Nothing found. Try other words.')));
      } catch (e) { fill(out, h('p', { class: 'bs-ask__err' }, e.message)); }
    }
    const file = h('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: async () => { const f = file.files[0]; if (!f) return; const it = await addOwnSound(f, f.name, work); pick(it.id); } });
    const d = dialog(title, [
      hint ? h('p', { class: 'bs-hint' }, hint) : null,
      h('h3', { class: 'bs-pick__h mono' }, L('Úr bankanum þínum', 'From your bank')), mine,
      h('h3', { class: 'bs-pick__h mono' }, L('Eða nýtt', 'Or a new one')),
      h('div', { class: 'bs-snd__search' }, q, h('button', { class: 'bs-btn', type: 'button', onclick: () => find(q.value.trim()) }, L('Leita', 'Search')),
        h('button', { class: 'bs-btn', type: 'button', onclick: () => file.click() }, L('Hlaða upp skrá', 'Upload a file')), file),
      h('div', { class: 'bs-chips bs-pick__shelves' }, ...SHELVES.slice(0, 16).map(([is, en, w]) => h('button', { class: 'bs-chip', type: 'button', onclick: () => { q.value = EN ? en : is; find(w); } }, EN ? en : is))),
      out],
      current && allowOff ? [h('button', { class: 'bs-btn', type: 'button', onclick: () => pick(null) }, L('Taka hljóðið af', 'Take the sound off'))] : [], 'bs-snddlg');
    if (!all.length) q.focus();
    d.addEventListener('close', () => finish(chosen));
  });
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** the list for the sound designer: every sound, where it is used, its licence and the credit it needs */
export function creditsHTML(list, ctx) {
  const row = it => {
    const use = ctx.usage(it.id);
    const lic = it.license === 'own' ? L('Eigin upptaka', 'Own recording') : it.license === 'bbc' ? L('BBC Sound Effects (RemArc): persónuleg notkun. Leyfi til sýningar: Pro Sound Effects.', 'BBC Sound Effects (RemArc): personal use. Licence for a show: Pro Sound Effects.') : LIC(it.license) + (NC(it.license) ? L(' — ekki til notkunar í sýningu', ' — not for use in a show') : '');
    return `<tr${it.nc || NC(it.license) || it.license === 'bbc' ? ' class="pp-nc"' : ''}><td><b>${esc(it.title)}</b>${it.note ? `<br><i>${esc(it.note)}</i>` : ''}</td><td>${esc(use.join(', ') || '—')}</td><td>${esc(lic)}${it.page ? `<br><small>${esc(it.page)}</small>` : ''}</td></tr>`;
  };
  const credits = list.filter(x => x.license === 'by' || x.license === 'by-sa' || x.license === 'by-nc' || x.license === 'by-nc-sa').map(it => `<li>“${esc(it.title)}” ${L('eftir', 'by')} ${esc(it.by)} (${esc(it.page)}), ${esc(LIC(it.license))}</li>`);
  return `<header class="pp-dochead"><h1>${esc(L('Hljóð', 'Sounds'))}</h1><p>${esc(L('Prufur og hugmyndir handa hljóðhönnuði', 'Demos and ideas for the sound designer'))}</p></header>
<table class="pp-sheet"><thead><tr><th>${esc(L('Hljóð', 'Sound'))}</th><th>${esc(L('Merki', 'Cue'))}</th><th>${esc(L('Leyfi og uppruni', 'Licence and source'))}</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table>
${credits.length ? `<h2 class="pp-sub">${esc(L('Höfunda þarf að geta (í leikskrá eða á vef)', 'Credits required (in the programme or online)'))}</h2><p>${esc(L('Í sýningunni eru þessi hljóð af freesound:', 'This piece uses these sounds from freesound:'))}</p><ul class="pp-credits">${credits.join('')}</ul>` : ''}`;
}

/* ── the cue player for the table read: sounds fade and loop, lights tint the screen ──
   fx per cue on the script: sc.cuefx['SQ2'] = { sound: itemId, vol, loop, fade, stop } · sc.cuefx['LX4'] = { color, level } */
export function createCuePlayer() {
  let ac = null, held = false; const playing = new Set(); const buffers = new Map();
  const veil = h('div', { class: 'bs-veil', 'aria-hidden': 'true' });
  document.body.append(veil);
  async function buffer(id) {
    if (buffers.has(id)) return buffers.get(id);
    const p = (async () => { const it = await items.get(id); const m = it && it.media && it.media[0] && await media.get(it.media[0]); if (!m) return null; return ac.decodeAudioData(await m.blob.arrayBuffer()); })();
    buffers.set(id, p); p.catch(() => buffers.delete(id)); return p;
  }
  function stopAll(fade = .6) {
    if (!ac) return;
    for (const v of playing) { const t = ac.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + Math.max(.05, fade)); v.s.stop(t + Math.max(.05, fade) + .05); }
    playing.clear();
  }
  return {
    /** get the sounds of the coming cues ready, so a cue does not wait */
    prepare(fx) { if (!ac) ac = new AudioContext(); for (const f of Object.values(fx || {})) if (f.sound) buffer(f.sound).catch(() => { }); },
    async fire(key, f) {
      if (!f) return;
      if (f.color != null || f.level != null) {
        // light: the page takes the colour, as dark as the level says (white at full = no change)
        const lv = Math.max(0, Math.min(1, f.level ?? 1)), c = f.color || '#ffffff';
        veil.style.background = `color-mix(in srgb, ${c} ${Math.round(lv * 100)}%, #000)`;
        veil.classList.add('is-on'); veil.style.transitionDuration = (f.fade ?? 2) + 's';
        return;
      }
      if (!ac) ac = new AudioContext();
      if (ac.state === 'suspended' && !held) await ac.resume();
      if (f.dip != null) {
        // a level cue: what is playing (or one cue's sound) goes down to a share of its own level, or back up at 100%
        const t = ac.currentTime, d = Math.max(.05, f.fade ?? 2);
        for (const v of playing) if (!f.dipOf || v.key === f.dipOf) { v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(v.vol * f.dip, t + d); }
        if (!f.sound) return;
      }
      if (f.stop) stopAll(f.fade || .6);
      if (!f.sound) return;
      const b = await buffer(f.sound); if (!b) return;
      const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner();
      p.pan.value = 0;
      s.buffer = b; s.loop = !!f.loop; s.connect(g).connect(p).connect(ac.destination);
      const t = ac.currentTime, vol = f.vol ?? .8;
      g.gain.setValueAtTime(f.fade ? 0 : vol, t); if (f.fade) g.gain.linearRampToValueAtTime(vol, t + f.fade);
      const v = { s, g, key, vol }; playing.add(v); s.onended = () => playing.delete(v);
      s.start();
    },
    /** a new scene: every sound fades out (each over its own end time), except those marked to carry over and those with their own ■ end further on */
    endScene(fx = {}, ends = new Set()) { for (const v of [...playing]) { const f = fx[v.key] || {}; if (!f.carry && !ends.has(v.key)) this.end(v.key, f.out ?? 2); } },
    /** {HLJÓÐ 2 ÚT}: that cue's sound fades out */
    end(key, fade = 2) {
      if (!ac) return;
      for (const v of [...playing]) if (v.key === key) { const t = ac.currentTime, f = Math.max(.05, fade); v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + f); v.s.stop(t + f + .05); playing.delete(v); }
    },
    pause() { held = true; if (ac && ac.state === 'running') ac.suspend(); },
    resume() { held = false; if (ac && ac.state === 'suspended') ac.resume(); },
    /** back to a plain page and silence (jumping, or closing) */
    reset(fade = .3) { stopAll(fade); veil.style.transitionDuration = fade + 's'; veil.classList.remove('is-on'); setTimeout(() => { if (!veil.classList.contains('is-on')) veil.style.background = ''; }, fade * 1000); },
    close() { stopAll(.2); veil.remove(); setTimeout(() => ac && ac.close().catch(() => { }), 400); },
  };
}
