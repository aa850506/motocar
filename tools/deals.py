"""Add 成交照 to the website. Usage: python3 tools/deals.py <folder with photos>
Each photo is shrunk to 600px (JPEG q65), duplicates are skipped, and files are
named by date taken / file time so the newest show first. Then run tools/build.py."""
import sys, pathlib, hashlib, datetime
from PIL import Image, ImageOps
root = pathlib.Path(__file__).resolve().parent.parent
out = root / "photos" / "deals"; out.mkdir(parents=True, exist_ok=True)
seen = {p.stem.split("_")[-1] for p in out.glob("*.jpg")}
n = 0
for f in sorted(pathlib.Path(sys.argv[1]).rglob("*")):
    if f.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp"): continue
    h = hashlib.md5(f.read_bytes()).hexdigest()[:10]
    if h in seen: continue
    im = ImageOps.exif_transpose(Image.open(f)).convert("RGB")
    when = datetime.datetime.fromtimestamp(f.stat().st_mtime)
    try:
        dt = im.getexif().get(306) or Image.open(f).getexif().get(306)
        if dt: when = datetime.datetime.strptime(dt, "%Y:%m:%d %H:%M:%S")
    except Exception: pass
    im.thumbnail((600, 600))
    im.save(out / f"{when:%Y%m%d%H%M%S}_{h}.jpg", quality=65, optimize=True)
    seen.add(h); n += 1
print(f"added {n} deal photos, total {len(list(out.glob('*.jpg')))}")
