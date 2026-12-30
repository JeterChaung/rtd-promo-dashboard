// CHARTS, YOY TABLE & DATA TABLE RENDERING

// Prices of different volumes are never averaged together. Charts with prices show each volume on its own:
// the two volumes with the most promotions among the rows, listed from small to large
const PRICE_VOLUMES = 2;
const byVolume = (a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true });
function mainVolumes(rows, limit = PRICE_VOLUMES) {
  const n = new Map();
  rows.forEach(r => n.set(r['容量'], (n.get(r['容量']) || 0) + 1));
  return Array.from(n.keys()).sort((a, b) => n.get(b) - n.get(a) || byVolume(a, b)).slice(0, limit).sort(byVolume);
}

// Trend comparison: group by product, or by brand and volume

const trendBrandGroup = brand => BRAND_CONFIG.families.find(f => f.pattern.test(brand))?.name || brand;
const familyNote = name => BRAND_CONFIG.families.find(f => f.name === name)?.note;
const isOwnBrand = brand => BRAND_CONFIG.ownBrands.includes(trendBrandGroup(brand));
const compareText = () => BRAND_CONFIG.compare.map(name => familyNote(name) ? `${name}（${familyNote(name)}）` : name).join('與 ');

// Lines follow the page's brand filter. Without one, compare the families in BRAND_CONFIG.compare
const trendLineName = brand => state.filters['品牌'].size > 0 ? brand : trendBrandGroup(brand);

// The colour follows the brand, so it stays the same when filters change.
// Two shown brands never share a colour: the later one takes the next free slot
function trendBrandSlots(names) {
  const fixed = BRAND_CONFIG.colorSlots;
  const others = Array.from(new Set(state.rawData.map(r => r['品牌']))).filter(b => !(b in fixed)).sort();
  const total = theme().lines.length;
  const slots = new Map();
  const used = new Set();
  [...names].sort((a, b) => (b in fixed) - (a in fixed)).forEach(name => {
    let slot = name in fixed ? fixed[name] : 6 + Math.max(0, others.indexOf(name)) % (total - 6);
    for (let i = 0; i < total && used.has(slot % total); i++) slot++;
    used.add(slot % total);
    slots.set(name, slot % total);
  });
  return slots;
}

// Lines also differ by dash and point shape, so they can be told apart in black and white
const LINE_POINTS = ['circle', 'rect', 'triangle', 'rectRot', 'circle', 'rect', 'triangle', 'rectRot', 'circle', 'rect'];
function trendLineStyle(slot) {
  const t = theme();
  const i = slot % t.lines.length;
  const color = softColor(t.lines[i], 0.8);
  return {
    borderColor: color,
    backgroundColor: color,
    borderWidth: 2.5,
    borderDash: t.dashes[i],
    pointStyle: LINE_POINTS[i],
    pointRadius: 5,
    pointHoverRadius: 7,
    pointBackgroundColor: i % 2 ? color : '#FFFFFF',
    pointBorderColor: color,
    pointBorderWidth: 2.5
  };
}

// More lines than this and only the main volume is drawn
const TREND_BRAND_LINES = 6;

function computeTrendSeries(agg) {
  if (state.trendMode === 'product') {
    return { series: agg.productSeriesMap, ranked: agg.rankedProducts, shown: [], lines: new Map(), volumes: [], otherVolumes: [], missing: [], text: '依品名，每個品名只有一種容量' };
  }
  const activeYms = new Set(agg.sortedYms);
  const pool = filterRows(state.rawData, ['年份', '月份']);
  const inPeriod = pool.filter(r => activeYms.has(r['歸屬年月']));

  // Brands: those in the page filter, otherwise the configured pair, otherwise the most promoted ones
  const counts = new Map();
  inPeriod.forEach(r => counts.set(trendLineName(r['品牌']), (counts.get(trendLineName(r['品牌'])) || 0) + 1));
  const ranked = Array.from(counts.keys()).sort((a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b, 'zh-Hant'));
  let brands = ranked;
  if (state.filters['品牌'].size === 0) {
    brands = ranked.filter(b => BRAND_CONFIG.compare.includes(b));
    if (brands.length === 0) brands = ranked.slice(0, 5);
  }
  brands = [...brands].sort((a, b) => isOwnBrand(b) - isOwnBrand(a));

  const rows = inPeriod.filter(r => brands.includes(trendLineName(r['品牌'])));
  let volumes = mainVolumes(rows);
  if (brands.length * volumes.length > TREND_BRAND_LINES) volumes = mainVolumes(rows, 1);
  const otherVolumes = Array.from(new Set(rows.map(r => r['容量']))).filter(v => !volumes.includes(v)).sort(byVolume);

  const bucket = new Map();
  coveredMetrics(pool.filter(r => volumes.includes(r['容量']) && brands.includes(trendLineName(r['品牌']))), activeYms).forEach((list, ym) => {
    for (const item of list) {
      const key = JSON.stringify([trendLineName(item.brand), item.volume]);
      if (!bucket.has(key)) bucket.set(key, new Map());
      if (!bucket.get(key).has(ym)) bucket.get(key).set(ym, []);
      bucket.get(key).get(ym).push(item);
    }
  });
  const series = new Map(), lines = new Map();
  brands.forEach(brand => volumes.forEach(volume => {
    const byYm = bucket.get(JSON.stringify([brand, volume]));
    if (!byYm) return;
    const name = volumes.length > 1 ? `${brand} ${volume}` : brand;
    const mean = (items, key) => items.reduce((t, x) => t + x[key], 0) / items.length;
    series.set(name, new Map(Array.from(byYm, ([ym, items]) => [ym, { price: mean(items, 'weightedPrice'), discount: mean(items, 'weightedDiscount') }])));
    lines.set(name, { brand, volume });
  }));
  const shown = Array.from(series.keys());
  return {
    series, ranked: shown, shown, lines, volumes, otherVolumes,
    missing: brands.filter(b => !Array.from(lines.values()).some(l => l.brand === b)),
    text: volumes.join('、')
  };
}

// Prints price and discount beside every point. In each month it tries positions near
// the point and takes the one that avoids other labels, points and lines.
const TREND_LABEL_LIMIT = 10;
// Finds a height for the label of every point in one month. Items are sorted from top to bottom,
// each with its point (y) and label height (h); crossings are heights where a line passes the labels
function placeLabels(items, area, crossings) {
  const place = order => {
    const placed = new Map();
    let total = 0;
    for (const it of order) {
      const { h } = it;
      let best = null;
      for (let c = area.top + h / 2; c <= area.bottom - h / 2; c += 2) {
        let cost = Math.max(0, Math.abs(c - it.y) - h / 2 - 7);
        // The highest point reads best with its label above, the lowest below
        if (it === items[0] && c > it.y) cost += 14;
        if (items.length > 1 && it === items[items.length - 1] && c < it.y) cost += 14;
        for (const o of items) {
          const gap = Math.abs(c - o.y) - h / 2 - 6;
          if (gap < 0) cost += 60 - gap * 4;
        }
        for (const [o, at] of placed) {
          const gap = Math.abs(c - at) - (h + o.h) / 2 - 1;
          if (gap < 0) cost += 400 - gap * 20;
        }
        for (const y of crossings) if (Math.abs(c - y) < h / 2) cost += 9;
        if (!best || cost < best.cost) best = { c, cost };
      }
      placed.set(it, best.c);
      total += best.cost;
    }
    return { placed, total };
  };
  const middleOut = [...items].sort((a, b) => Math.abs(b.y - (area.top + area.bottom) / 2) - Math.abs(a.y - (area.top + area.bottom) / 2));
  return [items, [...items].reverse(), middleOut].map(place).sort((a, b) => a.total - b.total)[0].placed;
}

