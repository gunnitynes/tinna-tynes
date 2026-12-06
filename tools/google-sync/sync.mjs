// Copies what lives in Tinna's Google account into the repo, so visitors never wait on Google.
//
//   Drive folder "Vefsíða — myndir"  →  img/drive/<id>-<width>.webp  +  data/drive.json
//   Calendar "Sýningar" (upcoming)   →  data/events.json
//
// The Drive folder is mirrored: a new picture is copied in (three WebP sizes), a picture taken
// out of the folder is taken off the site. If Google doesn't answer, or answers with an error,
// nothing is changed. Run by .github/workflows/google-sync.yml once a day (or by hand).
// Locally: node tools/google-sync/sync.mjs   (needs `npm i sharp` somewhere node can find it)

import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.env.SITE_ROOT || process.cwd();
const DIR = 'img/drive';
const WIDTHS = [640, 1280, 2000];
const SCRIPT_RE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

const read = async (p, fallback) => { try { return JSON.parse(await fs.readFile(path.join(ROOT, p), 'utf8')); } catch { return fallback; } };
const write = (p, o) => fs.writeFile(path.join(ROOT, p), JSON.stringify(o, null, 2) + '\n');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const log = (...a) => console.log('[sync]', ...a);

async function getJson(url) {
  const r = await fetch(url, { redirect: 'follow', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

async function photos(script) {
  let j;
  try { j = await getJson(script + '?a=photos'); } catch (e) { log('photos: Google did not answer, nothing changed.', e.message); return; }
  if (!j || j.ok !== true || !Array.isArray(j.photos)) { log('photos: no list from Google, nothing changed.', j && j.error); return; }

  const before = await read('data/drive.json', { photos: [] });
  const known = new Map((before.photos || []).map(p => [p.id, p]));
  await fs.mkdir(path.join(ROOT, DIR), { recursive: true });

  const out = [];
  for (const p of j.photos) {
    const id = (/\/d\/([\w-]+)/.exec(p.src || '') || [])[1];
    if (!id) continue;
    const meta = { caption: p.caption || '', credit: p.credit || '' };
    const have = known.get(id);
    const files = WIDTHS.map(w => `${DIR}/${id}-${w}.webp`);
    const onDisk = (await Promise.all(files.map(f => fs.access(path.join(ROOT, f)).then(() => true, () => false)))).every(Boolean);
    if (have && onDisk) { out.push({ ...have, ...meta }); continue; }   // already here: only the name (caption) may have changed

    try {
      const r = await fetch(`https://lh3.googleusercontent.com/d/${id}=w2400`, { redirect: 'follow', signal: AbortSignal.timeout(90000) });
      const type = r.headers.get('content-type') || '';
      if (!r.ok || !type.startsWith('image/')) throw new Error(`${r.status} ${type}`);
      const buf = Buffer.from(await r.arrayBuffer());
      const img = sharp(buf, { failOn: 'none' }).rotate();          // turn phone pictures the right way up
      const { width, height } = await img.clone().toBuffer({ resolveWithObject: true }).then(x => x.info);
      const sizes = [];
      for (const w of WIDTHS) {
        const ww = Math.min(w, width);
        await img.clone().resize({ width: ww, withoutEnlargement: true }).webp({ quality: 78, effort: 5 }).toFile(path.join(ROOT, `${DIR}/${id}-${w}.webp`));
        sizes.push([`${DIR}/${id}-${w}.webp`, ww]);
      }
      const srcset = [...new Map(sizes.map(([f, w]) => [w, f])).entries()].map(([w, f]) => `${f} ${w}w`).join(', ');
      out.push({ id, src: `${DIR}/${id}-1280.webp`, full: `${DIR}/${id}-2000.webp`, srcset, w: width, h: height, ...meta });
      log('photos: copied in', id, meta.caption);
    } catch (e) {
      log('photos: could not copy', id, e.message);
      if (have && onDisk) out.push({ ...have, ...meta });
    }
  }

  // mirror: pictures no longer in her folder leave the site
  const keep = new Set(out.map(p => p.id));
  for (const f of await fs.readdir(path.join(ROOT, DIR))) {
    const id = f.replace(/-\d+\.webp$/, '');
    if (/\.webp$/.test(f) && !keep.has(id)) { await fs.unlink(path.join(ROOT, DIR, f)); log('photos: removed', f); }
  }
  if (!same(before.photos, out)) { await write('data/drive.json', { photos: out }); log(`photos: ${out.length} in the gallery list.`); }
  else log('photos: no change.');
}

async function events(script) {
  let j;
  try { j = await getJson(script + '?a=events'); } catch (e) { log('events: Google did not answer, nothing changed.', e.message); return; }
  if (!j || j.ok !== true || !Array.isArray(j.events)) { log('events: no list from Google, nothing changed.', j && j.error); return; }
  const before = await read('data/events.json', null);
  if (before && same(before.events, j.events)) { log('events: no change.'); return; }
  await write('data/events.json', { updated: new Date().toISOString(), events: j.events });
  log(`events: ${j.events.length} saved.`);
}

const site = await read('data/site.json', {});
const script = ((site.google || {}).script || '').trim();
if (!SCRIPT_RE.test(script)) { log('No Google link in data/site.json yet; nothing to do.'); process.exit(0); }
await photos(script);
await events(script);
