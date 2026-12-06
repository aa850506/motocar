"""Add English / Vietnamese text to every bike in bikes.json (field "i18n").
Run: python3 tools/i18n.py   (then python3 tools/build.py)
Unknown phrases are reported and left in Chinese, so add them to the tables below."""
import json, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
bikes = json.loads((root / "bikes.json").read_text(encoding="utf-8"))
missing = []

BRAND = {"三陽 SYM": "SYM", "光陽 KYMCO": "KYMCO", "山葉 YAMAHA": "YAMAHA",
         "PGO 摩特動力": "PGO", "台鈴 SUZUKI": "SUZUKI"}
COLOR = {
    "奶白": ("cream white", "trắng kem"), "橘色": ("orange", "cam"),
    "消光灰": ("matte grey", "xám nhám"), "消光灰綠": ("matte grey-green", "xanh xám nhám"),
    "消光綠": ("matte green", "xanh lá nhám"), "消光黑": ("matte black", "đen nhám"),
    "淺藍白": ("light blue & white", "xanh nhạt phối trắng"), "湖水藍": ("lake blue", "xanh ngọc"),
    "灰色": ("grey", "xám"), "白色": ("white", "trắng"),
    "白色／酒紅座墊": ("white / burgundy seat", "trắng / yên đỏ đô"),
    "白黑": ("white & black", "trắng đen"), "白／桃紅": ("white & pink", "trắng phối hồng"),
    "白／灰": ("white & grey", "trắng phối xám"), "粉紅": ("pink", "hồng"), "紅色": ("red", "đỏ"),
    "薄荷綠": ("mint green", "xanh bạc hà"), "藍色": ("blue", "xanh dương"),
    "銀白": ("silver white", "trắng bạc"), "黑白": ("black & white", "đen trắng"),
    "黑紅": ("black & red", "đen đỏ"), "黑色": ("black", "đen"),
}
MODEL = [  # (Chinese, English, Vietnamese) applied in order
    ("勁戰五代", "Cygnus-X Gen 5", "Cygnus-X đời 5"), ("勁戰四代", "Cygnus-X Gen 4", "Cygnus-X đời 4"),
    ("勁戰三代", "Cygnus-X Gen 3", "Cygnus-X đời 3"), ("勁戰二代", "Cygnus-X Gen 2", "Cygnus-X đời 2"),
    ("全新迪爵", "New Duke", "New Duke"), ("迪爵 DUKE", "DUKE", "DUKE"),
    ("改裝車", "(modified)", "(đã độ)"),
]

def model(m, i):
    for row in MODEL:
        m = m.replace(row[0], row[i])
    if re.search(r"[一-鿿]", m):
        missing.append("model: " + m)
    return m

def fmtkm(n, vi):
    s = f"{n:,}"
    return s.replace(",", ".") if vi else s