const trendPointLabels = {
  id: 'trendPointLabels',
  afterDatasetsDraw(chart) {
    const { ctx, chartArea: area } = chart;
    const lines = chart.data.datasets
      .map((ds, d) => ({ ds, pts: chart.getDatasetMeta(d).data, on: chart.isDatasetVisible(d) }))
      .filter(l => l.on);
    chart.$labelBoxes = [];
    if (lines.length === 0 || lines.length > TREND_LABEL_LIMIT) return;

    const size = (area.right - area.left) / Math.max(1, chart.data.labels.length - 1) >= 44 ? 13 : 11.5;
    const h = size * 2 + 5;
    const lineY = (l, i, side) => {
      const j = i + side;
      if (l.ds.data[i] === null || j < 0 || j >= l.pts.length || l.ds.data[j] === null) return null;
      const t = Math.min(1, 12 / Math.abs(l.pts[j].x - l.pts[i].x));
      return l.pts[i].y + (l.pts[j].y - l.pts[i].y) * t;
    };

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${size}px Inter, "Noto Sans TC", sans-serif`;

    chart.data.labels.forEach((_, i) => {
      const items = lines.filter(l => l.ds.data[i] !== null).map(l => ({ l, h, x: l.pts[i].x, y: l.pts[i].y })).sort((a, b) => a.y - b.y);
      if (items.length === 0) return;
      const crossings = lines.flatMap(l => [lineY(l, i, -1), lineY(l, i, 1)]).filter(y => y !== null);

      const result = { placed: placeLabels(items, area, crossings) };

      result.placed.forEach((c, it) => {
        const { ds } = it.l;
        const price = `$${ds.data[i].toFixed(0)}`;
        const disc = formatDiscountZh(ds._discounts[i]);
        const w = Math.max(ctx.measureText(price).width, ctx.measureText(disc).width) + 4;
        const away = Math.abs(c - it.y) - h / 2;
        if (away > 14) {
          ctx.strokeStyle = ds.borderColor;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(it.x, it.y + Math.sign(c - it.y) * 7);
          ctx.lineTo(it.x, c - Math.sign(c - it.y) * h / 2);
          ctx.stroke();
        }
        chart.$labelBoxes.push({ i, x: it.x, w, top: c - h / 2, bottom: c + h / 2, name: ds.label, price, disc, away });
      });
    });

    // Text goes on last, with a white outline instead of a box so that lines stay whole
    ctx.lineJoin = 'round';
    for (const b of chart.$labelBoxes) {
      const color = chart.data.datasets.find(d => d.label === b.name).borderColor;
      [[b.price, b.top + size / 2 + 1], [b.disc, b.bottom - size / 2 - 1]].forEach(([text, y]) => {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 4;
        ctx.strokeText(text, b.x, y);
        ctx.fillStyle = readableInk(color);
        ctx.fillText(text, b.x, y);
      });
    }
    ctx.restore();
  }
};

function renderTrendChart(agg) {
  const canvas = document.getElementById('priceTrendChart');
  const ctx = canvas.getContext('2d');
  if (state.charts.priceTrend) state.charts.priceTrend.destroy();

  const labels = agg.sortedYms;
  const topNSelect = document.getElementById('trendTopNSelect');
  const hintEl = document.getElementById('trendProductHint');

  let datasets = [];

  const trend = computeTrendSeries(agg);

  if (state.trendMode === 'brand') {
    topNSelect.classList.add('hidden');
    const notes = [];
    if (state.filteredData.length === 0) notes.push('目前篩選沒有任何資料，請放寬上方條件');
    else {
      notes.push(trend.volumes.length > 1
        ? `容量會影響價格，所以 ${trend.volumes.join(' 和 ')} 分開畫（虛線空心點是 ${trend.volumes[0]}，實線實心點是 ${trend.volumes[1]}）`
        : `只比較 ${trend.volumes[0]}${trend.otherVolumes.length > 0 ? '，避免不同容量的價格混在一起' : ''}`);
      if (trend.otherVolumes.length > 0) notes.push(`其他容量（${trend.otherVolumes.join('、')}）請用上方「容量」篩選`);
      if (trend.missing.length > 0) notes.push(`${trend.missing.join('、')} 沒有 ${trend.text} 的資料`);
      if (state.filters['品牌'].size === 0) {
        notes.push(Array.from(trend.lines.values()).some(l => BRAND_CONFIG.compare.includes(l.brand))
          ? `未篩選品牌時，預設比較 ${compareText()}`
          : `目前篩選沒有 ${BRAND_CONFIG.compare.join(' 和 ')} 的資料，改列檔期最多的品牌`);
      }
    }
    hintEl.textContent = notes.join('；') + '。';
    hintEl.classList.remove('hidden');

    const lineSlots = trendBrandSlots(Array.from(new Set(Array.from(trend.lines.values(), l => l.brand))));
    datasets = trend.shown.map(name => {
      const { brand, volume } = trend.lines.get(name);
      const line = trendLineStyle(lineSlots.get(brand));
      // Same brand, same colour: the smaller volume is dashed, with hollow points
      if (trend.volumes.length > 1) {
        const small = volume === trend.volumes[0];
        line.borderDash = small ? [6, 5] : [];
        line.pointBackgroundColor = small ? '#FFFFFF' : line.borderColor;
      }
      const sMap = trend.series.get(name);
      return {
        label: name,
        data: labels.map(ym => sMap.has(ym) ? Number(sMap.get(ym).price.toFixed(2)) : null),
        _discounts: labels.map(ym => sMap.has(ym) ? sMap.get(ym).discount : null),
        ...line,
        cubicInterpolationMode: 'monotone',
        fill: false,
        spanGaps: false
      };
    });
  } else {
    const totalProds = trend.ranked.length;
    // Products picked in the page filter are all drawn, up to the ten lines that can still carry labels
    const picked = state.filters['品名'].size > 0 && totalProds <= TREND_LABEL_LIMIT;
    topNSelect.classList.toggle('hidden', totalProds <= 5 || picked);

    const limit = picked || state.trendTopN === 'all' ? totalProds : parseInt(state.trendTopN, 10);
    const shownProducts = trend.ranked.slice(0, limit);

    if (totalProds > shownProducts.length) {
      hintEl.textContent = `目前篩選共有 ${totalProds} 款品名，預設顯示檔期數前 ${shownProducts.length} 大品名；可透過上方「品名」篩選器精選比較。`;
      hintEl.classList.remove('hidden');
    } else {
      hintEl.textContent = '';
      hintEl.classList.add('hidden');
    }

    datasets = shownProducts.map((prod, idx) => {
      const line = trendLineStyle(idx);
      const pMap = trend.series.get(prod);
      const dataPts = labels.map(ym => {
        const v = pMap?.get(ym);
        return v ? Number(v.price.toFixed(2)) : null;
      });
      const discPts = labels.map(ym => {
        const v = pMap?.get(ym);
        return v ? v.discount : null;
      });

      return {
        label: prod,
        data: dataPts,
        _discounts: discPts,
        ...line,
        cubicInterpolationMode: 'monotone',
        fill: false,
        spanGaps: false
      };
    });
  }

  // Every month keeps enough width for its labels. A narrow screen scrolls sideways instead
  const box = canvas.parentElement;
  const outer = document.getElementById('trendScroll');
  const perMonth = 36;
  const labelled = datasets.length <= TREND_LABEL_LIMIT;
  box.style.minWidth = labelled ? `${labels.length * perMonth + 40}px` : '';
  box.style.height = `${labelled && datasets.length > 2 ? Math.min(800, 420 + (datasets.length - 2) * 55) : 420}px`;
  const roomPerMonth = (Math.max(outer.clientWidth, labelled ? labels.length * perMonth + 40 : 0) - 52) / Math.max(1, labels.length);
  if (!labelled) {
    hintEl.textContent = `${hintEl.classList.contains('hidden') ? '' : hintEl.textContent}目前有 ${datasets.length} 條線，超過 ${TREND_LABEL_LIMIT} 條時不標數字，請縮小篩選範圍。`;
    hintEl.classList.remove('hidden');
  }

  state.charts.priceTrend = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets },
    plugins: [trendPointLabels],
    options: {
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { top: 0, right: 26, left: 26, bottom: 4 } },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          align: 'start',
          labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 14, color: theme().text2, font: { size: 13, weight: '600' } }
        },
        tooltip: {
          backgroundColor: theme().text1,
          padding: 10,
          cornerRadius: 10,
          callbacks: {
            label: (context) => {
              const val = context.parsed.y;
              if (val === null || val === undefined) return '';
              const disc = context.dataset._discounts?.[context.dataIndex];
              const discStr = disc !== null && disc !== undefined
                ? `（${formatDiscountZh(disc)} / ${disc.toFixed(2)}）`
                : '';
              return `${context.dataset.label}：$${val.toFixed(1)} ${discStr}`;
            }
          }
        },
        datalabels: { display: false }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { color: theme().line },
          ticks: {
            color: theme().text3,
            font: { size: 12 },
            maxRotation: 0,
            autoSkip: roomPerMonth < 30,
            callback: (_, i) => {
              const [y, m] = labels[i].split('-');
              return i === 0 || m === '01' ? [`${Number(m)}月`, y] : `${Number(m)}月`;
            }
          }
        },
        y: { display: false, beginAtZero: false, grace: '32%' }
      }
    }
  });
}

// Months in which a channel has data at all, whatever the product filters say.
// Promotions that run over from the month before do not count as data for that month
function coveredChannelMonths() {
  const scope = filterRows(state.rawData, ['年份', '月份', '品牌', '品名', '口味類別', '容量', '酒精%', '季限or長銷', '有糖/無糖']);
  return {
    channels: Array.from(new Set(scope.map(r => r['通路']))),
    covered: new Set(scope.map(r => `${r['通路']}|${r['歸屬年月']}`))
  };
}

// A promotion can run a few days into a month that its channel has no data for. The rest of that
// month would count at list price and look like a price rise, so every chart leaves that channel out
function coveredMetrics(rows, yms) {
  const { covered } = coveredChannelMonths();
  const result = computeWeightedMetrics(rows, yms);
  result.forEach((list, ym) => result.set(ym, list.filter(x => covered.has(`${x.channel}|${ym}`))));
  return result;
}

// Channel by brand: mean of the monthly weighted discounts, the same method as the YoY averages
const CHANNEL_ROW_LIMIT = 10;
const CHANNEL_FIRST_BRANDS = BRAND_CONFIG.firstRows;

function computeChannelTable(agg) {
  const activeYms = new Set(agg.sortedYms);
  const cells = new Map();
  const skus = new Map();
  const months = new Map();
  coveredMetrics(filterRows(state.rawData, ['年份', '月份']), activeYms).forEach((list, ym) => {
    for (const item of list) {
      const brand = trendLineName(item.brand);
      const key = `${brand}|${item.channel}`;
      if (!cells.has(key)) cells.set(key, { byYm: new Map(), skus: new Map() });
      const cell = cells.get(key);
      if (!cell.byYm.has(ym)) cell.byYm.set(ym, []);
      cell.byYm.get(ym).push(item.weightedDiscount);
      if (!cell.skus.has(item.skuKey)) cell.skus.set(item.skuKey, new Map());
      cell.skus.get(item.skuKey).set(ym, item.weightedDiscount);
      if (!skus.has(brand)) skus.set(brand, new Set());
      skus.get(brand).add(item.skuKey);
      if (!months.has(item.channel)) months.set(item.channel, new Set());
      months.get(item.channel).add(ym);
    }
  });
  const mean = arr => arr.reduce((t, x) => t + x, 0) / arr.length;
  const short = ym => `${ym.slice(2, 4)}/${Number(ym.slice(5))}`;
  const channels = Array.from(months.keys())
    .map(name => ({ name, yms: Array.from(months.get(name)).sort() }))
    .sort((a, b) => b.yms.length - a.yms.length || a.name.localeCompare(b.name, 'zh-Hant'))
    .map(c => ({ name: c.name, period: c.yms.length > 1 ? `${short(c.yms[0])}–${short(c.yms[c.yms.length - 1])}` : short(c.yms[0]) }));
  const rank = b => { const i = CHANNEL_FIRST_BRANDS.indexOf(b); return i < 0 ? CHANNEL_FIRST_BRANDS.length : i; };
  const rows = Array.from(skus.keys())
    .sort((a, b) => rank(a) - rank(b) || skus.get(b).size - skus.get(a).size || a.localeCompare(b, 'zh-Hant'))
    .map(brand => ({
      brand,
      cells: channels.map(c => {
        const cell = cells.get(`${brand}|${c.name}`);
        return cell ? { discount: mean(Array.from(cell.byYm.values()).map(mean)), count: cell.skus.size, skus: cell.skus } : null;
      })
    }));
  return { channels, rows };
}

// The items counted in one cell, with the same months and discounts as the cell
function channelItems(cell) {
  const rowsOf = new Map(Array.from(cell.skus.keys(), k => [k, []]));
  filterRows(state.rawData, ['年份', '月份']).forEach(r => rowsOf.get(r._skuKey)?.push(r));
  const ymOf = d => formatYm(d.getUTCFullYear(), d.getUTCMonth() + 1);
  return Array.from(cell.skus, ([sku, byYm]) => {
    const monthly = Array.from(byYm.values());
    const promos = rowsOf.get(sku).filter(r => {
      const from = r['Start_Date'] ? ymOf(r['Start_Date']) : r['歸屬年月'];
      const to = r['End_Date'] ? ymOf(r['End_Date']) : from;
      return Array.from(byYm.keys()).some(ym => ym >= from && ym <= to);
    });
    const list = key => Array.from(new Set(promos.map(r => r[key]))).join('、');
    return {
      product: promos[0]['品名'], volume: promos[0]['容量'], flavor: list('口味類別'), season: list('季限or長銷'),
      discount: monthly.reduce((t, x) => t + x, 0) / monthly.length,
      lowest: Math.min(...promos.map(r => r['促銷折數']))
    };
  }).sort((a, b) => a.discount - b.discount || a.product.localeCompare(b.product, 'zh-Hant'));
}

function channelItemsRow(brand, channel, cell, span) {
  const items = channelItems(cell);
        return `<tr id="channelItems"><td colspan="${span}" class="channel-items">
    <div class="flex items-center justify-between gap-3 px-3.5 pt-3 pb-1">
      <p class="font-semibold text-[color:var(--ink)]">${escapeHtml(brand)}・${escapeHtml(channel)}：${items.length} 支${items.length > 8 ? '<span class="font-normal text-[color:var(--text3)]">（往下捲動看全部）</span>' : ''}</p>
      <button type="button" data-channel-close class="px-3 py-1 text-xs font-semibold rounded-full border border-[color:var(--line)] bg-[color:var(--card)] text-[color:var(--ink)] hover:bg-[color:var(--soft)] transition-colors shrink-0">收合</button>
    </div>
    <div class="overflow-y-auto max-h-[400px]">
      <table class="w-full text-xs sm:text-sm">
        <thead class="text-[color:var(--text2)]"><tr>
          <th class="text-left font-semibold">品名</th><th class="text-left font-semibold">容量</th>
          <th class="text-left font-semibold hidden sm:table-cell">口味類別</th><th class="text-left font-semibold hidden sm:table-cell">季限/長銷</th>
          <th class="text-right font-semibold whitespace-nowrap">平均折數</th><th class="text-right font-semibold whitespace-nowrap">最低折數</th>
        </tr></thead>
        <tbody>${items.map(x => `<tr class="border-t border-[color:var(--line-soft)] text-[color:var(--text2)]">
          <td class="font-semibold text-[color:var(--text1)]">${escapeHtml(x.product)}</td><td class="whitespace-nowrap">${escapeHtml(x.volume)}</td>
          <td class="hidden sm:table-cell">${escapeHtml(x.flavor)}</td><td class="hidden sm:table-cell">${escapeHtml(x.season)}</td>
          <td class="text-right font-semibold text-[color:var(--text1)]">${formatDiscountZh(x.discount)}</td><td class="text-right">${formatDiscountZh(x.lowest)}</td>
        </tr>`).join('')}</tbody>
      </table>
    </div>
  </td></tr>`;
}

function toggleChannelPick(brand, channel) {
  const same = state.channelPick?.brand === brand && state.channelPick?.channel === channel;
  state.channelPick = same ? null : { brand, channel };
  renderChannelTable(state.lastAggregates);
  Array.from(document.querySelectorAll('[data-channel-cell]'))
    .find(b => b.dataset.channelCell === JSON.stringify([brand, channel]))?.focus({ preventScroll: true });
  document.getElementById('channelItems')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

document.getElementById('channelTable').addEventListener('click', e => {
  const cell = e.target.closest('[data-channel-cell]');
  if (cell) toggleChannelPick(...JSON.parse(cell.dataset.channelCell));
  else if (e.target.closest('[data-channel-close]')) toggleChannelPick(state.channelPick.brand, state.channelPick.channel);
});

function renderChannelTable(agg) {
  const { channels, rows } = computeChannelTable(agg);
  const shown = state.channelShowAll ? rows : rows.slice(0, CHANNEL_ROW_LIMIT);
  const values = shown.flatMap(r => r.cells.filter(Boolean).map(c => c.discount));
  const low = Math.min(...values), high = Math.max(...values);
  // Darker means a deeper discount, scaled to the brands on show
  const shade = d => heatColor(theme().accent, high > low ? (high - d) / (high - low) * 0.6 : 0.1);
  state.channelTable = { channels, rows: shown, shade };
  const pick = state.channelPick;
  if (pick && !rows.some(r => r.brand === pick.brand && r.cells.some((c, i) => c && channels[i].name === pick.channel))) state.channelPick = null;
  const isPicked = (brand, i) => state.channelPick?.brand === brand && state.channelPick.channel === channels[i].name;

  const more = document.getElementById('channelMoreBtn');
  more.classList.toggle('hidden', rows.length <= CHANNEL_ROW_LIMIT);
  more.textContent = state.channelShowAll ? `只看前 ${CHANNEL_ROW_LIMIT} 個品牌` : `顯示全部 ${rows.length} 個品牌`;

  const box = document.getElementById('channelTable');
  if (rows.length === 0) {
    box.innerHTML = '<p class="px-4 py-8 text-center text-sm text-[color:var(--text3)]">目前篩選無資料</p>';
    return;
  }
  box.innerHTML = `<table class="channel-table w-full table-fixed tabular-nums">
    <thead class="bg-[color:var(--field)] text-[color:var(--ink)]"><tr>
      <th class="channel-brand text-left font-semibold align-bottom">品牌</th>
      ${channels.map(c => `<th class="text-center font-semibold align-bottom">${escapeHtml(c.name).replace('(', '<wbr>(')}<span class="channel-sub block font-normal text-[color:var(--text3)]">${c.period}</span></th>`).join('')}
    </tr></thead>
    <tbody>${shown.map(r => `<tr>
      <td class="font-semibold text-[color:var(--text1)] break-words">${escapeHtml(r.brand)}</td>
      ${r.cells.map((c, i) => c
        ? `<td><button type="button" class="channel-cell" data-channel-cell="${escapeHtml(JSON.stringify([r.brand, channels[i].name]))}" aria-expanded="${isPicked(r.brand, i)}" title="查看品項" style="background:${shade(c.discount)};color:${inkOn(shade(c.discount))}"><span class="block font-semibold">${formatDiscountZh(c.discount)}</span><span class="channel-sub block">${c.count} 支</span></button></td>`
        : '<td class="text-center text-[color:var(--line-strong)]">–</td>').join('')}
    </tr>${r.cells.map((c, i) => c && isPicked(r.brand, i) ? channelItemsRow(r.brand, channels[i].name, c, channels.length + 1) : '').join('')}`).join('')}</tbody></table>`;
}

document.getElementById('channelMoreBtn').addEventListener('click', () => {
  state.channelShowAll = !state.channelShowAll;
  renderChannelTable(state.lastAggregates);
});

// YoY table: brand choice and comparison basis
const YOY_MAIN_BRANDS = BRAND_CONFIG.yoyButtons;

function yoyBrandMatches(brand) {
  const [kind, name] = [state.yoyBrand.slice(0, 2), state.yoyBrand.slice(2)];
  return !state.yoyBrand || (kind === 'g:' ? trendBrandGroup(brand) === name : brand === name);
}

const yoyBrandLabel = () => !state.yoyBrand ? '全部（依上方篩選）' : state.yoyBrand.slice(2) + (state.yoyBrand.startsWith('g:') && familyNote(state.yoyBrand.slice(2)) ? `（${familyNote(state.yoyBrand.slice(2))}）` : '');

function renderYoYControls() {
  const brands = Array.from(new Set(state.filteredData.map(r => r['品牌']))).sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  // With brands picked in the page filter, offer those brands. A family button would suggest more than the filter holds
  const filtered = state.filters['品牌'].size > 0;
  if (!brands.some(yoyBrandMatches) || (filtered && state.yoyBrand.startsWith('g:'))) state.yoyBrand = '';
  const groups = filtered ? [] : YOY_MAIN_BRANDS.filter(g => brands.some(b => trendBrandGroup(b) === g));
  const others = filtered ? brands : brands.filter(b => !YOY_MAIN_BRANDS.includes(b) || familyNote(b));
  const pill = (attr, value, label, active) => `<button type="button" ${attr}="${escapeHtml(value)}" aria-pressed="${active}" class="px-2.5 py-1 text-xs font-semibold rounded-full transition-all ${active ? 'bg-[color:var(--primary)] text-white shadow-sm' : 'text-[color:var(--text2)] hover:text-[color:var(--primary)]'}">${escapeHtml(label)}</button>`;
  const group = html => `<div class="inline-flex rounded-full bg-[color:var(--track)] p-1">${html}</div>`;
  const box = document.getElementById('yoyControls');
  box.innerHTML = group(pill('data-yoy-brand', '', '全部', !state.yoyBrand) + groups.map(g => pill('data-yoy-brand', `g:${g}`, g, state.yoyBrand === `g:${g}`)).join(''))
    + `<select id="yoyBrandSelect" aria-label="其他品牌" class="max-w-[140px] text-xs bg-[color:var(--field)] border border-[color:var(--line)] rounded-full px-3 py-1.5 text-[color:var(--text2)] font-medium focus:outline-none focus:ring-2 focus:ring-[color:var(--line-strong)]">
        <option value="">單一品牌…</option>${others.map(b => `<option value="b:${escapeHtml(b)}" ${state.yoyBrand === `b:${b}` ? 'selected' : ''}>${escapeHtml(b)}</option>`).join('')}
      </select>`
    + group(pill('data-yoy-basis', 'same', '同基期', state.yoyBasis === 'same') + pill('data-yoy-basis', 'all', '全部資料', state.yoyBasis === 'all'));
  const update = (key, value, focus) => {
    state[key] = value;
    renderYoYTable();
    box.querySelector(focus)?.focus();
  };
  box.querySelectorAll('[data-yoy-brand]').forEach(b => b.addEventListener('click', () => update('yoyBrand', b.dataset.yoyBrand, `[data-yoy-brand="${b.dataset.yoyBrand}"]`)));
  box.querySelectorAll('[data-yoy-basis]').forEach(b => b.addEventListener('click', () => update('yoyBasis', b.dataset.yoyBasis, `[data-yoy-basis="${b.dataset.yoyBasis}"]`)));
  box.querySelector('select').addEventListener('change', e => update('yoyBrand', e.target.value, 'select'));
}

// The year to compare: one picked in the page filter, otherwise the latest year with at least three months
// that can be compared, so that a year that has just begun does not hide the full one before it
const YOY_MIN_MONTHS = 3;
function yoyYear(years, covered) {
  const latest = years[years.length - 1];
  if (years.length === 1) return { year: latest, latest, months: 0 };
  const channels = Array.from(new Set(Array.from(covered, k => k.split('|')[0])));
  const comparable = y => Array.from(new Set(state.filteredData.filter(r => r['促銷年份'] === y).map(r => r['促銷月份'])))
    .filter(m => channels.some(ch => covered.has(`${ch}|${formatYm(y, m)}`) && covered.has(`${ch}|${formatYm(y - 1, m)}`))).length;
  const counts = new Map(years.map(y => [y, comparable(y)]));
  const newestFirst = [...years].reverse();
  const year = newestFirst.find(y => counts.get(y) >= YOY_MIN_MONTHS)
    ?? newestFirst.reduce((best, y) => counts.get(y) > counts.get(best) ? y : best, latest);
  return { year, latest, months: counts.get(latest) };
}

// A phone has no room for last year's column beside two volumes. The change is still shown
const yoyNarrow = () => window.innerWidth <= 640 && state.yoyMetrics.length > 2;

function renderYoYHead(currYear, prevYear) {
  const n = state.yoyMetrics.length, narrow = yoyNarrow();
  const first = n > 2 ? (narrow ? 15 : 10) : 15;
  const group = (100 - first) / n;
  const share = narrow ? [0.42, 0.58] : [0.27, 0.27, 0.46];
  document.getElementById('yoyCols').innerHTML = `<col style="width:${first}%" />` + state.yoyMetrics.map(() => share.map(x => `<col style="width:${(group * x).toFixed(2)}%" />`).join('')).join('');
  const line = 'border-l border-[color:var(--line-soft)]';
  document.getElementById('yoyHead').innerHTML = `
    <tr><th rowspan="2" class="text-left font-semibold align-bottom">月份</th>${state.yoyMetrics.map(x => `<th colspan="${share.length}" class="text-center font-semibold ${line}">${escapeHtml(x.label)}</th>`).join('')}</tr>
    <tr>${state.yoyMetrics.map(() => `<th class="text-right font-medium ${line}">${currYear}</th>${narrow ? '' : `<th class="text-right font-medium">${prevYear}</th>`}<th class="text-center font-medium">變化</th>`).join('')}</tr>`;
}

function renderYoYTable() {
  const tbody = document.getElementById('yoyTableBody');
  const subtitle = document.getElementById('yoySubtitle');
  tbody.innerHTML = '';
  state.yoyRows = [];
  state.yoyMetrics = [{ type: 'discount', label: '加權折數' }];
  renderYoYHead('當期', '去年');
  renderYoYControls();

  const filteredYears = Array.from(new Set(state.filteredData.map(r => r['促銷年份']))).sort((a, b) => a - b);

  if (filteredYears.length === 0) {
    document.getElementById('yoyNote').textContent = '';
    tbody.innerHTML = `<tr><td colspan="10" class="px-4 py-8 text-center text-[color:var(--text3)]">目前篩選無可比對資料</td></tr>`;
    return;
  }

  const { channels, covered } = coveredChannelMonths();
  const { year: currYear, latest, months: latestMonths } = yoyYear(filteredYears, covered);
  const prevYear = currYear - 1;
  const yearNote = currYear === latest ? '' : `（${latest} 年只有 ${latestMonths} 個月能比，要看請在上方「年份」選 ${latest}）`;
  subtitle.textContent = `當期 ${currYear} 年，去年 ${prevYear} 年${yearNote}。折數以兩位數相減，例如 8折（80）變 77折，就是加深 0.3折`;

  const monthsSet = new Set(
    state.filteredData
      .filter(r => r['促銷年份'] === currYear)
      .map(r => r['促銷月份'])
  );
  if (monthsSet.size === 0) {
    state.filteredData.forEach(r => monthsSet.add(r['促銷月份']));
  }
  const allMonths = Array.from(monthsSet).sort((a, b) => a - b);

  // Channels without data in one of the two years distort the comparison, so name them
  const inBothYears = (ch, m) => covered.has(`${ch}|${formatYm(currYear, m)}`) && covered.has(`${ch}|${formatYm(prevYear, m)}`);
  const sameBasis = state.yoyBasis === 'same';
  const sortedMonths = sameBasis ? allMonths.filter(m => channels.some(ch => inBothYears(ch, m))) : allMonths;
  const gaps = [];
  channels.forEach(ch => [currYear, prevYear].forEach(y => {
    const other = y === currYear ? prevYear : currYear;
    const miss = allMonths.filter(m => !covered.has(`${ch}|${formatYm(y, m)}`) && covered.has(`${ch}|${formatYm(other, m)}`));
    if (miss.length > 0) {
      const run = miss.length > 1 && miss[miss.length - 1] - miss[0] === miss.length - 1;
      gaps.push(`${ch} 缺 ${y} 年 ${run ? `${miss[0]}–${miss[miss.length - 1]}` : miss.join('、')} 月`);
    }
  }));
  const basisNote = (sameBasis
    ? `同基期：只比兩年都有資料的通路和月份${gaps.length > 0 ? `，未納入：${gaps.join('；')}` : ''}。只有一年有資料的月份不計入季平均與總平均。`
    : gaps.length > 0 ? `資料提醒：${gaps.join('；')}。這些月份兩年比的通路不同，請改看「同基期」再下結論。` : '');

  if (!Array.from(covered).some(k => k.includes(`|${prevYear}-`))) {
    document.getElementById('yoyNote').textContent = '';
    tbody.innerHTML = `<tr><td colspan="10" class="px-4 py-8 text-center text-[color:var(--text3)]">檔案裡沒有 ${prevYear} 年的資料可以比較，請把「年份」改選其他年度或全部</td></tr>`;
    return;
  }
  if (sortedMonths.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="px-4 py-8 text-center text-[color:var(--text3)]">目前篩選沒有兩年都有資料的通路和月份，可切換「全部資料」查看</td></tr>`;
    return;
  }

  const neededYms = new Set();
  sortedMonths.forEach(m => {
    neededYms.add(formatYm(currYear, m));
    neededYms.add(formatYm(prevYear, m));
  });
  const nonDateRows = filterRows(state.rawData, ['年份', '月份']).filter(r => yoyBrandMatches(r['品牌']));
  const weightedMap = coveredMetrics(nonDateRows, neededYms);

  // Price columns: one group per volume that has data in both years, so a change in the size mix cannot look like a price change
  const inYears = nonDateRows.filter(r => neededYms.has(r['歸屬年月']));
  const soldIn = y => new Set(inYears.filter(r => r['促銷年份'] === y).map(r => r['容量']));
  const [currVolumes, prevVolumes] = [soldIn(currYear), soldIn(prevYear)];
  const bothYears = inYears.filter(r => currVolumes.has(r['容量']) && prevVolumes.has(r['容量']));
  const volumes = mainVolumes(bothYears.length > 0 ? bothYears : inYears);
  const otherVolumes = Array.from(new Set(inYears.map(r => r['容量']))).filter(v => !volumes.includes(v)).sort(byVolume);
  state.yoyMetrics = [
    ...volumes.map(volume => ({ type: 'price', volume, label: `${volume} 促銷價` })),
    { type: 'discount', label: volumes.length + otherVolumes.length > 1 ? '折數（全部容量）' : '加權折數' }
  ];
  renderYoYHead(currYear, prevYear);
  const narrow = yoyNarrow();
  document.getElementById('yoyNote').textContent = `${basisNote}容量會影響價格，所以促銷價依容量分開比${otherVolumes.length > 0 ? `；其他容量（${otherVolumes.join('、')}）請用上方「容量」篩選` : ''}。${nonDateRows.some(r => r['品牌'] !== nonDateRows[0]['品牌']) ? '目前包含多個品牌，價格也會受品牌組合影響，看單一品牌較準。' : ''}${narrow ? '手機畫面不列去年數字，完整數字請看電腦版或下載檔案。' : ''}`;

  const getPeriodStats = (year, month) => {
    const skuList = (weightedMap.get(formatYm(year, month)) || []).filter(x => !sameBasis || inBothYears(x.channel, month));
    const mean = (list, key) => list.length > 0 ? list.reduce((t, x) => t + x[key], 0) / list.length : null;
    return state.yoyMetrics.map(x => x.type === 'price' ? mean(skuList.filter(i => i.volume === x.volume), 'weightedPrice') : mean(skuList, 'weightedDiscount'));
  };

  const fmtYoYCell = (currVal, prevVal, type, row = 'month') => {
    const fmtVal = v => v === null || v === undefined ? '–' : type === 'price' ? `$${v.toFixed(1)}` : formatDiscountZh(v);
    const badge = (dir, word, size) => `<span class="yoy-badge yoy-${dir}"><span>${dir === 'down' ? '▼' : '▲'} ${word}</span> <span>${size}</span></span>`;

    const soft = 'text-[color:var(--text2)]';
    const strong = 'text-[color:var(--text1)]';
    const line = row !== 'month' ? 'border-[color:var(--line-strong)]' : 'border-[color:var(--line-soft)]';
    let change = `<span class="${soft}">無法比較</span>`;
    if (currVal !== null && prevVal !== null && prevVal !== 0) {
      // Discounts compare the rounded figures shown in the table
      const diff = type === 'discount' ? Math.round(currVal * 100) - Math.round(prevVal * 100) : ((currVal - prevVal) / prevVal) * 100;
      const size = type === 'discount' ? `${Math.abs(diff) / 10}折` : `${Math.abs(diff).toFixed(1)}%`;
      if (type === 'discount' ? diff === 0 : Math.abs(diff) < 0.05) change = `<span class="${soft}">持平</span>`;
      else if (type === 'discount') change = diff < 0 ? badge('down', '加深', size) : badge('up', '變淺', size);
      else change = diff < 0 ? badge('down', '降', size) : badge('up', '漲', size);
    }
    return `
      <td class="text-right font-semibold ${strong} border-l ${line}">${fmtVal(currVal)}</td>
      ${narrow ? '' : `<td class="text-right ${soft}">${fmtVal(prevVal)}</td>`}
      <td class="text-center">${change}</td>`;
  };

  const cellsOf = (values, row) => state.yoyMetrics.map((x, i) => fmtYoYCell(values[i][0], values[i][1], x.type, row)).join('');
  const avgArr = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
  const quarterOf = m => Math.ceil(m / 3);
  // Mean of the months. On the same basis, a month counts only if both years have a figure for that column
  const averageOf = months => state.yoyMetrics.map((_, i) => {
    const pairs = months.map(x => x.values[i]).filter(([c, p]) => !sameBasis || (c !== null && p !== null));
    return [0, 1].map(side => avgArr(pairs.map(pair => pair[side]).filter(v => v !== null)));
  });
  const done = [];
  let quarter = [];

  const addQuarterRow = () => {
    const months = quarter.map(x => x.m);
    const range = months.length === 3 ? `${months[0]}–${months[2]}` : months.join('、');
    const values = averageOf(quarter);
    const tr = document.createElement('tr');
    tr.className = 'bg-[color:var(--quarter)]';
    tr.innerHTML = `
      <td class="yoy-mark font-bold text-[color:var(--ink)]"><span class="inline-block">Q${quarterOf(months[0])}</span> <span class="inline-block">平均</span><span class="yoy-range block font-normal text-[color:var(--text2)]">${range} 月</span></td>
      ${cellsOf(values, 'quarter')}
    `;
    tbody.appendChild(tr);
    state.yoyRows.push({ kind: 'quarter', label: `Q${quarterOf(months[0])} 平均（${range} 月）`, values });
    quarter = [];
  };

  for (const m of sortedMonths) {
    const [curr, prev] = [getPeriodStats(currYear, m), getPeriodStats(prevYear, m)];
    const values = state.yoyMetrics.map((_, i) => [curr[i], prev[i]]);
    state.yoyRows.push({ kind: 'month', label: `${m} 月`, values });

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-[color:var(--field)] transition-colors';
    tr.innerHTML = `
      <td class="font-medium text-[color:var(--ink)]">${m} 月</td>
      ${cellsOf(values)}
    `;
    tbody.appendChild(tr);

    quarter.push({ m, values });
    done.push({ m, values });
    const next = sortedMonths[sortedMonths.indexOf(m) + 1];
    if (!next || quarterOf(next) !== quarterOf(m)) addQuarterRow();
  }

  const values = averageOf(done);
  const trSum = document.createElement('tr');
  trSum.className = 'bg-[color:var(--line)] font-semibold';
  trSum.innerHTML = `
    <td class="font-bold text-[color:var(--text1)]"><span class="inline-block">${sortedMonths.length === 12 ? '全年' : '期間'}</span><span class="inline-block">平均</span></td>
    ${cellsOf(values, 'total')}
  `;
  tbody.appendChild(trSum);
  state.yoyRows.push({ kind: 'total', label: sortedMonths.length === 12 ? '全年平均' : '期間平均', values });
}

