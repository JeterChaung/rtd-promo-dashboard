#!/usr/bin/env python3
"""Generate the simulated RTD promotion dataset used by the demo.

Every brand, product, retailer, price and promotion below is invented. The numbers come
from a seeded random generator and hand-picked parameters, not from any real dataset.

Usage: python3 scripts/generate_demo_data.py [--seed 20260101]
Writes data/demo_promotions.xlsx (to open or upload) and js/demo-data.js (loaded by the page).
"""
import argparse
import calendar
import json
import random
from datetime import date, timedelta
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font

ROOT = Path(__file__).resolve().parent.parent
START, END = date(2025, 1, 1), date(2026, 11, 30)

COLUMNS = ['品牌', '品名', '通路', '容量', '酒精%', '口味類別', '季限or長銷', '有糖/無糖', '建議售價',
           '促銷年份', '促銷月份', '促銷檔期', 'Start_Date', 'End_Date', '歸屬年月',
           '促銷內容(價格折扣)', '促銷折數', '促銷後價格']

LEMON, GRAPE, PEACH, APPLE, LACTIC = '檸檬系列', '葡萄系列', '水蜜桃系列', '蘋果系列', '乳酸飲料系列'
CITRUS, BERRY, POMELO, TEA, OTHER = '蜜柑與橘子系列', '草莓系列', '葡萄柚系列', '茶系列', '其他系列'

# brand: alcohol, sugar, {volume: list price}, promotion weight, (discount shift 2025, 2026),
#        core flavours, seasonal flavours as (name, category, first month, last month)
BRANDS = {
    '霜峰經典': (0.08, '有糖', {'350ml': 75, '500ml': 105}, 1.0, (0.00, 0.01),
             [('凜冬檸檬', LEMON), ('暮色葡萄', GRAPE), ('晨露葡萄柚', POMELO)],
             [('初雪蜜柑', CITRUS, 11, 2)]),
    '霜峰無糖': (0.06, '無糖', {'350ml': 75, '500ml': 105}, 1.0, (0.01, -0.01),
             [('海鹽檸檬', LEMON), ('白葡萄', GRAPE)],
             [('夏祭鳳梨', OTHER, 5, 8), ('秋收蘋果', APPLE, 9, 11)]),
    '輕霧': (0.03, '有糖', {'350ml': 45}, 1.3, (0.00, 0.00),
           [('雲朵乳酸', LACTIC), ('蜜桃', PEACH), ('紫葡萄', GRAPE), ('青蘋果', APPLE)],
           [('櫻花莓果', BERRY, 2, 4), ('荔枝氣泡', OTHER, 5, 8), ('焙茶歐蕾', TEA, 10, 12)]),
    '麥丘': (0.07, '無糖', {'350ml': 65}, 0.5, (0.02, 0.02),
           [('原味蘇打', OTHER), ('檸檬蘇打', LEMON)], []),
    '赤嶺': (0.05, '有糖', {'350ml': 70, '500ml': 95}, 0.9, (0.00, -0.03),
           [('手摘檸檬', LEMON), ('巨峰葡萄', GRAPE)],
           [('白桃', PEACH, 3, 6), ('洋梨', OTHER, 9, 11)]),
    '赤嶺晴空': (0.05, '有糖', {'350ml': 70, '500ml': 95}, 1.1, (-0.01, -0.04),
             [('清爽檸檬', LEMON), ('麝香葡萄', GRAPE), ('粉紅葡萄柚', POMELO)],
             [('盛夏芒果', OTHER, 5, 8), ('冬季草莓', BERRY, 12, 2), ('沖繩柑橘', CITRUS, 6, 9)]),
    '赤嶺極烈': (0.09, '無糖', {'500ml': 100}, 0.8, (0.01, -0.02),
             [('強勁檸檬', LEMON), ('強勁葡萄', GRAPE)], []),
    '浮島釀造': (0.05, '有糖', {'330ml': 110}, 0.6, (0.03, 0.02),
             [('柚子鹽', OTHER)],
             [('鐵觀音', TEA, 3, 6), ('芭樂酸', OTHER, 6, 9), ('梅子', OTHER, 10, 1)]),
    '橙町沙瓦': (0.045, '有糖', {'350ml': 55}, 0.7, (0.00, 0.00),
             [('蜜柑', CITRUS), ('檸檬', LEMON)],
             [('水蜜桃', PEACH, 4, 7), ('藍莓', OTHER, 8, 10)]),
    '北灣啤酒': (0.035, '有糖', {'330ml': 38, '330ml×6入': 216}, 0.7, (0.02, 0.01),
             [('鳳梨', OTHER), ('葡萄', GRAPE)],
             [('荔枝', OTHER, 5, 8), ('蘋果', APPLE, 11, 1)]),
    '露米': (0.04, '有糖', {'350ml': 60}, 0.6, (-0.01, 0.00),
           [('可樂', OTHER), ('草莓牛奶', BERRY)],
           [('哈密瓜', OTHER, 6, 9)]),
    '夜行列車': (0.07, '有糖', {'350ml': 85}, 0.5, (0.02, 0.00),
             [('莫希托', OTHER), ('東方冰茶', TEA)],
             [('熱帶百香', OTHER, 5, 9)]),
}

