# Tinna Tynes

Vefsíða Tinnu — jólagjöf 2026.

- **Síðan:** https://gunnitynes.github.io/tinna-tynes/
- **Stjórnborð:** https://gunnitynes.github.io/tinna-tynes/admin/

## Fyrir Tinnu

Allt á síðunni — texti, myndir, litir, letur, röð kafla — er breytt í **stjórnborðinu**. Breytingarnar sjást strax í forskoðuninni hægra megin og fara í loftið þegar þú ýtir á **Birta** (síðan uppfærist eftir u.þ.b. mínútu). Allar fyrri útgáfur eru geymdar undir **Saga**, svo það er ekki hægt að skemma neitt.

Til að birta þarf GitHub-lykil einu sinni á hverju tæki — leiðbeiningar eru á innskráningarsíðu stjórnborðsins.

Smá galdrar:
- `*stjörnur*` utan um orð í fyrirsögn skáletra það í áherslulitnum.
- Auð lína í meginmáli = ný efnisgrein.
- ⌘Z / ⇧⌘Z afturkalla og endurgera, ⌘S birtir.

## How it works (for whoever maintains it)

Static site on GitHub Pages, no build step.

- `data/site.json` — all content. `index.html` + `js/site.js` render it (GSAP + ScrollTrigger + SplitText, Lenis smooth scroll); The hero is all type: rows of the marquee words part like a curtain around the name, then `hero.line` rises one word per line (each fitted to the same width) and lights up as it is read.
- `admin/` — editor. Loads `site.json` through the GitHub API, previews in an iframe (`/?preview`, drafts by `postMessage`), resizes pictures in the browser (≤2400 px JPEG) and publishes everything as **one commit** via the git data API. The token is a fine-grained PAT (Contents: read & write on this repo only) kept in the browser's localStorage. Unpublished drafts survive reloads (localStorage + IndexedDB).
- The only pictures are the ones uploaded to Myndir (gallery); the rest of the site is type. The gallery section hides itself while empty.
- Search engines are kept out (`noindex`) until "Leyfa leitarvélum" is switched on in the admin.

Preview locally: `python3 -m http.server 8797` and open http://localhost:8797/.