// Own brands stay on the short list even when they are outside the top 10
const SKU_BRAND_LIMIT = 10;

function renderSkuCountChart(agg) {
  const canvas = document.getElementById('skuCountChart');
  if (state.charts.skuCount) state.charts.skuCount.destroy();

  const hint = document.getElementById('skuHint');
  hint.classList.toggle('hidden', state.skuMode !== 'brand');
  state.skuBrandLines = state.skuMode === 'brand' && agg.sortedYms.length > 1 ? skuBrandSeries(agg.sortedYms) : null;
  if (state.skuBrandLines) return renderSkuBrandLines(canvas, hint);
  hint.textContent = '目前只有一個月的資料，畫不成線，先以長條顯示各品牌合計。';
  canvas.parentElement.style.height = '500px';

  const byMonth = state.skuMode === 'month';
  const source = byMonth ? agg.skuByMonth : agg.skuByBrand;
  const all = byMonth ? agg.sortedYms : Array.from(source.keys()).sort((a, b) => source.get(b).total.size - source.get(a).total.size);
  const short = all.filter((b, i) => i < SKU_BRAND_LIMIT || isOwnBrand(b));
  const canShorten = !byMonth && state.filters['品牌'].size === 0 && short.length < all.length;
  const labels = canShorten && !state.skuShowAll ? short : all;

  const more = document.getElementById('skuMoreBtn');
  more.classList.toggle('hidden', !canShorten);
  more.textContent = state.skuShowAll ? '只看主要品牌' : `顯示全部 ${all.length} 個品牌`;

  const sizes = kind => labels.map(k => source.get(k)?.[kind].size || 0);
  const products = kind => labels.map(k => countProducts(source.get(k)?.[kind]));
  state.skuTable = labels.map((k, i) => ({ key: k, total: sizes('total')[i], totalProducts: products('total')[i],
    regular: sizes('regular')[i], regularProducts: products('regular')[i], seasonal: sizes('seasonal')[i], seasonalProducts: products('seasonal')[i] }));

  // One month alone has no line to draw, so it stays a bar
  const asLine = byMonth && labels.length > 1;

  // A narrow screen scrolls sideways instead of squeezing the labels
  canvas.parentElement.style.minWidth = `${labels.length * 50 + 60}px`;

  const segment = (label, kind, color) => ({
    label, data: sizes(kind), _products: products(kind), backgroundColor: color, stack: 'sku', maxBarThickness: 52, categoryPercentage: 0.72, barPercentage: 1,
    datalabels: {
      color: inkOn(color), font: { size: 15, weight: '600' }, anchor: 'center', align: 'center',
      display: ctx => {
        const bar = ctx.chart.getDatasetMeta(ctx.datasetIndex).data[ctx.dataIndex];
        return ctx.dataset.data[ctx.dataIndex] > 0 && Math.abs(bar.base - bar.y) >= 19;
      },
      formatter: v => v
    }
  });
  const line = (label, kind, color, pointStyle, extra) => ({
    label, data: sizes(kind), _products: products(kind), borderColor: color, backgroundColor: color, borderWidth: 3,
    pointStyle, pointRadius: 5, pointHoverRadius: 7, pointBorderWidth: 2, pointBackgroundColor: '#FFFFFF',
    cubicInterpolationMode: 'monotone', fill: false, datalabels: { display: false }, ...extra
  });
  const { primary, accent, text3 } = theme();
  // With only 常態品 or only 季限品 left, its line is the total, so one line says it all
  const kinds = ['regular', 'seasonal'].filter(kind => sizes(kind).some(n => n > 0));
  state.charts.skuCount = new Chart(canvas.getContext('2d'), {
    type: asLine ? 'line' : 'bar',
    data: {
      labels,
      datasets: asLine ? [
        ...(kinds.length === 1 ? [] : [line('總支數', 'total', softColor(text3, 0.6), 'circle', { _total: true, borderDash: [6, 5] })]),
        ...kinds.map(kind => kind === 'regular'
          ? line('常態品支數', kind, softColor(primary, 0.7), 'circle', { _total: kinds.length === 1 })
          : line('季限品支數', kind, softColor(accent, 0.8), 'rect', { _total: kinds.length === 1 }))
      ] : [segment('常態品支數', 'regular', softColor(primary, 0.45)), segment('季限品支數', 'seasonal', softColor(accent, 0.5))]
    },
    plugins: [asLine ? skuLineLabels : skuTotalLabels],
    options: {
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      interaction: asLine ? { mode: 'index', intersect: false } : { mode: 'nearest', intersect: true },
      layout: { padding: { top: 4, left: asLine ? 26 : 0, right: asLine ? 26 : 0 } },
      plugins: {
        legend: { position: 'top', align: 'start', labels: { usePointStyle: true, ...(asLine ? {} : { pointStyle: 'circle' }), boxWidth: 9, boxHeight: 9, padding: 18, color: theme().text2, font: { size: 15, weight: '600' } } },
        tooltip: {
          backgroundColor: theme().text1, padding: 12, cornerRadius: 10, titleFont: { size: 14 }, bodyFont: { size: 14 },
          callbacks: { label: c => `${c.dataset.label}：${c.parsed.y} 支（${c.dataset._products[c.dataIndex]} 款）` }
        }
      },
      scales: {
        x: {
          stacked: !asLine, grid: { display: false }, border: { color: theme().line },
          ticks: {
            color: theme().text2, font: { size: 14 }, maxRotation: byMonth ? 0 : 45, autoSkip: false,
            callback: (_, i) => {
              if (!byMonth) return labels[i];
              const [y, m] = labels[i].split('-');
              return i === 0 || m === '01' ? [`${Number(m)}月`, y] : `${Number(m)}月`;
            }
          }
        },
        y: { stacked: !asLine, display: false, beginAtZero: true, afterDataLimits: axis => { axis.max *= 1.2; if (asLine) axis.min = -axis.max * 0.1; } }
      }
    }
  });
}

