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
