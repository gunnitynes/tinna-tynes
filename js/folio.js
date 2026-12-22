/* Tinna Tynes — a portfolio (mappa): mappa/?m=<id>
   A handful of works she picks in the admin for one application (a festival, a grant, a theatre),
   with a short letter, a few words about her, her CV and how to reach her. The link is not on the
   site and search engines are kept away, but anyone who has it can open it.
   Everything comes from data/site.json → folios[]; the works from work.items.
   Opening it is counted (page /mappa/<id>, no cookies, nothing about the visitor), so she can see
   in the admin that it was looked at. ?preview = admin live preview (drafts by postMessage). */
(() => {
  const Q = new URLSearchParams(location.search);
  const PREVIEW = Q.has('preview');
  let ID = (Q.get('m') || '').replace(/[^\w-]/g, '');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ROOT = new URL(($('#home') && $('#home').getAttribute('href')) || '../', location.href);
  const at_ = p => new URL(p, ROOT).href;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rich = s => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const plain = s => String(s || '').replace(/\*/g, '');
  const paras = s => String(s || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${rich(p).replace(/\n/g, '<br>')}</p>`).join('');
  const first = s => String(s || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)[0] || '';
  const SLUG_MAP = { 'þ': 'th', 'æ': 'ae', 'ð': 'd', 'ö': 'o', 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ý': 'y' };
  const slug = s => String(s || '').toLowerCase().replace(/\*/g, '').replace(/[þæðöáéíóúý]/g, c => SLUG_MAP[c]).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const progSlug = i => (i.programme && i.programme.slug) || slug(i.title);
  const scriptUrl = d => { const u = ((d.google || {}).script || '').trim(); return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) ? u : ''; };
  const mailKey = e => { try { return btoa(unescape(encodeURIComponent(String(e || '').split('').reverse().join('')))); } catch { return ''; } };
  const mailOf = k => { try { return decodeURIComponent(escape(atob(k))).split('').reverse().join(''); } catch { return ''; } };
  const today = () => new Date().toISOString().slice(0, 10);
  let LANG = 'is', DATA = null;
  const T = (is, en) => (LANG === 'en' && en != null ? en : is);

  function theme(d) {
    const th = d.theme || {}, root = document.documentElement.style;
    if (th.accent) root.setProperty('--accent', th.accent);
    if (th.ink) root.setProperty('--ink', th.ink);
    if (th.paper) root.setProperty('--paper', th.paper);
    document.body.classList.add('type-' + (th.type || 'serif'));
    document.body.classList.toggle('no-grain', th.grain === false);
  }

  const revsOf = (d, w) => (((d.reviews || {}).items) || []).filter(r => r && String(r.quote || '').trim() && r.work && slug(r.work) === slug(w.title));
  const hasPage = (d, w) => w.page !== false && !!(String(w.text || '').trim() || ((w.programme || {}).photos || []).length || ((w.programme || {}).credits || []).some(c => c && (c.role || c.name))
    || w.video || TTC.script(w) || (w.programme && w.programme.on) || revsOf(d, w).length);

  function render(raw) {
    const f0 = (raw.folios || []).find(x => x && x.id === ID);
    LANG = f0 && f0.lang === 'en' && (raw.meta || {}).english !== false ? 'en' : 'is';
    const d = window.TTC ? TTC.localize(raw, LANG) : raw;
    DATA = d; theme(d);
    document.documentElement.lang = LANG;
    const h = d.hero || {}, name = `${plain(h.first)} ${plain(h.last)}`.trim() || 'Tinna Tynes';
    $('#home').textContent = name; $('#pgYear').textContent = `© ${new Date().getFullYear()} ${name}`;
    $('.pg-bar .mono').textContent = T('Mappa', 'Portfolio');
    $('#homeFoot').textContent = T('← Á vefinn', '← To the site');
    const f = (d.folios || []).find(x => x && x.id === ID);
    const pg = $('#pg');
    const open = f && (PREVIEW || (f.on !== false && !(f.until && String(f.until).slice(0, 10) < today())));
    if (!open) {
      document.title = name;
      pg.innerHTML = `<section class="pg-cover pg-cover--list"><p class="mono pg-kicker">${T('Mappa', 'Portfolio')}</p>
        <h1 class="pg-title">${T('Þessi mappa er <em>lokuð</em>', 'This portfolio is <em>closed</em>')}</h1>
        <p class="pg-lead"><a class="pg-link" href="${at_('')}">${T('Á vefinn', 'To the site')} →</a></p></section>`;
      return;
    }
    document.title = `${name} — ${T('verk í úrvali', 'selected work')}`;
    if (window.TTC) TTC.count(scriptUrl(d), '/mappa/' + ID);

    const items = d.work && d.work.items || [];
    const works = (f.works || []).map(s => items.find(i => i && i.title && progSlug(i) === s)).filter(Boolean);
    const about = d.about || {}, c = d.contact || {};
    const bio = f.bio != null && String(f.bio).trim() ? f.bio : [about.lead, first(about.body)].filter(Boolean).join('\n\n');
    const photoOf = w => { const s = ((w.programme || {}).photos || []).filter(Boolean)[0]; return s ? (/^(https?:|data:|blob:|\/)/.test(s) ? s : at_(s)) : ''; };
    const work = (w, k) => {
      const page = hasPage(d, w), ph = photoOf(w), rv = revsOf(d, w)[0];
      const words = first(w.text) || first((w.programme || {}).text);
      const vid = w.video && window.TTC ? TTC.video(w.video) : null;
      return `<article class="fo-work">
        <p class="mono fo-work__k"><span>${String(k + 1).padStart(2, '0')}</span>${w.year ? `<span>${esc(w.year)}</span>` : ''}</p>
        <h2 class="fo-work__t">${page ? `<a href="${at_('verk/?v=' + encodeURIComponent(progSlug(w)))}">${rich(w.title)}</a>` : rich(w.title)}</h2>
        <p class="mono fo-work__m">${[w.role, w.place].filter(Boolean).map(esc).join(' · ')}</p>
        ${words ? `<div class="fo-work__x"><p>${rich(words).replace(/\n/g, '<br>')}</p></div>` : ''}
        ${vid ? `<div class="fo-work__v">${vid.file ? `<video src="${esc(vid.file)}" controls playsinline preload="metadata"></video>` : `<iframe src="${esc(vid.src)}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen title="${esc(plain(w.title))}"></iframe>`}</div>`
          : ph ? `<figure class="fo-work__p"><img src="${esc(ph)}" alt="" loading="lazy"></figure>` : ''}
        ${rv ? `<figure class="fo-work__r"><blockquote>${rich(rv.quote)}</blockquote><figcaption class="mono">— ${esc(rv.source || '')}</figcaption></figure>` : ''}
        ${page || w.link ? `<p class="fo-work__go">${page ? `<a class="pill" href="${at_('verk/?v=' + encodeURIComponent(progSlug(w)))}">${T('Meira um verkið', 'More about the work')} →</a>` : ''}${w.link ? `<a class="pg-link mono" href="${esc(w.link)}" target="_blank" rel="noopener">${T('Ytri hlekkur', 'External link')} ↗</a>` : ''}</p>` : ''}
      </article>`;
    };
    const cv = f.cv !== false && about.cv && scriptUrl(d);
    pg.innerHTML = `
      <section class="pg-cover fo-cover">
        <p class="mono pg-kicker"><span>${T('Verk í úrvali', 'Selected work')}</span>${f.to ? `<span>${T('Fyrir', 'For')} ${esc(f.to)}</span>` : ''}</p>
        <h1 class="pg-title">${esc(plain(h.first))} <em>${esc(plain(h.last))}</em></h1>
        <p class="pg-sub">${[h.role, h.place].filter(Boolean).map(esc).join(' · ')}</p>
      </section>
      ${String(f.note || '').trim() ? `<section class="pg-text fo-note">${paras(f.note)}</section>` : ''}
      ${works.length ? `<section class="fo-works">${works.map(work).join('')}</section>` : ''}
      ${f.about !== false && bio.trim() ? `<section class="fo-about"><h2 class="pg-h2">${T('Um <em>mig</em>', 'About <em>me</em>')}</h2>${paras(bio)}</section>` : ''}
      <section class="fo-end">
        <h2 class="pg-h2">${T('Hafðu <em>samband</em>', 'Get in <em>touch</em>')}</h2>
        <p class="fo-end__row">
          ${c.email ? `<a class="pill" href="#" data-mail="${mailKey(c.email)}">${T('Senda tölvupóst', 'Send an email')} →</a>` : ''}
          ${cv ? `<button class="pill pill--ghost" type="button" id="foCv"><i>${esc(about.cvLabel || T('Ferilskrá', 'CV'))}</i> ↓</button>` : ''}
          ${f.kit !== false ? `<a class="pg-link mono" href="${at_('ferilskra/')}${LANG === 'en' ? '?lang=en' : ''}" target="_blank" rel="noopener">${T('Ferilskrá', 'CV')} ↗</a>` : ''}
          <a class="pg-link mono" href="${at_('')}" target="_blank" rel="noopener">${esc(location.host || 'tinnatynes.com')} ↗</a>
        </p>
      </section>`;
    mail(); cvButton(); reveal();
  }

  // her address is never written in the page: put together only when someone means to use it
  function mail() {
    $$('a[data-mail]').forEach(a => {
      const arm = () => { if (!a.href.startsWith('mailto:')) a.href = 'mailto:' + mailOf(a.dataset.mail); };
      ['pointerover', 'focusin', 'touchstart'].forEach(ev => a.addEventListener(ev, arm, { passive: true }));
      a.addEventListener('click', arm);
    });
  }
  function cvButton() {
    const b = $('#foCv'); if (!b) return;
    b.addEventListener('click', async () => {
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
    });
  }
  function reveal() {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    $$('.pg-text p, .fo-work, .pg-h2, .fo-about p').forEach(el => io.observe(el));
  }

  if (PREVIEW) {
    addEventListener('message', e => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'tt:draft' || !e.data.data) return;
      if (e.data.m) ID = e.data.m;
      const y = scrollY; render(e.data.data); requestAnimationFrame(() => scrollTo(0, y));
    });
    parent.postMessage({ type: 'tt:ready' }, location.origin);
  } else {
    fetch(at_('data/site.json'), { cache: 'no-store' }).then(r => r.json()).then(render)
      .catch(() => { $('#pg').innerHTML = '<p class="pg-wait mono">Gat ekki opnað möppuna. / Could not open the portfolio.</p>'; });
  }
})();
