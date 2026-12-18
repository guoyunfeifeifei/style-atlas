import os, sys, json
from PIL import Image

base = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
imgdir = os.path.join(base, "images")
before = after = 0
changed = 0
for fn in sorted(os.listdir(imgdir)):
    p = os.path.join(imgdir, fn)
    if not os.path.isfile(p): continue
    ext = os.path.splitext(fn)[1].lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"): continue
    size = os.path.getsize(p)
    before += size
    try:
        im = Image.open(p)
        im.load()
        w, h = im.size
        if max(w, h) > 600:
            im.thumbnail((600, 600), Image.LANCZOS)
        if ext in (".jpg", ".jpeg"):
            im = im.convert("RGB")
            im.save(p, "JPEG", quality=80, optimize=True, progressive=True)
        elif ext == ".png":
            if im.mode not in ("RGB", "RGBA", "P"):
                im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
            im.save(p, "PNG", optimize=True)
        elif ext == ".webp":
            im.save(p, "WEBP", quality=82, method=4)
        changed += 1
    except Exception as e:
        print("skip", fn, e)
        continue
    after += os.path.getsize(p)
print(json.dumps({"files": changed, "before_mb": round(before/1048576,1), "after_mb": round(after/1048576,1), "saved_mb": round((before-after)/1048576,1)}, indent=2))