SENT = {
    "車身輕巧、座高親民，女生或新手都好上手，日常通勤代步很方便。": (
        "A light body and friendly seat height make it easy for women and new riders, and it is very handy for daily commuting.",
        "Thân xe nhẹ, yên thấp vừa tầm, nữ giới hay người mới tập đều dễ điều khiển, đi làm đi học hằng ngày rất tiện."),
    "運動化外型、動力表現好，平日通勤、假日出遊都適合。": (
        "Sporty styling and strong performance, great for weekday commutes and weekend rides.",
        "Kiểu dáng thể thao, động cơ mạnh mẽ, hợp cả đi làm ngày thường lẫn đi chơi cuối tuần."),
    "復古圓潤的造型、車身小巧好停車，是很受歡迎的代步車款。": (
        "Rounded retro styling and a compact body that is easy to park make it a very popular everyday scooter.",
        "Kiểu dáng cổ điển tròn trịa, thân xe nhỏ gọn dễ đậu, là mẫu xe đi lại rất được ưa chuộng."),
    "勁戰車系人氣高、零件好找，保養維修都方便。": (
        "The Cygnus series is hugely popular, parts are easy to find and servicing is simple.",
        "Dòng Cygnus rất được ưa chuộng, phụ tùng dễ tìm, bảo dưỡng sửa chữa đều thuận tiện."),
    "實用好騎的通勤車款，保養容易，日常代步很省心。": (
        "A practical, easy-riding commuter that is simple to maintain and worry-free every day.",
        "Mẫu xe đi làm thực dụng, dễ chạy, bảo dưỡng đơn giản, đi lại hằng ngày rất yên tâm."),
    "這台已經改裝過：ETM 直噴 59 缸套件、K1H/L 後避震、GJMS 前叉、Far 碟盤、Brembo 卡鉗、超速拉桿、Kuso 支架、黃蜂 SS1 合格管，懂車的一看就知道。": (
        "Already modified: ETM fuel-injected 59 mm big-bore kit, K1H/L rear shocks, GJMS front fork, Far brake discs, Brembo calipers, Chaosu levers, Kuso brackets and a road-legal Hornet SS1 exhaust. Enthusiasts will know.",
        "Xe đã độ: bộ nồi 59 ETM phun xăng, phuộc sau K1H/L, phuộc trước GJMS, đĩa phanh Far, heo Brembo, tay thắng Chaosu, pát Kuso và pô Hornet SS1 hợp chuẩn. Dân chơi xe nhìn là biết."),
}
CLOSE = ("Colour: {c}. Every photo of the bike is here; you are welcome to visit the shop for a look and a test ride.",
         "Màu {c}. Toàn bộ ảnh xe đều ở đây, mời bạn đến cửa hàng xem xe và chạy thử.")

# Hand-written descriptions for bikes whose Chinese text is unique.
DESC = {
    "sym-drg-2021": (
        "SYM DRG BT 158, built in 2021, 26,202 km. The 158cc liquid-cooled engine and ABS brakes give plenty of power with easy control, good for weekday commutes and weekend trips. White body with black trim, kept clean. Come by the shop for a look and a test ride.",
        "SYM DRG BT 158 sản xuất năm 2021, đã đi 26.202 km. Động cơ 158cc làm mát bằng dung dịch cùng phanh ABS, mạnh mà dễ điều khiển, hợp đi làm ngày thường và đi chơi cuối tuần. Thân xe trắng phối ốp đen, giữ gìn sạch đẹp. Mời bạn đến cửa hàng xem xe và chạy thử."),
    "paw-2908": (
        "SYM Fiddle 125 built in November 2025 with only 5,002 km, practically new. Rounded retro look in white with CBS combined braking. Light and easy to ride, ideal for commuting.",
        "SYM Fiddle 125 sản xuất tháng 11/2025, mới đi 5.002 km, gần như xe mới. Kiểu dáng cổ điển tròn trịa màu trắng, có phanh liên hợp CBS. Xe nhẹ, dễ chạy, rất hợp để đi làm."),
    "ply-5162": (
        "2019 YAMAHA Cygnus-X Gen 5 125 ABS, 30,381 km. Matte grey body with gold shocks for a sporty look; ABS brakes add confidence in the rain and in hard stops. If you want a good-looking commuter that rides well, this one is worth a visit.",
        "YAMAHA Cygnus-X đời 5 125 ABS năm 2019, đã đi 30.381 km. Thân xám nhám phối phuộc vàng rất thể thao; phanh ABS giúp yên tâm hơn khi trời mưa hay phanh gấp. Muốn một chiếc xe đi làm vừa dễ chạy vừa đẹp thì chiếc này rất đáng xem."),
    "nfb-5061": (
        "2021 YAMAHA LIMI 125, 15,316 km. A light body and friendly seat height make it easy for women and new riders. The white body is kept clean, handy for commuting, shopping and school runs.",
        "YAMAHA LIMI 125 năm 2021, đã đi 15.316 km. Thân xe nhẹ, yên thấp vừa tầm, nữ giới hay người mới tập đều dễ điều khiển. Thân xe trắng giữ gìn sạch sẽ, đi làm, đi chợ, đưa đón đều tiện."),
    "nfl-3678": (
        "2015 KYMCO MANY 110, 28,180 km. Classic retro styling with a round headlight and a compact body that is easy to park, a very popular everyday scooter. Clean white body at an honest price.",
        "KYMCO MANY 110 năm 2015, đã đi 28.180 km. Kiểu dáng cổ điển với đèn tròn, thân xe nhỏ gọn dễ đậu, là mẫu xe đi lại rất được ưa chuộng. Thân xe trắng gọn gàng, giá hợp lý."),
    "mkk-8572": (
        "2017 YAMAHA LIMI 115, 18,452 km. Light, easy to push and with a low seat, suited to short commutes and everyday errands. Understated grey that ages well, at an entry-level price.",
        "YAMAHA LIMI 115 năm 2017, đã đi 18.452 km. Xe nhẹ, dễ dắt, yên thấp, hợp đi gần và đi lại hằng ngày. Màu xám nhã nhặn, bền đẹp, giá dễ mua."),
    "139-khs": (
        "2013 YAMAHA Cygnus-X Gen 3 125, 30,678 km. The classic Cygnus series: steady power, easy-to-find parts and simple servicing. White body with black trim. Worth a look if you are on a budget but want a bike that rides well.",
        "YAMAHA Cygnus-X đời 3 125 năm 2013, đã đi 30.678 km. Dòng Cygnus kinh điển, máy ổn định, phụ tùng dễ tìm, bảo dưỡng tiện. Thân trắng phối ốp đen. Ngân sách có hạn mà muốn xe chạy tốt thì nên đến xem."),
    "519-hjk": (
        "2010 YAMAHA Cygnus-X Gen 2 125, odometer reads 4,237 km. The classic Cygnus series, with easy-to-find parts and simple repairs. The white body has been cleaned up nicely. Yours for about NT$20,000, a good fit for students or a first bike.",
        "YAMAHA Cygnus-X đời 2 125 năm 2010, đồng hồ hiển thị 4.237 km. Dòng Cygnus kinh điển, phụ tùng dễ tìm, sửa chữa tiện. Thân xe trắng đã được làm sạch đẹp. Chỉ khoảng 20.000 Đài tệ, hợp cho sinh viên hoặc chiếc xe đầu tiên."),
}

