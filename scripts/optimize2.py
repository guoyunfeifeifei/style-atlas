import os, sys, json, glob
from PIL import Image

base = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
final_path = os.path.join(base, "data", "styles.final.json")
styles = json.load(open(final_path, encoding="utf-8"))
imgdir = os.path.join(base, "images")
used = set()
before = after = 0
converted = 0
changed = 0

for s in styles:
    f = (s.get("image") or {}).get("file")
    if not f:
        continue
    p = os.path.join(base, f.replace("/", os.sep))
    if not os.path.exists(p):
        continue
    used.add(os.path.basename(p))
    before += os.path.getsize(p)
    try:
        im = Image.open(p)
        im.load()
        has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
        if max(im.size) > 560:
            im.thumbnail((560, 560), Image.LANCZOS)
        ext = os.path.splitext(p)[1].lower()
        if ext != ".png" or not has_alpha:
            newp = os.path.splitext(p)[0] + ".jpg"
            im.convert("RGB").save(newp, "JPEG", quality=79, optimize=True, progressive=True)
            if newp != p:
                os.remove(p)
                rel = "images/" + os.path.basename(newp)
                s["image"]["file"] = rel
                s["image"]["thumb"] = rel
                converted += 1
            p = newp
        else:
            im.save(p, "PNG", optimize=True)
        changed += 1
        after += os.path.getsize(p)
    except Exception as e:
        print("skip", os.path.basename(p), e)

json.dump(styles, open(final_path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

# rebuild used set from the updated styles before pruning
used = set()
for s in styles:
    f = (s.get("image") or {}).get("file")
    if f:
        used.add(os.path.basename(f.replace("/", os.sep)))

# remove orphan files
orphans = 0
orphan_bytes = 0
for fn in os.listdir(imgdir):
    fp = os.path.join(imgdir, fn)
    if os.path.isfile(fp) and fn not in used:
        orphan_bytes += os.path.getsize(fp)
        os.remove(fp)
        orphans += 1

print(json.dumps({
    "processed": changed,
    "png_to_jpg": converted,
    "mb_before": round(before/1048576, 1),
    "mb_after": round(after/1048576, 1),
    "saved_mb": round((before-after)/1048576, 1),
    "orphans_removed": orphans,
    "orphan_mb": round(orphan_bytes/1048576, 1)
}, indent=2))