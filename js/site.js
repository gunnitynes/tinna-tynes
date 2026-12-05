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

  let DATA = null, lenis = null, ctx = null, booted = false;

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

    // the opening is made of words: rows of her words hang like a curtain around her name
    const rowText = k => { const t = tags.slice(k % tags.length).concat(tags.slice(0, k % tags.length)); return t.map(w => `<span>${esc(w)}</span>`).join(''); };
    const dim = k => `<div class="hero__row is-dim"><div class="hero__drift${k % 2 ? ' is-rev' : ''}">${rowText(k).repeat(4)}</div></div>`;
    $('#heroRows').innerHTML = [dim(0), dim(1), dim(2),
      `<div class="hero__row is-name is-first"><span>${esc(h.first || '')}</span></div>`,
      `<div class="hero__row is-name is-last"><span>${esc(h.last || '')}</span></div>`,
      dim(3), dim(4), dim(5)].join('');
    // her line, one word per line, every line the same width; *stars* mark the words she leans on
    const words = String(h.line || '').trim().split(/\s+/).filter(Boolean);
    let lean = false;
    $('#heroSay').innerHTML = words.map(w => {
      const open = w.startsWith('*'), close = w.endsWith('*') && w.length > 1;
      if (open) lean = true;
      const out = `<span class="say__w${lean ? ' is-lean' : ''}"><span>${esc(w.replace(/\*/g, ''))}</span></span>`;
      if (close) lean = false;
      return out;
    }).join('');
    $('#marquee').innerHTML = run.repeat(Math.max(4, Math.ceil(16 / tags.length)));

    // sections in the chosen order
    const order = (d.sections || []).filter(s => s.show !== false && d[s.id]);
    const out = [];
    const navItems = [];
    for (const s of order) {
      const html = SECTION[s.id] && SECTION[s.id](d[s.id], d);
      if (!html) continue;
      out.push(html);
      if (NAMES[s.id]) navItems.push({ id: s.id, label: d[s.id].heading || s.id });
    }
    $('#sections').innerHTML = out.join('');
    const plain = s => esc(String(s).replace(/\*/g, ''));
    // desktop: the label rolls up and comes back in italic display type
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

  const cueHtml = (o, fallback) => `<div class="cue mono"><b>${esc(o.cue || fallback)}</b><span>${esc(o.heading || '')}</span></div>`;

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
      </section>`;
    },
    work(w) {
      const items = (w.items || []).filter(i => i.title);
      if (!items.length) return '';
      const rows = items.map(i => {
        const plainT = esc(String(i.title).replace(/\*/g, ''));
        const runOne = `<span>${plainT}</span><i>${esc(i.role || i.year || '')}</i>`;
        const inner = `<span class="work__year">${esc(i.year)}</span>
          <span class="work__title">${rich(i.title)}</span>
          <span class="work__meta"><span class="work__role">${esc(i.role)}</span><span class="work__place">${esc(i.place)}</span></span>
          <span class="work__arrow">${i.link ? '→' : ''}</span>
          <span class="work__run" aria-hidden="true"><span class="work__runin">${runOne.repeat(6)}</span></span>`;
        return `<li class="work__row">${i.link ? `<a href="${esc(i.link)}" target="_blank" rel="noopener">${inner}</a>` : `<div>${inner}</div>`}</li>`;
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
        <div class="gal__track" id="galTrack">${figs}</div>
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
        c.email ? `<button class="pill" data-copy="${esc(c.email)}" data-magnet>${ICONS.mail} Afrita netfang</button>` : '',
        c.phone ? `<a class="pill" href="tel:${esc(c.phone.replace(/\s/g, ''))}" data-magnet>${ICONS.phone} ${esc(c.phone)}</a>` : '',
        ...links.map(l => `<a class="pill" href="${esc(l.url)}" target="_blank" rel="noopener" data-magnet>${iconFor(l.label, l.url)} ${esc(l.label)}</a>`),
      ].join('');
      // the heading is the link: write to her, or else open her first profile
      const go = c.email ? { href: `mailto:${c.email}`, show: c.email, ext: false }
        : links[0] ? { href: links[0].url, show: links[0].url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), ext: true } : null;
      const head = `<h2 class="h2" data-split>${rich(c.heading || '')}</h2>`;
      return `<section class="sec contact" id="contact" data-sec>
        ${cueHtml(c, 'Q4')}
        ${c.text ? `<p class="contact__text" data-fade>${esc(c.text)}</p>` : ''}
        ${go ? `<a class="contact__link" href="${esc(go.href)}"${go.ext ? ' target="_blank" rel="noopener"' : ''}>
            ${head}<span class="contact__arrow" aria-hidden="true">→</span>
            <span class="contact__addr mono">${esc(go.show)}</span>
          </a>` : head}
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

      // read-along text: words light up as the reader reaches them
      $$('[data-read]').forEach(el => gsap.to($$('.word', el), { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 50%', scrub: true } }));

      // reading progress, a hairline along the top
      gsap.fromTo('#progress', { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: true } });

      // hero, the opening scene, pinned while it plays:
      // 1 the word-curtain parts, row by row from the middle out
      // 2 the name parts last
      // 3 her line rises as a column of words, each lit as it passes the middle
      const hero = $('.hero'), say = $('#heroSay');
      fitSay();
      if (!REDUCED) {
        const dims = $$('.hero__row.is-dim'), mid = (dims.length - 1) / 2;
        const sw = $$('.say__w', say);
        const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: { trigger: hero, start: 'top top', end: () => '+=' + Math.round(say.offsetHeight + innerHeight * 1.4), pin: true, scrub: 1, invalidateOnRefresh: true } });
        tl.to('.hero__foot', { opacity: 0, y: 20, duration: .06, ease: 'power1.in' }, 0);
        dims.forEach((r, k) => tl.to(r, { xPercent: k % 2 ? 105 : -105, duration: .28 }, .02 + Math.abs(k - mid) * .025));
        tl.to('.hero__row.is-first', { xPercent: -110, duration: .26 }, .2)
          .to('.hero__row.is-last', { xPercent: 110, duration: .26 }, .2)
          .fromTo(say, { y: () => innerHeight * 1.02 }, { y: () => innerHeight * .3 - say.offsetHeight, ease: 'none', duration: .7 }, .22);
        if (sw.length) tl.to(sw, { opacity: 1, ease: 'none', duration: .55 / sw.length, stagger: .55 / sw.length }, .3);
      }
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

  // every word of the line is sized to the same column width (capped, so short words don't explode)
  function fitSay() {
    const say = $('#heroSay'); if (!say) return;
    // short words would grow enormous; past the cap they keep the width by spacing their letters out
    const W = say.clientWidth, cap = Math.min(innerHeight * .22, W * .5);
    $$('.say__w', say).forEach(w => {
      const t = w.firstElementChild, n = [...t.textContent].length;
      t.style.letterSpacing = ''; t.style.marginRight = '';
      t.style.fontSize = '100px';
      const nat = t.getBoundingClientRect().width || 1;
      const size = Math.min(cap, 100 * W / nat);
      t.style.fontSize = size + 'px';
      if (size >= cap && n > 1) {
        const ls = (W - t.getBoundingClientRect().width) / n;
        t.style.letterSpacing = ls + 'px'; t.style.marginRight = -ls + 'px';
      }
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
      const wasOpen = document.body.classList.contains('menu-open');
      document.body.classList.remove('menu-open'); $('#menuBtn').setAttribute('aria-expanded', 'false');
      // pictures loading on the way can push the target down, so aim again when we arrive
      const where = () => { if (!el) return 0; const box = el.parentElement.classList.contains('pin-spacer') ? el.parentElement : el; return Math.min(box.getBoundingClientRect().top + scrollY, document.documentElement.scrollHeight - innerHeight); };
      let tries = 0;
      const go = dur => {
        if (!lenis) { scrollTo({ top: where(), behavior: 'smooth' }); return; }
        lenis.resize();
        lenis.scrollTo(where(), { duration: dur, force: true, onComplete: () => { if (Math.abs(where() - scrollY) > 4 && tries++ < 4) go(.7); } });
      };
      if (lenis && wasOpen) lenis.start();
      go(1.6);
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

  // intro: the house goes dark, the count rises, the curtain parts and the name arrives
  function intro() {
    const body = document.body;
    const heroChars = () => $$('.hero__row.is-name > span').flatMap(el => new SplitText(el, { type: 'chars', charsClass: 'char' }).chars);
    const reveal = (fast) => {
      const chars = hasGsap ? heroChars() : [];
      body.classList.remove('is-loading');
      if (lenis) lenis.start();
      if (!hasGsap) return;
      const tl = gsap.timeline();
      tl.from(chars, { yPercent: 120, opacity: 0, rotateX: -70, transformOrigin: '50% 100%', duration: fast ? .9 : 1.5, ease: 'expo.out', stagger: .045 }, fast ? 0 : .15)
        .from('.hero__row.is-dim .hero__drift', { xPercent: (k) => (k % 2 ? 12 : -12), opacity: 0, duration: 1.8, ease: 'expo.out', stagger: .05 }, fast ? 0 : .1)
        .from('.hero__foot > *, .bar', { y: 24, opacity: 0, duration: 1, ease: 'power3.out', stagger: .08 }, '-=1.4');
    };
    const show = (DATA.loader || {}).show !== false && !REDUCED && !PREVIEW && hasGsap && !sessionStorage.getItem('tt-seen');
    if (!show) { $('#loader').style.display = 'none'; reveal(true); return; }
    try { sessionStorage.setItem('tt-seen', '1'); } catch { }
    if (lenis) lenis.stop();
    $('#loaderLine').textContent = (DATA.loader || {}).line || '';
    // real progress: fonts + first pictures, never shorter than the count
    const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
    const preload = src => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = src; });
    const first = [ ...((DATA.gallery && DATA.gallery.items) || []).slice(0, 2).map(i => i.src)].filter(Boolean);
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
      smooth(); magnets(); links(); lightbox(); marquee();
      let rw = innerWidth; addEventListener('resize', () => { if (innerWidth !== rw) { rw = innerWidth; fitSay(); ScrollTrigger.refresh(); } });
      (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { fitSay(); ScrollTrigger.refresh(); });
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