# channel: first promoted day, period length in days (None = calendar month), chance that a product is
#          promoted in a period, discount shift, share of the range that it lists
CHANNELS = {
    '晨星超商': (START, 14, 0.34, -0.01, 0.95),
    '轉角便利': (START, 14, 0.28, 0.00, 0.80),
    '禾森(量販)': (START, None, 0.30, 0.02, 0.60),
    '禾森(超市)': (START, None, 0.22, 0.03, 0.50),
    '日日購': (START, None, 0.26, 0.01, 0.55),
    # Joins later, so that the page's handling of missing months can be seen
    '鄰里超市': (date(2025, 7, 1), None, 0.24, 0.02, 0.45),
}

# promotion text and the discount that it works out to for one can
BUNDLES = [('任選3件85折', 0.85, 6), ('任選3件88折', 0.88, 4), ('任選2件9折', 0.90, 3),
           ('任選3件8折、6件75折', 0.75, 3), ('第2件6折', 0.80, 3), ('第2件5折', 0.75, 2), ('買2送1', 2 / 3, 1)]


def periods(first, days):
    """Yield (start, end) promotion periods of one channel."""
    cur = first
    while cur <= END:
        last = (date(cur.year, cur.month, calendar.monthrange(cur.year, cur.month)[1]) if days is None
                else cur + timedelta(days=days - 1))
        yield cur, min(last, END)
        cur = last + timedelta(days=1)


def in_season(month, first, last):
    return first <= month <= last if first <= last else month >= first or month <= last


def products():
    for brand, (alcohol, sugar, volumes, weight, shift, core, seasonal) in BRANDS.items():
        for volume, msrp in volumes.items():
            for flavor, category in core:
                yield dict(brand=brand, flavor=flavor, category=category, season=None, volume=volume,
                           msrp=msrp, alcohol=alcohol, sugar=sugar, weight=weight, shift=shift)
            for flavor, category, first, last in seasonal if '×' not in volume else []:
                yield dict(brand=brand, flavor=flavor, category=category, season=(first, last), volume=volume,
                           msrp=msrp, alcohol=alcohol, sugar=sugar, weight=weight, shift=shift)


def promotion(rng, msrp, shift):
    """Pick a bundle offer or a fixed price. A negative shift makes deep discounts more likely."""
    if rng.random() < 0.3:
        price = max(1, round(msrp * min(0.95, rng.uniform(0.74, 0.92) + shift)))
        return f'特價{price}元', price / msrp, price
    text, discount, _ = rng.choices(BUNDLES, [w * 2.718 ** ((d - 0.82) * shift * 400) for _, d, w in BUNDLES])[0]
    return text, round(discount, 4), round(msrp * discount, 2)


def generate(seed):
    rng = random.Random(seed)
    rows = []
    catalogue = list(products())
    for channel, (first, days, chance, channel_shift, share) in CHANNELS.items():
        listed = [p for p in catalogue if rng.random() < share]
        for start, end in periods(first, days):
            summer = 1.35 if start.month in (6, 7, 8) else 1.0
            for p in listed:
                if p['season'] and not in_season(start.month, *p['season']):
                    continue
                boost = 1.5 if p['season'] else 1.0
                if rng.random() > chance * p['weight'] * summer * boost:
                    continue
                text, discount, price = promotion(rng, p['msrp'], channel_shift + p['shift'][start.year - 2025])
                rows.append([
                    p['brand'], f"{p['brand']} {p['flavor']} {p['volume']}", channel, p['volume'], p['alcohol'],
                    p['category'], '季限' if p['season'] else '長銷', p['sugar'], p['msrp'],
                    start.year, start.month, f'{start.month}/{start.day}~{end.month}/{end.day}',
                    start, end, f'{start:%Y-%m}', text, discount, price])
    rows.sort(key=lambda r: (r[12], r[2], r[1]))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--seed', type=int, default=20260101)
    rows = generate(parser.parse_args().seed)

    wb = Workbook()
    ws = wb.active
    ws.title = '總表'
    ws.append(COLUMNS)
    for row in rows:
        ws.append(row)
    for cell in ws[1]:
        cell.font = Font(bold=True)
    for column in 'MN':
        for cell in ws[column][1:]:
            cell.number_format = 'yyyy-mm-dd'
    ws.freeze_panes = 'A2'
    ws.auto_filter.ref = ws.dimensions
    (ROOT / 'data').mkdir(exist_ok=True)
    wb.save(ROOT / 'data' / 'demo_promotions.xlsx')

    lines = ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':'), default=str) for r in rows)
    header = '// Simulated data, generated by scripts/generate_demo_data.py. Do not edit by hand.\n'
    (ROOT / 'js' / 'demo-data.js').write_text(
        f'{header}const DEMO_DATA = {{\ncolumns: {json.dumps(COLUMNS, ensure_ascii=False)},\nrows: [\n{lines}\n]}};\n',
        encoding='utf-8')
    print(f'{len(rows)} rows')


if __name__ == '__main__':
    main()
