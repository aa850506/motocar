"""Regenerate bikes.js from bikes.json. Run: python3 tools/build.py"""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
bikes = json.loads((root / "bikes.json").read_text(encoding="utf-8"))
img = {}
for b in bikes:
    b["photos"] = [p for p in b.get("photos", []) if (root / p).exists()]
    for p in b["photos"]:
        img[p] = p
data = json.dumps({"img": img, "bikes": bikes}, ensure_ascii=False).replace("<", "\\u003c")
(root / "bikes.js").write_text("window.__STOCK__=" + data + ";\n", encoding="utf-8")
print(f"{len(bikes)} bikes, {len(img)} photos")

# cache-busting: point index.html at the current version of bikes.js / rates.js
import hashlib, re
html = (root / "index.html").read_text(encoding="utf-8")
for name in ("bikes.js", "rates.js"):
    v = hashlib.md5((root / name).read_bytes()).hexdigest()[:10]
    html = re.sub(r'<script src="' + re.escape(name) + r'(\?v=[0-9a-f]+)?"></script>', f'<script src="{name}?v={v}"></script>', html)
(root / "index.html").write_text(html, encoding="utf-8")
print("index.html now loads", ", ".join(re.findall(r'<script src="([^"]+)"', html)))
