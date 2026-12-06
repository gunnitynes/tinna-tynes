/* Kynning — a one- or two-page press kit, put together from the site's own data, ready to print as a PDF.
   Nothing to keep up: change the site in the admin and this page follows. */
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rich = s => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const plain = s => String(s ?? '').replace(/\*/g, '');
  const paras = s => String(s || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${rich(p).replace(/\n/g, '<br>')}</p>`).join('');
  let LANG = 'is';
  const T = (is, en) => LANG === 'en' ? en : is;

  function render(d, drive) {
    LANG = window.TTC ? TTC.pickLang(d) : 'is';
    if (window.TTC) d = TTC.localize(d, LANG);
    document.documentElement.lang = LANG;
    const hero = d.hero || {}, a = d.about || {}, c = d.contact || {}, w = d.work || {}, r = d.reviews || {};
    const name = [hero.first, hero.last].filter(Boolean).join(' ') || 'Tinna Tynes';
    document.title = T('Kynning', 'Press kit') + ' — ' + name;
    $('#kitHome').textContent = T('← Á vefinn', '← To the site');
    $('#kitNote').textContent = T('Kynningarblað · A4', 'Press kit · A4');
    $('#kitPrint').textContent = T('Vista sem PDF ↓', 'Save as PDF ↓');

    const photos = [...((drive && drive.photos) || []), ...((d.gallery || {}).items || [])].filter(p => p && p.src).slice(0, 5);
    const lead = photos[0], more = photos.slice(1, 5);
    const works = (w.items || []).filter(x => x && x.title && !x.hidden);
    const quotes = (r.items || []).filter(x => x && x.quote).slice(0, 4);
    const links = (c.links || []).filter(l => l && l.url);
    const site = /tinnatynes\.com$/.test(location.host) ? location.host : 'tinnatynes.com';

    $('#kit').innerHTML = `
      <article class="kp">
        <header class="kp__head">
          <div>
            <p class="kp__kicker mono">${esc([hero.role, hero.place].filter(Boolean).join(' · '))}</p>
            <h1 class="kp__name">${esc(hero.first || '')} <em>${esc(hero.last || '')}</em></h1>
            ${hero.line ? `<p class="kp__line">${rich(hero.line)}</p>` : ''}
          </div>
          ${lead ? `<figure class="kp__lead"><img src="../${esc(lead.src)}" alt="${esc(plain(lead.caption || ''))}"></figure>` : ''}
        </header>

        <section class="kp__sec kp__about">
          <h2 class="mono">${esc(plain(a.heading || T('Um mig', 'About')))}</h2>
          <div>
            ${a.lead ? `<p class="kp__leadtxt">${rich(a.lead)}</p>` : ''}
            ${paras(a.body)}
            ${(a.facts || []).length ? `<dl class="kp__facts">${a.facts.filter(f => f && f.value).map(f => `<div><dt class="mono">${esc(f.label)}</dt><dd>${rich(f.value)}</dd></div>`).join('')}</dl>` : ''}
          </div>
        </section>

        ${works.length ? `<section class="kp__sec">
          <h2 class="mono">${esc(plain(w.heading || T('Verk', 'Work')))}</h2>
          <ol class="kp__works">${works.map(x => `<li><span class="mono">${esc(x.year || '')}</span><b>${rich(x.title)}</b><span>${esc([x.role, x.place].filter(Boolean).join(' — '))}</span></li>`).join('')}</ol>
        </section>` : ''}

        ${quotes.length ? `<section class="kp__sec">
          <h2 class="mono">${esc(plain(r.heading || T('Umsagnir', 'Reviews')))}</h2>
          <div class="kp__quotes">${quotes.map(q => `<blockquote><p>“${rich(q.quote)}”</p><cite class="mono">${esc([q.source, q.work].filter(Boolean).join(' · '))}</cite></blockquote>`).join('')}</div>
        </section>` : ''}

        ${more.length ? `<section class="kp__sec kp__photos">
          <h2 class="mono">${esc(plain((d.gallery || {}).heading || T('Myndir', 'Photos')))}</h2>
          <div class="kp__grid">${more.map(p => `<figure><img src="../${esc(p.src)}" alt="${esc(plain(p.caption || ''))}">${p.caption || p.credit ? `<figcaption class="mono">${esc(plain(p.caption || ''))}${p.credit ? ' · ' + esc(p.credit) : ''}</figcaption>` : ''}</figure>`).join('')}</div>
        </section>` : ''}

        <footer class="kp__sec kp__contact">
          <h2 class="mono">${esc(plain(c.heading || T('Samband', 'Contact')))}</h2>
          <div class="kp__cl">
            ${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}
            ${c.phone ? `<a href="tel:${esc(String(c.phone).replace(/\s/g, ''))}">${esc(c.phone)}</a>` : ''}
            ${links.map(l => { const short = String(l.url).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''); return `<a href="${esc(l.url)}">${l.label ? esc(l.label) + ' <span class="kp__url mono">' + esc(short) + '</span>' : esc(short)}</a>`; }).join('')}
            <a href="https://${esc(site)}/">${esc(site)}</a>
          </div>
        </footer>
      </article>`;
    // print once the pictures are in, so the PDF is never missing one
    $('#kitPrint').onclick = () => Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))).then(() => print());
    if (window.TTC) TTC.count(scriptUrl(d), '/kynning');
  }
  const scriptUrl = d => { const u = ((d.google || {}).script || '').trim(); return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) ? u : ''; };

  Promise.all([
    fetch('../data/site.json', { cache: 'no-cache' }).then(r => r.json()),
    fetch('../data/drive.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null),
  ]).then(([d, drive]) => render(d, drive)).catch(() => { $('#kit').innerHTML = '<p class="kit-wait mono">Tókst ekki að opna.</p>'; });
})();
