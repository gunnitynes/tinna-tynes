/* Tinna Tynes — renders everything from data/site.json, then stages it.
   ?preview = admin live preview: no loader, content arrives by postMessage. */
(() => {
  const PREVIEW = new URLSearchParams(location.search).has('preview');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // *word* → italic accent; keeps everything else as text
  const rich = s => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const paras = s => String(s || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGsap = !!window.gsap;
  if (hasGsap) gsap.registerPlugin(ScrollTrigger, SplitText);

  let DATA = null, lenis = null, ctx = null, booted = false, journey = null, HERO_ST = null, LAND_ST = null;

  const NAMES = { about: 'about', work: 'work', gallery: 'gallery', events: 'events', booking: 'booking', quote: null, contact: 'contact' };
  const ICONS = {
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r=".9" fill="currentColor" stroke="none"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 3c.4 2.2 1.8 3.7 4 3.9v3.2a7 7 0 0 1-4-1.3v6.3a5.9 5.9 0 1 1-5.9-5.9h.6v3.3a2.7 2.7 0 1 0 2.1 2.6V3z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6 8.5 7 8.5-7"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  };
  const iconFor = (label, url) => { const s = (label + ' ' + url).toLowerCase(); return s.includes('instagram') ? ICONS.instagram : s.includes('tiktok') ? ICONS.tiktok : ICONS.link; };
  const usableUrl = u => { try { const x = new URL(u); return x.pathname.replace(/\/+$/, '').length > 0 || x.search; } catch { return false; } };

  /* ── Google ───────────────────────────────────────────
     Her Google account runs a small Apps Script web app (google/Code.gs): it serves her
     upcoming shows from Google Calendar and receives the contact form. The booking calendar
     is a Google Calendar appointment schedule, embedded as Google gives it. */
  const scriptUrl = d => { const u = ((d.google || {}).script || '').trim(); return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) ? u : ''; };
  // an appointment-schedule link; the long form can be shown inside the page, short links only as a button
  const bookingUrl = d => { const u = ((d.booking || {}).url || '').trim(); return /^https:\/\/(calendar\.google\.com\/calendar\/appointments\/|calendar\.app\.google\/)/.test(u) ? u : ''; };
  const bookingEmbed = u => /^https:\/\/calendar\.google\.com\/calendar\/appointments\//.test(u) ? u + (u.includes('?') ? (/[?&]gv=true/.test(u) ? '' : '&gv=true') : '?gv=true') : '';
  const EVENTS = {};   // script url → promise of events (fetched once per page)
  const getEvents = src => (EVENTS[src] = EVENTS[src] || fetch(src + '?a=events').then(r => r.json()).then(j => (j && j.ok ? j.events : Promise.reject(j))).catch(() => null));
  // her calendar speaks Iceland time, which is UTC all year
  const at = s => Date.parse(String(s) + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(s)) ? '' : 'Z'));
  // ?nu=2026-12-27T19:30 pretends it is that moment (to see show night before it happens)
  const NU = (() => { const q = new URLSearchParams(location.search).get('nu'); const t = q ? at(q) : NaN; return isFinite(t) ? t - Date.now() : 0; })();
  const now = () => Date.now() + NU;
  // the same slug as her script: lower case, Icelandic letters spelled out
  const SLUG_MAP = { 'þ': 'th', 'æ': 'ae', 'ð': 'd', 'ö': 'o', 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ý': 'y' };
  const slug = s => String(s || '').toLowerCase().replace(/\*/g, '').replace(/[þæðöáéíóúý]/g, c => SLUG_MAP[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const progSlug = i => (i.programme && i.programme.slug) || slug(i.title);
  const progUrl = (s, hash = '') => `leikskra/?v=${encodeURIComponent(s)}${hash}`;
  const progOf = (d, e) => {
    const ps = (((d || {}).work || {}).items || []).filter(i => i && i.title && i.programme && i.programme.on).map(progSlug);
    if (e.prog && ps.includes(e.prog)) return e.prog;
    const t = slug(e.title);
    return ps.filter(p => t === p || t.startsWith(p + '-')).sort((a, b) => b.length - a.length)[0] || '';
  };
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maí', 'jún', 'júl', 'ágú', 'sep', 'okt', 'nóv', 'des'];
  const DAYS = ['sun', 'mán', 'þri', 'mið', 'fim', 'fös', 'lau'];

  /* ── landing ──────────────────────────────────────────
     The journey ends on a copy of the first section's top (its cue and heading), drawn from
     the real page. The section sits under the hero (margin-top: -hero height) so when the pin
     lets go it is exactly where the copy was; the hero hides, the rest of the section follows. */
  let LANDING = false;
  const LIFT = .55;   // as the line is written in, the heading rises by this share of the line's height
  const LAND_LEN = 1.1, WRITE = .6;   // the landing's pin, in screens; the share of it that writes the line (the rest is the beat)
  // the scroll position where the landing's heading sits at the top, under the bar, with the rest of the section below it
  function landTop() {
    if (!LAND_ST) return 0;
    const head = $('.land-head'), core = $('.land-core'), h2 = core && $('h2', core), lead = $('.land-lead');
    if (!head || !h2) return LAND_ST.end;
    const rel = h2.getBoundingClientRect().top - head.getBoundingClientRect().top - (gsap.getProperty(core, 'y') || 0);
    const endY = lead ? -lead.offsetHeight * LIFT : 0;
    const bar = $('.bar'), want = (bar ? bar.getBoundingClientRect().bottom : 60) + Math.max(4, innerHeight * .01);
    return Math.round(LAND_ST.end + Math.max(0, rel + endY - want));
  }
  const heroHeight = () => {
    document.documentElement.style.setProperty('--hero-h', $('.hero').offsetHeight + 'px');
    // what follows the landing comes up close under the written line, not a screen below it
    const head = $('.land-head'), core = $('.land-core'), lead = $('.land-lead');
    if (!head || !core) return;
    head.style.removeProperty('--land-pull');
    if (!lead) return;
    const H = head.offsetHeight, top = (H - core.offsetHeight) / 2;
    const bottom = top + core.offsetHeight + (parseFloat(getComputedStyle(lead).marginTop) || 0) + lead.offsetHeight * (1 - LIFT);
    const gap = Math.max(48, Math.min(96, innerHeight * .095));
    head.style.setProperty('--land-pull', Math.round(gap - (H - bottom)) + 'px');
  };
  function snapSection(sec, hero) {
    if (!sec || !hero) return null;
    const R = sec.getBoundingClientRect(), text = [], rules = [];
    for (const root of [$('.cue', sec), $('h2', sec)].filter(el => el && el.offsetParent)) {
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n; (n = tw.nextNode());) {
        const cs = getComputedStyle(n.parentElement);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, up = cs.textTransform === 'uppercase';
        const ls = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing, re = /\S+/g;
        for (let m; (m = re.exec(n.data));) {
          const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
          const b = r.getBoundingClientRect(); if (!b.width) continue;
          text.push({ t: up ? m[0].toUpperCase() : m[0], x: b.left - R.left, y: b.top - R.top, h: b.height, font, color: cs.color, ls });
        }
      }
    }
    const cue = $('.cue', sec), after = cue && getComputedStyle(cue, '::after');
    if (cue && cue.offsetParent && after.content !== 'none' && cue.lastElementChild) {
      const c = cue.getBoundingClientRect(), lb = cue.lastElementChild.getBoundingClientRect(), hh = parseFloat(after.height) || 1;
      rules.push({ x1: lb.right + (parseFloat(getComputedStyle(cue).columnGap) || 0) - R.left, x2: c.right - R.left, y: c.top + (c.height - hh) / 2 - R.top, h: hh, color: after.backgroundColor });
    }
    return { bg: getComputedStyle(document.body).backgroundColor, text, rules };
  }
  function onLand(on) {
    if (!LANDING) return;
    $('.hero').classList.toggle('is-landed', on);
    if (on) { const l = $('.sec--landing'); if (l) l.classList.add('is-landed'); }
  }

  /* ── render ─────────────────────────────────────────── */
  function render(d) {
    DATA = d;
    const th = d.theme || {};
    const root = document.documentElement.style;
    if (th.accent) root.setProperty('--accent', th.accent);
    if (th.ink) root.setProperty('--ink', th.ink);
    if (th.paper) root.setProperty('--paper', th.paper);
    document.body.classList.remove('type-serif', 'type-grotesk', 'type-mono');
    document.body.classList.add('type-' + (th.type || 'serif'));
    document.body.classList.toggle('no-grain', th.grain === false);
    $('meta[name=theme-color]').content = th.ink || '#0c0a09';

    const m = d.meta || {};
    document.title = m.title || `${d.hero.first} ${d.hero.last}`;
    $('meta[name=description]').content = m.description || '';
    $('meta[name=robots]').content = m.indexable ? 'index,follow' : 'noindex';
    $('meta[property="og:title"]').content = document.title;
    if (m.shareImage) $('meta[property="og:image"]').content = m.shareImage;
    document.documentElement.lang = m.lang || 'is';

    const h = d.hero || {};
    const fullName = `${h.first || ''} ${h.last || ''}`.trim();
    $('#mark').textContent = fullName;
    $('#heroName').textContent = fullName;
    $('#role').textContent = h.role || '';
    $('#place').textContent = h.place || '';
    $('.hero__meta .sep').style.display = h.role && h.place ? '' : 'none';
    const tags = (h.marquee && h.marquee.length ? h.marquee : [h.role, 'Skrif', 'Leikstjórn', 'Búningar', 'Sviðslistir']).filter(Boolean);
    const run = tags.map(t => `<span>${esc(t)}</span>`).join('');

    // the opening journey is built from the same words
    let lean = false;
    const words = String(h.line || '').trim().split(/\s+/).filter(Boolean).map(w => {
      const o = w.startsWith('*'), c = w.endsWith('*') && w.length > 1;
      if (o) lean = true; const x = { t: w.replace(/\*/g, ''), lean }; if (c) lean = false; return x;
    });
    $('#heroLine').textContent = String(h.line || '').replace(/\*/g, '');
    const firstSec = (d.sections || []).find(s => s.show !== false && d[s.id] && NAMES[s.id]);
    const gate = firstSec ? { cue: cueLabel(d[firstSec.id], 1), label: String(d[firstSec.id].heading || '').replace(/\*/g, '') } : { cue: '', label: '' };
    if (journey) journey.destroy();
    journey = window.Journey ? window.Journey.build($('#journey'), { first: h.first || '', last: h.last || '', meta: [h.role, h.place].filter(Boolean).join('  /  '), words, tags, gate,
      snap: () => LANDING ? snapSection($('.sec--landing'), $('.hero')) : null, onLand }) : null;
    // no WebGL: the name, plainly
    if (!journey) $('#journey').innerHTML = `<div class="j-flat"><span>${esc(h.first || '')}</span><em>${esc(h.last || '')}</em></div>`;

    // sections in the chosen order
    const order = (d.sections || []).filter(s => s.show !== false && d[s.id]);
    const out = [];
    const navItems = [];
    CUE = 0;
    for (const s of order) {
      const html = SECTION[s.id] && SECTION[s.id](d[s.id], d);
      if (!html) continue;
      out.push(html);
      if (NAMES[s.id]) navItems.push({ id: s.id, label: d[s.id].heading || s.id });
    }
    $('#sections').innerHTML = out.join('');
    // the journey lands on the first section: it sits right under the hero, waiting
    LANDING = !!(journey && !REDUCED && hasGsap);
    document.body.classList.toggle('has-landing', LANDING);
    const land = $('#sections > .sec');
    if (LANDING && land) {
      land.classList.add('sec--landing');
      const h2 = $('h2', land);
      [...land.children].forEach(ch => { if (!ch.classList.contains('cue') && !(h2 && ch.contains(h2))) ch.classList.add('land-rest'); });
      if (h2 && h2.parentElement !== land) [...h2.parentElement.children].forEach(ch => { if (ch !== h2) ch.classList.add('land-rest'); });
      // the cue and heading hold the middle of the screen you land on; the rest follows below
      const cue = $('.cue', land);
      if (cue && h2 && h2.parentElement === land && cue.parentElement === land) {
        const head = document.createElement('div'); head.className = 'land-head';
        const core = document.createElement('div'); core.className = 'land-core';
        const lead = h2.nextElementSibling && h2.nextElementSibling.matches('p') ? h2.nextElementSibling : null;
        cue.before(head); head.append(core); core.append(cue, h2);
        if (lead) { lead.classList.remove('land-rest'); lead.classList.add('land-lead'); lead.removeAttribute('data-read'); core.append(lead); }
      }
      land.after($('.marquee'));               // the band of tags would show through: it follows the landing instead
    } else $('.hero').after($('.marquee'));
    heroHeight();
    const plain = s => esc(String(s).replace(/\*/g, ''));
    // desktop: the label rolls up and comes back in the accent colour
    $('#nav').innerHTML = navItems.map(it => `<a href="#${it.id}" data-link data-nav="${it.id}"><span class="roll"><span>${plain(it.label)}</span><span aria-hidden="true">${plain(it.label)}</span></span></a>`).join('');
    $('#sheetNav').innerHTML = navItems.map(it => `<a href="#${it.id}" data-link data-nav="${it.id}">${plain(it.label)}</a>`).join('');

    const c = d.contact || {};
    const footLinks = [c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '', ...(c.links || []).filter(l => l.label && usableUrl(l.url)).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`)];
    $('#footLinks').innerHTML = footLinks.filter(Boolean).join('');
    $('#footName').textContent = fullName;
    $('#year').textContent = new Date().getFullYear();
  }

  // words that light up as you read; *stars* become italic accent
  const readWords = t => { let on = false; return String(t).split(/\s+/).filter(Boolean).map(w => { const o = w.startsWith('*'), c = w.endsWith('*') && w.length > 1; if (o) on = true; const x = `<span class="word${on ? ' is-lean' : ''}">${esc(w.replace(/\*/g, ''))}</span>`; if (c) on = false; return x; }).join(' '); };

  // cues count themselves in page order (Q1, Q2…); a custom label like "Inngangur" is kept as written
  let CUE = 0;
  const cueLabel = (o, n) => (o.cue && !/^Q\d*$/i.test(o.cue.trim()) ? o.cue : 'Q' + n);
  const cueHtml = o => `<div class="cue mono"><b>${esc(cueLabel(o, ++CUE))}</b><span>${esc(String(o.heading || '').replace(/\*/g, ''))}</span></div>`;

  const SECTION = {
    about(a) {
      const facts = (a.facts || []).filter(f => f.label || f.value).map(f => `<li><span class="k mono">${esc(f.label)}</span><span class="v">${esc(f.value)}</span></li>`).join('');
      return `<section class="sec" id="about" data-sec>
        ${cueHtml(a, 'Q1')}
        <h2 class="h2" data-split>${rich(a.heading || '')}</h2>
        ${a.lead ? `<p class="about__lead" data-read>${readWords(a.lead)}</p>` : ''}
        <div class="about">
          <div class="about__body" data-fade>${paras(a.body)}</div>
          ${facts ? `<ul class="facts" data-stagger>${facts}</ul>` : ''}
        </div>
        ${a.cv !== false && scriptUrl(DATA) ? `<div class="about__cv" data-fade><button type="button" class="pill cvbtn" data-cv><span>${esc(a.cvLabel || 'Ferilskrá')}</span><i class="mono">PDF ↓</i></button></div>` : ''}
      </section>`;
    },
    work(w) {
      // what the link leads to, in a word
      const goWord = u => /spotify|podcast|soundcloud|anchor\.fm|apple\.com\/.*podcast/i.test(u) ? 'Hlusta' : /youtu|vimeo|tiktok/i.test(u) ? 'Horfa' : /\.pdf($|\?)/i.test(u) ? 'Lesa' : /instagram/i.test(u) ? 'Myndir' : 'Skoða';
      const items = (w.items || []).filter(i => i.title && !i.hidden);
      if (!items.length) return '';
      const rows = items.map(i => {
        const prog = i.programme && i.programme.on, href = prog ? progUrl(progSlug(i)) : i.link;
        const plainT = esc(String(i.title).replace(/\*/g, ''));
        const runOne = `<span>${plainT}</span><i>${esc(i.role || i.year || '')}</i>`;
        const inner = `<span class="work__year">${esc(i.year)}</span>
          <span class="work__title">${rich(i.title)}</span>
          <span class="work__meta"><span class="work__role">${esc(i.role)}</span><span class="work__place">${esc(i.place)}</span></span>
          ${href ? `<span class="work__go" data-magnet><span class="work__golabel">${esc(prog ? 'Leikskrá' : goWord(i.link))}</span><span class="work__gocirc"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></span></span>` : '<span></span>'}
          <span class="work__run" aria-hidden="true"><span class="work__runin">${runOne.repeat(6)}</span></span>`;
        return `<li class="work__row">${href ? `<a href="${esc(href)}"${prog ? '' : ' target="_blank" rel="noopener"'}>${inner}</a>` : `<div>${inner}</div>`}</li>`;
      }).join('');
      return `<section class="sec" id="work" data-sec>
        ${cueHtml(w, 'Q2')}
        <div class="work__head"><h2 class="h2" data-split>${rich(w.heading || '')}</h2>${w.intro ? `<p class="work__intro work__intro--line" data-fade>${esc(w.intro)}</p>` : ''}</div>
        <ul class="work__list" data-stagger>${rows}</ul>
      </section>`;
    },
    gallery(g) {
      const items = (g.items || []).filter(i => i.src);
      if (!items.length) return '';
      if (g.layout === 'free' && window.Collage) {
        // her own arrangement: every picture where she put it, at the size she gave it
        const P = Collage.place(items), H = Collage.height(P) + 4;
        const order = items.map((_, k) => k).sort((a, b) => P[a].y - P[b].y || P[a].x - P[b].x);   // reading order, for phones
        const figs = order.map(k => { const i = items[k], p = P[k];
          return `<figure class="gal__item gal__item--free" data-k="${k}" style="--x:${p.x.toFixed(2)};--y:${p.y.toFixed(2)};--w:${p.w.toFixed(2)};--r:${p.r.toFixed(4)};z-index:${Math.round(p.z) || 1}"><div class="gal__frame"><img src="${esc(i.src)}" alt="${esc(i.caption || '')}" loading="lazy" data-gal></div>
          ${i.caption || i.credit ? `<figcaption class="mono"><span>${esc(i.caption || '')}</span><span>${esc(i.credit ? '© ' + i.credit : '')}</span></figcaption>` : ''}</figure>`; }).join('');
        return `<section class="sec gal gal--free" id="gallery" data-sec>
        ${cueHtml(g, 'Q3')}
        <div class="gal__head"><h2 class="h2" data-split>${rich(g.heading || '')}</h2></div>
        <div class="gal__board"><div class="gal__stage" id="galStage" style="--h:${H.toFixed(2)}">${figs}</div></div>
      </section>`;
      }
      const figs = items.map((i, k) => `<figure class="gal__item" data-k="${k}"><div class="gal__frame"><img src="${esc(i.src)}" alt="${esc(i.caption || '')}" loading="lazy" data-gal></div>
        <figcaption class="mono"><span><span class="n">${String(k + 1).padStart(2, '0')}</span> ${esc(i.caption || '')}</span><span>${esc(i.credit ? '© ' + i.credit : '')}</span></figcaption></figure>`).join('');
      return `<section class="sec gal" id="gallery" data-sec>
        ${cueHtml(g, 'Q3')}
        <div class="gal__head"><h2 class="h2" data-split>${rich(g.heading || '')}</h2><div class="gal__side"><div class="gal__count"><b id="galN">01</b> / ${String(items.length).padStart(2, '0')}</div><div class="gal__nav"><button type="button" class="gal__prev" aria-label="Fyrri mynd">←</button><button type="button" class="gal__next" aria-label="Næsta mynd">→</button></div></div></div>
        <div class="gal__track" id="galTrack">${figs}</div>
      </section>`;
    },
    events(ev, d) {
      const url = scriptUrl(d);
      if (!url) return '';
      return `<section class="sec" id="events" data-sec>
        ${cueHtml(ev, 'Q')}
        <div class="work__head"><h2 class="h2" data-split>${rich(ev.heading || '')}</h2>${ev.text ? `<p class="work__intro work__intro--line" data-fade>${esc(ev.text)}</p>` : ''}</div>
        <ol class="ev" id="evList" data-src="${esc(url)}" data-empty="${esc(ev.empty || '')}"><li class="ev__wait mono">Sæki dagskrá…</li></ol>
      </section>`;
    },
    booking(b, d) {
      const url = bookingUrl(d), script = scriptUrl(d), own = script && b.own !== false;
      if (!url && !own) return '';
      const embed = bookingEmbed(url);
      return `<section class="sec" id="booking" data-sec>
        ${cueHtml(b, 'Q')}
        <div class="work__head"><h2 class="h2" data-split>${rich(b.heading || '')}</h2>${b.text ? `<p class="work__intro" data-fade>${esc(b.text)}</p>` : ''}</div>
        ${own ? `<div class="bk" id="bk" data-src="${esc(script)}" data-alt="${esc(url)}" data-fade><p class="bk__wait mono">Sæki lausa tíma…</p></div>` : embed ? `<div class="book" data-fade><div class="book__bar mono"><span><i></i> Beint í dagatalið mitt</span><a href="${esc(url)}" target="_blank" rel="noopener">Opna í nýjum glugga ↗</a></div>
          <iframe class="book__frame" data-src="${esc(embed)}" title="${esc(String(b.heading || 'Bókun').replace(/\*/g, ''))}" loading="lazy"></iframe></div>`
        : `<a class="hero__go book__go" href="${esc(url)}" target="_blank" rel="noopener"><span>${esc(b.button || 'Bóka tíma')}</span><i>→</i></a>`}
      </section>`;
    },
    quote(q) {
      if (!q.text) return '';
      return `<section class="sec quote" id="quote">
        <blockquote class="quote__text" data-read style="margin:0 auto">${readWords(q.text)}</blockquote>
        ${q.by ? `<div class="quote__by mono">— ${esc(q.by)}</div>` : ''}
      </section>`;
    },
    contact(c) {
      const links = (c.links || []).filter(l => l.label && usableUrl(l.url));
      const pills = [
        c.email ? `<button class="pill" data-copy="${esc(c.email)}">${ICONS.mail} Afrita netfang</button>` : '',
        c.phone ? `<a class="pill" href="tel:${esc(c.phone.replace(/\s/g, ''))}">${ICONS.phone} ${esc(c.phone)}</a>` : '',
        ...links.map(l => `<a class="pill" href="${esc(l.url)}" target="_blank" rel="noopener">${iconFor(l.label, l.url)} ${esc(l.label)}</a>`),
      ].join('');
      // the heading is the link: write to her, or else open her first profile
      const go = c.email ? { href: `mailto:${c.email}`, show: c.email, ext: false }
        : links[0] ? { href: links[0].url, show: links[0].url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), ext: true } : null;
      const head = `<h2 class="h2" data-split>${rich(c.heading || '')}</h2>`;
      const formOn = c.form !== false && scriptUrl(DATA);
      const form = formOn ? `<form class="cform" id="cform" data-fade novalidate>
          <label class="cform__f"><span class="mono">Nafn</span><input name="name" required autocomplete="name" maxlength="120"></label>
          <label class="cform__f"><span class="mono">Netfang</span><input name="email" type="email" required autocomplete="email" maxlength="160"></label>
          <label class="cform__f cform__wide"><span class="mono">Efni <em>(valfrjálst)</em></span><input name="subject" maxlength="160"></label>
          <label class="cform__f cform__wide"><span class="mono">Skilaboð</span><textarea name="message" rows="5" required maxlength="5000"></textarea></label>
          <label class="cform__hp" aria-hidden="true">Ekki fylla út <input name="website" tabindex="-1" autocomplete="off"></label>
          <div class="cform__row cform__wide"><button class="hero__go" type="submit"><span>Senda</span><i>→</i></button><p class="cform__msg mono" role="status"></p></div>
        </form>` : '';
      return `<section class="sec contact" id="contact" data-sec>
        ${cueHtml(c, 'Q4')}
        ${c.text ? `<p class="contact__text" data-fade>${esc(c.text)}</p>` : ''}
        ${go ? `<a class="contact__link" href="${esc(go.href)}"${go.ext ? ' target="_blank" rel="noopener"' : ''}>
            ${head}<span class="contact__arrow" aria-hidden="true"><i>→</i></span>
            <span class="contact__addr mono">${esc(go.show)}</span>
          </a>` : head}
        ${pills ? `<div class="contact__row">${pills}</div>` : ''}
        ${form}
      </section>`;
    },
  };

  // upcoming shows from her Google Calendar, through her script
  function loadEvents() {
    const list = $('#evList'); if (!list) return;
    const src = list.dataset.src;
    getEvents(src).then(all => {
      const evs = all && all.filter(e => at(e.end) > now());
      if (!document.body.contains(list)) return;
      if (!evs) { list.innerHTML = `<li class="ev__wait mono">Gat ekki sótt dagskrána núna.</li>`; return; }
      if (!evs.length) { list.innerHTML = `<li class="ev__none">${esc(list.dataset.empty || 'Ekkert á dagskrá í augnablikinu.')}</li>`; return; }
      list.innerHTML = evs.map(e => {
        const s = new Date(e.start), t = e.allDay ? '' : `kl. ${String(s.getHours()).padStart(2, '0')}:${String(s.getMinutes()).padStart(2, '0')}`;
        return `<li class="ev__row">
          <span class="ev__date">${tonightWord(e)}<b>${s.getDate()}</b><span class="mono">${MONTHS[s.getMonth()]} ${s.getFullYear() !== new Date().getFullYear() ? s.getFullYear() : ''}</span></span>
          <span class="ev__main"><span class="ev__title">${esc(e.title)}</span><span class="ev__meta mono">${[DAYS[s.getDay()], t, e.place].filter(Boolean).map(esc).join('  ·  ')}</span>${e.note ? `<span class="ev__note">${esc(e.note)}</span>` : ''}</span>
          <span class="ev__act">${e.seats > 0 ? `<span class="ev__left mono${e.left > 0 ? '' : ' is-full'}">${e.left > 0 ? seatsText(e.left) : 'Uppselt'}</span>${e.left > 0 ? `<button type="button" class="pill ev__res" data-res="${esc(e.key)}">Taka frá sæti</button>` : ''}` : ''}${progOf(DATA, e) ? `<a class="pill ev__go" href="${esc(progUrl(progOf(DATA, e)))}">Leikskrá</a>` : ''}${e.link ? `<a class="pill ev__go" href="${esc(e.link)}" target="_blank" rel="noopener">Nánar ↗</a>` : ''}</span>
          ${e.seats > 0 && e.left > 0 ? `<form class="res" data-key="${esc(e.key)}" hidden novalidate>
            <label><span class="mono">Nafn</span><input name="name" autocomplete="name" required maxlength="80"></label>
            <label><span class="mono">Netfang</span><input name="email" type="email" autocomplete="email" required maxlength="120"></label>
            <label class="res__n"><span class="mono">Fjöldi</span><select name="count">${Array.from({ length: Math.min(6, e.left) }, (_, n) => `<option>${n + 1}</option>`).join('')}</select></label>
            <input name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">
            <button class="pill res__go" type="submit">Staðfesta</button>
            <p class="res__msg mono" aria-live="polite">Staðfesting kemur í tölvupósti.</p>
          </form>` : ''}
        </li>`;
      }).join('');
      reserve(list, src);
      if (hasGsap) { gsap.from($$('.ev__row', list), { rotateX: -80, opacity: 0, transformPerspective: 900, transformOrigin: '50% 0%', duration: 1.1, ease: 'expo.out', stagger: .08 }); ScrollTrigger.refresh(); }
    });
  }

  /* ── show night ──────────────────────────────────────
     On the day of a show the site knows it. Before the show a strip at the top says tonight,
     where, and how many seats are left, and the light at the end of the corridor burns hotter
     as curtain time comes. During the show the site goes quiet. After it, until noon the next
     day, it says thank you and points to the show's guestbook. */
  let NIGHT = null, QUIET = false, nightTimer = 0;
  function nightOf(evs, t) {
    const shows = (evs || []).filter(e => !e.allDay && isFinite(at(e.start)) && isFinite(at(e.end)));
    const live = shows.find(e => at(e.start) <= t && t < at(e.end));
    if (live) return { mode: 'live', e: live };
    const day = new Date(t).toISOString().slice(0, 10);
    const soon = shows.filter(e => at(e.start) > t && new Date(at(e.start)).toISOString().slice(0, 10) === day).sort((a, b) => at(a.start) - at(b.start))[0];
    if (soon) return { mode: 'soon', e: soon };
    const noonAfter = e => { const d = new Date(at(e.end)); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 12); };
    const after = shows.filter(e => at(e.end) <= t && t < noonAfter(e)).sort((a, b) => at(b.end) - at(a.end))[0];
    if (after) return { mode: 'after', e: after };
    return null;
  }
  const hhmm = ms => { const d = new Date(ms); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
  function tonightWord(e) {
    const n = NIGHT && NIGHT.e.key === e.key && NIGHT.e.start === e.start ? NIGHT.mode : '';
    return n === 'soon' ? '<i class="ev__now mono">Í kvöld</i>' : n === 'live' ? '<i class="ev__now mono is-live">Í gangi</i>' : '';
  }
  function showNight() {
    const src = scriptUrl(DATA || {});
    clearInterval(nightTimer);
    if (!src || (DATA.events || {}).night === false) return paintNight(null);
    getEvents(src).then(evs => {
      const tick = () => paintNight(nightOf(evs, now()));
      tick(); nightTimer = setInterval(tick, 20000);
    });
  }
  function paintNight(n) {
    const was = NIGHT && NIGHT.mode; NIGHT = n;
    let strip = $('#night');
    document.body.classList.toggle('has-night', !!n);
    document.body.classList.toggle('is-live', !!n && n.mode === 'live');
    QUIET = !!n && n.mode === 'live';
    if (journey && journey.heat) {
      const t = now(), h = !n ? 0 : n.mode === 'live' ? 1 : n.mode === 'after' ? .25 : Math.max(.15, 1 - (at(n.e.start) - t) / (8 * 36e5));
      journey.heat(h);
    }
    if (!n) { if (strip) strip.remove(); return; }
    if (!strip) { strip = document.createElement('div'); strip.id = 'night'; strip.className = 'night mono'; document.body.prepend(strip); }
    const e = n.e, t = now(), prog = progOf(DATA, e);
    const left = e.seats > 0 ? (e.left > 0 ? seatsText(e.left) : 'Uppselt') : '';
    const mins = Math.round((at(e.start) - t) / 6e4);
    const until = mins <= 0 ? 'Byrjar núna' : mins < 60 ? `Eftir ${mins} mín` : mins < 180 ? `Eftir ${Math.floor(mins / 60)} klst ${mins % 60} mín` : '';
    let html;
    if (n.mode === 'soon') {
      html = `<span class="night__dot"></span><b>Í kvöld</b><span>${esc(String(e.title).replace(/\*/g, ''))}</span><span>kl. ${hhmm(at(e.start))}</span>${e.place ? `<span class="night__place">${esc(e.place)}</span>` : ''}${until ? `<span class="night__until">${until}</span>` : ''}${left ? `<span class="night__left">${left}</span>` : ''}
        <a class="night__go" href="${e.seats > 0 && e.left > 0 ? '#events' : prog ? esc(progUrl(prog)) : '#events'}" ${e.seats > 0 && e.left > 0 || !prog ? 'data-link' : ''}>${e.seats > 0 && e.left > 0 ? 'Taka frá sæti' : prog ? 'Leikskrá' : 'Nánar'} →</a>`;
    } else if (n.mode === 'live') {
      html = `<span class="night__dot"></span><b>Sýning í gangi</b><span>${esc(String(e.title).replace(/\*/g, ''))}</span><span class="night__place">til kl. ${hhmm(at(e.end))}</span>${prog ? `<a class="night__go" href="${esc(progUrl(prog))}">Leikskrá →</a>` : ''}`;
    } else {
      html = `<span class="night__star">✦</span><b>Takk fyrir komuna</b><span>${esc(String(e.title).replace(/\*/g, ''))}</span>${prog ? `<a class="night__go" href="${esc(progUrl(prog, '#gestabok'))}">Skildu eftir orð í gestabókinni →</a>` : ''}`;
    }
    strip.dataset.mode = n.mode;
    if (strip._h !== html) { strip.innerHTML = `<div class="night__in">${html}</div>`; strip._h = html; }
    if (was !== n.mode) { const list = $('#evList'); if (list && list.dataset.src) loadEvents(); }
  }

  const seatsText = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'sæti laust' : 'sæti laus'}`;
  // seats for a show: the button opens a short form under the row; her script counts the seats
  function reserve(list, src) {
    const born = Date.now();
    if (!list._res) list._res = true, list.addEventListener('click', e => {
      const b = e.target.closest('[data-res]'); if (!b) return;
      const f = $(`.res[data-key="${CSS.escape(b.dataset.res)}"]`, list); if (!f) return;
      f.hidden = !f.hidden; b.classList.toggle('is-on', !f.hidden);
      if (!f.hidden) $('input', f).focus({ preventScroll: true });
      if (hasGsap) ScrollTrigger.refresh();
    });
    $$('.res', list).forEach(f => f.addEventListener('submit', async e => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f)), msg = $('.res__msg', f), go = $('.res__go', f);
      const say = (t, c = '') => { msg.textContent = t; msg.className = 'res__msg mono ' + c; };
      if (!v.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return say('Vantar nafn og netfang.', 'is-err');
      go.disabled = true; say('Tek frá…');
      try {
        const r = await fetch(src, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'reserve', key: f.dataset.key, ...v, count: +v.count, t: Date.now() - born }) });
        const j = await r.json();
        const row = f.closest('.ev__row'), left = $('.ev__left', row);
        if (left && j.left != null) { left.textContent = j.left > 0 ? seatsText(j.left) : 'Uppselt'; left.classList.toggle('is-full', !(j.left > 0)); }
        if (j.ok) {
          f.innerHTML = `<p class="res__done">Takk, ${esc(v.name.trim().split(/\s+/)[0])}. ${+v.count === 1 ? 'Sætið er frátekið' : `${+v.count} sæti eru frátekin`} — staðfesting er á leiðinni í póstinn þinn.</p>`;
          if (!(j.left > 0)) { const b = $('.ev__res', row); b && b.remove(); }
          delete EVENTS[src];
          return;
        }
        const why = { full: j.left > 0 ? `Því miður eru bara ${seatsText(j.left)}.` : 'Því miður er orðið uppselt.', already: 'Þú átt þegar frátekin sæti á þessa sýningu.', gone: 'Þessi sýning er ekki lengur á dagskrá.', closed: 'Það er ekki lengur hægt að taka frá sæti á þessa sýningu.', busy: 'Mikið álag í augnablikinu — reyndu aftur eftir smástund.', wait: 'Bíddu aðeins og reyndu aftur.' }[j.error];
        say(why || 'Það tókst ekki. Reyndu aftur eða sendu mér línu.', 'is-err');
      } catch { say('Það tókst ekki að ná sambandi. Reyndu aftur.', 'is-err'); }
      go.disabled = false;
    }));
  }

  // the CV: her script turns the current version of her Google Doc into a PDF
  function cvButton() {
    $$('[data-cv]').forEach(b => b.addEventListener('click', async () => {
      if (b.classList.contains('is-busy')) return;
      const label = $('i', b), was = label.textContent;
      b.classList.add('is-busy'); label.textContent = 'Sæki…';
      try {
        const j = await (await fetch(scriptUrl(DATA) + '?a=cv')).json();
        if (!j.ok) throw 0;
        const bin = atob(j.pdf), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' }));
        const a = document.createElement('a'); a.href = url; a.download = j.name || 'Tinna-Tynes-ferilskra.pdf';
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        label.textContent = was;
      } catch { label.textContent = 'Tókst ekki'; setTimeout(() => { label.textContent = was; }, 2600); }
      b.classList.remove('is-busy');
    }));
  }

  /* pictures she drops in her Drive folder join the gallery. The last list is kept in the
     browser, so a visit shows it at once and fetches the new one for the next visit; the first
     visit waits for it a moment. Pictures already in the gallery (imported in the admin) are
     not shown twice. */
  const DRIVE_KEY = 'tt-drive';
  function drivePhotos(d) {
    const src = scriptUrl(d), g = d.gallery || {};
    if (!src || g.drive === false) return Promise.resolve(d);
    const BASE = { ...d, gallery: { ...g } };   // without any Drive pictures, to merge a newer list into
    let cached = null; try { cached = JSON.parse(localStorage.getItem(DRIVE_KEY) || 'null'); } catch { }
    const fresh = fetch(src + '?a=photos').then(r => r.json()).then(j => {
      if (!j || !j.ok) return null;
      try { localStorage.setItem(DRIVE_KEY, JSON.stringify(j.photos)); } catch { }
      return j.photos;
    }).catch(() => null);
    let late = false;
    const key = ph => (ph || []).map(p => p && p.src).join('|');
    const got = cached ? Promise.resolve(cached) : Promise.race([fresh, new Promise(r => setTimeout(() => { late = true; r(null); }, 1800))]);
    // her script can be slow to wake: if the list comes after the page is up, and the visitor is
    // still near the top, the page is drawn again with the pictures (as the admin preview does)
    fresh.then(function redraw(ph) {
      if (Array.isArray(ph) && !booted) return setTimeout(() => redraw(ph), 300);   // the page is still being drawn
      if (!Array.isArray(ph) || !DATA || scrollY > innerHeight * 1.5) return;
      if (cached && key(cached) === key(ph)) return;   // nothing changed in her folder
      if (!cached && (!late || !ph.length)) return;    // came in time: already drawn
      const next = mergeDrive({ ...BASE }, ph);
      const y = scrollY; boot(next);
      requestAnimationFrame(() => { if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); });
    });
    return got.then(ph => mergeDrive(d, ph));
  }
  function mergeDrive(d, ph) {
    if (!Array.isArray(ph) || !ph.length || (d.gallery || {}).drive === false) return d;
    const g = d.gallery = { ...(d.gallery || {}) }, have = new Set((g.items || []).map(i => i.src));
    g.items = [...(g.items || []), ...ph.filter(p => p && p.src && !have.has(p.src)).map(p => ({ src: p.src, caption: p.caption || '', credit: p.credit || '' }))];
    return d;
  }

  /* the booking calendar: her open times (from her script, which reads her Google Calendar),
     a strip of days, the times of the chosen day, and a short form. Iceland is UTC all year,
     so every date and time here is read in UTC. */
  const DAYS_LONG = ['sunnudagur', 'mánudagur', 'þriðjudagur', 'miðvikudagur', 'fimmtudagur', 'föstudagur', 'laugardagur'];
  const MONTHS_LONG = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
  const hm = d => `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  const dayKey = d => d.toISOString().slice(0, 10);
  const plural = (n, one, many) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : many}`;
  function booking() {
    const box = $('#bk'); if (!box) return;
    const src = box.dataset.src, alt = box.dataset.alt;
    let S = null, day = null, pick = null, born = Date.now(), STRIP_X = 0;
    const fail = () => {
      box.innerHTML = `<div class="bk__empty"><p>Bókunardagatalið svarar ekki í augnablikinu.</p>${alt ? `<a class="hero__go" href="${esc(alt)}" target="_blank" rel="noopener"><span>Bóka á bókunarsíðu Google</span><i>→</i></a>` : `<a class="hero__go" href="#contact" data-link><span>Sendu mér línu</span><i>→</i></a>`}</div>`;
    };
    const load = () => fetch(src + '?a=slots').then(r => r.json()).then(j => { if (!j || !j.ok) throw 0; S = j; draw(); }).catch(fail);
    function draw() {
      const by = {};
      S.slots.forEach(x => { const d = new Date(x); (by[dayKey(d)] = by[dayKey(d)] || []).push(d); });
      const keys = Object.keys(by).sort();
      if (!S.on || !keys.length) {
        box.innerHTML = `<div class="bk__empty"><p>Engir lausir tímar næstu vikurnar.</p><a class="hero__go" href="#contact" data-link><span>Sendu mér frekar línu</span><i>→</i></a></div>`;
        return;
      }
      if (!day || !by[day]) day = keys[0];
      let month = -1;
      const strip = keys.map(k => {
        const d = new Date(k + 'T00:00:00Z'), n = by[k].length, m = d.getUTCMonth();
        const label = m !== month ? `<button type="button" class="bk__mo mono" data-mo aria-haspopup="true" title="Velja mánuð">${MONTHS_LONG[m]}</button>` : ''; month = m;
        return `${label}<button type="button" class="bk__day${k === day ? ' is-on' : ''}" data-day="${k}" aria-pressed="${k === day}">
          <span class="mono">${DAYS[d.getUTCDay()]}</span><b>${d.getUTCDate()}</b><em class="mono">${plural(n, 'tími', 'tímar')}</em></button>`;
      }).join('');
      const d0 = new Date(day + 'T00:00:00Z');
      const times = by[day].map(t => { const v = t.toISOString(); return `<button type="button" class="bk__t${v === pick ? ' is-on' : ''}" data-t="${v}">${hm(t)}</button>`; }).join('');
      const p = pick && new Date(pick), pe = p && new Date(p.getTime() + S.minutes * 6e4);
      box.innerHTML = `
        <div class="bk__top mono"><span><i></i>Beint í dagatalið mitt</span><span>${S.minutes} mín${S.meet ? ' · Google Meet' : ''} · íslenskur tími</span></div>
        <div class="bk__strip" role="group" aria-label="Dagar">${strip}</div>
        <div class="bk__body">
          <div class="bk__when">
            <h3 class="bk__h">${DAYS_LONG[d0.getUTCDay()]} <em>${d0.getUTCDate()}. <button type="button" class="bk__hmo" data-mo aria-haspopup="true" title="Velja mánuð">${MONTHS_LONG[d0.getUTCMonth()]}<i aria-hidden="true">▾</i></button></em></h3>
            <div class="bk__times" role="group" aria-label="Tímar">${times}</div>
          </div>
          <form class="bk__form${p ? ' is-open' : ''}" novalidate>
            ${p ? `<p class="bk__sel"><span class="mono">Valinn tími</span><b>${DAYS[p.getUTCDay()]} ${p.getUTCDate()}. ${MONTHS[p.getUTCMonth()]} · ${hm(p)}–${hm(pe)}</b></p>
            <label class="cform__f"><span class="mono">Nafn</span><input name="name" required autocomplete="name" maxlength="120"></label>
            <label class="cform__f"><span class="mono">Netfang</span><input name="email" type="email" required autocomplete="email" maxlength="160"></label>
            <label class="cform__f"><span class="mono">Um hvað? <em>(valfrjálst)</em></span><textarea name="note" rows="3" maxlength="1500"></textarea></label>
            <label class="cform__hp" aria-hidden="true">Ekki fylla út <input name="website" tabindex="-1" autocomplete="off"></label>
            <div class="cform__row"><button class="hero__go" type="submit"><span>Bóka tímann</span><i>→</i></button><p class="cform__msg mono" role="status"></p></div>`
            : `<p class="bk__hint">Veldu tíma — staðfesting og fundarboð kemur í tölvupósti.</p>`}
          </form>
        </div>`;
      $$('.bk__day', box).forEach(b => b.onclick = () => { day = b.dataset.day; pick = null; draw(); });
      // a click on a month's name opens the months that have open times; one click jumps there
      const months = [...new Set(keys.map(k => k.slice(0, 7)))];
      const shut = () => { const m = $('.bk__months', box); if (m) m.remove(); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc_, true); };
      const away = e => { if (!e.target.closest('.bk__months, [data-mo]')) shut(); };
      const esc_ = e => { if (e.key === 'Escape') shut(); };
      $$('[data-mo]', box).forEach(b => b.onclick = () => {
        if ($('.bk__months', box)) return shut();
        const cur = day.slice(0, 7), r = b.getBoundingClientRect(), br = box.getBoundingClientRect();
        const pop = document.createElement('div');
        pop.className = 'bk__months'; pop.setAttribute('role', 'menu');
        pop.innerHTML = months.map(ym => {
          const [y, mo] = ym.split('-').map(Number), n = keys.filter(k => k.startsWith(ym)).reduce((a, k) => a + by[k].length, 0);
          return `<button type="button" role="menuitem" class="${ym === cur ? 'is-on' : ''}" data-ym="${ym}"><b>${MONTHS_LONG[mo - 1]}</b><span class="mono">${y !== new Date().getUTCFullYear() ? y + ' · ' : ''}${plural(n, 'tími', 'tímar')}</span></button>`;
        }).join('');
        pop.style.left = Math.max(0, Math.min(r.left - br.left, br.width - 260)) + 'px';
        pop.style.top = (r.bottom - br.top + 8) + 'px';
        box.append(pop);
        $$('button', pop).forEach(x => x.onclick = () => { shut(); day = keys.find(k => k.startsWith(x.dataset.ym)); pick = null; draw(); });
        ($('.is-on', pop) || $('button', pop)).focus({ preventScroll: true });
        document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc_, true);
      });
      $$('.bk__t', box).forEach(b => b.onclick = () => { pick = b.dataset.t; draw(); const f = $('.bk__form input[name=name]', box); if (f && FINE) f.focus({ preventScroll: true }); });
      // keep the chosen day in view inside the strip, without moving the page
      const row = $('.bk__strip', box), on = $('.bk__day.is-on', box);
      row.scrollLeft = STRIP_X;
      const at = on ? on.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft : 0;
      if (on && (at < row.scrollLeft || at + on.offsetWidth > row.scrollLeft + row.clientWidth)) row.scrollTo({ left: Math.max(0, at - 60), behavior: 'smooth' });
      row.addEventListener('scroll', () => { STRIP_X = row.scrollLeft; }, { passive: true });
      const f = $('.bk__form', box);
      if (p) f.addEventListener('submit', async e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f)), msg = $('.cform__msg', f), btn = $('button[type=submit]', f);
        if (!v.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) { msg.textContent = 'Vantar nafn og netfang.'; msg.className = 'cform__msg mono is-err'; return; }
        btn.disabled = true; msg.textContent = 'Bóka…'; msg.className = 'cform__msg mono';
        try {
          const j = await fetch(src, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'book', start: pick, ...v, t: Date.now() - born }) }).then(r => r.json());
          if (!j.ok) throw new Error(j.error || 'fail');
          const first = v.name.trim().split(/\s+/)[0];
          box.innerHTML = `<div class="bk__done"><span class="mono">Bókað</span><h3 class="bk__h">Takk, <em>${esc(first)}</em>.</h3>
            <p>Við sjáumst ${DAYS_LONG[p.getUTCDay()]} ${p.getUTCDate()}. ${MONTHS_LONG[p.getUTCMonth()]} kl. ${hm(p)}. Boð${j.meet ? ' með Google Meet-hlekk' : ''} er á leiðinni í <b>${esc(v.email)}</b>.</p>
            <button type="button" class="pill bk__again">Bóka annan tíma</button></div>`;
          const done = $('.bk__done', box), to = done.getBoundingClientRect().top + scrollY;   // its top at the top of the screen: nothing above shows
          if (lenis) lenis.scrollTo(to, { duration: 1.4, easing: t => 1 - Math.pow(1 - t, 3), force: true }); else scrollTo({ top: to, behavior: 'smooth' });
          if (window.ScrollTrigger) ScrollTrigger.refresh();
          $('.bk__again', box).onclick = () => { pick = null; S = null; box.innerHTML = '<p class="bk__wait mono">Sæki lausa tíma…</p>'; load(); };
        } catch (err) {
          const m = err.message;
          if (m === 'taken') { pick = null; msg.textContent = ''; await load(); const fm = $('.bk__hint', box); if (fm) fm.textContent = 'Einhver var rétt í þessu að taka þennan tíma. Veldu annan.'; return; }
          msg.innerHTML = m === 'wait' ? 'Þú varst að bóka. Bíddu í nokkrar mínútur.' : m === 'busy' ? 'Of margar bókanir í dag. Reyndu aftur á morgun.' : `Það tókst ekki að bóka.${(DATA.contact || {}).email ? ` Sendu frekar póst á <a href="mailto:${esc(DATA.contact.email)}">${esc(DATA.contact.email)}</a>.` : ''}`;
          msg.className = 'cform__msg mono is-err'; btn.disabled = false;
        }
      });
    }
    // only ask for times once someone comes near the section
    const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '900px' });
    io.observe(box);
  }

  // the booking page only loads once someone comes near it
  function lazyFrames() {
    $$('iframe[data-src]').forEach(f => {
      const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { f.src = f.dataset.src; f.removeAttribute('data-src'); io.disconnect(); } }, { rootMargin: '600px' });
      io.observe(f);
    });
  }

  // the contact form posts to her script; text/plain keeps it a simple request (no CORS preflight)
  function contactForm() {
    const f = $('#cform'); if (!f) return;
    const born = Date.now(), msg = $('.cform__msg', f), btn = $('button', f);
    const c = DATA.contact || {};
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      if (!v.name.trim() || !v.message.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) { msg.textContent = 'Vantar nafn, netfang og skilaboð.'; msg.className = 'cform__msg mono is-err'; return; }
      btn.disabled = true; msg.textContent = 'Sendi…'; msg.className = 'cform__msg mono';
      try {
        const r = await fetch(scriptUrl(DATA), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...v, t: Date.now() - born }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error);
        f.reset(); msg.textContent = 'Takk! Skilaboðin eru komin til mín.'; msg.className = 'cform__msg mono is-ok';
      } catch (err) {
        const wait = err && err.message === 'wait';
        msg.innerHTML = wait ? 'Bíddu aðeins áður en þú sendir aftur.' : `Það tókst ekki að senda.${c.email ? ` Sendu frekar póst á <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>.` : ''}`;
        msg.className = 'cform__msg mono is-err';
      }
      btn.disabled = false;
    });
  }

  /* ── motion ─────────────────────────────────────────── */
  function smooth() {
    if (REDUCED || !window.Lenis || lenis) return;
    lenis = new Lenis({ lerp: .09, wheelMultiplier: .95 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  function animate() {
    if (!hasGsap) return;
    if (ctx) ctx.revert();
    ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      // headings: letters rise out of a mask
      $$('[data-split]').forEach(el => {
        const s = new SplitText(el, { type: 'lines,words,chars', linesClass: 'line-mask' });
        el._chars = s.chars;
        if (el.closest('.sec--landing')) return;   // the journey lands on it: it is already there
        if (el.closest('#sections') && el.classList.contains('h2')) return;   // section headings fly in instead
        gsap.from(s.chars, { yPercent: 110, rotateX: -95, z: -60, transformPerspective: 500, transformOrigin: '50% 100%', duration: 1.3, ease: 'expo.out', stagger: .025, scrollTrigger: { trigger: el, start: 'top 88%' } });
      });
      $$('[data-lines]').forEach(el => {
        const s = new SplitText(el, { type: 'lines', linesClass: 'line-mask' });
        const inner = s.lines.map(l => { const w = document.createElement('span'); w.style.display = 'block'; while (l.firstChild) w.appendChild(l.firstChild); l.appendChild(w); return w; });
        gsap.from(inner, { yPercent: 105, duration: 1.2, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: el, start: 'top 85%' } });
      });
      $$('[data-fade]').filter(el => !el.closest('.sec--landing')).forEach(el => gsap.from(el, { y: 30, opacity: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } }));
      // lists fold down toward you, one line after another
      $$('[data-stagger]').filter(el => !el.closest('.sec--landing')).forEach(el => gsap.from(el.children, { rotateX: -80, y: 30, opacity: 0, transformPerspective: 900, transformOrigin: '50% 0%', duration: 1.2, ease: 'expo.out', stagger: .09, scrollTrigger: { trigger: el, start: 'top 85%' } }));
      $$('.cue').filter(el => !el.closest('.sec--landing')).forEach(el => gsap.fromTo(el, { '--rule-x': 0 }, { '--rule-x': 1, duration: 1.6, ease: 'expo.inOut', scrollTrigger: { trigger: el, start: 'top 90%' } }));

      // headings fly in from the far right and come to rest only as they near the top of the screen
      $$('#sections .h2').filter(el => !el.closest('.sec--landing')).forEach(el => {
        const link = el.closest('.contact__link'), arrow = link && $('.contact__arrow', link);   // Hafðu samband: its arrow travels with it
        gsap.fromTo(arrow ? [el, arrow] : el, { x: () => innerWidth * .8 }, { x: 0, ease: 'power1.out', scrollTrigger: { trigger: el, start: 'top 100%', end: 'top 14%', scrub: true, invalidateOnRefresh: true } });
      });

      // Verk: each title is pulled into focus, word by word, like a lens finding it
      $$('.work__title').forEach(t => {
        const sp = new SplitText(t, { type: 'words' });
        gsap.fromTo(sp.words, { opacity: 0, filter: 'blur(14px)', scale: 1.18, transformOrigin: '0% 60%' },
          { opacity: 1, filter: 'blur(0px)', scale: 1, ease: 'power2.out', stagger: .14, scrollTrigger: { trigger: t, start: 'top 94%', end: 'top 58%', scrub: .4 } });
      });

      // read-along text: words light up as the reader reaches them
      // words come forward out of the depth and light up as the reader reaches them
      // on a phone the text is only a few lines tall, so the same reading would be over in one flick:
      // there the whole section is the trigger, and the words come in over most of a screen and a half of scrolling
      const readIn = (el, st) => gsap.fromTo($$('.word', el), { opacity: .12, z: -260, rotateX: 50, transformPerspective: 700 }, { opacity: 1, z: 0, rotateX: 0, stagger: .1, ease: 'none', scrollTrigger: { scrub: true, ...st } });
      mm.add('(min-width: 861px)', () => $$('[data-read]').forEach(el => readIn(el, { trigger: el, start: 'top 62%', end: 'bottom 28%' })));
      mm.add('(max-width: 860px)', () => $$('[data-read]').forEach(el => { const sec = el.closest('.quote') || el; readIn(el, { trigger: sec, start: sec === el ? 'top 88%' : 'top 70%', end: sec === el ? 'bottom 30%' : 'bottom 75%' }); }));

      // reading progress, a hairline along the top
      gsap.fromTo('#progress', { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: true } });

      // hero: the journey. Pinned; scrolling flies the camera down the corridor and through the doorway.
      const hero = $('.hero');
      if (journey && !REDUCED) {
        const steps = () => journey.screens;    // a rest and a glide per phrase of her line, then the landing
        const cam = { p: 0 };
        // scrub: true: the journey does its own gliding every frame, so no second layer of lag here
        HERO_ST = gsap.timeline({ scrollTrigger: { trigger: hero, start: 'top top', end: () => '+=' + Math.round(innerHeight * steps()), pin: true, scrub: true, invalidateOnRefresh: true, refreshPriority: 2,
          onLeave: () => journey.finish() } }).scrollTrigger;   // a fast scroll past the end must not leave the camera behind
        HERO_ST.animation
          .to(cam, { p: 1, ease: 'none', duration: 1, onUpdate: () => journey.set(cam.p) }, 0)
          .to('.hero__foot', { opacity: 0, y: 20, duration: .04, ease: 'power1.in' }, 0);
      }
      // landing: the line under the heading is written in while the heading holds still,
      // each word turning up out of the dark the way the journey's words did, the heading rising to make room
      const lead = $('.land-lead');
      if (lead) {
        const words = $$('.word', lead), core = $('.land-core');
        gsap.set(words, { opacity: 0 });
        const tl = gsap.timeline({ scrollTrigger: { trigger: '.land-head', start: 'top top', end: '+=' + Math.round(innerHeight * LAND_LEN), pin: true, scrub: .6, invalidateOnRefresh: true, refreshPriority: 1 } });   // measured right after the opening's pin, before everything below
        LAND_ST = tl.scrollTrigger;
        // written in over the first part of the pin; the rest of it is the beat where the line sits alone
        tl.to(core, { y: () => -lead.offsetHeight * LIFT, ease: 'power1.inOut', duration: WRITE }, 0)
          .fromTo(words, { opacity: 0, z: -340, yPercent: 60, rotateX: -55, filter: 'blur(10px)', transformPerspective: 700 },
            { opacity: 1, z: 0, yPercent: 0, rotateX: 0, filter: 'blur(0px)', ease: 'power2.out', duration: .2, stagger: { each: (WRITE - .24) / Math.max(1, words.length) } }, .03)
          .set({}, {}, 1);
        // then the heading and its line rise to the top of the screen, and the rest of the section joins below them
        const rest = $$('.sec--landing .land-rest'), cue = $('.land-core .cue');
        if (rest.length) gsap.fromTo(rest, { opacity: 0, y: 70 }, { opacity: 1, y: 0, ease: 'power2.out', stagger: .15, scrollTrigger: { start: () => LAND_ST.end, end: () => landTop(), scrub: .5 } });
        if (cue) gsap.to(cue, { opacity: 0, ease: 'none', scrollTrigger: { start: () => LAND_ST.end, end: () => LAND_ST.end + (landTop() - LAND_ST.end) * .6, scrub: true } });
      }

      // gallery: a row of pictures you move sideways (swipe, trackpad, drag, or the arrows); the page scrolls on past it
      const track = $('#galTrack');
      if (track) {
        const items = () => $$('.gal__item', track).filter(f => f.style.display !== 'none');
        const pad = () => parseFloat(getComputedStyle(track).paddingLeft) || 0;
        const count = n => { const el = $('#galN'); if (el) el.textContent = String(n).padStart(2, '0'); };
        const prev = $('.gal__prev'), next = $('.gal__next');
        const on = () => {
          const its = items(); if (!its.length) return;
          const x = track.scrollLeft + pad(), end = track.scrollLeft >= track.scrollWidth - track.clientWidth - 4;
          let best = 0; its.forEach((it, k) => { if (Math.abs(it.offsetLeft - x) < Math.abs(its[best].offsetLeft - x)) best = k; });
          count(end ? its.length : best + 1);
          if (prev) prev.disabled = track.scrollLeft < 4;
          if (next) next.disabled = end;
        };
        track.addEventListener('scroll', on, { passive: true }); on();
        const step = dir => {
          const its = items(), p = pad(), x = track.scrollLeft + p;
          const to = dir > 0 ? its.find(it => it.offsetLeft > x + 8) : dir < 0 ? [...its].reverse().find(it => it.offsetLeft < x - 8)
            : its.reduce((m, it) => Math.abs(it.offsetLeft - x) < Math.abs(m.offsetLeft - x) ? it : m, its[0]);
          track.scrollTo({ left: to ? to.offsetLeft - p : (dir > 0 ? track.scrollWidth : 0), behavior: 'smooth' });
        };
        if (prev) prev.onclick = () => step(-1);
        if (next) next.onclick = () => step(1);
        // with a mouse: drag the row; a plain click still opens the picture
        if (FINE) {
          let x0 = 0, s0 = 0, down = false, moved = false;
          track.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; down = true; moved = false; x0 = e.clientX; s0 = track.scrollLeft; });
          addEventListener('pointermove', e => {
            if (!down) return; const dx = e.clientX - x0;
            if (!moved && Math.abs(dx) > 6) { moved = true; track.classList.add('is-drag'); }
            if (moved) track.scrollLeft = s0 - dx;
          });
          addEventListener('pointerup', () => {
            if (!down) return; down = false; if (!moved) return;
            track.classList.remove('is-drag'); step(0);
            const stop = e => { e.stopPropagation(); e.preventDefault(); };
            track.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => track.removeEventListener('click', stop, true), 60);
          });
        }
        $$('[data-gal]', track).forEach(img => img.complete || img.addEventListener('load', on, { once: true }));
      }
      // a picture that cannot be fetched (moved, trashed in her Drive) leaves no empty frame behind
      $$('[data-gal]').forEach(img => {
        const drop = () => { const f = img.closest('.gal__item'); if (f && f.style.display !== 'none') { f.style.display = 'none'; ScrollTrigger.refresh(); } };
        if (img.complete && !img.naturalWidth && img.src) drop(); else img.addEventListener('error', drop, { once: true });
      });
      // free arrangement: each picture rises into place, and drifts a little with its depth
      const stage = $('#galStage');
      if (stage) mm.add('(min-width: 861px)', () => {
        $$('.gal__item', stage).forEach(fig => {
          gsap.from(fig, { y: 70, opacity: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: fig, start: 'top 92%' } });
          const depth = ((parseInt(fig.style.zIndex) || 1) % 3) + 1;
          gsap.fromTo($('.gal__frame', fig), { y: 24 * depth }, { y: -24 * depth, ease: 'none', scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true } });
        });
      });

      // nav: mark the section in view
      $$('[data-sec]').forEach(sec => ScrollTrigger.create({
        trigger: sec, start: 'top 50%', end: 'bottom 50%',
        onToggle: s => $$(`[data-nav="${sec.id}"]`).forEach(a => a.classList.toggle('is-active', s.isActive)),
      }));
    });
    ScrollTrigger.sort();   // pins first, so every trigger below them is measured with their length in place
    ScrollTrigger.refresh();
    // anything that grows or shrinks later (a picture, the calendar, a font) moves what comes after it:
    // measure again, so the quote and the rest still start where they should (phones ignore resize refreshes)
    if (window.ResizeObserver && !window.__ttRO) {
      let hh = 0, t = 0;
      window.__ttRO = new ResizeObserver(() => { const h = document.body.scrollHeight; if (Math.abs(h - hh) < 3) return; hh = h; clearTimeout(t); t = setTimeout(() => ScrollTrigger.refresh(), 250); });
      window.__ttRO.observe(document.body);
    }
  }

  // marquee runs forever, faster and in the scroll direction while scrolling
  function marquee() {
    const tr = $('#marquee'); if (!tr || !hasGsap) return;
    let x = 0, dir = -1;
    gsap.ticker.add((t, dt) => {
      const v = lenis ? lenis.velocity : 0;
      if (Math.abs(v) > .3) dir = v > 0 ? -1 : 1;
      x += dir * (0.045 + Math.min(Math.abs(v) * .02, .5)) * dt * (QUIET ? .15 : 1);
      const half = tr.scrollWidth / 2;
      if (half > 0) { if (x <= -half) x += half; if (x > 0) x -= half; }
      tr.style.transform = `translate3d(${x}px,0,0)`;
    });
  }

  function magnets() {
    if (!FINE || !hasGsap) return;
    document.addEventListener('pointermove', e => {
      $$('[data-magnet]').forEach(el => {
        const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy);
        gsap.to(el, d < 110 ? { x: dx * .3, y: dy * .3, duration: .5, ease: 'power3' } : { x: 0, y: 0, duration: .8, ease: 'elastic.out(1,.4)' });
      });
    }, { passive: true });
  }

  /* a click on the opening plays it by itself: one long, steady glide along the same smooth path
     that scrolling takes (so it eases a little at each word on its own), through the landing, until
     the line under "Um mig" is written; it stops there, on the beat. Her name swaps its colours the
     moment you click and the motion starts at once; a strip at the bottom shows how far it has come.
     Any wheel, key or touch takes over. */
  let WALK = 0, WALKING = false;
  const beatAt = () => LAND_ST ? Math.round(LAND_ST.start + (LAND_ST.end - LAND_ST.start) * (WRITE + .16)) : HERO_ST ? Math.round(HERO_ST.end + 2) : 0;
  // gathers speed over the first stretch, keeps an even pace, settles over the last
  const trapezoid = (a, b) => { const v = 1 / (1 - a / 2 - b / 2); return t => (t < a ? v * t * t / (2 * a) : t < 1 - b ? v * (t - a / 2) : 1 - v * (1 - t) * (1 - t) / (2 * b)); };
  function walkUi() {
    let bar = $('.walkbar');
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'walkbar mono'; bar.setAttribute('role', 'status');
      bar.innerHTML = '<span class="walkbar__on"><i></i><b></b></span><span class="walkbar__stop">Skrunaðu til að stoppa</span><span class="walkbar__fill"></span>';
      document.body.append(bar);
    }
    $('.walkbar__on b', bar).textContent = 'Gengið inn';
    bar.style.setProperty('--p', 0);
    requestAnimationFrame(() => bar.classList.add('on'));
    return {
      progress: p => bar.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(4)),
      end: arrived => { if (arrived) $('.walkbar__on b', bar).textContent = 'Komin'; setTimeout(() => bar.classList.remove('on'), arrived ? 900 : 150); },
    };
  }
  function walkIn() {
    const goal = beatAt(), y0 = scrollY;
    if (WALKING || !goal || y0 > goal - 40) return;
    const id = ++WALK, ui = walkUi();
    WALKING = true;
    if (journey) journey.flip(true);
    document.body.classList.add('is-walking');
    let raf = 0, safety = 0;
    const track = () => { ui.progress((scrollY - y0) / Math.max(1, goal - y0)); raf = requestAnimationFrame(track); };
    const kinds = ['wheel', 'touchstart', 'keydown'];
    const finish = arrived => {
      if (!WALKING || id !== WALK) return;
      WALKING = false; cancelAnimationFrame(raf); clearTimeout(safety);
      if (arrived) ui.progress(1);
      if (journey && HERO_ST && scrollY >= HERO_ST.end) journey.finish();
      ui.end(arrived);
      if (journey) journey.flip(false);
      document.body.classList.remove('is-walking');
      kinds.forEach(t => removeEventListener(t, interrupt, true));
    };
    const interrupt = () => finish(false);
    setTimeout(() => { if (WALKING && id === WALK) kinds.forEach(t => addEventListener(t, interrupt, { capture: true, passive: true })); }, 300);
    track();
    const duration = Math.max(4, (goal - y0) / innerHeight * 2.7);
    if (lenis) {
      lenis.start();
      lenis.scrollTo(goal, { duration, easing: trapezoid(Math.min(.15, 1.4 / duration), Math.min(.2, 2.4 / duration)), force: true, onComplete: () => finish(true) });
    } else scrollTo({ top: goal, behavior: 'smooth' });
    // never left hanging: if the scroll never reports back, close up anyway
    safety = setTimeout(() => finish(Math.abs(scrollY - goal) < 40), (duration + 1.5) * 1000);
  }

  function links() {
    document.addEventListener('click', e => {
      const cp = e.target.closest('[data-copy]');
      if (cp) {
        navigator.clipboard && navigator.clipboard.writeText(cp.dataset.copy);
        let t = $('.copied'); if (!t) { t = document.createElement('div'); t.className = 'copied mono'; document.body.appendChild(t); }
        t.textContent = 'Netfang afritað'; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 1800);
        return;
      }
      const a = e.target.closest('a[data-link]');
      if (!a) return;
      const id = a.getAttribute('href');
      const el = id === '#top' ? 0 : $(id);
      if (el === null) return;
      e.preventDefault();
      const wasOpen = document.body.classList.contains('menu-open');
      document.body.classList.remove('menu-open'); $('#menuBtn').setAttribute('aria-expanded', 'false');
      // pictures loading on the way can push the target down, so aim again when we arrive
      const landed = el && el.classList && el.classList.contains('sec--landing') && LAND_ST;   // the first section: arrive with its line already written
      const where = () => { if (!el) return 0; if (landed) return landTop() + 1; const box = el.parentElement.classList.contains('pin-spacer') ? el.parentElement : el; return Math.min(box.getBoundingClientRect().top + scrollY, document.documentElement.scrollHeight - innerHeight); };
      let tries = 0;
      const go = dur => {
        if (!lenis) { scrollTo({ top: where(), behavior: 'smooth' }); return; }
        lenis.resize();
        lenis.scrollTo(where(), { duration: dur, force: true, onComplete: () => { if (Math.abs(where() - scrollY) > 4 && tries++ < 4) go(.7); } });
      };
      if (lenis && wasOpen) lenis.start();
      go(landed && scrollY < LAND_ST.start ? 2.4 : 1.6);
    });
    // a click on the opening walks you in by itself, slowly, all the way to the first section's line
    $('.hero').addEventListener('click', e => {
      if (e.target.closest('a, button') || !LANDING || WALKING) return;
      walkIn();
    });
    $('#menuBtn').addEventListener('click', () => {
      const open = document.body.classList.toggle('menu-open');
      $('#menuBtn').setAttribute('aria-expanded', String(open));
      if (lenis) open ? lenis.stop() : lenis.start();
    });
  }

  // gallery lightbox: click a picture, arrows/swipe to step, Esc or click to close
  function lightbox() {
    const box = document.createElement('div');
    box.className = 'lb'; box.innerHTML = '<img alt=""><div class="lb__cap mono"></div><button class="lb__x mono" aria-label="Loka">Loka ✕</button><button class="lb__p" aria-label="Fyrri">←</button><button class="lb__n" aria-label="Næsta">→</button>';
    document.body.appendChild(box);
    let k = 0, items = [];
    const show = i => {
      k = (i + items.length) % items.length; const it = items[k];
      const img = $('img', box); img.src = it.src; img.alt = it.caption || '';
      $('.lb__cap', box).textContent = `${String(k + 1).padStart(2, '0')} / ${String(items.length).padStart(2, '0')}  ${it.caption || ''}${it.credit ? '  © ' + it.credit : ''}`;
    };
    const open = i => { items = ((DATA.gallery || {}).items || []).filter(x => x.src); show(i); box.classList.add('on'); lenis && lenis.stop(); };
    const close = () => { box.classList.remove('on'); lenis && lenis.start(); };
    document.addEventListener('click', e => {
      const fig = e.target.closest('.gal__item');
      if (fig) { open(fig.dataset.k != null ? +fig.dataset.k : $$('.gal__item').indexOf(fig)); return; }
      if (!box.classList.contains('on')) return;
      if (e.target.closest('.lb__p')) show(k - 1); else if (e.target.closest('.lb__n')) show(k + 1); else if (box.contains(e.target)) close();
    });
    addEventListener('keydown', e => {
      if (!box.classList.contains('on')) return;
      if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') show(k - 1); if (e.key === 'ArrowRight') show(k + 1);
    });
    let sx = null;
    box.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(k + (dx < 0 ? 1 : -1)); sx = null; });
  }

  // intro: the house goes dark, the count rises, the curtain parts and the name arrives
  function intro() {
    const body = document.body;
    const reveal = (fast) => {
      body.classList.remove('is-loading');
      if (lenis) lenis.start();
      if (!hasGsap) return;
      const tl = gsap.timeline();
      tl.from('#journey', { opacity: 0, scale: 1.25, duration: 2.4, ease: 'expo.out' }, fast ? 0 : .05)
        .from('.hero__foot > *, .bar', { y: 24, opacity: 0, duration: 1, ease: 'power3.out', stagger: .08 }, '-=1.4');
    };
    // the count has been running since the first paint (index.html); it opens when it reaches 100
    const L = window.TT_LOAD;
    const show = L && (DATA.loader || {}).show !== false && !REDUCED && !PREVIEW && hasGsap;
    if (!show) { if (L) L.stop = true; $('#loader').style.display = 'none'; document.documentElement.classList.remove('has-loader'); reveal(true); return; }
    if (lenis) lenis.stop();
    $('#loaderLine').textContent = (DATA.loader || {}).line || '';
    const out = $('#count');
    new Promise(res => { const wait = () => (L.shown >= 100 ? res() : setTimeout(wait, 60)); wait(); }).then(() => {
      L.stop = true; out.textContent = '100';
      $('.loader__cue').innerHTML = '<b>Q1</b> — GO';
      // the count reaches 100, then the dark lifts off the page: a plain fade
      const tl = gsap.timeline({ delay: .3, onComplete: () => { $('#loader').style.display = 'none'; } });
      tl.to('.loader__inner', { opacity: 0, duration: .45, ease: 'power2.in' })
        .add(() => reveal(false), '-=.05')
        .to('#loader', { opacity: 0, duration: 1.2, ease: 'power2.inOut' }, '<');
    });
  }

  const loaded = (k, w) => { if (window.TT_LOAD) TT_LOAD.done(k, w); };

  /* ── boot ───────────────────────────────────────────── */
  function boot(d) {
    if (ctx) { ctx.revert(); ctx = null; }
    render(d);
    loadEvents(); lazyFrames(); contactForm(); booking(); cvButton(); showNight();
    if (!booted) {
      booted = true;
      smooth(); magnets(); links();
      // whenever the scroll comes to rest past the opening, the opening has landed (even if frames were skipped on the way)
      ScrollTrigger.addEventListener('scrollEnd', () => { if (journey && HERO_ST && scrollY >= HERO_ST.end) journey.finish(); }); lightbox(); marquee();
      // rebuild the corridor when the width changes (phones change height while scrolling; ignore that)
      let rw = innerWidth; addEventListener('resize', () => { heroHeight(); if (!journey) return; journey.resize(); if (innerWidth !== rw) { rw = innerWidth; ScrollTrigger.refresh(); } });
      if (FINE) addEventListener('pointermove', e => { if (journey && scrollY < innerHeight * 8) journey.look(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }, { passive: true });
      // the journey paints its words into textures, so repaint once the real fonts are in
      const faces = ['400 100px "Cormorant"', 'italic 400 100px "Cormorant"', '400 100px "Instrument Serif"', 'italic 400 100px "Instrument Serif"', '400 100px "Space Grotesk"', '400 100px "JetBrains Mono"', '500 40px "JetBrains Mono"'];
      (document.fonts ? Promise.all(faces.map(f => document.fonts.load(f))).then(() => document.fonts.ready) : Promise.resolve()).then(() => { if (journey) journey.size(); ScrollTrigger.refresh(); loaded('type', 10); });
      animate(); loaded('scene', 17); intro();
    } else {
      animate();
    }
    if (journey && LANDING) requestAnimationFrame(() => journey.snap());
  }

  if (PREVIEW) {
    // the admin sends drafts; we re-render in place and keep the scroll position
    $('#loader').style.display = 'none';
    addEventListener('message', e => {
      if (e.origin !== location.origin || !e.data || e.data.type !== "tt:draft" || !e.data.data) return;
      const y = scrollY, focus = e.data.focus;
      let dd = e.data.data; try { dd = mergeDrive(dd, JSON.parse(localStorage.getItem(DRIVE_KEY) || 'null')); } catch { }
      boot(dd);
      requestAnimationFrame(() => {
        let top = y;
        if (focus) {
          let el = focus === 'hero' ? null : $('#' + focus);
          if (el && el.parentElement.classList.contains('pin-spacer')) el = el.parentElement;
          top = el ? el.getBoundingClientRect().top + scrollY : 0;
        }
        if (lenis) lenis.scrollTo(top, { immediate: true, force: true }); else scrollTo(0, top);
      });
    });
    parent.postMessage({ type: 'tt:ready' }, location.origin);
  } else {
    fetch('data/site.json', { cache: 'no-store' }).then(r => r.json()).then(d => { loaded('data', 15); return d; }).then(drivePhotos).then(boot).catch(err => {
      document.body.classList.remove('is-loading'); $('#loader').style.display = 'none'; if (window.TT_LOAD) TT_LOAD.stop = true;
      console.error(err);
    });
  }
})();