// Monthly 支數 per brand, split into LTO (季限) and Core (常態). Without a brand filter the
// configured pair is compared, as in the price trend; when neither is left, the largest brands are
const SKU_LINE_LIMIT = 6;
const SKU_LINE_DEFAULT = BRAND_CONFIG.compare;
function skuBrandSeries(yms) {
  const byBrand = new Map();
  for (const r of state.filteredData) {
    const name = trendLineName(r['品牌']);
    if (!byBrand.has(name)) byBrand.set(name, { all: new Set(), months: new Map() });
    const brand = byBrand.get(name);
    const ym = r['歸屬年月'];
    if (!brand.months.has(ym)) brand.months.set(ym, { total: new Set(), seasonal: new Set(), regular: new Set() });
    const month = brand.months.get(ym);
    brand.all.add(r._skuKey);
    month.total.add(r._skuKey);
    if (r['季限or長銷'] === '季限') month.seasonal.add(r._skuKey);
    if (r['季限or長銷'] === '長銷') month.regular.add(r._skuKey);
  }
  const ranked = Array.from(byBrand.keys()).sort((a, b) => byBrand.get(b).all.size - byBrand.get(a).all.size);
  const picked = state.filters['品牌'].size > 0;
  const defaults = SKU_LINE_DEFAULT.filter(b => byBrand.has(b));
  const shown = picked || defaults.length === 0 ? ranked.slice(0, SKU_LINE_LIMIT) : defaults;
  return {
    picked, usesDefaults: !picked && defaults.length > 0, hiddenCount: ranked.length - shown.length,
    brands: shown.map(name => ({
      name,
      points: yms.map(ym => {
        const m = byBrand.get(name).months.get(ym);
        return {
          ym, total: m?.total.size || 0, seasonal: m?.seasonal.size || 0, regular: m?.regular.size || 0,
          totalProducts: countProducts(m?.total), seasonalProducts: countProducts(m?.seasonal), regularProducts: countProducts(m?.regular)
        };
      })
    }))
  };
}

