/* Tinna Tynes — a programme (leikskrá) for one work: leikskra/?v=slug
   The same file draws a work's own page, verk/?v=slug (from the Verk list on the site): the work
   itself — her words about it, video, photos, reviews, credits — and the next show, without the guestbook.
   Everything comes from data/site.json → work.items[].programme; the next performance and the
   guestbook come from her Google script. ?preview = admin live preview (drafts by postMessage).
   The audience reaches it from a QR code in the theatre, or from the site. */
(() => {
  const Q = new URLSearchParams(location.search);
  const PREVIEW = Q.has('preview');
  // a work's page: verk/?v=slug, or its own address verk/slug/ (made by tools/share, with the work's own share picture)
  const WORKMODE = /\/verk\/([\w-]+\/)?(index\.html)?$/.test(location.pathname);
  const $ = (s, r = document) => r.querySelector(s);
  // the site's root, from the page's own home link (one folder down here, two in verk/slug/)
  const ROOT = new URL(($('#home') && $('#home').getAttribute('href')) || '../', location.href);
  const at_ = p => new URL(p, ROOT).href;
  const workUrl = v => at_('verk/?v=' + encodeURIComponent(v));
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rich = s => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const plain = s => String(s || '').replace(/\*/g, '');
  const paras = s => String(s || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${rich(p).replace(/\n/g, '<br>')}</p>`).join('');
  const SLUG_MAP = { 'þ': 'th', 'æ': 'ae', 'ð': 'd', 'ö': 'o', 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ý': 'y' };
  const slug = s => String(s || '').toLowerCase().replace(/\*/g, '').replace(/[þæðöáéíóúý]/g, c => SLUG_MAP[c]).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const progSlug = i => (i.programme && i.programme.slug) || slug(i.title);
  const scriptUrl = d => { const u = ((d.google || {}).script || '').trim(); return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) ? u : ''; };
  const at = s => Date.parse(String(s) + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(s)) ? '' : 'Z'));   // Iceland: UTC
  const NU = (() => { const t = Q.get('nu') ? at(Q.get('nu')) : NaN; return isFinite(t) ? t - Date.now() : 0; })();
  const now = () => Date.now() + NU;
  const DAYS_IS = ['sunnudagur', 'mánudagur', 'þriðjudagur', 'miðvikudagur', 'fimmtudagur', 'föstudagur', 'laugardagur'];
  const MONTHS_IS = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const when = ms => { const d = new Date(ms), t = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
    return LANG === 'en' ? `${DAYS_EN[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS_EN[d.getUTCMonth()]} · ${t}` : `${DAYS_IS[d.getUTCDay()]} ${d.getUTCDate()}. ${MONTHS_IS[d.getUTCMonth()]} · kl. ${t}`; };
  const seatsText = n => LANG === 'en' ? `${n} seat${n === 1 ? '' : 's'} left` : `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'sæti laust' : 'sæti laus'}`;
  let DATA = null, WORK = null, SLUG = Q.get('v') || document.documentElement.dataset.work || '', born = Date.now();
  let LANG = 'is';
  const T = (is, en) => (LANG === 'en' && en != null ? en : is);

  function theme(d) {
    const th = d.theme || {}, root = document.documentElement.style;
    if (th.accent) root.setProperty('--accent', th.accent);
    if (th.ink) root.setProperty('--ink', th.ink);
    if (th.paper) root.setProperty('--paper', th.paper);
    document.body.classList.add('type-' + (th.type || 'serif'));
    document.body.classList.toggle('no-grain', th.grain === false);
    $('meta[name=robots]').content = (d.meta || {}).indexable ? 'index,follow' : 'noindex';
  }

  let FORCE_LANG = null;
  function render(d) {
    LANG = FORCE_LANG || (window.TTC ? TTC.pickLang(d) : 'is');
    if (window.TTC) d = TTC.localize(d, LANG);
    document.documentElement.lang = LANG;
    $('#homeFoot').textContent = T('← Á vefinn', '← To the site'); $('.pg-bar .mono').textContent = WORKMODE ? T('Verk', 'Work') : T('Leikskrá', 'Programme');
    DATA = d; theme(d);
    const h = d.hero || {}, name = `${h.first || ''} ${h.last || ''}`.trim() || 'Tinna Tynes';
    $('#home').textContent = name; $('#pgYear').textContent = `© ${new Date().getFullYear()} ${name}`;
    if (WORKMODE) return renderWork(d, name);
    const works = ((d.work || {}).items || []).filter(i => i && i.title && i.programme && i.programme.on);
    WORK = works.find(i => progSlug(i) === SLUG) || null;
    const pg = $('#pg');
    if (!WORK) {
      document.title = `${T('Leikskrár', 'Programmes')} — ${name}`;
      pg.innerHTML = `<section class="pg-cover pg-cover--list"><p class="mono pg-kicker">${T('Leikskrár', 'Programmes')}</p>
        <h1 class="pg-title">${works.length ? T('Veldu <em>sýningu</em>', 'Choose a <em>show</em>') : T('Engin <em>leikskrá</em> hér', 'No <em>programme</em> here')}</h1>
        ${works.length ? `<ul class="pg-index">${works.filter(i => !i.hidden).map(i => `<li><a href="?v=${encodeURIComponent(progSlug(i))}"><span class="mono">${esc(i.year)}</span><b>${rich(i.title)}</b><i>→</i></a></li>`).join('')}</ul>` : `<p class="pg-lead"><a class="pg-link" href="../">${T('Á vefinn', 'To the site')} →</a></p>`}</section>`;
      return;
    }
    const w = WORK, p = w.programme || {};
    document.title = `${plain(w.title)} — ${T('Leikskrá', 'Programme')} — ${name}`;
    $('meta[property="og:title"]').content = `${plain(w.title)} — ${T('leikskrá', 'programme')}`;
    if (window.TTC) TTC.count(scriptUrl(d), '/leikskra/' + SLUG);
    // pictures saved by the admin are paths from the site's root; this page lives one folder down
    const photos = (p.photos || []).filter(Boolean).map(s => /^(https?:|data:|\/)/.test(s) ? s : at_(s));
    if (photos[0]) $('meta[property="og:image"]').content = new URL(photos[0], location.href).href;
    const credits = (p.credits || []).filter(c => c && (c.role || c.name));
    const vid = w.video && window.TTC ? TTC.video(w.video) : null;
    const revs = (((d.reviews || {}).items) || []).filter(r => r && String(r.quote || '').trim() && r.work && slug(r.work) === slug(w.title));
    pg.innerHTML = `
      <section class="pg-cover">
        <p class="mono pg-kicker"><span>${T('Leikskrá', 'Programme')}</span>${w.year ? `<span>${esc(w.year)}</span>` : ''}</p>
        <h1 class="pg-title">${rich(w.title)}</h1>
        <p class="pg-sub">${[w.place].filter(Boolean).map(esc).join(' · ')}</p>
        <div class="pg-next" id="pgNext"></div>
        <a class="pg-down mono" href="#texti">${T('Lesa', 'Read')} ↓</a>
      </section>
      ${p.text ? `<section class="pg-text" id="texti">${paras(p.text)}</section>` : '<span id="texti"></span>'}
      ${vid ? `<section class="pg-video">${vid.file ? `<video src="${esc(vid.file)}" controls playsinline preload="metadata"></video>` : `<iframe src="${esc(vid.src)}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen title="${esc(plain(w.title))}"></iframe>`}</section>` : ''}
      ${photos.length ? `<section class="pg-photos">${photos.map((s, k) => `<figure class="pg-ph pg-ph--${k % 3}"><img src="${esc(s)}" alt="" loading="lazy"></figure>`).join('')}</section>` : ''}
      ${revs.length ? `<section class="pg-revs"><h2 class="pg-h2">${T('Umsagnir', 'Reviews')}</h2>${revs.map(r => `<figure class="pg-rev"><blockquote>${rich(r.quote)}</blockquote><figcaption class="mono">${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">— ${esc(r.source || '')} ↗</a>` : `— ${esc(r.source || '')}`}</figcaption></figure>`).join('')}</section>` : ''}
      ${credits.length ? `<section class="pg-credits"><h2 class="pg-h2">${T('Aðstandendur', 'Credits')}</h2>
        <ol class="pg-roll">${credits.map(c => `<li><span class="mono">${esc(c.role)}</span><b>${TTC.credit(c)}</b></li>`).join('')}</ol></section>` : ''}
      ${w.link ? `<p class="pg-more"><a class="pill" href="${esc(w.link)}" target="_blank" rel="noopener">${T('Nánar um verkið', 'More about the work')} ↗</a></p>` : ''}
      ${scriptUrl(d) && p.guestbook !== false ? `<section class="pg-gb" id="gestabok">
        <h2 class="pg-h2">${T('Orð úr <em>salnum</em>', 'Words from the <em>audience</em>')}</h2>
        <p class="pg-gb__intro">${esc(p.guestbookText || T('Hvað situr eftir? Orð, mynd í huganum, spurning — skildu það eftir hér.', 'What stays with you? A word, an image, a question — leave it here.'))}</p>
        <form class="pg-gb__form" id="gbForm" novalidate>
          <label class="pg-gb__words"><span class="mono">${T('Orðin þín', 'Your words')}</span><textarea name="words" rows="3" maxlength="400" required></textarea></label>
          <label><span class="mono">${T('Nafn', 'Name')} <em>(${T('má sleppa', 'optional')})</em></span><input name="name" maxlength="60" autocomplete="name"></label>
          <input name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">
          <div class="pg-gb__row"><button class="pill" type="submit">${T('Skilja eftir', 'Leave it')}</button><p class="pg-gb__msg mono" aria-live="polite"></p></div>
        </form>
        <div class="pg-wall" id="gbWall"><p class="mono pg-gb__wait">${T('Sæki orðin…', 'Loading…')}</p></div>
      </section>` : ''}`;
    reveal(); nextShow(); guestbook();
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(() => t.scrollIntoView(), 60); }
  }

  /* a work's own page */
  function renderWork(d, name) {
    const revsOf = w => (((d.reviews || {}).items) || []).filter(r => r && String(r.quote || '').trim() && r.work && slug(r.work) === slug(w.title));
    const shown = o => PREVIEW || !o || !o.from || !(Date.parse(String(o.from).slice(0, 10) + 'T00:00:00Z') > now());
    const hasPage = w => w.page !== false && !!(String(w.text || '').trim() || ((w.programme || {}).photos || []).length || ((w.programme || {}).credits || []).some(c => c && (c.role || c.name))
      || w.video || TTC.script(w) || (w.programme && w.programme.on) || revsOf(w).length);
    const works = ((d.work || {}).items || []).filter(i => i && i.title && shown(i) && hasPage(i));
    const listed = works.filter(i => !i.hidden);
    // a work without a page of its own still has its panel on the front page: links lead there
    const all = ((d.work || {}).items || []).filter(i => i && i.title && !i.hidden && shown(i));
    const urlOf = i => (works.includes(i) ? workUrl(progSlug(i)) : at_('#verk-' + progSlug(i)));
    WORK = works.find(i => progSlug(i) === SLUG) || null;
    const pg = $('#pg');
    if (!WORK && !PREVIEW && all.some(i => progSlug(i) === SLUG)) { location.replace(at_('#verk-' + SLUG)); return; }
    if (!WORK) {
      document.title = `${T('Verk', 'Work')} — ${name}`;
      pg.innerHTML = `<section class="pg-cover pg-cover--list"><p class="mono pg-kicker">${T('Verk', 'Work')}</p>
        <h1 class="pg-title">${all.length ? T('Veldu <em>verk</em>', 'Choose a <em>work</em>') : T('Ekkert <em>verk</em> hér', 'No <em>work</em> here')}</h1>
        ${all.length ? `<ul class="pg-index">${all.map(i => `<li><a href="${urlOf(i)}"><span class="mono">${esc(i.year)}</span><b>${rich(i.title)}</b><i>→</i></a></li>`).join('')}</ul>` : ''}
        <p class="pg-lead"><a class="pg-link" href="${at_('#work')}">${T('Á vefinn', 'To the site')} →</a></p></section>`;
      return;
    }
    const w = WORK, p = w.programme || {};
    document.title = `${plain(w.title)} — ${name}`;
    $('meta[property="og:title"]').content = `${plain(w.title)} — ${name}`;
    if (window.TTC) TTC.count(scriptUrl(d), '/verk/' + SLUG);
    const photos = (p.photos || []).filter(Boolean).map(s => /^(https?:|data:|blob:|\/)/.test(s) ? s : at_(s));
    if (photos[0]) $('meta[property="og:image"]').content = new URL(photos[0], location.href).href;
    const credits = (p.credits || []).filter(c => c && (c.role || c.name));
    const vid = w.video && window.TTC ? TTC.video(w.video) : null;
    const revs = revsOf(w);
    const k = listed.indexOf(w), prev = k > 0 ? listed[k - 1] : null, next = k >= 0 && k < listed.length - 1 ? listed[k + 1] : null;
    const words = String(w.text || '').trim();
    const pager = (x, dir) => x ? `<a class="pg-pager__${dir}" href="${workUrl(progSlug(x))}"><span class="mono">${dir === 'prev' ? '← ' + T('Fyrra verk', 'Previous') : T('Næsta verk', 'Next') + ' →'}</span><b>${rich(x.title)}</b></a>` : '<span></span>';
    pg.innerHTML = `
      <section class="pg-cover">
        <p class="mono pg-kicker"><span>${T('Verk', 'Work')}</span>${w.year ? `<span>${esc(w.year)}</span>` : ''}</p>
        <h1 class="pg-title">${rich(w.title)}</h1>
        <p class="pg-sub">${[w.role, w.place].filter(Boolean).map(esc).join(' · ')}</p>
        <div class="pg-next" id="pgNext"></div>
        ${words || vid || photos.length ? `<a class="pg-down mono" href="#texti">${words ? T('Lesa', 'Read') : T('Skoða', 'View')} ↓</a>` : ''}
      </section>
      ${words ? `<section class="pg-text" id="texti">${paras(words)}</section>` : '<span id="texti"></span>'}
      ${TTC.script(w) ? `<section class="pg-script" id="handrit"><h2 class="pg-h2">${T('Úr <em>handritinu</em>', 'From the <em>script</em>')}</h2>${(w.script.note || '').trim() ? `<p class="pg-script__note">${rich(w.script.note)}</p>` : ''}
        <div class="pg-sheet" id="pgSheet"></div>
        <p class="pg-script__ask"><a class="pill" href="${at_('?handrit=' + encodeURIComponent(progSlug(w)) + '#contact')}">${T('Biðja um handritið í heild', 'Ask for the whole script')} →</a></p></section>` : ''}
      ${vid ? `<section class="pg-video">${vid.file ? `<video src="${esc(vid.file)}" controls playsinline preload="metadata"></video>` : `<iframe src="${esc(vid.src)}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen title="${esc(plain(w.title))}"></iframe>`}</section>` : ''}
      ${photos.length ? `<section class="pg-photos">${photos.map((s, n) => `<figure class="pg-ph pg-ph--${n % 3}"><img src="${esc(s)}" alt="" loading="lazy"></figure>`).join('')}</section>` : ''}
      ${revs.length ? `<section class="pg-revs"><h2 class="pg-h2">${T('Umsagnir', 'Reviews')}</h2>${revs.map(r => `<figure class="pg-rev"><blockquote>${rich(r.quote)}</blockquote><figcaption class="mono">${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">— ${esc(r.source || '')} ↗</a>` : `— ${esc(r.source || '')}`}</figcaption></figure>`).join('')}</section>` : ''}
      ${credits.length ? `<section class="pg-credits"><h2 class="pg-h2">${T('Aðstandendur', 'Credits')}</h2>
        <ol class="pg-roll">${credits.map(c => `<li><span class="mono">${esc(c.role)}</span><b>${TTC.credit(c)}</b></li>`).join('')}</ol></section>` : ''}
      ${p.on || w.link ? `<p class="pg-more pg-more--row">${p.on ? `<a class="pill" href="${at_('leikskra/?v=' + encodeURIComponent(progSlug(w)))}">${T('Leikskrá og gestabók', 'Programme and guestbook')} →</a>` : ''}${w.link ? `<a class="pill" href="${esc(w.link)}" target="_blank" rel="noopener">${T('Nánar um verkið', 'More about the work')} ↗</a>` : ''}</p>` : ''}
      <p class="pg-share"><button class="pg-link mono" type="button" id="pgShare">${T('Deila verkinu', 'Share this work')} ↗</button></p>
      ${listed.length > 1 ? `<nav class="pg-pager">${pager(prev, 'prev')}${pager(next, 'next')}</nav>` : ''}`;
    reveal(); nextShow(); share(w); scriptPages(w);
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(() => t.scrollIntoView(), 60); }
  }

  /* an excerpt from the script, set as script pages. It is written as in Baksviðs (@NAME, .scene, (direction)…)
     and read by the same parser, fetched only when a work has an excerpt. Notes and cues never show. A long
     excerpt opens on its first page. Text can't be marked, copied or printed by accident, but the words are
     public like everything else on the site: the admin says so */
  function scriptPages(w) {
    const box = $('#pgSheet'), src = TTC.script(w); if (!box) return;
    import(at_('js/baksvid/fountain.js?v=20261222b')).then(F => {
      if (!box.isConnected) return;
      box.innerHTML = `<div class="pg-sheet__in">${F.toHTML(src)}</div><p class="pg-sheet__foot mono">${esc(plain(w.title))} · © ${esc($('#home').textContent)}</p>`;
      ['copy', 'cut', 'dragstart'].forEach(t => box.addEventListener(t, e => e.preventDefault()));
      const inn = $('.pg-sheet__in', box), page = Math.max(520, innerHeight * .85);
      if (inn.scrollHeight < page * 1.25) return;
      box.classList.add('is-cut'); inn.style.maxHeight = page + 'px';
      const more = document.createElement('button'); more.type = 'button'; more.className = 'pg-sheet__more mono'; more.textContent = T('Lesa áfram ↓', 'Read on ↓');
      more.onclick = () => { box.classList.remove('is-cut'); inn.style.maxHeight = ''; more.remove(); };
      inn.after(more);
    }).catch(() => { const s = $('#handrit'); if (s) s.remove(); });
  }

  /* sharing: a work with its own address (verk/slug/, made with its own picture) is shown and shared by that address */
  function share(w) {
    const b = $('#pgShare'), own = at_('verk/' + SLUG + '/');
    let url = location.pathname.endsWith('/verk/' + SLUG + '/') ? location.href.split('?')[0] : workUrl(SLUG);
    if (!PREVIEW && Q.get('v')) fetch(own, { method: 'HEAD', cache: 'no-store' }).then(r => { if (r.ok) { url = own; history.replaceState(null, '', new URL(own).pathname + location.hash); } }).catch(() => { });
    if (!b) return;
    b.addEventListener('click', async () => {
      const title = `${plain(w.title)} — ${$('#home').textContent}`;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url }); } catch (e) { } return; }
      let ok = false;
      try { await navigator.clipboard.writeText(url); ok = true; } catch (e) {
        const t = document.createElement('textarea'); t.value = url; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0';
        document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch (x) { } t.remove();
      }
      if (ok) { b.textContent = T('Hlekkurinn er afritaður ✓', 'Link copied ✓'); setTimeout(() => { b.textContent = T('Deila verkinu', 'Share this work') + ' ↗'; }, 2200); }
      else { b.textContent = url.replace(/^https?:\/\//, ''); b.style.textTransform = 'none'; b.style.userSelect = 'all'; }   // can't copy here: the address, to copy by hand
    });
  }

  // things arrive as they come into view (credits roll by CSS where the browser can)
  function reveal() {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    $$('.pg-text p, .pg-ph, .pg-h2, .pg-gb__intro, .pg-gb__form').forEach(el => io.observe(el));
  }

  // the next performance (or this one, if it is on now), from her calendar
  function nextShow() {
    const src = scriptUrl(DATA), box = $('#pgNext'); if (!src || !box) return;
    fetch(src + '?a=events').then(r => r.json()).then(j => {
      if (!j || !j.ok) return;
      const mine = j.events.filter(e => !e.allDay && (e.prog === SLUG || slug(e.title) === SLUG || slug(e.title).startsWith(SLUG + '-')) && at(e.end) > now())
        .sort((a, b) => at(a.start) - at(b.start));
      if (!mine.length) return;
      const e = mine[0], live = at(e.start) <= now();
      const left = e.seats > 0 ? (e.left > 0 ? seatsText(e.left) : T('Uppselt', 'Sold out')) : '';
      box.innerHTML = `<span class="mono pg-next__k">${live ? T('● Í gangi núna', '● On now') : mine.length > 1 ? T(`Næsta sýning · ${mine.length} á dagskrá`, `Next show · ${mine.length} scheduled`) : T('Næsta sýning', 'Next show')}</span>
        <span class="pg-next__when">${when(at(e.start))}</span>
        <span class="mono pg-next__meta">${[e.place, left].filter(Boolean).map(esc).join(' · ')}</span>
        ${!live && e.seats > 0 && e.left > 0 ? `<a class="pill pg-next__go" href="${at_('#events')}">${T('Taka frá sæti', 'Reserve seats')} →</a>` : ''}`;
      box.classList.add('in');
    }).catch(() => { });
  }

  /* the guestbook: words the audience leaves, shown as a wall; the newest stand out */
  function guestbook() {
    const src = scriptUrl(DATA), wall = $('#gbWall'), f = $('#gbForm'); if (!src || !wall) return;
    const draw = list => {
      if (!list.length) { wall.innerHTML = `<p class="pg-gb__none">${T('Veggurinn er enn auður. Þín orð geta orðið þau fyrstu.', 'The wall is still empty. Your words could be the first.')}</p>`; return; }
      wall.innerHTML = list.map((e, k) => {
        const n = String(e.words).length, size = n < 40 ? 'xl' : n < 110 ? 'l' : n < 220 ? 'm' : 's';
        return `<figure class="gb gb--${size}${k < 3 ? ' gb--new' : ''}"><blockquote>${esc(e.words)}</blockquote>${e.name ? `<figcaption class="mono">${esc(e.name)}</figcaption>` : ''}</figure>`;
      }).join('');
      const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }));
      $$('.gb', wall).forEach((el, i) => { el.style.transitionDelay = `${Math.min(i, 8) * 60}ms`; io.observe(el); });
    };
    let entries = [];
    fetch(`${src}?a=guestbook&w=${encodeURIComponent(SLUG)}`).then(r => r.json()).then(j => { entries = j && j.ok ? j.entries : []; draw(entries); })
      .catch(() => { wall.innerHTML = `<p class="mono pg-gb__wait">${T('Gat ekki sótt orðin núna.', 'Could not load the words right now.')}</p>`; });
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const v = Object.fromEntries(new FormData(f)), msg = $('.pg-gb__msg', f), btn = $('button', f);
      const say = (t, c = '') => { msg.textContent = t; msg.className = 'pg-gb__msg mono ' + c; };
      if (!v.words.trim()) return say(T('Skrifaðu eitthvað fyrst.', 'Write something first.'), 'is-err');
      if (PREVIEW) return say(T('Forskoðun: ekkert sent.', 'Preview: nothing sent.'), 'is-err');
      btn.disabled = true; say(T('Sendi…', 'Sending…'));
      try {
        const r = await fetch(src, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'guest', w: SLUG, words: v.words, name: v.name, website: v.website, t: Date.now() - born }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error);
        entries = [{ words: v.words.trim(), name: v.name.trim() }, ...entries]; draw(entries);
        f.reset(); say(T('Takk. Orðin þín eru komin á vegginn.', 'Thank you. Your words are on the wall.'), 'is-ok');
        const first = $('.gb', wall); if (first) first.classList.add('gb--mine');
      } catch (err) { say(err && err.message === 'busy' ? T('Mikið álag — reyndu aftur á eftir.', 'Busy right now — try again later.') : T('Það tókst ekki að senda. Reyndu aftur.', 'That did not go through. Try again.'), 'is-err'); }
      btn.disabled = false;
    });
  }

  if (PREVIEW) {
    addEventListener('message', e => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'tt:draft' || !e.data.data) return;
      if (e.data.v) SLUG = e.data.v;
      FORCE_LANG = e.data.lang === 'en' ? 'en' : null;
      const y = scrollY; render(e.data.data); requestAnimationFrame(() => scrollTo(0, y));
    });
    parent.postMessage({ type: 'tt:ready' }, location.origin);
  } else {
    fetch(at_('data/site.json'), { cache: 'no-store' }).then(r => r.json()).then(render)
      .catch(() => { $('#pg').innerHTML = (WORKMODE ? '<p class="pg-wait mono">Gat ekki opnað síðuna. / Could not open the page.</p>' : '<p class="pg-wait mono">Gat ekki opnað leikskrána. / Could not open the programme.</p>'); });
  }
})();
