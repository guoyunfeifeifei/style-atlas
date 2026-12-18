import os, json, sys
from PIL import Image, ImageDraw, ImageFont, ImageStat

base = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
data_path = os.path.join(base, "data", "styles.final.json")
if not os.path.exists(data_path):
    data_path = os.path.join(base, "data", "styles.merged.json")
styles = json.load(open(data_path, encoding="utf-8"))
out = os.path.join(base, "review")
os.makedirs(out, exist_ok=True)

cols, rows = 4, 5
tw, th, label = 320, 220, 34
per = cols * rows
font = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 13)
fontb = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 14)

index = []
for si in range(0, len(styles), per):
    chunk = styles[si:si+per]
    sheet = Image.new("RGB", (cols*tw, rows*(th+label)), (18,18,16))
    d = ImageDraw.Draw(sheet)
    for j, s in enumerate(chunk):
        x = (j % cols) * tw
        y = (j // cols) * (th + label)
        img = None
        imgfile = (s.get("image") or {}).get("file")
        if imgfile and os.path.exists(os.path.join(base, imgfile)):
            try:
                img = Image.open(os.path.join(base, imgfile)).convert("RGB")
                img = img.resize((tw, th), Image.LANCZOS)
            except Exception:
                img = None
        if img is None:
            img = Image.new("RGB", (tw, th), (48,46,42))
            dd = ImageDraw.Draw(img)
            dd.text((14, 90), "NO IMAGE", font=fontb, fill=(190,180,160))
        sheet.paste(img, (x, y))
        d.rectangle([x, y+th, x+tw, y+th+label], fill=(24,24,21))
        name = s["en"]
        if len(name) > 38: name = name[:36] + "…"
        d.text((x+7, y+th+4), f'{s.get("_n","?")}  {name}', font=fontb, fill=(238,232,220))
        sub = (s.get("zh") or "") + "  ·  " + (s.get("domain") or "")
        d.text((x+7, y+th+19), sub[:44], font=font, fill=(150,142,128))
    fn = os.path.join(out, f"sheet-{si//per+1:03d}.jpg")
    sheet.save(fn, quality=82)
    index.append({"sheet": os.path.basename(fn), "from": si+1, "to": si+len(chunk)})
    if si//per < 3 or (si//per) % 10 == 0:
        print("wrote", fn)

json.dump(index, open(os.path.join(out, "index.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("sheets", len(index), "styles", len(styles))