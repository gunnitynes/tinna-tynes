"""Tinna Tynes — a page and a share picture for each work, and one for the portfolios.

Links to a work's page shared in Messenger, Instagram, e-mail or Slack show a card. Those apps
read the page's HTML without running its code, so every work needs its own small HTML file
with its own picture: verk/<slug>/index.html + img/share/<slug>.jpg. The page itself is the
same as verk/?v=<slug> (js/programme.js reads the slug from <html data-work>).

Runs in a GitHub job whenever site.json changes (.github/workflows/share.yml), and by hand:
    python3 tools/share/make.py
Needs: pillow, fonttools, brotli. Only touches files it made (marked MADE below)."""
import hashlib, io, json, os, re, shutil, sys, unicodedata, urllib.request
from datetime import datetime, timezone
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MADE = '<!-- made by tools/share/make.py: do not edit, it is made again from site.json -->'
W, H = 1200, 630


def path(*p): return os.path.join(ROOT, *p)


# ---------- the site's type, from its own woff2 files ----------
_ttf = {}
def font(name, size):
    if name not in _ttf:
        from fontTools.ttLib import TTFont
        f = TTFont(path('fonts', name + '.woff2')); f.flavor = None
        b = io.BytesIO(); f.save(b); _ttf[name] = b.getvalue()
    return ImageFont.truetype(io.BytesIO(_ttf[name]), size)


def faces(size, italic=False):
    # Instrument Serif has no ð/Ð: the site borrows them from Cormorant, and so does the card
    main = font('instrument-serif-italic' if italic else 'instrument-serif', size)
    eth = font('cormorant-eth-italic' if italic else 'cormorant-eth', size)
    return main, eth


def runs(text):
    """*starred* words are italic in the accent colour, like on the site"""
    out = []
    for k, part in enumerate(re.split(r'\*', text)):
        if part: out.append((part, k % 2 == 1))
    return out


def measure(d, text, size, italic):
    main, eth = faces(size, italic)
    return sum(d.textlength(seg, font=eth if seg in ('ð', 'Ð') else main) for seg in re.split(r'([ðÐ])', text) if seg)


def draw_text(d, x, y, text, size, italic, fill):
    main, eth = faces(size, italic)
    for seg in re.split(r'([ðÐ])', text):   # whole stretches at once keep the font's own spacing
        if not seg: continue
        f = eth if seg in ('ð', 'Ð') else main
        d.text((x, y), seg, font=f, fill=fill, anchor='ls')
        x += d.textlength(seg, font=f)
    return x


def wrap(d, title, size, maxw):
    """lines of (text, italic) runs, broken at spaces"""
    words = []
    for part, it in runs(title):
        for k, w in enumerate(re.split(r'(\s+)', part)):
            if w: words.append((w, it))
    lines, cur, cw = [], [], 0
    for w, it in words:
        ww = measure(d, w, size, it)
        if w.isspace():
            if cur: cur.append((w, it)); cw += ww
            continue
        if cur and cw + ww > maxw:
            while cur and cur[-1][0].isspace(): cw -= measure(d, cur.pop()[0], size, it)
            lines.append(cur); cur, cw = [], 0
        cur.append((w, it)); cw += ww
    if cur: lines.append(cur)
    return lines


def hexrgb(h, alt):
    h = (h or alt).lstrip('#')
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    try: return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    except ValueError: return hexrgb(alt, alt)


def photo_of(src):
    if not src: return None
    try:
        if re.match(r'^https?:', src):
            req = urllib.request.Request(src, headers={'User-Agent': 'tinnatynes-share'})
            return Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=20).read())).convert('RGB')
        p = path(src.lstrip('/'))
        return Image.open(p).convert('RGB') if os.path.exists(p) else None
    except Exception as e:
        print('  (no picture:', src, e, ')'); return None