HI = {
    "158cc 水冷引擎": ("158cc liquid-cooled engine", "Động cơ 158cc làm mát bằng dung dịch"),
    "ABS 防鎖死煞車": ("ABS anti-lock brakes", "Phanh chống bó cứng ABS"),
    "全 LED 燈組": ("Full LED lighting", "Đèn LED toàn bộ"),
    "白色車身，外觀乾淨": ("White body, clean condition", "Thân trắng, ngoại hình sạch đẹp"),
    "2025 年出廠，里程僅 5 千公里": ("Built 2025, only 5,000 km", "Sản xuất 2025, chỉ đi 5.000 km"),
    "CBS 連動煞車": ("CBS combined brakes", "Phanh liên hợp CBS"),
    "復古造型，白色車身": ("Retro styling, white body", "Kiểu cổ điển, thân trắng"),
    "車身輕巧好操控": ("Light and easy to handle", "Xe nhẹ, dễ điều khiển"),
    "消光灰車身，運動外型": ("Matte grey, sporty look", "Xám nhám, dáng thể thao"),
    "人氣車款勁戰五代": ("Popular Cygnus-X Gen 5", "Cygnus-X đời 5 được ưa chuộng"),
    "車身輕巧、座高親民": ("Light body, low seat", "Thân nhẹ, yên thấp"),
    "經典復古造型": ("Classic retro styling", "Kiểu dáng cổ điển"),
    "車身小巧好停車": ("Compact and easy to park", "Nhỏ gọn, dễ đậu xe"),
    "價格實在的代步車": ("Honestly priced runabout", "Xe đi lại giá hợp lý"),
    "車身輕巧、座高低": ("Light body, low seat", "Thân nhẹ, yên thấp"),
    "灰色車身，低調耐看": ("Understated grey", "Màu xám nhã nhặn"),
    "入門代步首選": ("Top entry-level pick", "Lựa chọn hàng đầu cho người mới"),
    "經典勁戰車系，零件好找": ("Classic Cygnus, easy parts", "Dòng Cygnus kinh điển, dễ tìm phụ tùng"),
    "白色車身": ("White body", "Thân trắng"),
    "預算友善": ("Budget friendly", "Giá vừa túi tiền"),
    "兩萬元入手": ("About NT$20,000", "Khoảng 20.000 Đài tệ"),
    "經典勁戰車系，維修方便": ("Classic Cygnus, easy repairs", "Dòng Cygnus kinh điển, dễ sửa chữa"),
    "復古造型，好停好騎": ("Retro look, easy to ride and park", "Dáng cổ điển, dễ chạy dễ đậu"),
    "運動化外型": ("Sporty styling", "Kiểu dáng thể thao"),
    "TCS 循跡控制": ("TCS traction control", "Kiểm soát lực kéo TCS"),
    "入門價好入手": ("Entry-level price", "Giá dễ mua"),
    "UBS 連動煞車": ("UBS combined brakes", "Phanh liên hợp UBS"),
    "實用通勤車款": ("Practical commuter", "Xe đi làm thực dụng"),
    "多項性能改裝": ("Many performance mods", "Nhiều món độ hiệu năng"),
    "黃蜂 SS1 合格管": ("Road-legal Hornet SS1 exhaust", "Pô Hornet SS1 hợp chuẩn"),
}

