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

  let DATA = null, lenis = null, stage = null, ctx = null, booted = false;

  const NAMES = { about: 'about', work: 'work', gallery: 'gallery', quote: null, contact: 'contact' };
  const ICONS = {
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.6" r=".9" fill="currentColor" stroke="none"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 3c.4 2.2 1.8 3.7 4 3.9v3.2a7 7 0 0 1-4-1.3v6.3a5.9 5.9 0 1 1-5.9-5.9h.6v3.3a2.7 2.7 0 1 0 2.1 2.6V3z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6 8.5 7 8.5-7"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  };
  const iconFor = (label, url) => { const s = (label + ' ' + url).toLowerCase(); return s.includes('instagram') ? ICONS.instagram : s.includes('tiktok') ? ICONS.tiktok : ICONS.link; };
  const usableUrl = u => { try { const x = new URL(u); return x.pathname.replace(/\/+$/, '').length > 0 || x.search; } catch { return false; } };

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
    document.body.classList.toggle('no-spot', th.spotlight === false);
    document.body.classList.toggle('has-cursor', th.cursor !== false && FINE && !REDUCED);
    $('meta[name=theme-color]').content = th.ink || '#0c0a09';

    const m = d.meta || {};
    document.title = m.title || `${d.hero.first} ${d.hero.last}`;
    $('meta[name=description]').content = m.description || '';
    $('meta[name=robots]').content = m.indexable ? 'index,follow' : 'noindex';
    $('meta[property="og:title"]').content = document.title;
    if (m.shareImage) $('meta[property="og:image"]').content = m.shareImage;
    document.documentElement.lang = m.lang || 'is';

    const h = d.hero || {};
    $('#mark').textContent = ((h.first || ' ')[0] + (h.last || ' ')[0]).trim();
    $('#first').textContent = h.first || '';
    $('#last').textContent = h.last || '';
    $('#heroName').setAttribute('aria-label', `${h.first || ''} ${h.last || ''}`);
    $('#role').textContent = h.role || '';
    $('#place').textContent = h.place || '';
    $('#clockPlace').textContent = h.place || '';
    $('.hero__meta .sep').style.display = h.role && h.place ? '' : 'none';
    $('#heroLine').textContent = h.line || '';
    const pt = $('#portrait');
    pt.style.backgroundImage = h.portrait ? `url("${h.portrait}")` : '';
    pt.classList.toggle('has-img', !!h.portrait);

    const tags = (h.marquee && h.marquee.length ? h.marquee : [h.role, 'Skrif', 'Leikstjórn', 'Búningar', 'Sviðslistir']).filter(Boolean);
    const run = tags.map(t => `<span>${esc(t)}</span>`).join('');
    $('#marquee').innerHTML = run.repeat(Math.max(4, Math.ceil(16 / tags.length)));

    // sections in the chosen order
    const order = (d.sections || []).filter(s => s.show !== false && d[s.id]);
    const out = [];
    let n = 0;
    const navItems = [];
    for (const s of order) {
      const html = SECTION[s.id] && SECTION[s.id](d[s.id], d);
      if (!html) continue;
      out.push(html);
      if (NAMES[s.id]) navItems.push({ id: s.id, label: d[s.id].heading || s.id, n: ++n });
    }
    $('#sections').innerHTML = out.join('');
    const nav = navItems.map(it => `<a href="#${it.id}" data-link data-nav="${it.id}"><span class="n">0${it.n}</span>${esc(it.label)}</a>`).join('');
    $('#nav').innerHTML = nav; $('#sheetNav').innerHTML = nav;

    $('#footText').textContent = (d.footer && d.footer.text) || '';
    $('#footName').textContent = `${h.first || ''} ${h.last || ''}`;
    $('#year').textContent = new Date().getFullYear();

    if (stage) { stage.accent(th.accent); stage.on(th.spotlight !== false); }
  }

  const cueHtml = (o, fallback) => `<div class="cue mono"><b>${esc(o.cue || fallback)}</b><span>${esc(o.heading || '')}</span></div>`;

  const SECTION = {
    about(a) {
      const facts = (a.facts || []).filter(f => f.label || f.value).map(f => `<li><span class="k mono">${esc(f.label)}</span><span class="v">${esc(f.value)}</span></li>`).join('');
      return `<section class="sec" id="about" data-sec>
        ${cueHtml(a, 'Q1')}
        <div class="about">
          ${a.photo ? `<figure class="about__photo" data-reveal-img style="margin:0"><img src="${esc(a.photo)}" alt="" loading="lazy" data-parallax><figcaption class="mono">${esc(a.photoCaption || '')}</figcaption></figure>` : '<div></div>'}
          <div>
            <h2 class="h2" data-split>${rich(a.heading || '')}</h2>
            ${a.lead ? `<p class="about__lead" data-lines>${rich(a.lead)}</p>` : ''}
            <div class="about__body" data-fade>${paras(a.body)}</div>
            ${facts ? `<ul class="facts" data-stagger>${facts}</ul>` : ''}
          </div>
        </div>
      </section>`;
    },
    work(w) {
      const items = (w.items || []).filter(i => i.title);
      if (!items.length) return '';
      const rows = items.map(i => {
        const inner = `<span class="work__year">${esc(i.year)}</span>
          <span class="work__title">${rich(i.title)}</span>
          <span class="work__meta"><span class="work__role">${esc(i.role)}</span><span class="work__place">${esc(i.place)}</span></span>
          <span class="work__arrow">${i.link ? '→' : ''}</span>
          ${i.image ? `<span class="work__thumb" style="background-image:url('${esc(i.image)}')"></span>` : ''}`;
        return `<li class="work__row" data-img="${esc(i.image || '')}">${i.link ? `<a href="${esc(i.link)}" target="_blank" rel="noopener" data-cursor="Opna">${inner}</a>` : `<div>${inner}</div>`}</li>`;
      }).join('');
      return `<section class="sec" id="work" data-sec>
        ${cueHtml(w, 'Q2')}
        <div class="work__head"><h2 class="h2" data-split>${rich(w.heading || '')}</h2>${w.intro ? `<p class="work__intro" data-fade>${esc(w.intro)}</p>` : ''}</div>
        <ul class="work__list" data-stagger>${rows}</ul>
      </section>`;
    },
    gallery(g) {
      const items = (g.items || []).filter(i => i.src);
      if (!items.length) return '';
      const figs = items.map((i, k) => `<figure class="gal__item"><div class="gal__frame"><img src="${esc(i.src)}" alt="${esc(i.caption || '')}" loading="lazy" data-gal></div>
        <figcaption class="mono"><span><span class="n">${String(k + 1).padStart(2, '0')}</span> ${esc(i.caption || '')}</span><span>${esc(i.credit ? '© ' + i.credit : '')}</span></figcaption></figure>`).join('');
      return `<section class="sec gal" id="gallery" data-sec>
        ${cueHtml(g, 'Q3')}
        <div class="gal__head"><h2 class="h2" data-split>${rich(g.heading || '')}</h2><div class="gal__count"><b id="galN">01</b> / ${String(items.length).padStart(2, '0')}</div></div>
        <div class="gal__track" id="galTrack" data-cursor="Stækka">${figs}</div>
      </section>`;
    },
    quote(q) {
      if (!q.text) return '';
      return `<section class="sec quote" id="quote">
        <blockquote class="quote__text" id="quoteText" style="margin:0 auto">${esc(q.text).split(/\s+/).map(w => `<span class="word">${w}</span>`).join(' ')}</blockquote>
        ${q.by ? `<div class="quote__by mono">— ${esc(q.by)}</div>` : ''}
      </section>`;
    },
    contact(c) {
      const links = (c.links || []).filter(l => l.label && usableUrl(l.url));
      const pills = [
        c.email ? `<button class="pill" data-copy="${esc(c.email)}" data-magnet>${ICONS.mail} Afrita netfang</button>` : '',
        c.phone ? `<a class="pill" href="tel:${esc(c.phone.replace(/\s/g, ''))}" data-magnet>${ICONS.phone} ${esc(c.phone)}</a>` : '',
        ...links.map(l => `<a class="pill" href="${esc(l.url)}" target="_blank" rel="noopener" data-magnet>${iconFor(l.label, l.url)} ${esc(l.label)}</a>`),
      ].join('');
      const big = c.email
        ? `<a class="contact__big" href="mailto:${esc(c.email)}" data-cursor="Skrifa">${esc(c.email)}</a>`
        : links[0] ? `<a class="contact__big" href="${esc(links[0].url)}" target="_blank" rel="noopener" data-cursor="Opna">${esc(links[0].label)}</a>` : '';
      return `<section class="sec" id="contact" data-sec>
        ${cueHtml(c, 'Q4')}
        <h2 class="h2" data-split style="margin-bottom:28px">${rich(c.heading || '')}</h2>
        ${c.text ? `<p class="contact__text" data-fade>${esc(c.text)}</p>` : ''}
        ${big}
        ${pills ? `<div class="contact__row">${pills}</div>` : ''}
      </section>`;
    },
  };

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
        gsap.from(s.chars, { yPercent: 110, rotate: 6, duration: 1.1, ease: 'expo.out', stagger: .025, scrollTrigger: { trigger: el, start: 'top 88%' } });
      });
      $$('[data-lines]').forEach(el => {
        const s = new SplitText(el, { type: 'lines', linesClass: 'line-mask' });
        const inner = s.lines.map(l => { const w = document.createElement('span'); w.style.display = 'block'; while (l.firstChild) w.appendChild(l.firstChild); l.appendChild(w); return w; });
        gsap.from(inner, { yPercent: 105, duration: 1.2, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: el, start: 'top 85%' } });
      });
      $$('[data-fade]').forEach(el => gsap.from(el, { y: 30, opacity: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } }));
      $$('[data-stagger]').forEach(el => gsap.from(el.children, { y: 40, opacity: 0, duration: 1, ease: 'power3.out', stagger: .08, scrollTrigger: { trigger: el, start: 'top 85%' } }));
      $$('.cue').forEach(el => gsap.fromTo(el, { '--rule-x': 0 }, { '--rule-x': 1, duration: 1.6, ease: 'expo.inOut', scrollTrigger: { trigger: el, start: 'top 90%' } }));

      // photos: a curtain wipe, then parallax inside the frame
      $$('[data-reveal-img]').forEach(el => gsap.fromTo(el, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: 1.5, ease: 'expo.inOut', scrollTrigger: { trigger: el, start: 'top 80%' } }));
      $$('[data-parallax]').forEach(img => gsap.fromTo(img, { yPercent: -8 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } }));

      // quote: words light up as you read
      const qt = $('#quoteText');
      if (qt) gsap.to($$('.word', qt), { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: qt, start: 'top 80%', end: 'bottom 45%', scrub: true } });

      // hero leaves: name drifts apart, stage dims
      gsap.to('.hero__line--1', { xPercent: -12, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
      gsap.to('.hero__line--2', { xPercent: 10, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
      ScrollTrigger.create({ trigger: '.hero', start: 'top top', end: 'bottom top', onUpdate: s => stage && stage.intensity(1 - s.progress * .9), onLeave: () => stage && stage.visible(false), onEnterBack: () => stage && stage.visible(true) });

      // gallery: pinned horizontal run on desktop, native swipe on phones
      const track = $('#galTrack');
      if (track) {
        const imgs = $$('[data-gal]', track);
        const count = n => { const el = $('#galN'); if (el) el.textContent = String(n).padStart(2, '0'); };
        mm.add('(min-width: 861px)', () => {
          const dist = () => Math.max(0, track.scrollWidth - innerWidth);
          const tw = gsap.to(track, {
            x: () => -dist(), ease: 'none',
            scrollTrigger: {
              trigger: '#gallery', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 1, invalidateOnRefresh: true,
              onUpdate: s => count(Math.min(imgs.length, 1 + Math.floor(s.progress * imgs.length * .999))),
            },
          });
          imgs.forEach(img => gsap.fromTo(img, { xPercent: -6 }, { xPercent: 6, ease: 'none', scrollTrigger: { trigger: img.closest('.gal__item'), containerAnimation: tw, start: 'left right', end: 'right left', scrub: true } }));
        });
        mm.add('(max-width: 860px)', () => {
          const on = () => { const items = $$('.gal__item', track); const mid = track.scrollLeft + track.clientWidth / 2; let best = 0; items.forEach((it, k) => { if (Math.abs(it.offsetLeft + it.offsetWidth / 2 - mid) < Math.abs(items[best].offsetLeft + items[best].offsetWidth / 2 - mid)) best = k; }); count(best + 1); };
          track.addEventListener('scroll', on, { passive: true });
          return () => track.removeEventListener('scroll', on);
        });
        imgs.forEach(img => img.complete || img.addEventListener('load', () => ScrollTrigger.refresh(), { once: true }));
      }

      // nav: mark the section in view
      $$('[data-sec]').forEach(sec => ScrollTrigger.create({
        trigger: sec, start: 'top 50%', end: 'bottom 50%',
        onToggle: s => $$(`[data-nav="${sec.id}"]`).forEach(a => a.classList.toggle('is-active', s.isActive)),
      }));
    });
    ScrollTrigger.refresh();
  }

  // marquee runs forever, faster and in the scroll direction while scrolling
  function marquee() {
    const tr = $('#marquee'); if (!tr || !hasGsap) return;
    let x = 0, dir = -1;
    gsap.ticker.add((t, dt) => {
      const v = lenis ? lenis.velocity : 0;
      if (Math.abs(v) > .3) dir = v > 0 ? -1 : 1;
      x += dir * (0.045 + Math.min(Math.abs(v) * .02, .5)) * dt;
      const half = tr.scrollWidth / 2;
      if (half > 0) { if (x <= -half) x += half; if (x > 0) x -= half; }
      tr.style.transform = `translate3d(${x}px,0,0)`;
    });
  }

  // the hero name is lit wherever the spot lands
  function spotlight() {
    const cv = $('#stage');
    stage = window.Stage && !REDUCED ? window.Stage.start(cv) : null;
    if (!stage) { cv.style.display = 'none'; return; }
    stage.accent((DATA.theme || {}).accent);
    stage.on((DATA.theme || {}).spotlight !== false);
    const name = $('#heroName');
    stage.follow((x, y) => {
      const r = name.getBoundingClientRect();
      name.style.setProperty('--lx', (x * innerWidth - r.left) + 'px');
      name.style.setProperty('--ly', (y * innerHeight - r.top) + 'px');
    });
    addEventListener('pointermove', e => { if (scrollY < innerHeight) stage.aim(e.clientX / innerWidth, e.clientY / innerHeight); }, { passive: true });
  }

  function cursor() {
    if (!FINE || REDUCED || !hasGsap) return;
    const c = $('#cursor'), label = $('.cursor__label', c);
    const xTo = gsap.quickTo(c, 'x', { duration: .45, ease: 'power3' }), yTo = gsap.quickTo(c, 'y', { duration: .45, ease: 'power3' });
    const dot = $('.cursor__dot', c);
    addEventListener('pointermove', e => { xTo(e.clientX); yTo(e.clientY); gsap.set(dot, { x: 0, y: 0 }); }, { passive: true });
    document.addEventListener('pointerover', e => {
      const t = e.target.closest('[data-cursor]');
      const l = e.target.closest('a,button');
      c.classList.toggle('is-big', !!t);
      c.classList.toggle('is-link', !t && !!l);
      label.textContent = t ? t.dataset.cursor : '';
    });
  }

  function floatImage() {
    if (!FINE || !hasGsap) return;
    const f = $('#float'), im = $('.float__img', f);
    const xTo = gsap.quickTo(f, 'x', { duration: .7, ease: 'power3' }), yTo = gsap.quickTo(f, 'y', { duration: .7, ease: 'power3' });
    const rTo = gsap.quickTo(f, 'rotation', { duration: .8, ease: 'power3' });
    let lx = 0;
    addEventListener('pointermove', e => { xTo(e.clientX); yTo(e.clientY); rTo(gsap.utils.clamp(-12, 12, (e.clientX - lx) * .6)); lx = e.clientX; }, { passive: true });
    document.addEventListener('pointerover', e => {
      const row = e.target.closest('.work__row');
      if (row && row.dataset.img) { im.style.backgroundImage = `url("${row.dataset.img}")`; f.classList.add('is-on'); }
      else f.classList.remove('is-on');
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
      document.body.classList.remove('menu-open'); $('#menuBtn').setAttribute('aria-expanded', 'false');
      if (lenis) lenis.scrollTo(el, { duration: 1.6, offset: 0 }); else (el === 0 ? scrollTo({ top: 0, behavior: 'smooth' }) : el.scrollIntoView({ behavior: 'smooth' }));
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
      if (fig) { open($$('.gal__item').indexOf(fig)); return; }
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

  function clock() {
    const el = $('#clock');
    const f = new Intl.DateTimeFormat('is-IS', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: 'Atlantic/Reykjavik' });
    const tick = () => { el.textContent = f.format(new Date()); };
    tick(); setInterval(tick, 1000);
  }

  // intro: the house goes dark, the count rises, the curtain parts and the name arrives
  function intro() {
    const body = document.body;
    const heroChars = () => {
      const s1 = new SplitText('#first', { type: 'chars', charsClass: 'char' }), s2 = new SplitText('#last', { type: 'chars', charsClass: 'char' });
      return [...s1.chars, ...s2.chars];
    };
    const reveal = (fast) => {
      const chars = hasGsap ? heroChars() : [];
      body.classList.remove('is-loading');
      if (lenis) lenis.start();
      if (!hasGsap) return;
      const tl = gsap.timeline();
      tl.from(chars, { yPercent: 120, opacity: 0, rotateX: -70, transformOrigin: '50% 100%', duration: fast ? .9 : 1.5, ease: 'expo.out', stagger: .045 }, fast ? 0 : .15)
        .from('.hero__foot > *, .bar', { y: 24, opacity: 0, duration: 1, ease: 'power3.out', stagger: .08 }, '-=1')
        .from('.hero__portrait.has-img', { clipPath: 'inset(100% 0 0 0)', duration: 1.4, ease: 'expo.inOut' }, '-=1.2');
      if (stage) { stage.intensity(0); gsap.delayedCall(fast ? 0 : .2, () => stage.intensity(1)); }
    };
    const show = (DATA.loader || {}).show !== false && !REDUCED && !PREVIEW && hasGsap && !sessionStorage.getItem('tt-seen');
    if (!show) { $('#loader').style.display = 'none'; reveal(true); return; }
    try { sessionStorage.setItem('tt-seen', '1'); } catch { }
    if (lenis) lenis.stop();
    $('#loaderLine').textContent = (DATA.loader || {}).line || '';
    // real progress: fonts + first pictures, never shorter than the count
    const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
    const preload = src => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = src; });
    const first = [DATA.hero && DATA.hero.portrait, DATA.about && DATA.about.photo, ...((DATA.gallery && DATA.gallery.items) || []).slice(0, 2).map(i => i.src)].filter(Boolean);
    const waits = [document.fonts ? document.fonts.ready : Promise.resolve(), ...first.map(preload)].map(p => within(p, 4000));
    let done = 0; waits.forEach(p => p.then(() => done++));
    const c = { v: 0 }, out = $('#count');
    gsap.to(c, {
      v: 100, duration: 2.2, ease: 'power2.inOut',
      onUpdate() { const cap = 60 + 40 * done / waits.length; c.v = Math.min(c.v, cap); out.textContent = String(Math.round(c.v)).padStart(3, '0'); },
      onComplete() {
        Promise.all(waits).then(() => {
          out.textContent = '100';
          $('.loader__cue').innerHTML = '<b>Q1</b> — GO';
          const tl = gsap.timeline({ delay: .35, onComplete: () => { $('#loader').style.display = 'none'; } });
          tl.to('.loader__inner', { opacity: 0, duration: .5, ease: 'power2.in' })
            .add(() => reveal(false), '-=.1')
            .to('.curtain--l', { xPercent: -100, skewY: 4, duration: 1.6, ease: 'expo.inOut' }, '<')
            .to('.curtain--r', { xPercent: 100, skewY: -4, duration: 1.6, ease: 'expo.inOut' }, '<');
        });
      },
    });
  }

  /* ── boot ───────────────────────────────────────────── */
  function boot(d) {
    if (ctx) { ctx.revert(); ctx = null; }
    render(d);
    if (!booted) {
      booted = true;
      smooth(); spotlight(); cursor(); floatImage(); magnets(); links(); lightbox(); clock(); marquee();
      animate(); intro();
    } else {
      animate();
    }
  }

  if (PREVIEW) {
    // the admin sends drafts; we re-render in place and keep the scroll position
    $('#loader').style.display = 'none';
    addEventListener('message', e => {
      if (e.origin !== location.origin || !e.data || e.data.type !== "tt:draft" || !e.data.data) return;
      const y = scrollY, focus = e.data.focus;
      boot(e.data.data);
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
    fetch('data/site.json', { cache: 'no-store' }).then(r => r.json()).then(boot).catch(err => {
      document.body.classList.remove('is-loading'); $('#loader').style.display = 'none';
      console.error(err);
    });
  }
})();
