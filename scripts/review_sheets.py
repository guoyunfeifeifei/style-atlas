import os, json, random, sys
from PIL import Image, ImageDraw, ImageFont

base = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
styles = json.load(open(os.path.join(base, "data", "styles.final.json"), encoding="utf-8"))
out = os.path.join(base, "review")
os.makedirs(out, exist_ok=True)
font = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 12)
fontb = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 13)

KEY = ["impressionism","ukiyo-e","art nouveau","bauhaus","cyberpunk","pixel art","low-poly","cel shading","baroque","surrealism","vaporwave","anime","stop motion","film noir","brutalism","art deco","watercolour","oil paint","isometric","gothic art","chinese ink wash","photorealism","minimalism","steampunk","solarpunk","afrofuturism","fauvism","cubism","constructivism","pop art","memphis","y2k","cottagecore","dark academia","studio ghibli","pixar","claymation","rotoscoping","manga","comic book"]

def pick(indices, name, cols=4, rows=5, tw=340, th=235):
    sel = [styles[i] for i in indices]
    label = 36
    sheet = Image.new("RGB", (cols*tw, rows*(th+label)), (18,18,16))
    d = ImageDraw.Draw(sheet)
    for j, s in enumerate(sel):
        x = (j % cols) * tw; y = (j // cols) * (th + label)
        im = None
        f = (s.get("image") or {}).get("file")
        if f and os.path.exists(os.path.join(base, f)):
            try:
                im = Image.open(os.path.join(base, f)).convert("RGB")
                im.thumbnail((tw, th), Image.LANCZOS)
                canvas = Image.new("RGB", (tw, th), (28,27,24))
                canvas.paste(im, ((tw-im.width)//2, (th-im.height)//2))
                im = canvas
            except Exception:
                im = None
        if im is None:
            im = Image.new("RGB", (tw, th), (58,54,48))
            ImageDraw.Draw(im).text((12, 100), "NO IMAGE", font=fontb, fill=(210,200,180))
        sheet.paste(im, (x, y))
        d.rectangle([x, y+th, x+tw, y+th+label], fill=(24,24,21))
        name_txt = s["en"][:40]
        d.text((x+6, y+th+4), name_txt, font=fontb, fill=(240,234,222))
        d.text((x+6, y+th+19), (s.get("zh") or "")[:20] + "  ·  " + s.get("domain",""), font=font, fill=(150,142,128))
    fn = os.path.join(out, name + ".jpg")
    sheet.save(fn, quality=85)
    print("wrote", fn)

by_en = {}
for i, s in enumerate(styles):
    by_en.setdefault(s["en"].lower(), []).append(i)

# 1. key styles
idx = []
for k in KEY:
    for i, s in enumerate(styles):
        if s["en"].lower() == k or s["en"].lower().startswith(k):
            idx.append(i); break
pick(idx[:40], "sheet-key")

# 2. random sample with images
random.seed(7)
withimg = [i for i, s in enumerate(styles) if (s.get("image") or {}).get("file")]
pick(random.sample(withimg, min(40, len(withimg))), "sheet-random")
pick(random.sample(withimg, min(40, len(withimg))), "sheet-random2")

# 3. per-domain samples
for dom in ["game","animation","aesthetic","video","digital","design"]:
    ids = [i for i, s in enumerate(styles) if s["domain"] == dom and (s.get("image") or {}).get("file")]
    if len(ids) >= 20:
        pick(random.sample(ids, 20), "sheet-" + dom)