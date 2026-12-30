// CORE BUSINESS CALCULATIONS (SKU DEDUP & DAILY-EXPANDED WEIGHTING)

function filterRows(rows, excludeKeys = []) {
  const excl = new Set(excludeKeys);
  return rows.filter(r => {
    for (const dim of ALL_FILTER_DIMENSIONS) {
      if (excl.has(dim.key)) continue;
      const selected = state.filters[dim.key];
      if (selected.size > 0 && !selected.has(r[dim.key])) {
        return false;
      }
    }
    return true;
  });
}


function computeWeightedMetrics(rows, targetYmsSet = null) {
  const skuMonthMap = new Map();

  for (const r of rows) {
    const msrp = r['建議售價'];
    const pPrice = r['促銷後價格'];
    const pDisc = r['促銷折數'];

    const daysByYm = new Map();
    if (r['Start_Date'] && r['End_Date'] && r['End_Date'] >= r['Start_Date']) {
      const cur = new Date(r['Start_Date'].getTime());
      const endMs = r['End_Date'].getTime();
      let guard = 0;
      while (cur.getTime() <= endMs && guard < 400) {
        const ym = formatYm(cur.getUTCFullYear(), cur.getUTCMonth() + 1);
        if (!daysByYm.has(ym)) daysByYm.set(ym, []);
        daysByYm.get(ym).push(cur.getUTCDate());
        cur.setUTCDate(cur.getUTCDate() + 1);
        guard++;
      }
    } else {
      const [y, m] = r['歸屬年月'].split('-').map(Number);
      daysByYm.set(r['歸屬年月'], Array.from({ length: getDaysInMonth(y, m) }, (_, d) => d + 1));
    }

    for (const [ym, days] of daysByYm.entries()) {
      if (targetYmsSet && !targetYmsSet.has(ym)) continue;
      if (!skuMonthMap.has(ym)) skuMonthMap.set(ym, new Map());
      const mMap = skuMonthMap.get(ym);
      if (!mMap.has(r._skuKey)) {
        mMap.set(r._skuKey, {
          product: r['品名'],
          brand: r['品牌'],
          channel: r['通路'],
          volume: r['容量'],
          msrp,
          days: new Map()
        });
      }
      const entry = mMap.get(r._skuKey);
      // When promotions overlap, a day counts once, with the deeper discount
      for (const day of days) {
        const best = entry.days.get(day);
        if (!best || pDisc < best.disc || (pDisc === best.disc && pPrice < best.price)) entry.days.set(day, { disc: pDisc, price: pPrice });
      }
    }
  }

  const monthSkuResults = new Map();
  for (const [ym, mMap] of skuMonthMap.entries()) {
    const [y, m] = ym.split('-').map(Number);
    const daysInMonth = getDaysInMonth(y, m);
    const list = [];

    for (const [skuKey, entry] of mMap.entries()) {
      const promo = Array.from(entry.days.values());
      const gapDays = daysInMonth - promo.length;
      const weightedPrice = (promo.reduce((t, x) => t + x.price, 0) + gapDays * entry.msrp) / daysInMonth;
      const weightedDiscount = (promo.reduce((t, x) => t + x.disc, 0) + gapDays) / daysInMonth;

      list.push({
        skuKey,
        product: entry.product,
        brand: entry.brand,
        channel: entry.channel,
        msrp: entry.msrp,
        volume: entry.volume,
        weightedPrice,
        weightedDiscount
      });
    }
    monthSkuResults.set(ym, list);
  }

  return monthSkuResults;
}

