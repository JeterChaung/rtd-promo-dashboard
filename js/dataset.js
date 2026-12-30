// DATE PARSING, FORMATTING & DATASET NORMALIZATION

function parseExcelDate(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !isNaN(val.getTime())) {
    return new Date(Date.UTC(val.getFullYear(), val.getMonth(), val.getDate()));
  }
  if (typeof val === 'number' && !isNaN(val)) {
    const d = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!isNaN(d.getTime())) {
      return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    }
  }
  const str = String(val).trim();
  if (/^\d+(\.\d+)?$/.test(str)) {
    const serial = parseFloat(str);
    if (serial > 20000 && serial < 70000) {
      const d = new Date(Math.round((serial - 25569) * 86400 * 1000));
      if (!isNaN(d.getTime())) {
        return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      }
    }
  }
  const m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return new Date(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)));
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
  }
  return null;
}

function getDaysInMonth(year, month1To12) {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function formatYm(year, month1To12) {
  return `${year}-${String(month1To12).padStart(2, '0')}`;
}

function formatAlcohol(val) {
  if (val === null || val === undefined || val === '') return '未標示';
  if (typeof val === 'string' && val.includes('%')) return val.trim();
  const num = parseFloat(val);
  if (isNaN(num)) return String(val).trim();
  const pct = num <= 1 ? num * 100 : num;
  return `${Number(pct.toFixed(1))}%`;
}

function formatDiscountZh(disc) {
  if (disc === null || disc === undefined || isNaN(disc)) return '-';
  if (disc >= 0.995) return '原價';
  const val = Math.round(disc * 100);
  if (val % 10 === 0) return `${val / 10}折`;
  return `${val}折`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Splits the source data's 「其他系列」 by the flavour in the product name. The first match wins
const FLAVOR_RULES = [
  [/藍莓|藍梅|櫻桃/, '櫻桃與莓果系列'],
  [/荔枝/, '荔枝系列'],
  [/奇異果|哈密瓜/, '奇異果與哈密瓜系列'],
  [/芒果|鳳梨|百香|芭樂/, '熱帶水果系列'],
  [/梅|李子/, '梅子與李子系列'],
  [/梨/, '梨子系列'],
  [/可樂|汽水/, '可樂與汽水系列'],
  [/長島冰|莫希托|莫吉托|桑格[莉利]亞|柯夢波丹|香檳/, '經典調酒系列']
];
const refineFlavor = (flavor, product) => /^其他/.test(flavor) ? (FLAVOR_RULES.find(([re]) => re.test(product))?.[1] || '其他系列') : flavor;

// 支數 counts a product once per channel, 款數 counts it once
const productOfSku = new Map();
const countProducts = skus => new Set(Array.from(skus || [], k => productOfSku.get(k))).size;

function normalizeDataset(rawRows) {
  const normalized = [];
  for (const raw of rawRows) {
    const row = {};
    for (const [k, v] of Object.entries(raw)) {
      row[String(k).trim()] = typeof v === 'string' ? v.trim() : v;
    }

    const startDate = parseExcelDate(row['Start_Date']);
    const endDate = parseExcelDate(row['End_Date']);

    let ym = row['歸屬年月'] ? String(row['歸屬年月']).trim() : '';
    const ymMatch = ym.match(/^(\d{4})[-/](\d{1,2})/);
    if (ymMatch) {
      ym = formatYm(parseInt(ymMatch[1], 10), parseInt(ymMatch[2], 10));
    } else if (row['促銷年份'] && row['促銷月份']) {
      ym = formatYm(parseInt(row['促銷年份'], 10), parseInt(row['促銷月份'], 10));
    } else if (startDate) {
      ym = formatYm(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1);
    }

    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) continue;

    const [yearStr, monthStr] = ym.split('-');
    const brand = String(row['品牌'] || '未標示').trim();
    const product = String(row['品名'] || '未標示').trim();
    const channel = String(row['通路'] || '未標示').trim();
    const volume = String(row['容量'] || '未標示').trim();
    const flavor = refineFlavor(String(row['口味類別'] || '其他系列').trim(), product);
    const seasonType = String(row['季限or長銷'] || '長銷').trim();
    const msrp = parseFloat(row['建議售價']);
    const promoDiscount = parseFloat(row['促銷折數']);
    const promoPrice = parseFloat(row['促銷後價格']);

    const safeMsrp = isNaN(msrp) ? (isNaN(promoPrice) ? 0 : promoPrice) : msrp;
    const safeDiscount = isNaN(promoDiscount)
      ? (safeMsrp > 0 && !isNaN(promoPrice) ? promoPrice / safeMsrp : 1.0)
      : promoDiscount;
    const safePromoPrice = isNaN(promoPrice) ? safeMsrp * safeDiscount : promoPrice;

    const skuKey = `${brand}_${product}_${channel}_${volume}`;
    productOfSku.set(skuKey, `${brand}_${product}_${volume}`);

    normalized.push({
      '品牌': brand,
      '品名': product,
      '通路': channel,
      '容量': volume,
      '酒精%': formatAlcohol(row['酒精%']),
      '口味類別': flavor,
      '季限or長銷': seasonType,
      '有糖/無糖': String(row['有糖/無糖'] || '未標示').trim(),
      '建議售價': safeMsrp,
      '促銷年份': parseInt(yearStr, 10),
      '促銷月份': parseInt(monthStr, 10),
      '年份': yearStr,
      '月份': monthStr,
      '歸屬年月': ym,
      '促銷檔期': String(row['促銷檔期'] || '').trim(),
      'Start_Date': startDate,
      'End_Date': endDate,
      '促銷內容(價格折扣)': String(row['促銷內容(價格折扣)'] || '').trim() || '-',
      '促銷折數': safeDiscount,
      '促銷後價格': safePromoPrice,
      _skuKey: skuKey
    });
  }
  return normalized;
}
