/* Ferilskrá — a one-page CV, put together from the site's own data plus the CV-only parts (education,
   skills, languages, other experience) written in the admin's "Ferilskrá" tab. Prints to an A4 PDF.
   Nothing to keep up twice: a work added to the site is on the CV the moment it is published.
   ?preview = the admin's live preview (drafts by postMessage). */
(function () {
  const $ = s => document.querySelector(s);
  const Q = new URLSearchParams(location.search);
  const PREVIEW = Q.has('preview');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rich = s => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const plain = s => String(s ?? '').replace(/\*/g, '');
  const firstPara = s => String(s || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)[0] || '';
  const yearOf = s => { const m = String(s || '').match(/\d{4}/g); return m ? Math.max(...m.map(Number)) + (/[–-]\s*$/.test(String(s)) ? .5 : 0) : 0; };
  let LANG = 'is';
  const T = (is, en) => LANG === 'en' ? en : is;
  let counted = false;

  function render(d, force) {
    LANG = force || (window.TTC ? TTC.pickLang(d) : 'is');
    if (window.TTC) d = TTC.localize(d, LANG);
    document.documentElement.lang = LANG;
    const hero = d.hero || {}, a = d.about || {}, c = d.contact || {}, w = d.work || {}, r = d.reviews || {}, cv = d.cv || {};
    const name = [hero.first, hero.last].filter(Boolean).join(' ') || 'Tinna Tynes';
    document.title = T('Ferilskrá', 'CV') + ' — ' + name;
    $('#kitHome').textContent = T('← Á vefinn', '← To the site');
    $('#kitNote').textContent = T('Ferilskrá · A4', 'CV · A4');
    $('#kitPrint').textContent = T('Vista sem PDF ↓', 'Save as PDF ↓');

    // what she has done: the works on the site (unless switched off) and the things only the CV needs
    const fromSite = cv.works === false ? [] : (w.items || []).filter(x => x && x.title && !x.hidden && x.cv !== false);
    const jobs = [...fromSite, ...(cv.extra || []).filter(x => x && x.title)]
      .map((x, i) => ({ x, i, y: yearOf(x.year) })).sort((p, q) => q.y - p.y || p.i - q.i).map(p => p.x);
    const edu = (cv.education || []).filter(x => x && (x.title || x.place));
    const skills = (cv.skills || []).map(s => s && s.text).filter(Boolean);
    const langs = (cv.languages || []).filter(x => x && x.name);
    const quotes = cv.quotes === false ? [] : (r.items || []).filter(x => x && x.quote).slice(0, 2);
    const links = (c.links || []).filter(l => l && l.url);
    const site = /tinnatynes\.com$/.test(location.host) ? location.host : 'tinnatynes.com';
    const profile = cv.profile || [a.lead, firstPara(a.body)].filter(Boolean).join(' ');
    const photo = cv.photo ? `<figure class="cv__photo"><img src="../${esc(cv.photo)}" alt="${esc(name)}"></figure>` : '';
    const short = u => String(u).replace(/^(mailto:|https?:\/\/(www\.)?)/, '').replace(/\/$/, '');
    const side = (title, body) => body ? `<section class="cv__side"><h2 class="mono">${esc(title)}</h2>${body}</section>` : '';

    $('#kit').innerHTML = `
      <article class="kp cv">
        <header class="cv__head">
          ${photo}
          <div class="cv__id">
            <p class="kp__kicker mono">${esc(T('Ferilskrá', 'Curriculum vitae'))}</p>
            <h1 class="kp__name">${esc(hero.first || '')} <em>${esc(hero.last || '')}</em></h1>
            <p class="cv__role">${esc([cv.title || hero.role, hero.place].filter(Boolean).join(' · '))}</p>
          </div>
          <ul class="cv__contact mono">
            ${c.email ? `<li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>` : ''}
            ${c.phone ? `<li><a href="tel:${esc(String(c.phone).replace(/\s/g, ''))}">${esc(c.phone)}</a></li>` : ''}
            <li><a href="https://${esc(site)}/">${esc(site)}</a></li>
            ${links.map(l => `<li><a href="${esc(l.url)}">${esc(short(l.url))}</a></li>`).join('')}
          </ul>
        </header>

        ${profile ? `<p class="cv__profile">${rich(profile)}</p>` : ''}

        <div class="cv__cols">
          <div class="cv__main">
            ${jobs.length ? `<section class="cv__block">
              <h2 class="mono">${esc(cv.worksHeading || T('Verk og reynsla', 'Work and experience'))}</h2>
              <ol class="cv__list">${jobs.map(x => `<li><span class="mono">${esc(x.year || '')}</span><div><b>${rich(x.title)}</b>${x.role || x.place ? `<p>${esc([x.role, x.place].filter(Boolean).join(' — '))}</p>` : ''}</div></li>`).join('')}</ol>
            </section>` : ''}
            ${quotes.length ? `<section class="cv__block">
              <h2 class="mono">${esc(T('Úr umsögnum', 'From reviews'))}</h2>
              <div class="cv__quotes">${quotes.map(q => `<blockquote><p>“${rich(q.quote)}”</p><cite class="mono">${esc([q.source, q.work].filter(Boolean).join(' · '))}</cite></blockquote>`).join('')}</div>
            </section>` : ''}
          </div>
          <aside class="cv__aside">
            ${side(T('Menntun', 'Education'), edu.length ? `<ol class="cv__edu">${edu.map(x => `<li><span class="mono">${esc(x.year || '')}</span><b>${rich(x.title || x.place)}</b>${x.title && x.place ? `<p>${esc(x.place)}</p>` : ''}</li>`).join('')}</ol>` : '')}
            ${side(T('Hæfni', 'Skills'), skills.length ? `<ul class="cv__tags">${skills.map(s => `<li>${rich(s)}</li>`).join('')}</ul>` : '')}
            ${side(T('Tungumál', 'Languages'), langs.length ? `<ul class="cv__langs">${langs.map(l => `<li><b>${esc(l.name)}</b>${l.level ? `<span>${esc(l.level)}</span>` : ''}</li>`).join('')}</ul>` : '')}
            ${side(T('Annað', 'Other'), cv.other ? `<p class="cv__other">${rich(cv.other).replace(/\n/g, '<br>')}</p>` : '')}
          </aside>
        </div>
        <footer class="cv__foot mono">${esc(site)}/${LANG === 'en' ? 'ferilskra/?lang=en' : 'ferilskra/'}</footer>
      </article>`;
    // print once the pictures are in, so the PDF is never missing one
    $('#kitPrint').onclick = () => Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))).then(() => print());
    if (window.TTC && !PREVIEW && !counted) { counted = true; TTC.count(scriptUrl(d), '/ferilskra'); }
  }
  const scriptUrl = d => { const u = ((d.google || {}).script || '').trim(); return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) ? u : ''; };
  const fail = () => { $('#kit').innerHTML = '<p class="kit-wait mono">Tókst ekki að opna.</p>'; };

  if (PREVIEW) {
    addEventListener('message', e => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'tt:draft' || !e.data.data) return;
      const y = scrollY; try { render(e.data.data, e.data.lang === 'en' ? 'en' : 'is'); } catch { fail(); } requestAnimationFrame(() => scrollTo(0, y));
    });
    parent.postMessage({ type: 'tt:ready' }, location.origin);
  } else {
    fetch('../data/site.json', { cache: 'no-cache' }).then(r => r.json()).then(render).catch(fail);
  }
})();
