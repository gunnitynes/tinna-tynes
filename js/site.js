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
  // calm: no corridor, no flying words, no smooth-scroll; everything simply there. The visitor's own
  // choice (the switch in the footer, kept in this browser; ?calm=1 / ?calm=0), or the device asking for less motion
  const CALM = (() => { try { const q = new URLSearchParams(location.search).get('calm'); if (q === '1' || q === '0') localStorage.setItem('tt.calm', q); return localStorage.getItem('tt.calm') === '1'; } catch { return false; } })();
  const OS_CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const REDUCED = CALM || OS_CALM;
  document.documentElement.classList.toggle('calm', REDUCED);
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGsap = !!window.gsap;
  if (hasGsap) gsap.registerPlugin(ScrollTrigger, SplitText);

  /* the corridor's code and the letters it is painted with are asked for at the very start, not after the
     page is up: when they are here in time (nearly always), the page is drawn once, with the corridor in it */
  const CORRIDOR = REDUCED ? null : import(new URL('journey.js' + new URL(import.meta.url).search, import.meta.url).href);
  if (CORRIDOR) CORRIDOR.catch(() => { });
  let LETTERS = false, WAIT = !!CORRIDOR;   // WAIT: until code and letters are both here, the page shows the drawn name
  const letters = !document.fonts ? Promise.resolve() : Promise.race([new Promise(r => setTimeout(r, 2500)), Promise.all(['400 100px "Cormorant"', 'italic 400 100px "Cormorant"', '400 100px "Instrument Serif"', 'italic 400 100px "Instrument Serif"'].map(f => document.fonts.load(f, 'Ððabc'))).then(() => { LETTERS = true; }, () => { })]);

  let NAME_H = null, JFAIL = false, DATA = null, lenis = null, ctx = null, booted = false, journey = null, HERO_ST = null, LAND_ST = null;
  // the site speaks Icelandic, or English when that is switched on and chosen (js/common.js)
  let LANG = 'is';
  const T = (is, en) => (LANG === 'en' && en != null ? en : is);

  const NAMES = { about: 'about', work: 'work', reviews: 'reviews', gallery: 'gallery', events: 'events', booking: 'booking', quote: null, contact: 'contact' };
  const ICONS = {
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r=".9" fill="currentColor" stroke="none"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 3c.4 2.2 1.8 3.7 4 3.9v3.2a7 7 0 0 1-4-1.3v6.3a5.9 5.9 0 1 1-5.9-5.9h.6v3.3a2.7 2.7 0 1 0 2.1 2.6V3z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6 8.5 7 8.5-7"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  };
  const iconFor = (label, url) => { const s = (label + ' ' + url).toLowerCase(); return s.includes('instagram') ? ICONS.instagram : s.includes('tiktok') ? ICONS.tiktok : ICONS.link; };
  // the email address, scrambled (reversed, then base64) so it never sits in the page as text
  const mailKey = e => { try { return btoa(unescape(encodeURIComponent(String(e || '').split('').reverse().join('')))); } catch { return ''; } };
  const mailOf = k => { try { return decodeURIComponent(escape(atob(k))).split('').reverse().join(''); } catch { return ''; } };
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
  const liveEvents = src => fetch(src + '?a=events').then(r => r.json()).then(j => (j && j.ok ? j.events : Promise.reject(j))).catch(() => null);
  // the shows come first from the copy in data/events.json (no wait on Google); once the page is
  // up and idle, her script is asked for the live list (seats left can change by the minute) and
  // the list is drawn again if anything differs
  const getEvents = src => (EVENTS[src] = EVENTS[src] || (window.TT_EVENTS || Promise.resolve(null)).then(s => (s && Array.isArray(s.events) ? s.events : liveEvents(src))));
  let LIVE_ASKED = false;
  function refreshEvents(src) {
    if (LIVE_ASKED || !src) return; LIVE_ASKED = true;
    idle(() => Promise.all([getEvents(src), liveEvents(src)]).then(([had, live]) => {
      if (!live || JSON.stringify(had) === JSON.stringify(live)) return;
      EVENTS[src] = Promise.resolve(live); loadEvents(); showNight();
    }), 2500);
  }
  // run when the browser has nothing better to do (after the opening has drawn)
  const idle = (fn, wait = 0) => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(() => fn(), { timeout: 4000 }) : fn()), wait);
  // her calendar speaks Iceland time, which is UTC all year
  const at = s => Date.parse(String(s) + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(s)) ? '' : 'Z'));
  // ?nu=2026-12-27T19:30 pretends it is that moment (to see show night before it happens)
  const NU = (() => { const q = new URLSearchParams(location.search).get('nu'); const t = q ? at(q) : NaN; return isFinite(t) ? t - Date.now() : 0; })();
  const now = () => Date.now() + NU;
  const shown = o => PREVIEW || !o || !o.from || !(Date.parse(String(o.from).slice(0, 10) + 'T00:00:00Z') > now());
  // the same slug as her script: lower case, Icelandic letters spelled out
  const SLUG_MAP = { 'þ': 'th', 'æ': 'ae', 'ð': 'd', 'ö': 'o', 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ý': 'y' };
  const slug = s => String(s || '').toLowerCase().replace(/\*/g, '').replace(/[þæðöáéíóúý]/g, c => SLUG_MAP[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const progSlug = i => (i.programme && i.programme.slug) || slug(i.title);
  const progUrl = (s, hash = '') => `leikskra/?v=${encodeURIComponent(s)}${hash}`;
  const workUrl = s => `verk/?v=${encodeURIComponent(s)}`;
  // a work gets its own page when there is something to put on it
  const hasPage = (i, d) => i.page !== false && !!(String(i.text || '').trim() || ((i.programme || {}).photos || []).length || ((i.programme || {}).credits || []).some(c => c && (c.role || c.name))
    || i.video || (window.TTC && TTC.script(i)) || (i.programme && i.programme.on) || (((d || {}).reviews || {}).items || []).some(r => r && r.work && slug(r.work) === slug(i.title) && String(r.quote || '').trim()));
  const progOf = (d, e) => {
    const ps = (((d || {}).work || {}).items || []).filter(i => i && i.title && i.programme && i.programme.on).map(progSlug);
    if (e.prog && ps.includes(e.prog)) return e.prog;
    const t = slug(e.title);
    return ps.filter(p => t === p || t.startsWith(p + '-')).sort((a, b) => b.length - a.length)[0] || '';
  };
  const WORDS = {
    is: { MONTHS: ['jan', 'feb', 'mar', 'apr', 'maí', 'jún', 'júl', 'ágú', 'sep', 'okt', 'nóv', 'des'], DAYS: ['sun', 'mán', 'þri', 'mið', 'fim', 'fös', 'lau'],
      DAYS_LONG: ['sunnudagur', 'mánudagur', 'þriðjudagur', 'miðvikudagur', 'fimmtudagur', 'föstudagur', 'laugardagur'], MONTHS_LONG: ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'] },
    en: { MONTHS: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAYS: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      DAYS_LONG: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS_LONG: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] },
  };
  let { MONTHS, DAYS, DAYS_LONG, MONTHS_LONG } = WORDS.is;

  /* ── landing ──────────────────────────────────────────
     The journey ends on a copy of the first section's top (its cue and heading), drawn from
     the real page. The section sits under the hero (margin-top: -hero height) so when the pin
     lets go it is exactly where the copy was; the hero hides, the rest of the section follows. */
  let LANDING = false;
  const LIFT = .55;   // as the line is written in, the heading rises by this share of the line's height
  // the landing's pin, in screens, and the share of it that writes the line. No long beat after it: once the
  // line is written the next scroll already lifts the page (a still stretch felt like the site had frozen)
  const LAND_LEN = .52, WRITE = .9;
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

  /* ── the corridor follows the show ────────────────────
     A work can take over the opening while it is coming up (Verk → the work → „Gangurinn“ in the admin):
     its title, its own words and the date line the walls, and the foot of the opening says how soon.
     The dates come from her calendar; after the last show the corridor is hers again. Off unless switched on. */
  let SHOWS = null;
  const takers = d => ((d.work || {}).items || []).filter(i => i && i.title && i.corridor && i.corridor.on === true && shown(i));
  const readShows = d => (!takers(d).length ? d : Promise.race([window.TT_EVENTS || Promise.resolve(null), new Promise(r => setTimeout(r, 1200, null))]).then(s => { SHOWS = s && Array.isArray(s.events) ? s.events : null; return d; }, () => d));
  function corridorShow(d) {
    const t = now(), hits = [];
    for (const w of takers(d)) {
      const s = progSlug(w), far = Math.max(1, +w.corridor.weeks || 4) * 7 * 864e5;
      for (const e of SHOWS || []) { const n = slug(e.title); if ((e.prog === s || n === s || n.startsWith(s + '-')) && at(e.end) > t && at(e.start) - t < far) hits.push({ w, e }); }
    }
    const hit = hits.sort((a, b) => at(a.e.start) - at(b.e.start))[0] || (PREVIEW && takers(d)[0] ? { w: takers(d)[0], e: null } : null);
    if (!hit) return null;
    const plain = s => String(s || '').replace(/\*/g, '').trim(), title = plain(hit.w.title);
    let date = '', soon = '';
    if (hit.e) {
      const s = new Date(at(hit.e.start)), n = Math.floor(at(hit.e.start) / 864e5) - Math.floor(t / 864e5);
      date = `${s.getUTCDate()}${T('.', '')} ${MONTHS_LONG[s.getUTCMonth()]}`;
      soon = at(hit.e.start) <= t ? T('Í gangi', 'On now') : n <= 0 ? T('Í dag', 'Today') : n === 1 ? T('Á morgun', 'Tomorrow') : T(`Eftir ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'dag' : 'daga'}`, `In ${n} days`);
    }
    // the walls are painted once into a picture: a handful of words, never a whole paragraph
    const tags = []; let room = 110;
    for (const x of [title, ...String(hit.w.corridor.words || '').split(/[,\n]/).map(plain), date]) if (x && !tags.includes(x) && (room -= x.length) >= 0) tags.push(x);
    return { title, soon: soon || T('Á döfinni', 'Coming up'), tags };
  }

  /* ── render ─────────────────────────────────────────── */
  let FORCE_LANG = null;   // the admin's preview says which language it is editing
  function render(d) {
    LANG = FORCE_LANG || (window.TTC ? TTC.pickLang(d) : 'is');
    if (window.TTC) d = TTC.localize(d, LANG);
    ({ MONTHS, DAYS, DAYS_LONG, MONTHS_LONG } = WORDS[LANG]);
    DATA = d;
    staticWords(d);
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
    document.documentElement.lang = LANG === 'en' ? 'en' : (m.lang || 'is');

    const h = d.hero || {};
    const fullName = `${h.first || ''} ${h.last || ''}`.trim();
    $('#mark').textContent = fullName;
    $('#heroName').textContent = fullName;
    const show = corridorShow(d);
    if (show) $('#role').innerHTML = `<a href="#events" data-link>${esc(show.title)}</a>`; else $('#role').textContent = h.role || '';
    $('#place').textContent = show ? show.soon : h.place || '';
    $('.hero__meta .sep').style.display = show || (h.role && h.place) ? '' : 'none';
    const tags = show ? show.tags : (h.marquee && h.marquee.length ? h.marquee : [h.role, ...T(['Skrif', 'Leikstjórn', 'Búningar', 'Sviðslistir'], ['Writing', 'Directing', 'Costume', 'Theatre'])]).filter(Boolean);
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
    journey = window.Journey && !REDUCED && !WAIT ? window.Journey.build($('#journey'), { first: h.first || '', last: h.last || '', meta: [h.role, h.place].filter(Boolean).join('  /  '), words, tags, gate,
      snap: () => LANDING ? snapSection($('.sec--landing'), $('.hero')) : null, onLand }) : null;
    // no WebGL: the name, plainly
    NAME_H = h;
    // waiting for the corridor: her name drawn exactly where the corridor will hold it, so it arrives around the name unnoticed
    // (the canvas drawn by the page itself is kept, so there is never a frame without the name)
    if (!journey) { if (!REDUCED && (WAIT || !window.Journey) && !JFAIL) { if (!$('#journey > .j-name')) $('#journey').innerHTML = '<canvas class="j-name"></canvas>'; } else $('#journey').innerHTML = flatHtml(h); }
    drawName();

    // sections in the chosen order
    const chap = id => /^k-/.test(id) ? (d.chapters || []).find(c => c && c.id === id && shown(c)) : null;
    const order = (d.sections || []).filter(s => s.show !== false && (d[s.id] || chap(s.id)));
    const out = [];
    const navItems = [];
    CUE = 0;
    for (const s of order) {
      const c = chap(s.id), html = c ? SECTION.chapter(c, d) : SECTION[s.id] && SECTION[s.id](d[s.id], d);
      if (!html) continue;
      out.push(html);
      if ((NAMES[s.id] || (c && c.type !== 'statement')) && s.nav !== false) navItems.push({ id: s.id, label: (c ? c.menuLabel || c.heading : d[s.id].heading) || s.id });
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
    const calmBtn = (d.theme || {}).calmLink !== false && !OS_CALM ? `<button type="button" class="calm-switch mono" data-calm aria-pressed="${CALM}">${CALM ? T('Full útgáfa', 'Full version') : T('Kyrr útgáfa', 'Calm version')}</button>` : '';
    $('#sheetNav').innerHTML = navItems.map(it => `<a href="#${it.id}" data-link data-nav="${it.id}">${plain(it.label)}</a>`).join('') + calmBtn;

    const c = d.contact || {};
    const footLinks = [c.email ? `<a href="#contact" data-mail="${mailKey(c.email)}">${T('Tölvupóstur', 'Email')}</a>` : '', ...(c.links || []).filter(l => l.label && usableUrl(l.url)).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`)];
    $('#footLinks').innerHTML = footLinks.filter(Boolean).join('') + calmBtn;
    $('#footName').textContent = fullName;
    $('#year').textContent = new Date().getFullYear();
  }

  // words that live in index.html (the opening, the bar, the footer), and the switch between languages
  function staticWords(d) {
    const set = (sel, is, en, attr) => { const el = $(sel); if (!el) return; const v = T(is, en); attr ? el.setAttribute(attr, v) : (el.textContent = v); };
    set('.hero__hint', 'Skrunaðu ↓ eða smelltu', 'Scroll ↓ or click');
    document.body.classList.toggle('show-hint', (d.hero || {}).hint === true);
    const sk = $('#skip'); if (sk) sk.firstChild.data = T('Sleppa ', 'Skip ');
    const go = $('.hero__foot .hero__go span'); if (go) go.textContent = String((d.contact || {}).heading || T('Hafðu samband', 'Get in touch')).replace(/\*/g, '');
    set('.bar__mark', 'Efst á síðu', 'Top of page', 'aria-label');
    set('#menuBtn', 'Valmynd', 'Menu', 'aria-label');
    set('.foot__row a[href="#top"]', 'Upp ↑', 'Up ↑');
    const on = !!(DATA.meta && DATA.meta.english) && !PREVIEW;
    let sw = $('#langBtn');
    if (on && !sw) { sw = document.createElement('a'); sw.id = 'langBtn'; sw.className = 'bar__lang mono'; $('.bar').insertBefore(sw, $('#menuBtn')); }
    if (sw) {
      sw.hidden = !on;
      const other = LANG === 'en' ? 'is' : 'en';
      sw.textContent = other === 'en' ? 'EN' : 'ÍS'; sw.href = '?lang=' + other; sw.setAttribute('hreflang', other);
      sw.setAttribute('aria-label', other === 'en' ? 'English' : 'Íslenska');
      sw.onclick = e => { e.preventDefault(); if (window.TTC) TTC.setLang(other); location.href = location.pathname + '?lang=' + other; };
    }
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
        ${(a.cv === true && scriptUrl(DATA)) || a.kit !== false ? `<div class="about__cv" data-fade>${a.kit !== false ? `<a class="pill cvbtn" href="ferilskra/${LANG === 'en' ? '?lang=en' : ''}"><span>${esc(a.kitLabel || T('Ferilskrá', 'CV'))}</span><i class="mono">A4 ↗</i></a>` : ''}${a.cv === true && scriptUrl(DATA) ? `<button type="button" class="pill cvbtn" data-cv><span>${esc(a.cvLabel || T('Ferilskrá', 'CV'))}</span><i class="mono">PDF ↓</i></button>` : ''}</div>` : ''}
      </section>`;
    },
    work(w, d) {
      // what the link leads to, in a word
      const goWord = u => /spotify|podcast|soundcloud|anchor\.fm|apple\.com\/.*podcast/i.test(u) ? T('Hlusta', 'Listen') : /youtu|vimeo|tiktok/i.test(u) ? T('Horfa', 'Watch') : /\.pdf($|\?)/i.test(u) ? T('Lesa', 'Read') : /instagram/i.test(u) ? T('Myndir', 'Photos') : T('Skoða', 'View');
      const items = (w.items || []).filter(i => i.title && !i.hidden && shown(i));
      if (!items.length) return '';
      // her showreel, if she has one: it plays right here
      const reel = w.reel && window.TTC && TTC.video(w.reel) ? `<a class="pill work__reel" href="${esc(w.reel)}" data-video data-fade><span class="work__play" aria-hidden="true">▶</span> ${esc(w.reelLabel || T('Sýnishorn', 'Showreel'))}</a>` : '';
      // each work opens in place: what it was, her part, pictures, credits, what was said; a link away from the site only at the very end
      const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
      const plus = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
      const rows = items.map((i, n) => {
        const page = hasPage(i, d), prog = i.programme && i.programme.on, vid = i.video && window.TTC && TTC.video(i.video);
        const ext = /^https?:/i.test(i.link || '') && !/(^|\.)tinnatynes\.com$/i.test(host(i.link)) ? i.link : '';
        const id = 'verk-' + progSlug(i);
        const plainT = esc(String(i.title).replace(/\*/g, ''));
        const runOne = `<span>${plainT}</span><i>${esc(i.role || i.year || '')}</i>`;
        const P = i.programme || {};
        const text = String(i.text || '').trim() || (prog ? String(P.text || '').trim() : '');
        const photos = (P.photos || []).filter(Boolean).slice(0, 6);
        const credits = (P.credits || []).filter(c => c && (c.role || c.name));
        const said = (((d || {}).reviews || {}).items || []).filter(r => r && r.work && slug(r.work) === slug(i.title) && String(r.quote || '').trim());
        const facts = [[T('Ár', 'Year'), i.year], [T('Hlutverk', 'Role'), i.role], [T('Hvar', 'Where'), i.place]].filter(f => String(f[1] || '').trim());
        const pop = `<section class="work__pop" id="${esc(id)}-pop" aria-labelledby="${esc(id)}-btn"><div class="work__popin"><div class="work__popbody">
          <dl class="work__facts">${facts.map(([k, v]) => `<div><dt class="mono">${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          ${text ? `<div class="work__text">${paras(text).replace(/\*([^*]+)\*/g, '<em>$1</em>')}</div>` : ''}
          ${photos.length ? `<div class="work__pics">${photos.map(src => `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">`).join('')}</div>` : ''}
          ${credits.length ? `<dl class="work__credits">${credits.map(c => `<div><dt class="mono">${esc(c.role || '')}</dt><dd>${TTC.credit(c)}</dd></div>`).join('')}</dl>` : ''}
          ${said.map(r => `<blockquote class="work__said"><p>${esc(r.quote)}</p>${r.source || r.by ? `<cite class="mono">${esc(r.source || r.by)}</cite>` : ''}</blockquote>`).join('')}
          <div class="work__links">
            ${vid ? `<a class="pill" href="${esc(i.video)}" data-video><span class="work__play" aria-hidden="true">▶</span> ${T('Horfa', 'Watch')}</a>` : ''}
            ${prog ? `<a class="pill" href="${esc(progUrl(progSlug(i)))}"><span>${T('Leikskrá', 'Programme')}</span></a>` : ''}
            ${prog && page && TTC.script(i) ? `<a class="pill" href="${esc(workUrl(progSlug(i)))}#handrit"><span>${T('Úr handritinu', 'From the script')}</span></a>` : ''}
            ${page && !prog ? `<a class="pill" href="${esc(workUrl(progSlug(i)))}"><span>${T('Öll síðan um verkið', 'The whole page')}</span></a>` : ''}
          </div>
          ${ext ? `<a class="work__out" href="${esc(ext)}" target="_blank" rel="noopener"><span class="mono">${esc(goWord(ext))} · ${esc(host(ext))}</span><span class="work__outarr" aria-hidden="true">↗</span></a>` : ''}
        </div></div></section>`;
        const inner = `<span class="work__year">${esc(i.year)}</span>
          <span class="work__title">${rich(i.title)}</span>
          <span class="work__meta"><span class="work__role">${esc(i.role)}</span><span class="work__place">${esc(i.place)}</span></span>
          <span class="work__go" data-magnet><span class="work__golabel">${T('Opna', 'Open')}</span><span class="work__gocirc">${plus}</span></span>
          <span class="work__run" aria-hidden="true"><span class="work__runin">${runOne.repeat(6)}</span></span>`;
        return `<li class="work__row" id="${esc(id)}"><button type="button" class="work__open" id="${esc(id)}-btn" aria-expanded="false" aria-controls="${esc(id)}-pop">${inner}</button>${pop}</li>`;
      }).join('');
      return `<section class="sec" id="work" data-sec>
        ${cueHtml(w, 'Q2')}
        <div class="work__head"><h2 class="h2" data-split>${rich(w.heading || '')}</h2>${w.intro || reel ? `<div class="work__side">${w.intro ? `<p class="work__intro work__intro--line" data-fade>${esc(w.intro)}</p>` : ''}${reel}</div>` : ''}</div>
        <ul class="work__list" data-stagger>${rows}</ul>
      </section>`;
    },
    gallery(g) {
      // pictures copied from Drive come in three sizes; the browser takes the one the screen needs
      const galImg = (i, sizes) => {
        const r = i.w && i.h ? i.w / i.h : 0;
        const sz = sizes || (r ? `min(${(r * 66).toFixed(1)}vh, ${Math.round(700 * r)}px)` : '');
        return `src="${esc(i.src)}"${i.srcset ? ` srcset="${esc(i.srcset)}"${sz ? ` sizes="${sz}"` : ''}` : ''}${r ? ` width="${i.w}" height="${i.h}"` : ''} alt="${esc(i.caption || '')}" loading="lazy" decoding="async"`;
      };
      const items = (g.items || []).filter(i => i.src);
      if (!items.length) return '';
      if (g.layout === 'free' && window.Collage) {
        // her own arrangement: every picture where she put it, at the size she gave it
        const P = Collage.place(items), H = Collage.height(P) + 4;
        const order = items.map((_, k) => k).sort((a, b) => P[a].y - P[b].y || P[a].x - P[b].x);   // reading order, for phones
        const figs = order.map(k => { const i = items[k], p = P[k];
          return `<figure class="gal__item gal__item--free" data-k="${k}" style="--x:${p.x.toFixed(2)};--y:${p.y.toFixed(2)};--w:${p.w.toFixed(2)};--r:${p.r.toFixed(4)};z-index:${Math.round(p.z) || 1}"><div class="gal__frame"><img ${galImg(i, `${p.w.toFixed(1)}vw`)} data-gal></div>
          ${i.caption || i.credit ? `<figcaption class="mono"><span>${esc(i.caption || '')}</span><span>${esc(i.credit ? '© ' + i.credit : '')}</span></figcaption>` : ''}</figure>`; }).join('');
        return `<section class="sec gal gal--free" id="gallery" data-sec>
        ${cueHtml(g, 'Q3')}
        <div class="gal__head"><h2 class="h2" data-split>${rich(g.heading || '')}</h2></div>
        <div class="gal__board"><div class="gal__stage" id="galStage" style="--h:${H.toFixed(2)}">${figs}</div></div>
      </section>`;
      }
      const figs = items.map((i, k) => `<figure class="gal__item" data-k="${k}"><div class="gal__frame"><img ${galImg(i)} data-gal></div>
        <figcaption class="mono"><span><span class="n">${String(k + 1).padStart(2, '0')}</span> ${esc(i.caption || '')}</span><span>${esc(i.credit ? '© ' + i.credit : '')}</span></figcaption></figure>`).join('');
      return `<section class="sec gal" id="gallery" data-sec>
        ${cueHtml(g, 'Q3')}
        <div class="gal__head"><h2 class="h2" data-split>${rich(g.heading || '')}</h2><div class="gal__side"><div class="gal__count"><b id="galN">01</b> / ${String(items.length).padStart(2, '0')}</div><div class="gal__nav"><button type="button" class="gal__prev" aria-label="${T('Fyrri mynd', 'Previous')}">←</button><button type="button" class="gal__next" aria-label="${T('Næsta mynd', 'Next')}">→</button></div></div></div>
        <div class="gal__track" id="galTrack">${figs}</div>
      </section>`;
    },
    reviews(r) {
      const items = (r.items || []).filter(x => x && String(x.quote || '').trim());
      if (!items.length) return '';
      return `<section class="sec rev" id="reviews" data-sec>
        ${cueHtml(r, 'Q')}
        <div class="work__head"><h2 class="h2" data-split>${rich(r.heading || '')}</h2>${r.intro ? `<p class="work__intro work__intro--line" data-fade>${esc(r.intro)}</p>` : ''}</div>
        <ul class="rev__list">${items.map((x, k) => {
          const who = esc(x.source || ''), work = x.work ? `<span class="rev__work"> · ${esc(String(x.work).replace(/\*/g, ''))}</span>` : '';
          return `<li class="rev__item${k % 2 ? ' rev__item--r' : ''}${String(x.quote).length < 90 ? ' rev__item--big' : ''}" data-fade>
            <blockquote class="rev__q"><span class="rev__mark" aria-hidden="true">“</span>${rich(x.quote)}</blockquote>
            <p class="rev__by mono">${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">— ${who} ↗</a>` : `— ${who}`}${work}</p></li>`;
        }).join('')}</ul>
      </section>`;
    },
    events(ev, d) {
      const url = scriptUrl(d);
      if (!url) return '';
      return `<section class="sec" id="events" data-sec>
        ${cueHtml(ev, 'Q')}
        <div class="work__head"><h2 class="h2" data-split>${rich(ev.heading || '')}</h2>${ev.text ? `<p class="work__intro work__intro--line" data-fade>${esc(ev.text)}</p>` : ''}</div>
        <ol class="ev" id="evList" data-src="${esc(url)}" data-empty="${esc(ev.empty || '')}"><li class="ev__wait mono">${T('Sæki dagskrá…', 'Loading…')}</li></ol>
        ${ev.notify !== false ? `<form class="notify" id="notify" novalidate data-fade>
          <p class="notify__t">${rich(ev.notifyText || T('Viltu vita þegar *næsta sýning* kemur á dagskrá?', 'Want to know when the *next show* is announced?'))}</p>
          <div class="notify__row"><input name="email" type="email" required maxlength="160" autocomplete="email" placeholder="${T('netfangið þitt', 'your email')}" aria-label="${T('Netfang', 'Email')}">
          <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
          <button class="pill notify__go" type="submit">${T('Láttu mig vita', 'Keep me posted')}</button></div>
          <p class="notify__msg mono" role="status"></p>
        </form>` : ''}
      </section>`;
    },
    booking(b, d) {
      const url = bookingUrl(d), script = scriptUrl(d), own = script && b.own !== false;
      if (!url && !own) return '';
      const embed = bookingEmbed(url);
      return `<section class="sec" id="booking" data-sec>
        ${cueHtml(b, 'Q')}
        <div class="work__head"><h2 class="h2" data-split>${rich(b.heading || '')}</h2>${b.text ? `<p class="work__intro" data-fade>${esc(b.text)}</p>` : ''}</div>
        ${own ? `<div class="bk" id="bk" data-src="${esc(script)}" data-alt="${esc(url)}" data-fade><p class="bk__wait mono">${T('Sæki lausa tíma…', 'Loading times…')}</p></div>` : embed ? `<div class="book" data-fade><div class="book__bar mono"><span><i></i> ${T('Beint í dagatalið mitt', 'Straight into my calendar')}</span><a href="${esc(url)}" target="_blank" rel="noopener">${T('Opna í nýjum glugga', 'Open in a new window')} ↗</a></div>
          <iframe class="book__frame" data-src="${esc(embed)}" title="${esc(String(b.heading || T('Bókun', 'Booking')).replace(/\*/g, ''))}" loading="lazy"></iframe></div>`
        : `<a class="hero__go book__go" href="${esc(url)}" target="_blank" rel="noopener"><span>${esc(b.button || T('Bóka tíma', 'Book a time'))}</span><i>→</i></a>`}
      </section>`;
    },
    // a chapter she made herself; the kinds: text, image (text + picture), statement (one big sentence), list, video
    chapter(c, d) {
      const id = esc(c.id), t = c.type || 'text';
      const btn = c.button && c.button.label && usableUrl(c.button.url) ? `<a class="pill chap__btn" href="${esc(c.button.url)}" target="_blank" rel="noopener" data-fade>${esc(c.button.label)} <i>↗</i></a>` : '';
      if (t === 'statement') {
        if (!c.text) return '';
        return `<section class="sec quote chap chap--statement" id="${id}" data-sec>
          ${c.heading ? cueHtml(c, 'K') : ''}
          <blockquote class="quote__text" data-read style="margin:0 auto">${readWords(c.text)}</blockquote>
          ${c.by ? `<div class="quote__by mono">— ${esc(c.by)}</div>` : ''}
        </section>`;
      }
      const head = `${cueHtml(c, 'K')}<div class="work__head"><h2 class="h2" data-split>${rich(c.heading || '')}</h2>${c.intro ? `<p class="work__intro${String(c.intro).length < 60 ? ' work__intro--line' : ''}" data-fade>${esc(c.intro)}</p>` : ''}</div>`;
      const text = c.text ? `<div class="chap__text${t === 'text' && c.wide ? ' chap__text--wide' : ''}" data-fade>${paras(c.text)}</div>` : '';
      let body = '';
      if (t === 'image') {
        body = c.image ? `<div class="chap__split${c.flip ? ' chap__split--flip' : ''}">
            <figure class="chap__fig" data-fade><img src="${esc(c.image)}" alt="${esc(c.alt || c.caption || '')}" loading="lazy" decoding="async">${c.caption ? `<figcaption>${esc(c.caption)}</figcaption>` : ''}</figure>
            <div>${text}${btn}</div></div>` : `${text}${btn}`;
      } else if (t === 'list') {
        const items = (c.items || []).filter(i => i && (i.title || i.text));
        body = `${text}${items.length ? `<ul class="chap__list" data-stagger>${items.map((i, k) => `<li><span class="chap__n mono">${esc(i.year || String(k + 1).padStart(2, '0'))}</span><div><b>${rich(i.title || '')}</b>${i.text ? `<p>${esc(i.text)}</p>` : ''}</div>${usableUrl(i.link) ? `<a href="${esc(i.link)}" target="_blank" rel="noopener">${T('Skoða', 'View')} ↗</a>` : '<span></span>'}</li>`).join('')}</ul>` : ''}${btn}`;
      } else if (t === 'video') {
        const v = window.TTC && TTC.video(c.video);
        const player = v && v.src ? `<iframe data-src="${esc(v.src)}" title="${esc(String(c.heading || '').replace(/\*/g, ''))}" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>`
          : v && v.file ? `<video src="${esc(v.file)}" controls playsinline preload="metadata"></video>` : '';
        body = `${player ? `<div class="chap__video" data-fade>${player}</div>` : ''}${c.text ? `<div class="chap__cap" data-fade>${paras(c.text)}</div>` : ''}${btn}`;
      } else if (t === 'audio') {
        const tracks = (c.tracks || []).filter(x => x && String(x.src || '').trim()).map(x => audioHtml(x, d)).join('');
        body = `${text}${tracks ? `<div class="aud-list" data-stagger>${tracks}</div>` : ''}${btn}`;
      } else body = `${text}${btn}`;
      return `<section class="sec chap chap--${esc(t)}" id="${id}" data-sec>${head}${body}</section>`;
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
        c.email ? `<button class="pill" data-copy-mail="${mailKey(c.email)}">${ICONS.mail} ${T('Afrita netfang', 'Copy email')}</button>` : '',
        c.phone ? `<a class="pill" href="tel:${esc(c.phone.replace(/\s/g, ''))}">${ICONS.phone} ${esc(c.phone)}</a>` : '',
        ...links.map(l => `<a class="pill" href="${esc(l.url)}" target="_blank" rel="noopener">${iconFor(l.label, l.url)} ${esc(l.label)}</a>`),
      ].join('');
      // the heading is the link: write to her, or else open her first profile
      const go = c.email ? { href: '#contact', mail: mailKey(c.email), show: T('Senda tölvupóst', 'Send an email'), ext: false }
        : links[0] ? { href: links[0].url, show: links[0].url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), ext: true } : null;
      const head = `<h2 class="h2" data-split>${rich(c.heading || '')}</h2>`;
      const formOn = c.form !== false && scriptUrl(DATA);
      const form = formOn ? `<form class="cform" id="cform" data-fade novalidate>
          <label class="cform__f"><span class="mono">${T('Nafn', 'Name')}</span><input name="name" required autocomplete="name" maxlength="120"></label>
          <label class="cform__f"><span class="mono">${T('Netfang', 'Email')}</span><input name="email" type="email" required autocomplete="email" maxlength="160"></label>
          <label class="cform__f cform__wide"><span class="mono">${T('Efni', 'Subject')} <em>(${T('valfrjálst', 'optional')})</em></span><input name="subject" maxlength="160"></label>
          <label class="cform__f cform__wide"><span class="mono">${T('Skilaboð', 'Message')}</span><textarea name="message" rows="5" required maxlength="5000"></textarea></label>
          <label class="cform__hp" aria-hidden="true">${T('Ekki fylla út', 'Leave empty')} <input name="website" tabindex="-1" autocomplete="off"></label>
          <div class="cform__row cform__wide"><button class="hero__go" type="submit"><span>${T('Senda', 'Send')}</span><i>→</i></button><p class="cform__msg mono" role="status"></p></div>
        </form>` : '';
      return `<section class="sec contact" id="contact" data-sec>
        ${cueHtml(c, 'Q4')}
        ${c.text ? `<p class="contact__text" data-fade>${esc(c.text)}</p>` : ''}
        ${go ? `<a class="contact__link" href="${esc(go.href)}"${go.mail ? ` data-mail="${go.mail}"` : ''}${go.ext ? ' target="_blank" rel="noopener"' : ''}>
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
    refreshEvents(src);
    getEvents(src).then(all => {
      const evs = all && all.filter(e => at(e.end) > now());
      if (!document.body.contains(list)) return;
      if (!evs) { list.innerHTML = `<li class="ev__wait mono">${T('Gat ekki sótt dagskrána núna.', 'Could not load the programme right now.')}</li>`; return; }
      if (!evs.length) { list.innerHTML = `<li class="ev__none">${esc(list.dataset.empty || T('Ekkert á dagskrá í augnablikinu.', 'Nothing scheduled right now.'))}</li>`; return; }
      list.innerHTML = evs.map(e => {
        const s = new Date(e.start), t = e.allDay ? '' : `${T('kl.', 'at')} ${String(s.getHours()).padStart(2, '0')}:${String(s.getMinutes()).padStart(2, '0')}`;
        // tonight / on now is a badge over the date; how soon (in 9 days) is a line under it, part of the date
        const tw = tonightWord(e);
        return `<li class="ev__row">
          <span class="ev__date">${tw}<b>${s.getDate()}</b><span class="mono">${MONTHS[s.getMonth()]} ${s.getFullYear() !== new Date().getFullYear() ? s.getFullYear() : ''}</span>${tw ? '' : soonWord(e)}</span>
          <span class="ev__main"><span class="ev__title">${esc(e.title)}</span><span class="ev__meta mono">${[DAYS[s.getDay()], t, e.place].filter(Boolean).map(esc).join('  ·  ')}</span>${e.note ? `<span class="ev__note">${esc(e.note)}</span>` : ''}
            <span class="ev__tools mono"><button type="button" data-ics="${esc(e.key)}">${T('+ Í dagatalið', '+ Add to calendar')}</button><a href="${esc(gcalUrl(e))}" target="_blank" rel="noopener">${T('Google dagatal', 'Google Calendar')} ↗</a><button type="button" data-share="${esc(e.key)}">${T('Deila', 'Share')} ↗</button></span></span>
          <span class="ev__act">${e.seats > 0 ? `<span class="ev__left mono${e.left > 0 ? '' : ' is-full'}">${e.left > 0 ? seatsText(e.left) : T('Uppselt', 'Sold out')}</span>${e.left > 0 ? `<button type="button" class="pill ev__res" data-res="${esc(e.key)}">${T('Taka frá sæti', 'Reserve seats')}</button>` : `<button type="button" class="pill ev__res ev__wl" data-res="${esc(e.key)}">${T('Biðlisti', 'Waiting list')}</button>`}` : ''}${progOf(DATA, e) ? `<a class="pill ev__go" href="${esc(progUrl(progOf(DATA, e)))}">${T('Leikskrá', 'Programme')}</a>` : ''}${e.link ? `<a class="pill ev__go${TIX.test(e.link) ? ' ev__tix' : ''}" href="${esc(e.link)}" target="_blank" rel="noopener">${TIX.test(e.link) ? T('Miðar', 'Tickets') : T('Nánar', 'More')} ↗</a>` : ''}</span>
          ${e.seats > 0 && e.left > 0 ? `<form class="res" data-key="${esc(e.key)}" hidden novalidate>
            <label><span class="mono">${T('Nafn', 'Name')}</span><input name="name" autocomplete="name" required maxlength="80"></label>
            <label><span class="mono">${T('Netfang', 'Email')}</span><input name="email" type="email" autocomplete="email" required maxlength="120"></label>
            <label class="res__n"><span class="mono">${T('Fjöldi', 'Seats')}</span><select name="count">${Array.from({ length: Math.min(6, e.left) }, (_, n) => `<option>${n + 1}</option>`).join('')}</select></label>
            <input name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">
            <button class="pill res__go" type="submit">${T('Staðfesta', 'Confirm')}</button>
            <p class="res__msg mono" aria-live="polite">${T('Staðfesting kemur í tölvupósti.', 'A confirmation comes by email.')}</p>
          </form>` : e.seats > 0 ? `<form class="res res--wait" data-key="${esc(e.key)}" data-wait hidden novalidate>
            <p class="res__lead">${T('Uppselt — en sæti losna stundum. Skráðu þig og ég læt þig vita.', 'Sold out — but seats do come free. Leave your name and I will let you know.')}</p>
            <label><span class="mono">${T('Nafn', 'Name')}</span><input name="name" autocomplete="name" required maxlength="80"></label>
            <label><span class="mono">${T('Netfang', 'Email')}</span><input name="email" type="email" autocomplete="email" required maxlength="120"></label>
            <input name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">
            <button class="pill res__go" type="submit">${T('Skrá mig', 'Add me')}</button>
            <p class="res__msg mono" aria-live="polite"></p>
          </form>` : ''}
        </li>`;
      }).join('');
      list._evs = evs;
      reserve(list, src); showTools(list);
      if (hasGsap && !REDUCED) gsap.from($$('.ev__row', list), { rotateX: -80, opacity: 0, transformPerspective: 900, transformOrigin: '50% 0%', duration: 1.1, ease: 'expo.out', stagger: .08 });
      if (hasGsap) ScrollTrigger.refresh();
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
  // a link to a box office reads "Miðar" (tickets), not "Nánar"
  const TIX = /(^|\.|\/\/)(tix\.is|midi\.is|tiketti\.is|eventbrite\.|ticketmaster\.|dice\.fm|universe\.com|harpa\.is|leikhusid\.is|borgarleikhus\.is|tjarnarbio\.is|salurinn\.is|mak\.is|ticketsource\.|billetto\.)|\/(mi[dð]ar|tickets?|mida(sala)?)\b/i;
  // within two weeks the date says how soon: today, tomorrow, in 5 days (Iceland keeps UTC)
  function soonWord(e) {
    const day = ms => Math.floor(ms / 864e5), n = day(at(e.start)) - day(now());
    if (!(n >= 0 && n <= 13)) return '';
    return `<i class="ev__soon">${n === 0 ? T('Í dag', 'Today') : n === 1 ? T('Á morgun', 'Tomorrow') : T(`Eftir ${n} daga`, `In ${n} days`)}</i>`;
  }
  function gcalUrl(e) {
    const z = s => new Date(at(s)).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const d8 = s => String(s).slice(0, 10).replace(/-/g, '');
    const q = new URLSearchParams({ action: 'TEMPLATE', text: String(e.title || '').replace(/\*/g, ''), dates: e.allDay ? `${d8(e.start)}/${d8(e.end)}` : `${z(e.start)}/${z(e.end)}`, location: e.place || '', details: (e.note ? e.note + '\n\n' : '') + location.origin + '/' });
    return 'https://calendar.google.com/calendar/render?' + q;
  }
  function tonightWord(e) {
    const n = NIGHT && NIGHT.e.key === e.key && NIGHT.e.start === e.start ? NIGHT.mode : '';
    return n === 'soon' ? `<i class="ev__now mono">${T('Í kvöld', 'Tonight')}</i>` : n === 'live' ? `<i class="ev__now mono is-live">${T('Í gangi', 'On now')}</i>` : '';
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
    const left = e.seats > 0 ? (e.left > 0 ? seatsText(e.left) : T('Uppselt', 'Sold out')) : '';
    const mins = Math.round((at(e.start) - t) / 6e4);
    const until = mins <= 0 ? T('Byrjar núna', 'Starting now') : mins < 60 ? T(`Eftir ${mins} mín`, `In ${mins} min`) : mins < 180 ? T(`Eftir ${Math.floor(mins / 60)} klst ${mins % 60} mín`, `In ${Math.floor(mins / 60)} h ${mins % 60} min`) : '';
    let html;
    if (n.mode === 'soon') {
      html = `<span class="night__dot"></span><b>${T('Í kvöld', 'Tonight')}</b><span>${esc(String(e.title).replace(/\*/g, ''))}</span><span>${T('kl.', 'at')} ${hhmm(at(e.start))}</span>${e.place ? `<span class="night__place">${esc(e.place)}</span>` : ''}${until ? `<span class="night__until">${until}</span>` : ''}${left ? `<span class="night__left">${left}</span>` : ''}
        <a class="night__go" href="${e.seats > 0 && e.left > 0 ? '#events' : prog ? esc(progUrl(prog)) : '#events'}" ${e.seats > 0 && e.left > 0 || !prog ? 'data-link' : ''}>${e.seats > 0 && e.left > 0 ? T('Taka frá sæti', 'Reserve seats') : prog ? T('Leikskrá', 'Programme') : T('Nánar', 'More')} →</a>`;
    } else if (n.mode === 'live') {
      html = `<span class="night__dot"></span><b>${T('Sýning í gangi', 'Show in progress')}</b><span>${esc(String(e.title).replace(/\*/g, ''))}</span><span class="night__place">${T('til kl.', 'until')} ${hhmm(at(e.end))}</span>${prog ? `<a class="night__go" href="${esc(progUrl(prog))}">${T('Leikskrá', 'Programme')} →</a>` : ''}`;
    } else {
      html = `<span class="night__star">✦</span><b>${T('Takk fyrir komuna', 'Thank you for coming')}</b><span>${esc(String(e.title).replace(/\*/g, ''))}</span>${prog ? `<a class="night__go" href="${esc(progUrl(prog, '#gestabok'))}">${T('Skildu eftir orð í gestabókinni', 'Leave a word in the guestbook')} →</a>` : ''}`;
    }
    strip.dataset.mode = n.mode;
    if (strip._h !== html) { strip.innerHTML = `<div class="night__in">${html}</div>`; strip._h = html; }
    if (was !== n.mode) { const list = $('#evList'); if (list && list.dataset.src) loadEvents(); }
  }

  const seatsText = n => LANG === 'en' ? `${n} seat${n === 1 ? '' : 's'} left` : `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'sæti laust' : 'sæti laus'}`;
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
      if (!v.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return say(T('Vantar nafn og netfang.', 'Please add your name and email.'), 'is-err');
      if (f.hasAttribute('data-wait')) {
        go.disabled = true; say(T('Skrái…', 'Adding…'));
        try {
          const j = await fetch(src, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'wait', key: f.dataset.key, ...v, t: Date.now() - born }) }).then(r => r.json());
          if (j.ok) { f.innerHTML = `<p class="res__done">${T(`Takk, ${esc(v.name.trim().split(/\s+/)[0])}. Þú ert á biðlistanum — ég læt þig vita ef sæti losnar.`, `Thank you, ${esc(v.name.trim().split(/\s+/)[0])}. You are on the waiting list — I will let you know if a seat comes free.`)}</p>`; return; }
          say(j.error === 'already' ? T('Þú ert þegar á biðlistanum.', 'You are already on the list.') : j.error === 'busy' ? T('Mikið álag — reyndu aftur á eftir.', 'Busy right now — try again later.') : T('Það tókst ekki. Reyndu aftur.', 'That did not work. Try again.'), 'is-err');
        } catch { say(T('Það tókst ekki að ná sambandi. Reyndu aftur.', 'Could not connect. Try again.'), 'is-err'); }
        go.disabled = false; return;
      }
      go.disabled = true; say(T('Tek frá…', 'Reserving…'));
      try {
        const r = await fetch(src, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'reserve', key: f.dataset.key, ...v, count: +v.count, t: Date.now() - born }) });
        const j = await r.json();
        const row = f.closest('.ev__row'), left = $('.ev__left', row);
        if (left && j.left != null) { left.textContent = j.left > 0 ? seatsText(j.left) : T('Uppselt', 'Sold out'); left.classList.toggle('is-full', !(j.left > 0)); }
        if (j.ok) {
          const fn = esc(v.name.trim().split(/\s+/)[0]);
          f.innerHTML = `<p class="res__done">${T(`Takk, ${fn}. ${+v.count === 1 ? 'Sætið er frátekið' : `${+v.count} sæti eru frátekin`} — staðfesting er á leiðinni í póstinn þinn.`, `Thank you, ${fn}. ${+v.count === 1 ? 'Your seat is reserved' : `${+v.count} seats are reserved`} — a confirmation is on its way to your inbox.`)}</p>`;
          if (!(j.left > 0)) { const b = $('.ev__res', row); b && b.remove(); }
          delete EVENTS[src];
          return;
        }
        const why = { full: j.left > 0 ? T(`Því miður eru bara ${seatsText(j.left)}.`, `Sorry, only ${seatsText(j.left)}.`) : T('Því miður er orðið uppselt.', 'Sorry, it has sold out.'), already: T('Þú átt þegar frátekin sæti á þessa sýningu.', 'You already have seats for this show.'), gone: T('Þessi sýning er ekki lengur á dagskrá.', 'This show is no longer scheduled.'), closed: T('Það er ekki lengur hægt að taka frá sæti á þessa sýningu.', 'Seats can no longer be reserved for this show.'), busy: T('Mikið álag í augnablikinu — reyndu aftur eftir smástund.', 'Busy right now — try again in a moment.'), wait: T('Bíddu aðeins og reyndu aftur.', 'Wait a moment and try again.') }[j.error];
        say(why || T('Það tókst ekki. Reyndu aftur eða sendu mér línu.', 'That did not work. Try again or send me a line.'), 'is-err');
      } catch { say(T('Það tókst ekki að ná sambandi. Reyndu aftur.', 'Could not connect. Try again.'), 'is-err'); }
      go.disabled = false;
    }));
  }

  // a show into your own calendar (an .ics file: phones open it in the calendar), or passed on
  const plainT = s => String(s || '').replace(/\*/g, '');
  function icsFor(e) {
    const z = s => new Date(at(s)).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const d8 = s => String(s).slice(0, 10).replace(/-/g, '');
    const q = s => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\r?\n/g, '\\n');
    const site = location.origin + location.pathname.replace(/[^/]*$/, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tinnatynes.com//sýningar//IS', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
      `UID:${String(e.key).replace(/[^\w-]/g, '')}@tinnatynes.com`, `DTSTAMP:${z(new Date().toISOString())}`,
      e.allDay ? `DTSTART;VALUE=DATE:${d8(e.start)}` : `DTSTART:${z(e.start)}`, e.allDay ? `DTEND;VALUE=DATE:${d8(e.end)}` : `DTEND:${z(e.end)}`,
      `SUMMARY:${q(plainT(e.title))}`, e.place ? `LOCATION:${q(e.place)}` : '', `URL:${site}`, `DESCRIPTION:${q((e.note ? e.note + '\n\n' : '') + site)}`,
      'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n') + '\r\n';
  }
  function say(msg) {
    let t = $('.copied'); if (!t) { t = document.createElement('div'); t.className = 'copied mono'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2000);
  }
  function showTools(list) {
    if (list._tools) return; list._tools = true;
    list.addEventListener('click', e => {
      const b = e.target.closest('[data-ics], [data-share]'); if (!b) return;
      const ev = (list._evs || []).find(x => x.key === (b.dataset.ics || b.dataset.share)); if (!ev) return;
      if (b.dataset.ics) {
        const url = URL.createObjectURL(new Blob([icsFor(ev)], { type: 'text/calendar;charset=utf-8' }));
        const a = document.createElement('a'); a.href = url; a.download = (slug(ev.title) || 'syning') + '.ics';
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        return;
      }
      const s = new Date(ev.start), when = `${s.getDate()}. ${MONTHS[s.getMonth()]}${ev.allDay ? '' : ` ${T('kl.', 'at')} ${String(s.getHours()).padStart(2, '0')}:${String(s.getMinutes()).padStart(2, '0')}`}`;
      const url = location.origin + location.pathname + '#events', text = `${plainT(ev.title)} — ${when}${ev.place ? ', ' + ev.place : ''}`;
      if (navigator.share) navigator.share({ title: plainT(ev.title), text, url }).catch(() => { });
      else if (navigator.clipboard) navigator.clipboard.writeText(`${text}\n${url}`).then(() => say(T('Hlekkur afritaður', 'Link copied')));
    });
  }

  // "keep me posted": an email address into her list (the tab "Póstlisti" in her sheet)
  function notifyForm() {
    const f = $('#notify'); if (!f) return;
    const born = Date.now(), msg = $('.notify__msg', f), btn = $('button', f);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      const tell = (t, c = '') => { msg.textContent = t; msg.className = 'notify__msg mono ' + c; };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return tell(T('Vantar netfang.', 'Please add your email.'), 'is-err');
      if (PREVIEW) return tell(T('Forskoðun: ekkert sent.', 'Preview: nothing sent.'), 'is-err');
      btn.disabled = true; tell(T('Skrái…', 'Adding…'));
      try {
        const j = await fetch(scriptUrl(DATA), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'notify', email: v.email, website: v.website, l: LANG, t: Date.now() - born }) }).then(r => r.json());
        if (!j.ok) throw new Error(j.error);
        f.reset(); tell(T('Takk! Þú heyrir frá mér þegar eitthvað er á döfinni.', 'Thank you! You will hear from me when something is coming up.'), 'is-ok');
      } catch (err) { tell(err && err.message === 'busy' ? T('Mikið álag — reyndu aftur á eftir.', 'Busy right now — try again later.') : T('Það tókst ekki. Reyndu aftur.', 'That did not work. Try again.'), 'is-err'); }
      btn.disabled = false;
    });
  }

  // videos (her showreel, a work's trailer) play over the page
  function videoBox() {
    const box = document.createElement('div');
    box.className = 'vb'; box.innerHTML = `<div class="vb__frame"></div><button class="vb__x mono" type="button">${T('Loka', 'Close')} ✕</button>`;
    document.body.append(box);
    const frame = $('.vb__frame', box);
    const close = () => { box.classList.remove('on'); setTimeout(() => { frame.innerHTML = ''; }, 400); lenis && lenis.start(); };
    document.addEventListener('click', e => {
      const a = e.target.closest('[data-video]');
      if (a) {
        const v = window.TTC && TTC.video(a.getAttribute('href')); if (!v) return;
        e.preventDefault();
        frame.innerHTML = v.file ? `<video src="${esc(v.file)}" controls autoplay playsinline></video>` : `<iframe src="${esc(v.src)}&autoplay=1" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen title="${T('Myndband', 'Video')}"></iframe>`;
        box.classList.add('on'); lenis && lenis.stop();
        return;
      }
      if (box.classList.contains('on') && (e.target === box || e.target.closest('.vb__x'))) close();
    });
    addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('on')) close(); });
  }

  // the CV: her script turns the current version of her Google Doc into a PDF
  function cvButton() {
    $$('[data-cv]').forEach(b => b.addEventListener('click', async () => {
      if (b.classList.contains('is-busy')) return;
      const label = $('i', b), was = label.textContent;
      b.classList.add('is-busy'); label.textContent = T('Sæki…', 'Loading…');
      try {
        const j = await (await fetch(scriptUrl(DATA) + '?a=cv')).json();
        if (!j.ok) throw 0;
        const bin = atob(j.pdf), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' }));
        const a = document.createElement('a'); a.href = url; a.download = j.name || 'Tinna-Tynes-ferilskra.pdf';
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
        label.textContent = was;
      } catch { label.textContent = T('Tókst ekki', 'Failed'); setTimeout(() => { label.textContent = was; }, 2600); }
      b.classList.remove('is-busy');
    }));
  }

  /* pictures she drops in her Drive folder join the gallery. A GitHub job copies them into the
     site (img/drive, in three sizes) and lists them in data/drive.json, so nothing waits on
     Google; a picture taken out of the folder leaves the site the same way. */
  const drivePhotos = d => (window.TT_DRIVE || Promise.resolve(null)).then(j => mergeDrive(d, j && j.photos));
  function mergeDrive(d, ph) {
    if (!Array.isArray(ph) || !ph.length || (d.gallery || {}).drive === false) return d;
    const g = d.gallery = { ...(d.gallery || {}) }, have = new Set((g.items || []).map(i => i.src));
    g.items = [...(g.items || []), ...ph.filter(p => p && p.src && !have.has(p.src)).map(p => ({ src: p.src, full: p.full, srcset: p.srcset, w: p.w, h: p.h, caption: p.caption || '', credit: p.credit || '' }))];
    return d;
  }

  /* the booking calendar: her open times (from her script, which reads her Google Calendar),
     a strip of days, the times of the chosen day, and a short form. Iceland is UTC all year,
     so every date and time here is read in UTC. */
  const hm = d => `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  const dayKey = d => d.toISOString().slice(0, 10);
  const plural = (n, one, many) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : many}`;
  function booking() {
    const box = $('#bk'); if (!box) return;
    const src = box.dataset.src, alt = box.dataset.alt;
    let S = null, day = null, pick = null, born = Date.now(), STRIP_X = 0;
    const fail = () => {
      box.innerHTML = `<div class="bk__empty"><p>${T('Bókunardagatalið svarar ekki í augnablikinu.', 'The booking calendar is not answering right now.')}</p>${alt ? `<a class="hero__go" href="${esc(alt)}" target="_blank" rel="noopener"><span>${T('Bóka á bókunarsíðu Google', 'Book on Google’s booking page')}</span><i>→</i></a>` : `<a class="hero__go" href="#contact" data-link><span>${T('Sendu mér línu', 'Send me a line')}</span><i>→</i></a>`}</div>`;
    };
    const load = () => fetch(src + '?a=slots').then(r => r.json()).then(j => { if (!j || !j.ok) throw 0; S = j; draw(); }).catch(fail);
    function draw() {
      const by = {};
      if (Array.isArray(S.days)) S.days.forEach(([k, ms]) => { by[k] = ms.map(m => new Date(Date.parse(k + 'T00:00:00Z') + m * 6e4)); });
      else (S.slots || []).forEach(x => { const d = new Date(x); (by[dayKey(d)] = by[dayKey(d)] || []).push(d); });
      if ((DATA.booking || {}).holidays !== false && window.TTC) Object.keys(by).forEach(k => { if (TTC.holiday(k)) delete by[k]; });
      const keys = Object.keys(by).sort();
      if (!S.on || !keys.length) {
        box.innerHTML = `<div class="bk__empty"><p>${T('Engir lausir tímar næstu vikurnar.', 'No open times in the coming weeks.')}</p><a class="hero__go" href="#contact" data-link><span>${T('Sendu mér frekar línu', 'Send me a line instead')}</span><i>→</i></a></div>`;
        return;
      }
      if (!day || !by[day]) day = keys[0];
      let month = -1;
      const strip = keys.map(k => {
        const d = new Date(k + 'T00:00:00Z'), n = by[k].length, m = d.getUTCMonth();
        const label = m !== month ? `<button type="button" class="bk__mo mono" data-mo aria-haspopup="true" title="${T('Velja mánuð', 'Choose a month')}">${MONTHS_LONG[m]}</button>` : ''; month = m;
        return `${label}<button type="button" class="bk__day${k === day ? ' is-on' : ''}" data-day="${k}" aria-pressed="${k === day}">
          <span class="mono">${DAYS[d.getUTCDay()]}</span><b>${d.getUTCDate()}</b><em class="mono">${(LANG === 'en' ? `${n} time${n === 1 ? '' : 's'}` : plural(n, 'tími', 'tímar'))}</em></button>`;
      }).join('');
      const d0 = new Date(day + 'T00:00:00Z');
      const times = by[day].map(t => { const v = t.toISOString(); return `<button type="button" class="bk__t${v === pick ? ' is-on' : ''}" data-t="${v}">${hm(t)}</button>`; }).join('');
      const p = pick && new Date(pick), pe = p && new Date(p.getTime() + S.minutes * 6e4);
      box.innerHTML = `
        <div class="bk__top mono"><span><i></i>${T('Beint í dagatalið mitt', 'Straight into my calendar')}</span><span>${S.minutes} ${T('mín', 'min')}${S.meet ? ' · Google Meet' : ''} · ${T('íslenskur tími', 'Iceland time')}</span></div>
        <div class="bk__strip" role="group" aria-label="${T('Dagar', 'Days')}">${strip}</div>
        <div class="bk__body">
          <div class="bk__when">
            <h3 class="bk__h">${DAYS_LONG[d0.getUTCDay()]} <em>${d0.getUTCDate()}${T('.', '')} <button type="button" class="bk__hmo" data-mo aria-haspopup="true" title="${T('Velja mánuð', 'Choose a month')}">${MONTHS_LONG[d0.getUTCMonth()]}<i aria-hidden="true">▾</i></button></em></h3>
            <div class="bk__times" role="group" aria-label="${T('Tímar', 'Times')}">${times}</div>
          </div>
          <form class="bk__form${p ? ' is-open' : ''}" novalidate>
            ${p ? `<p class="bk__sel"><span class="mono">${T('Valinn tími', 'Your time')}</span><b>${DAYS[p.getUTCDay()]} ${p.getUTCDate()}${T('.', '')} ${MONTHS[p.getUTCMonth()]} · ${hm(p)}–${hm(pe)}</b></p>
            <label class="cform__f"><span class="mono">${T('Nafn', 'Name')}</span><input name="name" required autocomplete="name" maxlength="120"></label>
            <label class="cform__f"><span class="mono">${T('Netfang', 'Email')}</span><input name="email" type="email" required autocomplete="email" maxlength="160"></label>
            <label class="cform__f"><span class="mono">${T('Um hvað?', 'What about?')} <em>(${T('valfrjálst', 'optional')})</em></span><textarea name="note" rows="3" maxlength="1500"></textarea></label>
            <label class="cform__hp" aria-hidden="true">${T('Ekki fylla út', 'Leave empty')} <input name="website" tabindex="-1" autocomplete="off"></label>
            <div class="cform__row"><button class="hero__go" type="submit"><span>${T('Bóka tímann', 'Book this time')}</span><i>→</i></button><p class="cform__msg mono" role="status"></p></div>`
            : `<p class="bk__hint">${T('Veldu tíma — staðfesting og fundarboð kemur í tölvupósti.', 'Pick a time — a confirmation and invitation come by email.')}</p>`}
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
          return `<button type="button" role="menuitem" class="${ym === cur ? 'is-on' : ''}" data-ym="${ym}"><b>${MONTHS_LONG[mo - 1]}</b><span class="mono">${y !== new Date().getUTCFullYear() ? y + ' · ' : ''}${(LANG === 'en' ? `${n} time${n === 1 ? '' : 's'}` : plural(n, 'tími', 'tímar'))}</span></button>`;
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
        if (!v.name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) { msg.textContent = T('Vantar nafn og netfang.', 'Please add your name and email.'); msg.className = 'cform__msg mono is-err'; return; }
        btn.disabled = true; msg.textContent = T('Bóka…', 'Booking…'); msg.className = 'cform__msg mono';
        try {
          const j = await fetch(src, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'book', start: pick, ...v, t: Date.now() - born }) }).then(r => r.json());
          if (!j.ok) throw new Error(j.error || 'fail');
          const first = v.name.trim().split(/\s+/)[0];
          box.innerHTML = `<div class="bk__done"><span class="mono">${T('Bókað', 'Booked')}</span><h3 class="bk__h">${T('Takk', 'Thank you')}, <em>${esc(first)}</em>.</h3>
            <p>${T(`Við sjáumst ${DAYS_LONG[p.getUTCDay()]} ${p.getUTCDate()}. ${MONTHS_LONG[p.getUTCMonth()]} kl. ${hm(p)}. Boð${j.meet ? ' með Google Meet-hlekk' : ''} er á leiðinni í`, `See you on ${DAYS_LONG[p.getUTCDay()]} ${p.getUTCDate()} ${MONTHS_LONG[p.getUTCMonth()]} at ${hm(p)}. An invitation${j.meet ? ' with a Google Meet link' : ''} is on its way to`)} <b>${esc(v.email)}</b>.</p>
            <button type="button" class="pill bk__again">${T('Bóka annan tíma', 'Book another time')}</button></div>`;
          const done = $('.bk__done', box), to = done.getBoundingClientRect().top + scrollY;   // its top at the top of the screen: nothing above shows
          if (lenis) lenis.scrollTo(to, { duration: 1.4, easing: t => 1 - Math.pow(1 - t, 3), force: true }); else scrollTo({ top: to, behavior: 'smooth' });
          if (window.ScrollTrigger) ScrollTrigger.refresh();
          $('.bk__again', box).onclick = () => { pick = null; S = null; box.innerHTML = `<p class="bk__wait mono">${T('Sæki lausa tíma…', 'Loading times…')}</p>`; load(); };
        } catch (err) {
          const m = err.message;
          if (m === 'taken') { pick = null; msg.textContent = ''; await load(); const fm = $('.bk__hint', box); if (fm) fm.textContent = T('Einhver var rétt í þessu að taka þennan tíma. Veldu annan.', 'Someone just took that time. Please pick another.'); return; }
          msg.innerHTML = m === 'wait' ? T('Þú varst að bóka. Bíddu í nokkrar mínútur.', 'You just booked. Wait a few minutes.') : m === 'busy' ? T('Of margar bókanir í dag. Reyndu aftur á morgun.', 'Too many bookings today. Try again tomorrow.') : `${T('Það tókst ekki að bóka.', 'The booking did not go through.')}${(DATA.contact || {}).email ? ` ${T('Sendu frekar póst á', 'Email me instead at')} <a href="mailto:${esc(DATA.contact.email)}">${esc(DATA.contact.email)}</a>.` : ''}`;
          msg.className = 'cform__msg mono is-err'; btn.disabled = false;
        }
      });
    }
    // only ask for times once someone comes near the section
    const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '900px' });
    io.observe(box);
  }

  // the booking page only loads once someone comes near it
  // a sound: her own file plays in a player drawn like the rest of the site; SoundCloud and Spotify in theirs
  function audioHtml(x, d) {
    const u = String(x.src || '').trim(), name = String(x.title || '').replace(/\*/g, ''), title = rich(x.title || '');
    const note = x.note ? `<span class="aud__note">${esc(x.note)}</span>` : '';
    const sp = u.match(/open\.spotify\.com\/(?:intl-[\w-]+\/)?(track|episode|show|album|playlist)\/(\w+)/i);
    const col = String(((d || DATA || {}).theme || {}).accent || '#ff5a36').replace('#', '');
    const head = x.title ? `<b class="aud__title">${title}</b>` : '';
    if (/^https:\/\/(on\.|m\.)?soundcloud\.com\//i.test(u)) return `<div class="aud aud--embed">${head}${note}<iframe data-src="https://w.soundcloud.com/player/?url=${encodeURIComponent(u)}&color=%23${esc(col)}&auto_play=false&hide_related=true&show_comments=false&show_reposts=false&show_teaser=false&visual=false" height="120" allow="autoplay" title="${esc(name || 'SoundCloud')}"></iframe></div>`;
    if (sp) return `<div class="aud aud--embed">${head}${note}<iframe data-src="https://open.spotify.com/embed/${sp[1].toLowerCase()}/${sp[2]}?theme=0" height="${/track|episode/i.test(sp[1]) ? 152 : 352}" allow="encrypted-media; clipboard-write" title="${esc(name || 'Spotify')}"></iframe></div>`;
    if (/^(audio\/|blob:|https?:\/\/.+\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)(\?|#|$))/i.test(u)) return `<div class="aud" data-aud>
      <button type="button" class="aud__play" aria-label="${T('Spila', 'Play')}${name ? ': ' + esc(name) : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="aud__i-play" d="M8 5.5v13l10.5-6.5z"/><path class="aud__i-pause" d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg></button>
      <span class="aud__main"><b class="aud__title">${title || esc(T('Hljóð', 'Sound'))}</b>${note}<span class="aud__bar" role="slider" aria-label="${T('Staða', 'Position')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0"><i></i></span></span>
      <span class="aud__t mono">0:00</span><audio preload="metadata" src="${esc(u)}"></audio></div>`;
    return usableUrl(u) ? `<div class="aud aud--link">${head}${note}<a class="pill" href="${esc(u)}" target="_blank" rel="noopener">${T('Hlusta', 'Listen')} ↗</a></div>` : '';
  }
  function audioPlayers() {
    if (window.__ttAud) return; window.__ttAud = true;
    const fmt = s => (isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
    const sync = box => {
      const a = $('audio', box), p = a.duration ? a.currentTime / a.duration : 0, bar = $('.aud__bar', box);
      box.classList.toggle('is-on', !a.paused);
      $('.aud__bar i', box).style.transform = `scaleX(${p})`; bar.setAttribute('aria-valuenow', Math.round(p * 100));
      $('.aud__t', box).textContent = !a.paused || a.currentTime ? fmt(a.currentTime) : fmt(a.duration);
      $('.aud__play', box).setAttribute('aria-label', a.paused ? T('Spila', 'Play') : T('Stöðva', 'Pause'));
    };
    // media events do not bubble, but they pass the document on the way down
    ['play', 'pause', 'timeupdate', 'loadedmetadata', 'ended'].forEach(ev => document.addEventListener(ev, e => { const box = e.target.closest && e.target.closest('[data-aud]'); if (box) sync(box); }, true));
    const seek = (a, f) => { if (a.duration) a.currentTime = Math.max(0, Math.min(1, f)) * a.duration; };
    document.addEventListener('click', e => {
      const box = e.target.closest('[data-aud]'); if (!box) return;
      const a = $('audio', box), bar = e.target.closest('.aud__bar');
      if (bar) { const r = bar.getBoundingClientRect(); seek(a, (e.clientX - r.left) / r.width); return; }
      if (e.target.closest('.aud__play')) {
        if (a.paused) { $$('audio').forEach(o => o !== a && o.pause()); a.play().catch(() => { }); } else a.pause();
      }
    });
    document.addEventListener('keydown', e => {
      const bar = e.target.closest && e.target.closest('.aud__bar'); if (!bar || !/^Arrow(Left|Right)$/.test(e.key)) return;
      const a = $('audio', bar.closest('[data-aud]')); if (!a.duration) return;
      e.preventDefault(); a.currentTime = Math.max(0, Math.min(a.duration, a.currentTime + (e.key === 'ArrowRight' ? 5 : -5)));
    });
  }
  // the calm switch: remembered in this browser, and the page starts again in the other mode
  function calmSwitch() {
    if (window.__ttCalm) return; window.__ttCalm = true;
    document.addEventListener('click', e => {
      if (!e.target.closest('[data-calm]') || PREVIEW) return;
      try { localStorage.setItem('tt.calm', CALM ? '0' : '1'); } catch { }
      const u = new URL(location.href); u.searchParams.delete('calm');   // a ?calm= in the address would undo the choice
      location.replace(u.href);
    });
  }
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
    // from a work's excerpt (?handrit=slug): the subject is already written
    const ask = new URLSearchParams(location.search).get('handrit'), play = ask && ((DATA.work || {}).items || []).find(i => i && i.title && progSlug(i) === ask);
    if (play && !f.elements.subject.value) f.elements.subject.value = `${T('Handrit', 'Script')}: ${String(play.title).replace(/\*/g, '')}`;
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      if (!v.name.trim() || !v.message.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) { msg.textContent = T('Vantar nafn, netfang og skilaboð.', 'Please add your name, email and a message.'); msg.className = 'cform__msg mono is-err'; return; }
      btn.disabled = true; msg.textContent = T('Sendi…', 'Sending…'); msg.className = 'cform__msg mono';
      try {
        const r = await fetch(scriptUrl(DATA), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...v, t: Date.now() - born }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error);
        f.reset(); msg.textContent = T('Takk! Skilaboðin eru komin til mín.', 'Thank you! Your message has reached me.'); msg.className = 'cform__msg mono is-ok';
      } catch (err) {
        const wait = err && err.message === 'wait';
        msg.innerHTML = wait ? T('Bíddu aðeins áður en þú sendir aftur.', 'Wait a moment before sending again.') : `${T('Það tókst ekki að senda.', 'The message did not go through.')}${c.email ? ` <a href="#contact" data-mail="${mailKey(c.email)}">${T('Sendu frekar tölvupóst', 'Send an email instead')}</a>.` : ''}`;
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

      if (!REDUCED) {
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
      // (the work list only rises: tilted, its big titles leaned like italics while they came in)
      $$('.work__list').forEach(el => gsap.from(el.children, { y: 40, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: .09, scrollTrigger: { trigger: el, start: 'top 85%' } }));
      $$('[data-stagger]').filter(el => !el.closest('.sec--landing') && !el.matches('.work__list')).forEach(el => gsap.from(el.children, { rotateX: -80, y: 30, opacity: 0, transformPerspective: 900, transformOrigin: '50% 0%', duration: 1.2, ease: 'expo.out', stagger: .09, scrollTrigger: { trigger: el, start: 'top 85%' } }));
      $$('.cue').filter(el => !el.closest('.sec--landing')).forEach(el => gsap.fromTo(el, { '--rule-x': 0 }, { '--rule-x': 1, duration: 1.6, ease: 'expo.inOut', scrollTrigger: { trigger: el, start: 'top 90%' } }));

      // headings fly in from the far right and come to rest only as they near the top of the screen
      // the words beside a heading are uncovered in its wake: hidden where the title has not yet passed, so they never show through it
      $$('#sections .h2').filter(el => !el.closest('.sec--landing')).forEach(el => {
        const link = el.closest('.contact__link'), arrow = link && $('.contact__arrow', link);   // Hafðu samband: its arrow travels with it
        const head = el.parentElement, follow = head && head.matches('.work__head, .gal__head') ? el.nextElementSibling : null;
        const SOFT = 90;
        const wake = () => {
          if (!follow) return;
          const t = el.getBoundingClientRect(), f = follow.getBoundingClientRect();
          const x = t.right - f.left, beside = f.top < t.bottom && f.bottom > t.top;
          const m = beside && x > -SOFT ? `linear-gradient(to right, transparent ${Math.round(x)}px, #000 ${Math.round(x + SOFT)}px)` : '';
          if (follow._m !== m) { follow._m = m; follow.style.maskImage = m; follow.style.webkitMaskImage = m; }
        };
        gsap.fromTo(arrow ? [el, arrow] : el, { x: () => innerWidth * .8 }, { x: 0, ease: 'power1.out', onUpdate: wake, scrollTrigger: { trigger: el, start: 'top 100%', end: 'top 14%', scrub: true, invalidateOnRefresh: true, onRefresh: wake } });
        if (follow) requestAnimationFrame(wake);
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
      const readIn = (el, st) => gsap.fromTo($$('.word', el), { opacity: 0, z: -260, rotateX: 50, transformPerspective: 700 }, { opacity: 1, z: 0, rotateX: 0, stagger: .1, ease: 'none', scrollTrigger: { scrub: true, ...st } });
      // finished while the whole text is still on the screen (it used to end with the text half gone)
      mm.add('(min-width: 861px)', () => $$('[data-read]').forEach(el => readIn(el, { trigger: el, start: 'top 92%', end: 'bottom 64%' })));
      mm.add('(max-width: 860px)', () => $$('[data-read]').forEach(el => { const sec = el.closest('.quote') || el; readIn(el, { trigger: sec === el ? el : $('.quote__text', sec) || el, start: 'top 92%', end: 'bottom 66%' }); }));
      }

      // past the opening, the bar sits on its own black ground, so the menu never runs into the page's words
      const bar = $('.bar');
      if (bar && (DATA.theme || {}).solidBar !== false) REDUCED ? bar.classList.add('is-solid') : ScrollTrigger.create({ start: () => HERO_ST ? HERO_ST.end - 2 : $('.hero').offsetHeight * .6, end: 'max', onToggle: s => bar.classList.toggle('is-solid', s.isActive) });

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
        const tl = gsap.timeline({ scrollTrigger: { trigger: '.land-head', start: 'top top', end: '+=' + Math.round(innerHeight * LAND_LEN), pin: true, scrub: .4, invalidateOnRefresh: true, refreshPriority: 1 } });   // measured right after the opening's pin, before everything below
        LAND_ST = tl.scrollTrigger;
        // written in over the first part of the pin; the rest of it is the beat where the line sits alone
        tl.to(core, { y: () => -lead.offsetHeight * LIFT, ease: 'power1.inOut', duration: WRITE }, 0)
          .fromTo(words, { opacity: 0, z: -340, yPercent: 60, rotateX: -55, filter: 'blur(10px)', transformPerspective: 700 },
            { opacity: 1, z: 0, yPercent: 0, rotateX: 0, filter: 'blur(0px)', ease: 'power2.out', duration: .33, stagger: { each: (WRITE - .38) / Math.max(1, words.length) } }, .05)
          .set({}, {}, 1);
        // then the heading and its line rise to the top of the screen, and the rest of the section joins below them
        const rest = $$('.sec--landing .land-rest'), cue = $('.land-core .cue');
        // paragraph by paragraph, fact by fact, in reading order (top to bottom, left to right), each its own soft rise
        const pieces = rest.flatMap(el => el.matches('.about') ? $$('.about__body > *, .facts > li', el) : [el])
          .map(el => ({ el, r: el.getBoundingClientRect() })).sort((a, b) => (a.r.top - b.r.top) || (a.r.left - b.r.left)).map(o => o.el);
        pieces.forEach((el, k) => {
          const st = () => LAND_ST.end - innerHeight * .09 + innerHeight * .045 * k;
          gsap.fromTo(el, { opacity: 0, y: 34, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', ease: 'power2.out',
            scrollTrigger: { start: st, end: () => st() + innerHeight * .26, scrub: .7, invalidateOnRefresh: true } });
        });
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
      if (stage && !REDUCED) mm.add('(min-width: 861px)', () => {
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
    const tr = $('#marquee'); if (!tr || !hasGsap || REDUCED) return;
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

  // Verk: a row opens its own panel in place; one open at a time; #verk-… opens (and shows) that one
  let popsOn = false;
  function workPops() {
    const setOpen = (row, on) => {
      const btn = row.querySelector('.work__open'); if (!btn) return;
      row.classList.toggle('is-open', on); btn.setAttribute('aria-expanded', String(on)); const lab = btn.querySelector('.work__golabel'); if (lab) lab.textContent = on ? T('Loka', 'Close') : T('Opna', 'Open');
      if (window.ScrollTrigger) setTimeout(() => ScrollTrigger.refresh(), 700);
    };
    if (!popsOn) {
      popsOn = true;
      document.addEventListener('click', e => {
        const btn = e.target.closest('.work__open'); if (!btn) return;
        const row = btn.closest('.work__row'), on = !row.classList.contains('is-open');
        $$('.work__row.is-open').forEach(r => r !== row && setOpen(r, false));
        setOpen(row, on);
        if (on) history.replaceState(null, '', '#' + row.id); else if (location.hash === '#' + row.id) history.replaceState(null, '', location.pathname + location.search);
      });
    }
    const m = location.hash && /^#verk-/.test(location.hash) && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (m && m.classList.contains('work__row')) { setOpen(m, true); if (!ARRIVED) setTimeout(() => m.scrollIntoView({ block: 'start', behavior: 'smooth' }), 400); }
  }

  // phones have no hover: a still line across the middle of the screen lights the work it passes through
  let focusOff = null;
  function workFocus() {
    if (focusOff) focusOff();
    focusOff = null;
    if (FINE) return;
    const rows = $$('.work__row');
    if (!rows.length) return;
    let on = null, queued = false;
    const pick = () => {
      queued = false;
      const y = innerHeight * .5;
      const hit = rows.find(r => { const b = r.getBoundingClientRect(); return b.top <= y && b.bottom > y; }) || null;
      if (hit === on) return;
      if (on) on.classList.remove('is-on');
      if (hit) hit.classList.add('is-on');
      on = hit;
    };
    const tick = () => { if (!queued) { queued = true; requestAnimationFrame(pick); } };
    addEventListener('scroll', tick, { passive: true });
    addEventListener('resize', tick);
    pick();
    focusOff = () => { removeEventListener('scroll', tick); removeEventListener('resize', tick); if (on) on.classList.remove('is-on'); };
  }

  /* the door backstage: hold the name in the bar (about a second) and Baksviðs opens — her own room.
     Nothing on the page says it is there; a plain click still goes to the top. */
  function backstage() {
    const mark = $('.bar__mark');
    if (!mark || PREVIEW) return;
    let t = null, x = 0, y = 0, went = false;
    const stop = () => { clearTimeout(t); t = null; mark.classList.remove('is-holding'); };
    mark.addEventListener('pointerdown', e => {
      if (e.button) return;
      x = e.clientX; y = e.clientY; went = false;
      mark.classList.add('is-holding');
      t = setTimeout(() => { went = true; mark.classList.remove('is-holding'); location.href = 'bak/'; }, 1200);
    });
    mark.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 12) stop(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => mark.addEventListener(ev, stop));
    mark.addEventListener('click', e => { if (went) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    mark.addEventListener('contextmenu', e => { if (t || went) e.preventDefault(); });
  }

  function magnets() {
    if (!FINE || !hasGsap || REDUCED) return;
    document.addEventListener('pointermove', e => {
      $$('[data-magnet]').forEach(el => {
        const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy);
        gsap.to(el, d < 110 ? { x: dx * .3, y: dy * .3, duration: .5, ease: 'power3' } : { x: 0, y: 0, duration: .8, ease: 'elastic.out(1,.4)' });
      });
    }, { passive: true });
  }

  /* a click on her name (or a link whose way runs through the opening) does not play the words:
     the page dims, jumps, and comes back up already there. The words are only for scrolling. */
  let JUMPING = false;
  function fadeJump(y, then) {
    if (JUMPING) return; JUMPING = true;
    let veil = $('.veil');
    if (!veil) { veil = document.createElement('div'); veil.className = 'veil'; veil.setAttribute('aria-hidden', 'true'); document.body.append(veil); }
    const wait = ms => new Promise(r => setTimeout(r, ms));
    veil.classList.add('on');
    wait(380).then(() => {
      if (lenis) { lenis.start(); lenis.scrollTo(y, { immediate: true, force: true }); } else scrollTo(0, y);
      if (journey && HERO_ST) { const p = Math.max(0, Math.min(1, (scrollY - HERO_ST.start) / Math.max(1, HERO_ST.end - HERO_ST.start))); journey.jump(p); }
      ScrollTrigger.update();
      return wait(520);   // the scrubbed pieces catch up behind the veil
    }).then(() => {
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
      if (journey) journey.flip(false);
      veil.classList.remove('on'); JUMPING = false; then && then();
    });
  }
  // going in: fly the tunnel without her line's words, land on the page, then scroll on to y
  // (for Um mig that last stretch writes its line in and brings the rest up under it)
  function flyIn(y) {
    if (JUMPING || !journey || !HERO_ST) return fadeJump(y);
    JUMPING = true;
    if (lenis) lenis.stop();
    document.body.classList.add('is-flying');
    const left = 1 - Math.max(0, Math.min(1, (scrollY - HERO_ST.start) / Math.max(1, HERO_ST.end - HERO_ST.start)));
    journey.fly((1.6 + 2.6 * left) / 3, () => {
      const at = HERO_ST.end + 2;
      if (lenis) { lenis.start(); lenis.scrollTo(at, { immediate: true, force: true }); } else scrollTo(0, at);
      ScrollTrigger.update();
      journey.flip(false);
      document.body.classList.remove('is-flying');
      const go = () => { JUMPING = false; if (lenis) lenis.scrollTo(y, { duration: Math.min(2.6, 1.2 + (y - at) / innerHeight * .8), force: true, easing: t => 1 - Math.pow(1 - t, 3) }); else scrollTo({ top: y, behavior: 'smooth' }); };
      requestAnimationFrame(() => requestAnimationFrame(go));
    });
  }
  // Um mig on the beat: its heading and line alone on the screen, the rest waits for scrolling
  const beatY = () => Math.round(LAND_ST.start + (LAND_ST.end - LAND_ST.start) * WRITE);
  // does a trip from here to y pass through the opening's words?
  const throughWords = y => !!(journey && HERO_ST && LANDING && Math.min(scrollY, y) < HERO_ST.end - 2 && Math.abs(y - scrollY) > 40);

  function links() {
    // a person about to use the address gets the real link (status bar, right-click "copy address", long-press)
    const arm = e => { const a = e.target.closest && e.target.closest('a[data-mail]'); if (a && !a.href.startsWith('mailto:')) a.href = 'mailto:' + mailOf(a.dataset.mail); };
    ['pointerover', 'focusin', 'touchstart'].forEach(ev => document.addEventListener(ev, arm, { passive: true }));
    document.addEventListener('click', e => {
      const ml = e.target.closest('a[data-mail]');
      if (ml) { e.preventDefault(); location.href = 'mailto:' + mailOf(ml.dataset.mail); return; }
      const cp = e.target.closest('[data-copy], [data-copy-mail]');
      if (cp) {
        navigator.clipboard && navigator.clipboard.writeText(cp.dataset.copyMail ? mailOf(cp.dataset.copyMail) : cp.dataset.copy);
        let t = $('.copied'); if (!t) { t = document.createElement('div'); t.className = 'copied mono'; document.body.appendChild(t); }
        t.textContent = T('Netfang afritað', 'Email copied'); t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 1800);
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
      const where = () => { if (!el) return 0; if (landed) return beatY(); const box = el.parentElement.classList.contains('pin-spacer') ? el.parentElement : el; return Math.min(box.getBoundingClientRect().top + scrollY, document.documentElement.scrollHeight - innerHeight); };
      let tries = 0;
      const go = dur => {
        if (!lenis) { scrollTo({ top: where(), behavior: 'smooth' }); return; }
        lenis.resize();
        lenis.scrollTo(where(), { duration: dur, force: true, onComplete: () => { if (Math.abs(where() - scrollY) > 4 && tries++ < 4) go(.7); } });
      };
      if (lenis && wasOpen) lenis.start();
      if (throughWords(where())) { const y = where(); y > scrollY ? flyIn(y) : fadeJump(y); return; }
      go(1.6);
    });
    // a click on the opening takes you straight to Um mig, its line already written
    $('.hero').addEventListener('click', e => {
      if (e.target.closest('a, button') || !LANDING || JUMPING || !LAND_ST) return;
      // stop on the beat: Um mig with its line written, alone on the screen; scrolling brings the rest
      const y = beatY();
      if (scrollY > y - 40) return;
      if (journey) journey.flip(true);   // her name answers the click
      flyIn(y);
    });
    // "Sleppa": past the opening at once, to Um mig with its line written
    const skip = $('#skip');
    if (skip) skip.addEventListener('click', e => { e.stopPropagation(); if (!LANDING || !LAND_ST || JUMPING) return; fadeJump(beatY()); });
    $('#menuBtn').addEventListener('click', () => {
      const open = document.body.classList.toggle('menu-open');
      $('#menuBtn').setAttribute('aria-expanded', String(open));
      if (lenis) open ? lenis.stop() : lenis.start();
    });
  }

  // gallery lightbox: click a picture, arrows/swipe to step, Esc or click to close
  function lightbox() {
    const box = document.createElement('div');
    box.className = 'lb'; box.innerHTML = `<img alt=""><div class="lb__cap mono"></div><button class="lb__x mono" aria-label="${T('Loka', 'Close')}">${T('Loka', 'Close')} ✕</button><button class="lb__p" aria-label="${T('Fyrri', 'Previous')}">←</button><button class="lb__n" aria-label="${T('Næsta', 'Next')}">→</button>`;
    document.body.appendChild(box);
    let k = 0, items = [];
    const show = i => {
      k = (i + items.length) % items.length; const it = items[k];
      const img = $('img', box); img.src = it.full || it.src; img.alt = it.caption || '';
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
  // the page is up at once and nothing on it moves into place: the bar and the foot of the opening are where they stay. No loader.
  function intro() {
    document.body.classList.remove('is-loading');
  }

  /* the corridor (three.js, the heaviest part of the site) is fetched only after the page is up.
     When it is ready, and the visitor is still at the opening, the page is drawn again with it, and
     the corridor fades in over the name. Anyone who has already scrolled on keeps the plain opening. */
  let RAW = null, JOURNEY_ASKED = false;
  const flatHtml = h => `<div class="j-flat"><span>${esc(h.first || '')}</span><em>${esc(h.last || '')}</em>${h.line ? `<p class="j-flat__line">${rich(h.line)}</p>` : ''}</div>`;
  /* her name as the corridor's camera sees it at the start (same numbers as journey.js: the name
     hangs 430 and 470 ahead, 150 units tall, lens 72° or 84° on tall screens, a breath of fog) */
  function drawName() {
    const cv = $('#journey .j-name'); if (!cv || !NAME_H || !window.TTName) return;
    TTName(cv, NAME_H.first, NAME_H.last);
  }
  // draw the page with the corridor in it
  function withCorridor(d) {
    // the drawn name stays underneath while the corridor's own (same letters, same place) takes over: the camera holds
    // still until the drawn one is gone, so the two can never part (a mouse off the centre, an early scroll), and only
    // then do the walls come up around it
    const jr = $('#journey'), still = $('#journey .j-name');
    if (still) { still.classList.add('j-under'); jr.before(still); }
    WAIT = false;
    boot(d);
    const held = journey, over = () => { if (still) still.remove(); if (held) held.release(); };
    if (held) held.arrive();
    if (hasGsap && still) gsap.fromTo(jr, { opacity: 0 }, { opacity: 1, duration: .18, ease: 'none', onComplete: over }); else over();
  }
  /* a link to a place on the page (/#events, /#contact, /#verk-…, from a programme or a shared show) goes there
     at once, without the corridor: the page above is still filling up, so it aims again until it settles,
     or until the visitor moves */
  let ARRIVED = false;
  const wanted = d => { const id = decodeURIComponent(location.hash.slice(1)); return !PREVIEW && id && ((d.sections || []).some(s => s.id === id && s.show !== false) || /^verk-/.test(id)) ? id : ''; };
  function arrive(id) {
    const el = document.getElementById(id); if (!el) return;
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    let on = true;
    const aim = () => {
      if (!on || !el.isConnected) return;
      const box = el.parentElement.classList.contains('pin-spacer') ? el.parentElement : el, row = el.classList.contains('work__row');
      let y = row ? -72 : -16; for (let o = box; o; o = o.offsetParent) y += o.offsetTop;   // where it lies, not where it is while it slides in
      y = Math.max(0, Math.min(Math.round(y), document.documentElement.scrollHeight - innerHeight));
      if (Math.abs(y - scrollY) < 2) return;
      if (lenis) { lenis.resize(); lenis.scrollTo(y, { immediate: true, force: true }); } else scrollTo(0, y);
    };
    const ro = window.ResizeObserver && new ResizeObserver(aim); if (ro) ro.observe(document.body);
    const stop = () => { on = false; if (ro) ro.disconnect(); evs.forEach(e => removeEventListener(e, stop, true)); };
    const evs = ['wheel', 'touchstart', 'keydown', 'pointerdown']; evs.forEach(e => addEventListener(e, stop, { capture: true, passive: true }));
    aim(); [120, 500, 1200].forEach(t => setTimeout(aim, t)); setTimeout(stop, 5000);
  }
  // the first drawing: waits a blink for the corridor (her name is on the screen already), never longer
  function first(d) {
    const id = wanted(d);
    if (id) { ARRIVED = JOURNEY_ASKED = JFAIL = true; WAIT = false; boot(d); arrive(id); return; }
    if (!CORRIDOR || PREVIEW) return boot(d);
    return Promise.race([Promise.all([CORRIDOR, letters]).then(() => true, () => false), new Promise(r => setTimeout(r, 350, false))])
      // the name is painted before the heavy work begins
      .then(ready => new Promise(r => { setTimeout(r, 90, ready); requestAnimationFrame(() => setTimeout(r, 0, ready)); }))
      .then(ready => ready && window.Journey && scrollY < innerHeight * .25 ? withCorridor(d) : boot(d));
  }
  function loadJourney() {
    if (REDUCED || JOURNEY_ASKED || journey) return; JOURNEY_ASKED = true;
    Promise.all([CORRIDOR, letters]).then(() => {
      if (!window.Journey || !RAW) return;
      if (scrollY > innerHeight * .25 || document.querySelector('.vb.on, .lb.on, .sheet.on')) { WAIT = false; return; }
      withCorridor(RAW);
    }).catch(e => { console.warn('corridor', e); JFAIL = true; WAIT = false; const j = $('#journey .j-name'); if (j && NAME_H) j.parentNode.innerHTML = flatHtml(NAME_H); });
  }

  const loaded = (k, w) => { if (window.TT_LOAD) TT_LOAD.done(k, w); };

  /* ── boot ───────────────────────────────────────────── */
  function boot(d) {
    RAW = d;
    if (ctx) { ctx.revert(); ctx = null; }
    render(d);
    loadEvents(); lazyFrames(); audioPlayers(); calmSwitch(); contactForm(); booking(); cvButton(); showNight(); notifyForm(); workFocus(); workPops();
    if (!booted) {
      booted = true;
      smooth(); magnets(); links(); backstage();
      // whenever the scroll comes to rest past the opening, the opening has landed (even if frames were skipped on the way)
      ScrollTrigger.addEventListener('scrollEnd', () => { if (journey && HERO_ST && scrollY >= HERO_ST.end) journey.finish(); }); lightbox(); videoBox(); marquee();
      // rebuild the corridor when the width changes (phones change height while scrolling; ignore that)
      let rw = innerWidth; addEventListener('resize', () => { heroHeight(); if (!journey) { drawName(); return; } journey.resize(); if (innerWidth !== rw) { rw = innerWidth; ScrollTrigger.refresh(); } });
      if (FINE) addEventListener('pointermove', e => { if (journey && scrollY < innerHeight * 8) journey.look(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }, { passive: true });
      // the journey paints its words into textures, so repaint once the real fonts are in (unless they already were)
      const painted = LETTERS && (DATA.theme || {}).type !== 'grotesk';
      const faces = [...((DATA.theme || {}).type === 'grotesk' ? ['400 100px "Space Grotesk"'] : []),'400 100px "Cormorant"', 'italic 400 100px "Cormorant"', '400 100px "Instrument Serif"', 'italic 400 100px "Instrument Serif"', '400 100px "JetBrains Mono"', '500 40px "JetBrains Mono"'];
      (document.fonts ? Promise.all(faces.map(f => document.fonts.load(f, 'Ððabc'))).then(() => document.fonts.ready) : Promise.resolve()).then(() => { if (!journey) drawName(); else if (!painted) journey.size(); ScrollTrigger.refresh(); loaded('type', 10); });
      animate(); intro();
      // the page is drawn: now fetch the corridor (in the admin's preview too, so she sees the real thing)
      loadJourney();
      // one visit, counted by her own script: no cookies, nothing that names the visitor
      if (!PREVIEW && window.TTC) TTC.count(scriptUrl(DATA), '/');
      // no service worker here: waking it up cost a returning visitor a second (the browser's own cache is faster).
      // Baksviðs and Línur have their own (sw.js); one left on the whole site by an earlier visit is let go
      if (!PREVIEW && 'serviceWorker' in navigator && location.protocol === 'https:') idle(() => navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => { if (new URL(r.scope).pathname === '/') r.unregister(); })).catch(() => { }), 3000);
    } else {
      animate();
    }
    if (journey && LANDING) requestAnimationFrame(() => journey.snap());
  }

  if (PREVIEW) {
    // the admin sends drafts; we re-render in place and keep the scroll position
    addEventListener('message', e => {
      if (e.origin !== location.origin || !e.data || e.data.type !== "tt:draft" || !e.data.data) return;
      const y = scrollY, focus = e.data.focus;
      FORCE_LANG = e.data.lang === 'en' ? 'en' : null;
      (window.TT_DRIVE || Promise.resolve(null)).then(j => {
      const dd = mergeDrive(e.data.data, j && j.photos);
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
    });
    parent.postMessage({ type: 'tt:ready' }, location.origin);
  } else {
    (window.TT_DATA || fetch('data/site.json', { cache: 'no-store' }).then(r => r.json())).then(d => { loaded('data', 15); return d; }).then(drivePhotos).then(readShows).then(first).catch(err => {
      document.body.classList.remove('is-loading');
      console.error(err);
    });
  }
})();