function renderSkuBrandLines(canvas, hint) {
  const { brands, picked, usesDefaults, hiddenCount } = state.skuBrandLines;
  const labels = brands[0].points.map(p => p.ym);
  document.getElementById('skuMoreBtn').classList.add('hidden');

  const notes = ['每條線是該品牌的總支數；LTO＝季限品、Core＝常態品'];
  if (usesDefaults) notes.push(`比較品牌請用上方「品牌」篩選，未選時預設比較 ${compareText()}`);
  else if (hiddenCount > 0) notes.push(`${picked ? '已選品牌較多' : '未篩選品牌'}，只畫支數最多的 ${brands.length} 個，其他請看「品牌合計」`);
  // Four or more brands over many months leave room for the figures only
  const compact = brands.length > 3 && labels.length > 9;
  if (compact) notes.splice(1, 0, '品牌和月份較多時，點旁小字依序為「LTO/Core」支數');
  hint.textContent = notes.join('；') + '。';

  const box = canvas.parentElement;
  box.style.minWidth = `${labels.length * 50 + 60}px`;
  box.style.height = `${500 + Math.max(0, brands.length - 2) * 70}px`;

  const slots = trendBrandSlots(brands.map(b => b.name));
  state.charts.skuCount = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: brands.map(b => ({
        label: b.name, data: b.points.map(p => p.total), _points: b.points, ...trendLineStyle(slots.get(b.name)),
        borderWidth: 3, cubicInterpolationMode: 'monotone', fill: false
      }))
    },
    plugins: [skuBrandLabels],
    options: {
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      layout: { padding: c => ({ top: 4, left: isWide(c.chart) ? 64 : 28, right: isWide(c.chart) ? 64 : 28 }) },
      plugins: {
        legend: { position: 'top', align: 'start', labels: { usePointStyle: true, boxWidth: 9, boxHeight: 9, padding: 18, color: theme().text2, font: { size: 15, weight: '600' } } },
        datalabels: { display: false },
        tooltip: {
          backgroundColor: theme().text1, padding: 12, cornerRadius: 10, titleFont: { size: 14 }, bodyFont: { size: 14 },
          callbacks: {
            label: c => {
              const p = c.dataset._points[c.dataIndex];
              return `${c.dataset.label}：${p.total} 支（LTO ${p.seasonal}、Core ${p.regular}），共 ${p.totalProducts} 款`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false }, border: { color: theme().line },
          ticks: {
            color: theme().text2, font: { size: 14 }, maxRotation: 0, autoSkip: false,
            callback: (_, i) => {
              const [y, m] = labels[i].split('-');
              return i === 0 || m === '01' ? [`${Number(m)}月`, y] : `${Number(m)}月`;
            }
          }
        },
        y: { display: false, beginAtZero: true, afterDataLimits: axis => { axis.max *= 1.2; axis.min = -axis.max * 0.14; } }
      }
    }
  });
}

