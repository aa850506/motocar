"""從 Google Sheet「115」匯出的 xlsx 產生 inventory.json（員工專區用）。
只放車號、車款、年份、入庫日期、是否上架，不放成本與利潤。
用法：python3 tools/inventory.py 115.xlsx"""
import json, re, sys, datetime, openpyxl

FIX = {'NDK-6206': 'NDX-6206', 'NFK-9111': 'NKF-9111', 'NAU-6901': 'NAN-6901'}
PLATE = re.compile(r'\b([A-Z0-9]{2,4}-[A-Z0-9]{2,4})\b')
COLORS = '白黑灰紅藍綠黃紫棕銀米金粉橘咖'
ALIAS = {'三代戰': '勁戰三代', '四代戰': '勁戰四代', '五代戰': '勁戰五代', '六代戰': '勁戰六代',
         'MANY110': 'MANY', '新MANY': 'MANY', 'GOGORO': 'Gogoro'}

def group(model):
    m = re.sub(r'\s+', '', str(model or ''))
    m = re.sub(r'玫瑰$', '', m.rstrip(COLORS)) or m
    for k, v in ALIAS.items():
        if m.upper() == k.upper():
            return v
    return m

def ymd(v):
    if isinstance(v, datetime.datetime):
        return v.strftime('%Y-%m')
    if isinstance(v, float):
        v = int(v)
    s = str(v or '')
    return s[:4] + ('/' + s[4:6] if len(s) >= 6 else '') if s and s != 'None' else ''

wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
sold = set()
for name in wb.sheetnames:
    if name.endswith('銷售'):
        for r in wb[name].iter_rows(values_only=True):
            for p in PLATE.findall(' '.join(str(c) for c in r if c is not None).upper()):
                sold.add(FIX.get(p, p))
site = {b['id'].upper() for b in json.load(open('bikes.json'))}
cars, names = [], {}
for r in wb['庫存表'].iter_rows(values_only=True):
    p = str(r[3] or '').strip().upper()
    p = FIX.get(p, p)
    if not PLATE.fullmatch(p) or p in sold:
        continue
    cars.append({'plate': p, 'brand': str(r[1] or '').strip(), 'model': str(r[2] or '').strip(),
                 'group': names.setdefault(group(r[2]).upper(), group(r[2])), 'year': ymd(r[4]), 'inDate': str(r[8] or '').strip() if r[8] else '',
                 'listed': bool(r[9]), 'onSite': p in site})
out = {'updated': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), 'cars': cars}
json.dump(out, open('inventory.json', 'w'), ensure_ascii=False, indent=1)
print(len(cars), 'cars in stock;', len(sold), 'sold plates excluded')
