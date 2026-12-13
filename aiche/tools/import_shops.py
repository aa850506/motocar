#!/usr/bin/env python3
"""把經濟部「公司登記／商業登記（依營業項目別）」的 CSV 轉成愛車入庫可以匯入的 shops.csv。

用法：
    python3 import_shops.py 下載的檔案1.csv [下載的檔案2.csv ...]
會在同一個資料夾產生 shops.csv（只留台北市、新北市，且狀態為核准／營業中的店家），
再到 Supabase → Table Editor → shops → Insert → Import data from CSV 匯入。

資料來源（政府資料開放平臺，免費）：
  - 公司登記(依營業項目別)-機車零售業
  - 商業登記(依營業項目別)-汽、機車零件配備零售業
  以及其他和機車修理有關的營業項目。
"""
import csv
import re
import sys
from pathlib import Path

CITIES = ("臺北市", "台北市", "新北市")
NAME_COLS = ("商業名稱", "公司名稱")
ADDR_COLS = ("商業地址", "公司地址", "公司所在地")
STATUS_COLS = ("登記狀態", "公司狀態", "現況")
OK_STATUS = ("核准", "營業")


def pick(row: dict, cols: tuple[str, ...]) -> str:
    for c in cols:
        for k, v in row.items():
            if k and k.strip().lstrip("﻿") == c and v:
                return v.strip()
    return ""


def read_rows(path: Path):
    for enc in ("utf-8-sig", "big5", "cp950"):
        try:
            with path.open(encoding=enc, newline="") as f:
                return list(csv.DictReader(f))
        except UnicodeDecodeError:
            continue
    raise SystemExit(f"讀不懂這個檔案的編碼：{path}")


def main(paths: list[str]) -> None:
    if not paths:
        raise SystemExit(__doc__)
    seen, out = set(), []
    for p in paths:
        for row in read_rows(Path(p)):
            name, addr = pick(row, NAME_COLS), pick(row, ADDR_COLS)
            status = pick(row, STATUS_COLS)
            if not name or not addr.startswith(CITIES):
                continue
            if status and not any(s in status for s in OK_STATUS):
                continue
            key = (name, addr)
            if key in seen:
                continue
            seen.add(key)
            m = re.search(r"市(.{1,3}?)區", addr)
            area = m.group(1) if m else ""
            short = re.sub(r"^(臺北市|台北市|新北市).{1,3}?區", "", addr)
            out.append({"name": name, "area": area, "address": short, "brands": "{}", "phone": ""})
    dest = Path(paths[0]).with_name("shops.csv")
    with dest.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["name", "area", "address", "brands", "phone"])
        w.writeheader()
        w.writerows(out)
    print(f"完成：{len(out)} 間店家 → {dest}")


if __name__ == "__main__":
    main(sys.argv[1:])