// Enough width per month for LTO and Core on one line
const isWide = chart => (chart.width - 128) / Math.max(1, chart.data.labels.length - 1) >= 118;

// Beside every point: the brand's total, then how much of it is LTO and Core
const skuBrandLabels = {
  id: 'skuBrandLabels',
  afterDatasetsDraw(chart) {
    const { ctx, chartArea: area } = chart;
    const lines = chart.data.datasets.map((ds, d) => ({ ds, d, pts: chart.getDatasetMeta(d).data })).filter(l => chart.isDatasetVisible(l.d));
    const wide = isWide(chart);
    const compact = chart.data.datasets.length > 3 && chart.data.labels.length > 9;
    const FONT_STACK = 'Inter, "Noto Sans TC", sans-serif';
    const rowsOf = p => p.total === 0 ? [['0支', 600, 13, 16]]
      : [[`${p.total}支`, 700, 16, 19], ...(compact ? [[`${p.seasonal}/${p.regular}`, 600, 13, 15]] : wide ? [[`LTO ${p.seasonal}・Core ${p.regular}`, 600, 13, 16]] : [[`LTO ${p.seasonal}`, 600, 12, 14], [`Core ${p.regular}`, 600, 12, 14]])];
    chart.$skuLabels = [];

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const texts = [];
    chart.data.labels.forEach((_, i) => {
      const items = lines.map(l => {
        const rows = rowsOf(l.ds._points[i]);
        return { l, rows, h: rows.reduce((t, row) => t + row[3], 0), x: l.pts[i].x, y: l.pts[i].y };
      }).sort((a, b) => a.y - b.y);
      const crossings = lines.flatMap(l => [-1, 1].filter(side => l.pts[i + side]).map(side => {
        const a = l.pts[i], b = l.pts[i + side];
        return a.y + (b.y - a.y) * Math.min(1, 16 / Math.abs(b.x - a.x));
      }));
      placeLabels(items, area, crossings).forEach((c, it) => {
        const color = it.l.ds.borderColor;
        const away = Math.abs(c - it.y) - it.h / 2;
        if (away > 14) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(it.x, it.y + Math.sign(c - it.y) * 7);
          ctx.lineTo(it.x, c - Math.sign(c - it.y) * it.h / 2);
          ctx.stroke();
        }
        let y = c - it.h / 2;
        it.rows.forEach(([text, weight, size, height]) => {
          texts.push({ text, font: `${weight} ${size}px ${FONT_STACK}`, x: it.x, y: y + height / 2, color });
          y += height;
        });
        chart.$skuLabels.push({ i, top: c - it.h / 2, bottom: c + it.h / 2, away, name: it.l.ds.label });
      });
    });
    // White outlines first, then the markers again, then the text, so that nothing hides a number or a point
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 4;
    for (const t of texts) { ctx.font = t.font; ctx.strokeText(t.text, t.x, t.y); }
    for (const l of lines) for (const pt of l.pts) pt.draw(ctx, area);
    for (const t of texts) { ctx.font = t.font; ctx.fillStyle = readableInk(t.color); ctx.fillText(t.text, t.x, t.y); }
    ctx.restore();
  }
};