function computeAllAggregates() {
  const rows = state.filteredData;
  const activeYmsSet = new Set(rows.map(r => r['歸屬年月']));
  const sortedYms = Array.from(activeYmsSet).sort();

  const nonDateRows = filterRows(state.rawData, ['年份', '月份']);
  const monthSkuResults = coveredMetrics(nonDateRows, activeYmsSet);

  const avgSeriesMap = new Map();
  const productSeriesMap = new Map();
  const productCounts = new Map();

  for (const ym of sortedYms) {
    const skuList = monthSkuResults.get(ym) || [];
    if (skuList.length > 0) {
      const avgPrice = skuList.reduce((s, x) => s + x.weightedPrice, 0) / skuList.length;
      const avgDisc = skuList.reduce((s, x) => s + x.weightedDiscount, 0) / skuList.length;
      const avgMsrp = skuList.reduce((s, x) => s + x.msrp, 0) / skuList.length;
      avgSeriesMap.set(ym, { price: avgPrice, discount: avgDisc, msrp: avgMsrp });

      const byProd = new Map();
      for (const item of skuList) {
        if (!byProd.has(item.product)) byProd.set(item.product, []);
        byProd.get(item.product).push(item);
      }
      for (const [prod, items] of byProd.entries()) {
        const pAvg = items.reduce((s, x) => s + x.weightedPrice, 0) / items.length;
        const dAvg = items.reduce((s, x) => s + x.weightedDiscount, 0) / items.length;
        if (!productSeriesMap.has(prod)) productSeriesMap.set(prod, new Map());
        productSeriesMap.get(prod).set(ym, { price: pAvg, discount: dAvg });
        productCounts.set(prod, (productCounts.get(prod) || 0) + items.length);
      }
    }
  }

  const rankedProducts = Array.from(productSeriesMap.keys()).sort((a, b) => {
    const diff = (productCounts.get(b) || 0) - (productCounts.get(a) || 0);
    return diff !== 0 ? diff : a.localeCompare(b, 'zh-Hant');
  });

  const skuByMonth = new Map();
  const skuByBrand = new Map();
  const overallFlavorSkus = new Map();
  const seasonalFlavorSkus = new Map();
  const overallFlavorByMonth = new Map();
  const seasonalFlavorByMonth = new Map();
  const overallFlavorByBrand = new Map();
  const seasonalFlavorByBrand = new Map();

  const addNestedSet = (outerMap, k1, k2, val) => {
    if (!outerMap.has(k1)) outerMap.set(k1, new Map());
    const inner = outerMap.get(k1);
    if (!inner.has(k2)) inner.set(k2, new Set());
    inner.get(k2).add(val);
  };

  for (const r of rows) {
    const ym = r['歸屬年月'];
    const brand = r['品牌'];
    const flv = r['口味類別'];
    const isSeasonal = r['季限or長銷'] === '季限';
    const isRegular = r['季限or長銷'] === '長銷';

    if (!skuByMonth.has(ym)) {
      skuByMonth.set(ym, { total: new Set(), seasonal: new Set(), regular: new Set(), flavors: new Set() });
    }
    const mBucket = skuByMonth.get(ym);
    mBucket.total.add(r._skuKey);
    if (isSeasonal) mBucket.seasonal.add(r._skuKey);
    if (isRegular) mBucket.regular.add(r._skuKey);
    mBucket.flavors.add(flv);

    if (!skuByBrand.has(brand)) {
      skuByBrand.set(brand, { total: new Set(), seasonal: new Set(), regular: new Set() });
    }
    const bBucket = skuByBrand.get(brand);
    bBucket.total.add(r._skuKey);
    if (isSeasonal) bBucket.seasonal.add(r._skuKey);
    if (isRegular) bBucket.regular.add(r._skuKey);

    if (!overallFlavorSkus.has(flv)) overallFlavorSkus.set(flv, new Set());
    overallFlavorSkus.get(flv).add(r._skuKey);
    addNestedSet(overallFlavorByMonth, ym, flv, r._skuKey);
    addNestedSet(overallFlavorByBrand, brand, flv, r._skuKey);

    if (isSeasonal) {
      if (!seasonalFlavorSkus.has(flv)) seasonalFlavorSkus.set(flv, new Set());
      seasonalFlavorSkus.get(flv).add(r._skuKey);
      addNestedSet(seasonalFlavorByMonth, ym, flv, r._skuKey);
      addNestedSet(seasonalFlavorByBrand, brand, flv, r._skuKey);
    }
  }

  return {
    sortedYms,
    avgSeriesMap,
    productSeriesMap,
    rankedProducts,
    skuByMonth,
    skuByBrand,
    overallFlavorSkus,
    seasonalFlavorSkus,
    overallFlavorByMonth,
    seasonalFlavorByMonth,
    overallFlavorByBrand,
    seasonalFlavorByBrand
  };
}