def glow(img, ink, accent):
    """the red light at the end of the corridor, and faint rays, as on the site's own card"""
    g = Image.new('RGB', (W, H), ink)
    blob = Image.new('L', (W, H), 0); ImageDraw.Draw(blob).ellipse((840 - 230, 315 - 230, 840 + 230, 315 + 230), fill=120)
    blob = blob.filter(ImageFilter.GaussianBlur(110))
    g = Image.composite(Image.new('RGB', (W, H), accent), g, blob)
    d = ImageDraw.Draw(g, 'RGBA')
    import math
    for k in range(28):
        a = k / 28 * 2 * math.pi
        d.line((840, 315, 840 + math.cos(a) * 1400, 315 + math.sin(a) * 1400), fill=(255, 255, 255, 9), width=1)
    img.paste(g)


def card(out, kicker, title, sub, theme, photo=None, foot='TINNATYNES.COM'):
    ink, paper, accent = hexrgb(theme.get('ink'), '#0c0a09'), hexrgb(theme.get('paper'), '#efe7dc'), hexrgb(theme.get('accent'), '#ff5a36')
    img = Image.new('RGB', (W, H), ink)
    if photo:
        # the picture fills the right side and fades into the dark behind the words
        pw = 700; r = max(pw / photo.width, H / photo.height)
        ph = photo.resize((max(pw, round(photo.width * r)), max(H, round(photo.height * r))), Image.LANCZOS)
        ph = ph.crop(((ph.width - pw) // 2, (ph.height - H) // 2, (ph.width - pw) // 2 + pw, (ph.height - H) // 2 + H))
        mask = Image.linear_gradient('L').rotate(90).resize((pw, H))   # dark at the left edge, full at the right
        mask = mask.point(lambda v: int(min(255, v * 1.25)))
        img.paste(Image.composite(ph, Image.new('RGB', (pw, H), ink), mask), (W - pw, 0))
        shade = Image.new('RGBA', (W, H), ink + (0,)); ImageDraw.Draw(shade).rectangle((0, 0, W, H), fill=ink + (40,))
        img = Image.alpha_composite(img.convert('RGBA'), shade).convert('RGB')
    else:
        glow(img, ink, accent)
    d = ImageDraw.Draw(img, 'RGBA')
    x0, maxw = 88, (560 if photo else 720)
    mono = font('jetbrains-mono', 22)
    spaced = lambda s: ' '.join(s.upper())
    d.text((x0, 112), spaced(kicker), font=mono, fill=accent, anchor='ls')
    # the title, as large as fits in three lines
    for size in (150, 132, 116, 102, 90, 78, 68, 60):
        lines = wrap(d, title, size, maxw)
        if len(lines) <= 3 and all(sum(measure(d, w, size, it) for w, it in ln) <= maxw for ln in lines): break
    lead = size * .98
    y = 300 - (len(lines) - 1) * lead / 2 + size * .32
    for ln in lines:
        x = x0
        for w, it in ln: x = draw_text(d, x, y, w, size, it, accent if it else paper)
        y += lead
    d.rectangle((x0, 498, x0 + 40, 500), fill=accent)
    if sub:
        s = spaced(sub); f = mono
        while d.textlength(s, font=f) > (W - 2 * x0 if not photo else 980) and f.size > 14: f = font('jetbrains-mono', f.size - 1)
        d.text((x0, 545), s, font=f, fill=paper, anchor='ls')
    d.text((x0, 584), spaced(foot), font=font('jetbrains-mono', 20), fill=tuple(int(paper[i] * .6 + ink[i] * .4) for i in range(3)), anchor='ls')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.save(out, 'JPEG', quality=86, optimize=True, progressive=True)


# ---------- the same rules as the site ----------
SLUG_MAP = {'þ': 'th', 'æ': 'ae', 'ð': 'd', 'ö': 'o', 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ý': 'y'}
def slug(s):
    s = str(s or '').lower().replace('*', '')
    s = ''.join(SLUG_MAP.get(c, c) for c in s)
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))
    return re.sub(r'^-+|-+$', '', re.sub(r'[^a-z0-9]+', '-', s))[:60]


def prog_slug(i): return ((i.get('programme') or {}).get('slug')) or slug(i.get('title'))
def plain(s): return str(s or '').replace('*', '')


def reviews_of(d, w):
    return [r for r in ((d.get('reviews') or {}).get('items') or []) if r and str(r.get('quote') or '').strip() and r.get('work') and slug(r['work']) == slug(w.get('title'))]


def has_page(d, w):
    p = w.get('programme') or {}
    return w.get('page') is not False and bool(str(w.get('text') or '').strip() or (p.get('photos') or []) or any(c and (c.get('role') or c.get('name')) for c in (p.get('credits') or []))
                                                or w.get('video') or ((w.get('script') or {}).get('on') is True and str((w.get('script') or {}).get('text') or '').strip()) or p.get('on') or reviews_of(d, w))


def shown(w):
    f = str(w.get('from') or '')[:10]
    if not f: return True
    try: return datetime.strptime(f, '%Y-%m-%d').replace(tzinfo=timezone.utc) <= datetime.now(timezone.utc)
    except ValueError: return True


def esc(s): return str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


def page(template, slug_, title, desc, image, site, name):
    h = template.replace('="../', '="../../')
    h = h.replace('<html lang="is">', f'<html lang="is" data-work="{esc(slug_)}">', 1)
    h = re.sub(r'<title>.*?</title>', f'<title>{esc(plain(title))} — {esc(name)}</title>', h, count=1)
    h = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{esc(desc)}">', h, count=1)
    h = re.sub(r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{esc(plain(title))} — {esc(name)}">\n<meta property="og:description" content="{esc(desc)}">\n<meta property="og:url" content="{site}/verk/{slug_}/">', h, count=1)
    h = re.sub(r'<meta property="og:image" content="[^"]*">', f'<meta property="og:image" content="{image}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">', h, count=1)
    return h.replace('<!doctype html>', '<!doctype html>\n' + MADE, 1)


def main():
    d = json.load(open(path('data', 'site.json'), encoding='utf-8'))
    site = 'https://' + open(path('CNAME')).read().strip() if os.path.exists(path('CNAME')) else ''
    hero, theme = d.get('hero') or {}, d.get('theme') or {}
    name = f"{plain(hero.get('first'))} {plain(hero.get('last'))}".strip() or 'Tinna Tynes'
    template = open(path('verk', 'index.html'), encoding='utf-8').read()
    keep = set()
    for w in ((d.get('work') or {}).get('items') or []):
        if not (w and w.get('title') and shown(w) and has_page(d, w)): continue
        s = prog_slug(w)
        if not s or s in keep: continue
        keep.add(s)
        photos = (w.get('programme') or {}).get('photos') or []
        kicker = ' · '.join(x for x in ['Verk', str(w.get('year') or '')] if x)
        sub = ' / '.join(x for x in [plain(w.get('role')), plain(w.get('place'))] if x)
        card(path('img', 'share', s + '.jpg'), kicker, str(w.get('title')), sub, theme, photo_of(photos[0] if photos else ''), foot=f'{name} · {site.replace("https://", "")}')
        desc = ' · '.join(x for x in [plain(w.get('role')), plain(w.get('place')), str(w.get('year') or '')] if x) or name
        v = hashlib.md5(open(path('img', 'share', s + '.jpg'), 'rb').read()).hexdigest()[:8]   # a new picture, a new address: apps keep old cards a long time
        os.makedirs(path('verk', s), exist_ok=True)
        open(path('verk', s, 'index.html'), 'w', encoding='utf-8').write(page(template, s, w['title'], desc, f'{site}/img/share/{s}.jpg?{v}', site, name))
        print('verk/' + s + '/')
    # the portfolios' card (mappa/): the same for every portfolio, so it says nothing about who it is for
    card(path('img', 'share', 'mappa.jpg'), 'Verk í úrvali', f"{plain(hero.get('first')) or 'Tinna'} *{plain(hero.get('last')) or 'Tynes'}*", ' / '.join(x for x in [plain(hero.get('role')), plain(hero.get('place'))] if x), theme, foot=site.replace('https://', ''))
    # works that no longer have a page: their made files go
    for e in os.listdir(path('verk')):
        f = path('verk', e, 'index.html')
        if e not in keep and os.path.isfile(f) and MADE in open(f, encoding='utf-8').read():
            shutil.rmtree(path('verk', e)); print('removed verk/' + e + '/')
            j = path('img', 'share', e + '.jpg')
            if os.path.exists(j): os.remove(j)


if __name__ == '__main__':
    main()