// Total 支數 and 款數, centred on x with the 款數 line ending just above y
function drawSkuTotal(ctx, row, x, y) {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 4;
  [[`${row.total}支`, '700 17px', theme().text1, y - 18], [`${row.totalProducts}款`, '500 14px', theme().text2, y]].forEach(([text, font, color, at]) => {
    ctx.font = `${font} Inter, "Noto Sans TC", sans-serif`;
    ctx.strokeText(text, x, at);
    ctx.fillStyle = color;
    ctx.fillText(text, x, at);
  });
}

const skuTotalLabels = {
  id: 'skuTotalLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();
    ctx.textAlign = 'center';
    state.skuTable.forEach((row, i) => {
      const bars = chart.data.datasets.map((_, d) => chart.getDatasetMeta(d)).filter(m => !m.hidden).map(m => m.data[i]);
      if (bars.length === 0) return;
      drawSkuTotal(ctx, row, bars[0].x, Math.min(...bars.map(b => b.y)) - 8);
    });
    ctx.restore();
  }
};

// Line view: the total sits above its point, the other numbers go above or below theirs, wherever is clearer
const skuLineLabels = {
  id: 'skuLineLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const H = 16;
    const lines = chart.data.datasets.map((ds, d) => ({ ds, d, pts: chart.getDatasetMeta(d).data })).filter(l => chart.isDatasetVisible(l.d));
    chart.$skuLabels = [];
    ctx.save();
    ctx.textAlign = 'center';
    chart.data.labels.forEach((_, i) => {
      const total = lines.find(l => l.ds._total);
      const rest = lines.filter(l => !l.ds._total);
      const blocks = lines.map(l => [l.pts[i].y - 6, l.pts[i].y + 6]);
      if (total) blocks.push([total.pts[i].y - 44, total.pts[i].y - 8]);
      // Where each line passes 12px to the left and right, so that a steep line does not run through a number
      const passes = lines.flatMap(l => [-1, 1].filter(s => l.pts[i + s]).map(s => {
        const a = l.pts[i], b = l.pts[i + s];
        return a.y + (b.y - a.y) * Math.min(1, 12 / Math.abs(b.x - a.x));
      }));
      const spots = l => [-17, 17, -30, 30].map(dy => {
        const y = l.pts[i].y + dy;
        const overlap = blocks.reduce((t, [top, bottom]) => t + Math.max(0, Math.min(bottom, y + H / 2) - Math.max(top, y - H / 2)), 0);
        const crossed = passes.filter(p => Math.abs(p - y) < H / 2 + 1).length;
        const outside = y + H / 2 > chart.chartArea.bottom ? 200 : 0;
        return { l, y, cost: overlap * 12 + crossed * 14 + outside + (Math.abs(dy) > 17 ? 25 : 0) };
      });
      let best = null;
      const tryAll = (k, chosen, cost) => {
        if (best && cost >= best.cost) return;
        if (k === rest.length) { best = { chosen, cost }; return; }
        for (const s of spots(rest[k])) {
          const clash = chosen.reduce((t, c) => {
            const upper = c.l.pts[i].y <= s.l.pts[i].y ? c : s;
            const lower = upper === c ? s : c;
            return t + Math.max(0, H + 1 - Math.abs(c.y - s.y)) * 20 + (upper.y > lower.y ? 60 : 0);
          }, 0);
          tryAll(k + 1, [...chosen, s], cost + s.cost + clash);
        }
      };
      tryAll(0, [], 0);
      if (total) {
        const { x, y } = total.pts[i];
        drawSkuTotal(ctx, state.skuTable[i], x, y - 12);
        chart.$skuLabels.push({ i, top: y - 43, bottom: y - 11 });
      }
      ctx.font = '600 15px Inter, "Noto Sans TC", sans-serif';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 4;
      for (const { l, y } of best.chosen) ctx.strokeText(l.ds.data[i], l.pts[i].x, y + 5);
      // The white outlines may cover a marker, so the markers go on again before the numbers
      for (const l of lines) l.pts[i].draw(ctx, chart.chartArea);
      for (const { l, y } of best.chosen) {
        ctx.fillStyle = readableInk(l.ds.borderColor);
        ctx.fillText(l.ds.data[i], l.pts[i].x, y + 5);
        chart.$skuLabels.push({ i, top: y - 6, bottom: y + 6 });
      }
    });
    ctx.restore();
  }
};

// Flavour cross-filter: click a bar to see its products; Ctrl/Cmd+click adds more bars
const FLAVOR_CHARTS = {
  flavorOverall: { title: '整體口味', canvas: 'flavorOverallChart', modeKey: 'flavorOverallMode', seasonal: false },
  flavorSeasonal: { title: '季限口味', canvas: 'flavorSeasonalChart', modeKey: 'flavorSeasonalMode', seasonal: true }
};

const pickId = p => [p.src, p.flavor, p.ym || '', p.brand || ''].join('|');
const pickLabel = p => [p.brand, p.ym, FLAVOR_CHARTS[p.src].seasonal ? '季限品' : '', p.flavor].filter(Boolean).join('・');
const matchesPick = (r, p) => r['口味類別'] === p.flavor
  && (!p.ym || r['歸屬年月'] === p.ym)
  && (!p.brand || r['品牌'] === p.brand)
  && (!FLAVOR_CHARTS[p.src].seasonal || r['季限or長銷'] === '季限');

function pickedRows() {
  if (state.flavorPicks.length === 0) return state.filteredData;
  return state.filteredData.filter(r => state.flavorPicks.some(p => matchesPick(r, p)));
}

// Rows behind one flavour chart: the other chart's selection narrows it
function flavorChartRows(chartKey) {
  const picks = state.flavorPicks;
  const rows = picks.length > 0 && picks[0].src !== chartKey ? pickedRows() : state.filteredData;
  return FLAVOR_CHARTS[chartKey].seasonal ? rows.filter(r => r['季限or長銷'] === '季限') : rows;
}

function groupFlavorSkus(rows) {
  const all = new Map(), byMonth = new Map(), byBrand = new Map();
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
  for (const r of rows) {
    const flv = r['口味類別'];
    add(all, flv, r._skuKey);
    for (const [outer, key] of [[byMonth, r['歸屬年月']], [byBrand, r['品牌']]]) {
      if (!outer.has(key)) outer.set(key, new Map());
      add(outer.get(key), flv, r._skuKey);
    }
  }
  return { all, byMonth, byBrand };
}

function pickedProducts(rows = pickedRows()) {
  const map = new Map();
  for (const r of rows) {
    const key = [r['品牌'], r['品名'], r['容量']].join('|');
    if (!map.has(key)) map.set(key, { r, skus: new Set(), channels: new Set(), n: 0, min: Infinity, seasons: new Set(), flavors: new Set() });
    const x = map.get(key);
    x.skus.add(r._skuKey);
    x.channels.add(r['通路']);
    x.seasons.add(r['季限or長銷']);
    x.flavors.add(r['口味類別']);
    x.n++;
    x.min = Math.min(x.min, r['促銷折數']);
  }
  return Array.from(map.values()).map(x => ({
    '品牌': x.r['品牌'], '品名': x.r['品名'], '容量': x.r['容量'], '酒精%': x.r['酒精%'],
    '口味類別': Array.from(x.flavors).join('、'), '季限/長銷': Array.from(x.seasons).join('、'),
    '通路': Array.from(x.channels).join('、'), '支數': x.skus.size, '檔期數': x.n, '最低折數': x.min
  })).sort((a, b) => a['品牌'].localeCompare(b['品牌'], 'zh-Hant') || b['檔期數'] - a['檔期數']);
}

