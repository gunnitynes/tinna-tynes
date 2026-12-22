# Tinna Tynes

Vefsíða Tinnu — jólagjöf 2026.

- **Síðan:** https://gunnitynes.github.io/tinna-tynes/
- **Stjórnborð:** https://gunnitynes.github.io/tinna-tynes/admin/

## Fyrir Tinnu

Allt á síðunni — texti, myndir, litir, letur, röð kafla — er breytt í **stjórnborðinu**. Breytingarnar sjást strax í forskoðuninni hægra megin og fara í loftið þegar þú ýtir á **Birta** (síðan uppfærist eftir u.þ.b. mínútu). Allar fyrri útgáfur eru geymdar undir **Saga**, svo það er ekki hægt að skemma neitt.

Innskráning er með lykilorði (tinnatynes.com/admin). Lykilorðið er sett undir Aðgangur, af einhverjum sem er skráður inn með GitHub-lykli.

Smá galdrar:
- `*stjörnur*` utan um orð í fyrirsögn skáletra það í áherslulitnum.
- Auð lína í meginmáli = ný efnisgrein.
- ⌘Z / ⇧⌘Z afturkalla og endurgera, ⌘S birtir.

## How it works (for whoever maintains it)

Static site on GitHub Pages, no build step.

- `data/site.json` — all content. `index.html` + `js/site.js` render it (GSAP + ScrollTrigger + SplitText, Lenis smooth scroll); The hero is a scroll-driven journey (`js/journey.js`, WebGL via three.js 0.170 from jsdelivr; words are painted once into canvas textures, the camera glides toward the scroll position each frame, real fog): a corridor whose walls, floor and ceiling are lines of the marquee words; the name hangs at the entrance, each word of `hero.line` hangs along the path, and a doorway with the first section's heading waits at the end. The corridor slowly turns as you travel.
- `admin/` — editor. Loads `site.json` through the GitHub API, previews in an iframe (`/?preview`, drafts by `postMessage`), resizes pictures in the browser (≤2400 px JPEG) and publishes everything as **one commit** via the git data API. The token is a fine-grained PAT (Contents: read & write on this repo only) kept in the browser's localStorage. Password sign-in: `admin/lock.json` holds that token encrypted with her password (PBKDF2-SHA256 600k → AES-256-GCM, all in the browser); set or change it under Aðgangur → Lykilorð. When the PAT expires, sign in with a new PAT and set the password again. Unpublished drafts survive reloads (localStorage + IndexedDB).
- The only pictures are the ones uploaded to Myndir (gallery); the rest of the site is type. The gallery section hides itself while empty.
- Search engines are kept out (`noindex`) until "Leyfa leitarvélum" is switched on in the admin.

Preview locally: `python3 -m http.server 8797` and open http://localhost:8797/.
- Speed: nothing on the first paint waits on Google. Fonts are self-hosted in `fonts/` (Fontsource, OFL; Latin subset, Cormorant holds only ð/Ð) and declared at the top of `css/site.css`. `index.html` starts `data/site.json`, `data/drive.json`, `data/events.json` and three.js in parallel from the `<head>`. `sw.js` serves only Baksviðs (/bak/) and Línur (/linur/), so they open offline; the public site runs without it (a sleeping service worker made returning visits about a second slower). Bump `VERSION` in `sw.js` to drop the copies it has kept.
- `.github/workflows/google-sync.yml` — once a day, around 05:17 (or "Run workflow" on the Actions tab; change the `cron` line for more often) runs `tools/google-sync/sync.mjs`: mirrors her Drive folder "Vefsíða — myndir" into `img/drive/<id>-{640,1280,2000}.webp` + `data/drive.json` (new pictures copied in, removed ones taken off, captions from file names) and saves her upcoming shows to `data/events.json`. If Google errors, nothing changes. The site shows the shows from that copy, then asks her script for the live list when idle. Scheduled workflows stop after 60 days without repo activity; re-enable on the Actions tab.
- `google/` — the Google side: `Code.gs` (Apps Script web app on Tinna's account: upcoming shows from her "Sýningar" calendar, contact form → Gmail + Sheet) and `LEIÐBEININGAR.md` (setup in Icelandic, plus the Porkbun DNS records for tinnatynes.com). The booking section embeds a Google Calendar appointment schedule. All three stay hidden until their link is set in the admin's Google tab.
- Work pages: `verk/?v=slug` (same `js/programme.js`, work mode). A Verk row opens its page when the work has text, photos, credits, video, reviews or a programme (`page: false` turns it off).
- Her own chapters (`chapters[]` + a `k-…` entry in `sections`): text, image, statement, list, video and audio (own files go to `audio/`, max 20 MB; SoundCloud/Spotify embed). `from: 'YYYY-MM-DD'` on a chapter or work item hides it until that day (the admin preview shows it).
- Calm mode: `?calm=1` / the footer switch (kept in localStorage `tt.calm`), or the device's reduced-motion setting: no corridor, no scroll animation.
- `?a=past` on the script lists ended shows; the Verk tab in the admin offers them as new works (`work.dismissed` = ones she ignored).
- Asset links carry `?v=…`: bump it whenever CSS/JS changes.
- Links into the front page (`/#events`, `/#contact`, `/#verk-slug`) go straight to the place, without the corridor (`arrive()` in `js/site.js`). `/verk/?v=slug` of a work without its own page leads to its panel there.
- `404.html` — GitHub Pages shows it for every missing address, so its paths start at the root.
- Script excerpt: `work.items[].script {on, text, note}` → "Úr handritinu" on the work's page, read by Baksviðs' parser (`js/baksvid/fountain.js`). The text is public in `site.json`.
- The corridor follows a show: `work.items[].corridor {on, words, weeks}`; dates from `data/events.json`. Off unless switched on.
- Credits: `credits[].link` (https or `@instagram`). Booking: Icelandic public holidays are closed (`TTC.holiday` in `js/common.js`) unless `booking.holidays` is false.