def hi(h):
    if h in HI:
        return HI[h]
    m = re.fullmatch(r"里程僅 ([\d,]+) 公里", h)
    if m:
        n = int(m.group(1).replace(",", ""))
        return (f"Only {fmtkm(n,0)} km", f"Chỉ đi {fmtkm(n,1)} km")
    m = re.fullmatch(r"(\d{4}) 年出廠(，車齡新)?", h)
    if m:
        y = m.group(1)
        return (f"Built {y}" + (", nearly new" if m.group(2) else ""),
                f"Sản xuất {y}" + (", xe còn mới" if m.group(2) else ""))
    missing.append("highlight: " + h)
    return (h, h)

def desc(b, i):
    if b["id"] in DESC:
        return DESC[b["id"]][i]
    parts = [p for p in b["desc"].split("。") if p]
    br, md = BRAND.get(b["brand"], b["brand"]), model(b["model"], 1 + i)
    km = fmtkm(b["mileage"], i)
    out = [f"{b['year']} {br} {md}, {km} km." if i == 0 else f"{br} {md} năm {b['year']}, đã đi {km} km."]
    for p in parts[1:]:
        s = p + "。"
        if s in SENT:
            out.append(SENT[s][i]); continue
        m = re.fullmatch(r"(.+?)車身，全車照片都在這裡，歡迎來店看車試乘", p)
        if m and m.group(1) in COLOR:
            c = COLOR[m.group(1)][i]
            out.append(CLOSE[i].format(c=c)); continue
        missing.append(f"{b['id']} sentence: {s}")
        out.append(s)
    return " ".join(out)

for b in bikes:
    tr = {}
    for i, lang in enumerate(("en", "vi")):
        br = BRAND.get(b["brand"], b["brand"])
        if b["brand"] not in BRAND:
            missing.append("brand: " + b["brand"])
        md = model(b["model"], 1 + i)
        col = COLOR.get(b["color"], (b["color"], b["color"]))[i]
        if b["color"] not in COLOR:
            missing.append("color: " + b["color"])
        tr[lang] = {
            "title": f"{b['year']} {br} {md} {col.title() if i == 0 else col}" if i == 0 else f"{br} {md} {col} {b['year']}",
            "brand": br, "model": md, "color": col,
            "desc": desc(b, i),
            "highlights": [hi(h)[i] for h in b.get("highlights", [])],
        }
    b["i18n"] = tr

(root / "bikes.json").write_text(json.dumps(bikes, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"translated {len(bikes)} bikes")
if missing:
    print("NOT TRANSLATED (left in Chinese):", *sorted(set(missing)), sep="\n  ")
    sys.exit(1)