function renderFlavorPicks() {
  const agg = state.lastAggregates;
  renderFlavorChart(
    'flavorOverallChart', 'flavorOverall', state.flavorOverallMode,
    agg.overallFlavorSkus, agg.overallFlavorByMonth, agg.overallFlavorByBrand, theme().primary
  );
  renderFlavorChart(
    'flavorSeasonalChart', 'flavorSeasonal', state.flavorSeasonalMode,
    agg.seasonalFlavorSkus, agg.seasonalFlavorByMonth, agg.seasonalFlavorByBrand, theme().accent
  );
  renderFlavorPickPanel();
  renderDetailTable();
}

function renderFlavorPickPanel() {
  const panel = document.getElementById('flavorPickPanel');
  panel.classList.toggle('hidden', state.flavorPicks.length === 0);
  if (state.flavorPicks.length === 0) return;
  const list = pickedProducts();
  const skuCount = list.reduce((t, x) => t + x['支數'], 0);
  document.getElementById('flavorPickTitle').textContent = `${state.flavorPicks.map(pickLabel).join(' ＋ ')}：對應產品`;
  document.getElementById('flavorPickSummary').textContent = `共 ${list.length} 款產品、${skuCount} 支（同一款在不同通路各計 1 支，與圖表算法相同），下方明細表已同步篩選`;
  const cols = ['品牌', '品名', '容量', '酒精%', '口味類別', '季限/長銷', '通路', '支數', '檔期數', '最低折數'];
  const right = new Set(['酒精%', '支數', '檔期數', '最低折數']);
  document.getElementById('flavorPickHeader').innerHTML = cols.map(c => `<th class="px-3 py-3 ${right.has(c) ? 'text-right' : 'text-left'} font-semibold whitespace-nowrap">${c}</th>`).join('');
  document.getElementById('flavorPickBody').innerHTML = list.map(x => `<tr class="hover:bg-[color:var(--field)] transition-colors">${cols.map(c => {
    const v = c === '最低折數' ? formatDiscountZh(x[c]) : x[c];
    const cls = c === '品名' ? 'min-w-[200px] font-semibold text-[color:var(--text1)]' : c === '通路' ? 'min-w-[160px] text-[color:var(--text2)]' : 'whitespace-nowrap text-[color:var(--text2)]';
    return `<td class="px-3 py-2.5 ${cls} ${right.has(c) ? 'text-right' : ''}">${escapeHtml(v)}</td>`;
  }).join('')}</tr>`).join('');
}

function clearFlavorPicks() {
  state.flavorPicks = [];
  state.tablePage = 1;
  renderFlavorPicks();
}

// Select a bar or cell. Ctrl/Cmd adds to the selection, a second click removes it
function toggleFlavorPick(pick, multi) {
  const same = state.flavorPicks.filter(p => p.src === pick.src);
  const exists = same.some(p => pickId(p) === pickId(pick));
  if (multi) state.flavorPicks = exists ? same.filter(p => pickId(p) !== pickId(pick)) : [...same, pick];
  else state.flavorPicks = exists && same.length === 1 ? [] : [pick];
  state.tablePage = 1;
  renderFlavorPicks();
}

function enableFlavorPicking(chartKey) {
  const chart = state.charts[chartKey];
  const pickAt = index => ({ src: chartKey, flavor: chart.data.labels[index] });

  if (state.flavorPicks.length > 0 && state.flavorPicks[0].src === chartKey) {
    const on = new Set(state.flavorPicks.map(pickId));
    chart.data.datasets.forEach(ds => {
      const base = ds.backgroundColor;
      ds.backgroundColor = ds.data.map((_, i) => on.has(pickId(pickAt(i))) ? base : `${base}40`);
    });
  }

  const locate = evt => chart.getElementsAtEventForMode(evt, 'index', { axis: 'y', intersect: false }, false);
  chart.options.onHover = (evt) => { evt.native.target.style.cursor = locate(evt).length ? 'pointer' : 'default'; };
  chart.options.onClick = (evt) => {
    const el = locate(evt)[0];
    const multi = evt.native.ctrlKey || evt.native.metaKey;
    // Redraw after Chart.js has finished handling the click, because redrawing replaces this chart
    setTimeout(() => {
      if (el) toggleFlavorPick(pickAt(el.index), multi);
      else if (state.flavorPicks.length > 0) clearFlavorPicks();
    }, 0);
  };
  chart.update('none');
}

// Month or brand by flavour: each row adds up to 100%, darker means a larger share
function renderFlavorMatrix(box, chartKey, mode, source, flavorOrder, color) {
  const cfg = FLAVOR_CHARTS[chartKey];
  const agg = state.lastAggregates;
  const full = agg[`${cfg.seasonal ? 'seasonal' : 'overall'}FlavorBy${mode === 'month' ? 'Month' : 'Brand'}`];
  const rowTotal = key => Array.from(full.get(key)?.values() || []).reduce((t, x) => t + x.size, 0);
  const rowProducts = key => countProducts(Array.from(full.get(key)?.values() || []).flatMap(x => Array.from(x)));
  const isOther = f => /^其他/.test(f);
  const flavors = [...flavorOrder].sort((a, b) => isOther(a) - isOther(b));
  const keys = Array.from(source.keys()).sort((a, b) => mode === 'month' ? a.localeCompare(b) : rowTotal(b) - rowTotal(a) || a.localeCompare(b, 'zh-Hant'));
  const own = state.flavorPicks.length > 0 && state.flavorPicks[0].src === chartKey;
  const on = new Set(state.flavorPicks.map(pickId));

  state.matrix[chartKey] = {
    head: mode === 'month' ? '月份' : '品牌', flavors,
    rows: keys.map(key => ({ label: mode === 'month' ? key.replace('-', '/') : key, total: rowTotal(key), products: rowProducts(key), counts: flavors.map(f => source.get(key).get(f)?.size || 0) }))
  };

  box.innerHTML = `<table class="w-full min-w-[760px] table-fixed text-xs tabular-nums">
    <thead class="text-[color:var(--ink)] sticky top-0 z-10 bg-[color:var(--field)]"><tr>
      <th class="w-[74px] sm:w-[84px] pl-3 pr-1 py-2 text-left font-semibold whitespace-nowrap sticky left-0 bg-[color:var(--field)]">${mode === 'month' ? '月份' : '品牌'}</th>
      ${flavors.map(f => `<th class="px-1 py-2 text-center font-semibold align-bottom [word-break:keep-all]">${escapeHtml(f.replace('系列', '')).replace('與', '與<wbr>')}</th>`).join('')}
      <th class="w-[64px] pl-0 pr-3 py-2 text-right font-semibold whitespace-nowrap align-bottom">合計</th>
    </tr></thead>
    <tbody>${keys.map(key => {
      const total = rowTotal(key);
      return `<tr>
        <td class="pl-3 pr-1 py-1 font-semibold text-[color:var(--text1)] sticky left-0 bg-white break-words">${escapeHtml(mode === 'month' ? key.replace('-', '/') : key)}</td>
        ${flavors.map(f => {
          const n = source.get(key).get(f)?.size || 0;
          if (!n) return '<td class="p-0.5 text-center text-[color:var(--line-strong)]">–</td>';
          const share = total > 0 ? n / total : 0;
          const pick = { src: chartKey, flavor: f, [mode === 'month' ? 'ym' : 'brand']: key };
          const picked = on.has(pickId(pick));
          return `<td class="p-0.5"><button type="button" data-flavor-pick="${escapeHtml(JSON.stringify(pick))}" aria-pressed="${picked}" aria-label="${escapeHtml(`${key} ${f} ${n} 支，佔 ${(share * 100).toFixed(0)}%`)}"
            class="w-full rounded-lg py-1 leading-tight text-center hover:ring-2 hover:ring-[color:var(--accent)] ${picked ? 'ring-2 ring-[color:var(--ink)]' : own ? 'opacity-40' : ''}" style="background:${heatColor(color, share)};color:${inkOn(heatColor(color, share))}">
            <span class="block font-semibold">${n}</span><span class="block text-[12px]">${(share * 100).toFixed(0)}%</span></button></td>`;
        }).join('')}
        <td class="pl-0 pr-3 py-1 text-right font-semibold text-[color:var(--text1)] whitespace-nowrap">${total} 支<span class="block font-normal text-[color:var(--text3)]">${rowProducts(key)} 款</span></td>
      </tr>`;
    }).join('')}</tbody></table>`;

  box.querySelectorAll('[data-flavor-pick]').forEach(btn => btn.addEventListener('click', e => {
    const top = box.scrollTop;
    const left = box.scrollLeft;
    const id = btn.dataset.flavorPick;
    toggleFlavorPick(JSON.parse(id), e.ctrlKey || e.metaKey);
    box.scrollTop = top;
    box.scrollLeft = left;
    Array.from(box.querySelectorAll('[data-flavor-pick]')).find(b => b.dataset.flavorPick === id)?.focus({ preventScroll: true });
  }));
}
