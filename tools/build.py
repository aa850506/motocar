"""Regenerate bikes.js from bikes.json (+ sold.json). Run: python3 tools/build.py

- Makes a small cover thumbnail (photos/<id>/t.jpg, 480px) for each bike so the
  list loads fast on phones. The full photos are still used in the detail view.
- sold.json is the "recently sold" list shown under the stock grid.
"""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
bikes = json.loads((root / "bikes.json").read_text(encoding="utf-8"))
sold_file = root / "sold.json"
sold = json.loads(sold_file.read_text(encoding="utf-8")) if sold_file.exists() else []

try:
    from PIL import Image
except ImportError:  # thumbnails are optional
    Image = None

img = {}
for b in bikes:
    b["photos"] = [p for p in b.get("photos", []) if (root / p).exists()]
    for p in b["photos"]:
        img[p] = p
    b.pop("thumb", None)
    if b["photos"] and Image:
        src = root / b["photos"][0]
        th = src.parent / "t.jpg"
        if not th.exists() or th.stat().st_mtime < src.stat().st_mtime:
            im = Image.open(src).convert("RGB")
            im.thumbnail((480, 480))
            im.save(th, quality=74)
        b["thumb"] = str(th.relative_to(root)).replace("\\", "/")
sold = [s for s in sold if (root / s.get("thumb", "")).exists()]
data = json.dumps({"img": img, "bikes": bikes, "sold": sold}, ensure_ascii=False).replace("<", "\\u003c")
(root / "bikes.js").write_text("window.__STOCK__=" + data + ";\n", encoding="utf-8")
print(f"{len(bikes)} bikes, {len(img)} photos, {len(sold)} sold")

# deal photos (成交照): photos/deals/*.jpg, newest file name first
deals = sorted((p.relative_to(root).as_posix() for p in (root / "photos" / "deals").glob("*.jpg")), reverse=True)
cnt = root / "photos" / "deals" / "count.txt"  # 成交台數（從 115 銷售表算，往下取整）
n = int(cnt.read_text().strip()) if cnt.exists() else 0
(root / "deals.js").write_text("window.__DEALS__=" + json.dumps(deals) + ";window.__DEALS_N__=" + str(n) + ";\n", encoding="utf-8")
print(f"{len(deals)} deal photos")

# cache-busting: point index.html at the current version of bikes.js / rates.js
import hashlib, re
html = (root / "index.html").read_text(encoding="utf-8")
for name in ("bikes.js", "deals.js", "rates.js"):
    v = hashlib.md5((root / name).read_bytes()).hexdigest()[:10]
    html = re.sub(r'<script src="' + re.escape(name) + r'(\?v=[0-9a-f]+)?"></script>', f'<script src="{name}?v={v}"></script>', html)
(root / "index.html").write_text(html, encoding="utf-8")
print("index.html now loads", ", ".join(re.findall(r'<script src="([^"]+)"', html)))
