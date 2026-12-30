// Excel export

function flavorChartTable(chartKey) {
  const cfg = FLAVOR_CHARTS[chartKey];
  const mode = state[cfg.modeKey];
  const g = groupFlavorSkus(state.flavorPicks.length > 0
    ? pickedRows().filter(r => !cfg.seasonal || r['季限or長銷'] === '季限')
    : flavorChartRows(chartKey));
  const flavors = Array.from(g.all.entries()).sort((a, b) => b[1].size - a[1].size).map(x => x[0]);
  if (mode === 'overview') {
    const total = flavorTotal(chartKey);
    return flavors.map(f => ({ '口味類別': f, '支數': g.all.get(f).size, '款數': countProducts(g.all.get(f)), '佔比': total ? g.all.get(f).size / total : 0 }));
  }
  const src = mode === 'month' ? g.byMonth : g.byBrand;
  const label = mode === 'month' ? '歸屬年月' : '品牌';
  const full = state.lastAggregates[`${cfg.seasonal ? 'seasonal' : 'overall'}FlavorBy${mode === 'month' ? 'Month' : 'Brand'}`];
  return Array.from(src.keys()).sort((a, b) => a.localeCompare(b, 'zh-Hant')).map(k => {
    const total = Array.from(full.get(k).values()).reduce((t, x) => t + x.size, 0);
    const row = { [label]: k, '合計支數': total, '合計款數': countProducts(Array.from(full.get(k).values()).flatMap(x => Array.from(x))) };
    flavors.forEach(f => {
      const n = src.get(k).get(f)?.size || 0;
      row[`${f} 支數`] = n;
      row[`${f} 佔比`] = total ? n / total : 0;
    });
    return row;
  });
}

const flavorTotal = chartKey => Array.from(state.lastAggregates[chartKey === 'flavorSeasonal' ? 'seasonalFlavorSkus' : 'overallFlavorSkus'].values()).reduce((t, x) => t + x.size, 0);

// Every chart can be saved as Excel (the data behind it) or as a picture, both following the current filters
const COUNT_NOTE = '同一款在不同通路各算 1 支，款數不重複計算';
const detailRows = rows => rows.map(r => Object.fromEntries(DETAIL_COLUMNS.map(c => [c.label, r[c.key]])));

function filterConditions() {
  return ALL_FILTER_DIMENSIONS.filter(d => state.filters[d.key].size > 0).map(d => ({
    '條件': d.label,
    '內容': Array.from(state.filters[d.key]).map(v => d.displayFn ? d.displayFn(v) : v).join('、')
  }));
}

const CHANGE = {
  price: ([c, p]) => c === null || p === null || p === 0 ? null : (c - p) / p,
  discount: ([c, p]) => c === null || p === null ? null : (Math.round(c * 100) - Math.round(p * 100)) / 10
};

// What each download contains: a title, notes on the view, the Excel sheets and the picture
const EXPORTS = {
  trend() {
    const chart = state.charts.priceTrend;
    const trend = computeTrendSeries(state.lastAggregates);
    const { labels, datasets } = chart.data;
    const names = new Set(datasets.map(d => d.label));
    const shownPairs = new Set(Array.from(trend.lines.values(), l => JSON.stringify([l.brand, l.volume])));
    const rows = state.filteredData.filter(r => state.trendMode === 'brand' ? shownPairs.has(JSON.stringify([trendLineName(r['品牌']), r['容量']])) : names.has(r['品名']));
    return {
      title: '天數加權平均促銷後價格與折數趨勢',
      file: '價格與折數趨勢',
      notes: [['比較方式', state.trendMode === 'brand' ? '依品牌' : '依品名'], ['容量', trend.text]],
      sheets: [
        ['趨勢資料', labels.map((ym, i) => Object.fromEntries([['年月', ym], ...datasets.flatMap(d => [
          [`${d.label} 加權促銷價`, d.data[i]], [`${d.label} 加權折數`, d._discounts[i]]
        ])]))],
        ['檔期明細', detailRows(rows)]
      ],
      picture: () => chartPicture(chart, 1160, chart.height)
    };
  },
  yoy() {
    const years = document.getElementById('yoySubtitle').textContent.match(/\d{4}/g) || ['當期', '去年'];
    const note = document.getElementById('yoyNote').textContent;
    return {
      title: '去年同期比（YoY）成長率對照表',
      file: '去年同期比' + (state.yoyBrand ? `_${state.yoyBrand.slice(2)}` : ''),
      notes: [['比較年度', `${years[0]} 年對 ${years[1]} 年`], ['品牌', yoyBrandLabel()], ['比較基準', state.yoyBasis === 'same' ? '同基期' : '全部資料'], ['說明', note]],
      sheets: [['去年同期比', state.yoyRows.map(r => Object.fromEntries([['月份', r.label], ...state.yoyMetrics.flatMap((x, i) => {
        const name = x.type === 'price' ? `${x.volume} 加權促銷價` : '加權折數';
        return [[`${name} ${years[0]}`, r.values[i][0]], [`${name} ${years[1]}`, r.values[i][1]], [`${name} ${x.type === 'price' ? '變化率' : '變化（折）'}`, CHANGE[x.type](r.values[i])]];
      })]))]],
      picture: () => yoyPicture(years)
    };
  },
  channel() {
    const { channels, rows } = state.channelTable;
    return {
      title: '通路 × 品牌 平均折數',
      file: '通路品牌平均折數',
      notes: [['資料期間', channels.map(c => `${c.name} ${c.period}`).join('、')], ['算法', '各月加權折數的平均，未促銷的日子以建議售價計']],
      sheets: [
        ['通路品牌平均折數', rows.map(r => Object.fromEntries([['品牌', r.brand], ...channels.flatMap((c, i) => [
          [`${c.name} 平均折數`, r.cells[i]?.discount ?? null], [`${c.name} 支數`, r.cells[i]?.count ?? null]
        ])]))],
        ['品項清單', rows.flatMap(r => r.cells.flatMap((cell, i) => cell ? channelItems(cell).map(x => ({
          '品牌': r.brand, '通路': channels[i].name, '品名': x.product, '容量': x.volume, '口味類別': x.flavor, '季限/長銷': x.season, '平均折數': x.discount, '最低折數': x.lowest
        })) : []))],
        ['檔期明細', detailRows(state.filteredData)]
      ],
      picture: () => channelPicture()
    };
  },
  sku() {
    const { labels } = state.charts.skuCount.data;
    const byMonth = state.skuMode === 'month';
    if (state.skuBrandLines) {
      return {
        title: '促銷支數結構分析',
        file: '促銷支數結構_品牌走勢',
        notes: [['檢視', '依品牌'], ['計算方式', `${COUNT_NOTE}；LTO＝季限品、Core＝常態品${labels.length > 9 && state.skuBrandLines.brands.length > 3 ? '，點旁小字為「LTO/Core」' : ''}`]],
        sheets: [
          ['品牌每月支數', state.skuBrandLines.brands.flatMap(b => b.points.map(p => ({
            '品牌': b.name, '年月': p.ym, '總支數': p.total, 'LTO(季限)支數': p.seasonal, 'Core(常態)支數': p.regular,
            '總款數': p.totalProducts, 'LTO(季限)款數': p.seasonalProducts, 'Core(常態)款數': p.regularProducts
          })))],
          ['檔期明細', detailRows(state.filteredData)]
        ],
        picture: () => chartPicture(state.charts.skuCount, Math.max(1120, labels.length * 60), state.charts.skuCount.height)
      };
    }
    return {
      title: '促銷支數結構分析',
      file: '促銷支數結構',
      notes: [['檢視', byMonth ? '依月份' : '品牌合計'], ['計算方式', COUNT_NOTE]],
      sheets: [
        ['促銷支數', state.skuTable.map(row => ({
          [byMonth ? '年月' : '品牌']: row.key, '總支數': row.total, '總款數': row.totalProducts,
          '常態品支數': row.regular, '常態品款數': row.regularProducts, '季限品支數': row.seasonal, '季限品款數': row.seasonalProducts
        }))],
        ['檔期明細', detailRows(state.filteredData)]
      ],
      picture: () => chartPicture(state.charts.skuCount, Math.max(1120, labels.length * 60), 520)
    };
  },
  flavorOverall: () => flavorExport('flavorOverall'),
  flavorSeasonal: () => flavorExport('flavorSeasonal'),
  pick: () => flavorExport(state.flavorPicks[0].src),
  detail() {
    return {
      title: '促銷檔期明細表',
      file: '促銷檔期明細',
      notes: [['搜尋', state.tableSearch.trim() || '無'], ['圖表選取', state.flavorPicks.map(pickLabel).join('；') || '無']],
      sheets: [['檔期明細', detailRows(sortedDetailRows())]]
    };
  }
};

function flavorExport(chartKey) {
  const cfg = FLAVOR_CHARTS[chartKey];
  const mode = state[cfg.modeKey];
  const rows = pickedRows().filter(r => !cfg.seasonal || r['季限or長銷'] === '季限');
  return {
    title: `${cfg.seasonal ? '季限品' : '整體'}口味類別分佈`,
    file: cfg.title + (state.flavorPicks.length ? '_' + state.flavorPicks.map(pickLabel).join('_') : ''),
    notes: [['檢視', { overview: '總覽佔比', month: '依月份', brand: '依品牌' }[mode]], ['圖表選取', state.flavorPicks.map(pickLabel).join('；') || '無'], ['計算方式', COUNT_NOTE]],
    sheets: [[cfg.title, flavorChartTable(chartKey)], ['產品清單', pickedProducts(rows)], ['檔期明細', detailRows(rows)]],
    picture: () => state.charts[chartKey]
      ? chartPicture(state.charts[chartKey], 1100, Math.max(300, state.charts[chartKey].data.labels.length * 36))
      : matrixPicture(chartKey)
  };
}

function buildWorkbook(spec) {
  const conditions = [...filterConditions(), ...spec.notes.filter(n => n[1]).map(([k, v]) => ({ '條件': k, '內容': v }))];
  const wb = XLSX.utils.book_new();
  const width = v => Array.from(String(v ?? '')).reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 2 : 1), 2);
  const formatOf = k => /(佔比|變化率)$/.test(k) ? '0.0%' : /（折）$/.test(k) ? '0.0' : /折數/.test(k) ? '0.00' : /(價格|售價|促銷價.*)$/.test(k) ? '0.0' : null;
  [...spec.sheets, ['篩選條件', conditions]].forEach(([name, data]) => {
    const ws = XLSX.utils.json_to_sheet(data.length ? data : [{ '說明': '目前條件下沒有資料' }]);
    const keys = Object.keys(data[0] || { '說明': 1 });
    ws['!cols'] = keys.map(k => ({ wch: Math.min(50, Math.max(10, width(k), ...data.slice(0, 300).map(o => typeof o[k] === 'number' ? 8 : width(o[k])))) }));
    keys.forEach((k, c) => {
      const fmt = formatOf(k);
      if (fmt) data.forEach((_, i) => { const cell = ws[XLSX.utils.encode_cell({ r: i + 1, c })]; if (cell && cell.t === 'n') cell.z = fmt; });
    });
    if (name === '品項清單' && data.length) ws['!autofilter'] = { ref: ws['!ref'] };
    XLSX.utils.book_append_sheet(wb, ws, name);
  });
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}

// ---- Pictures: drawn at twice the size so that they stay sharp in slides ----
const FONT = 'Inter, "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';

function wrapText(ctx, text, max) {
  const lines = [''];
  for (const ch of text) {
    if (ctx.measureText(lines[lines.length - 1] + ch).width > max) lines.push('');
    lines[lines.length - 1] += ch;
  }
  return lines;
}

function buildPicture(spec) {
  const { width, height, draw } = spec.picture();
  const pad = 32;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const notes = spec.notes.filter(([k, v]) => v && k !== '說明' && !(k === '圖表選取' && v === '無')).map(n => n.join('：'));
  const filters = filterConditions().map(c => `${c['條件']}：${c['內容']}`);
  const remark = spec.notes.find(n => n[0] === '說明')?.[1];

  ctx.font = `400 14px ${FONT}`;
  const top = wrapText(ctx, [...notes, `篩選條件：${filters.join('；') || '全部資料'}`].join('｜'), width);
  const bottom = remark ? wrapText(ctx, remark, width) : [];
  const headH = pad + 30 + top.length * 21 + 14;
  const footH = (bottom.length ? 14 + bottom.length * 21 : 0) + pad;

  canvas.width = (width + pad * 2) * 2;
  canvas.height = (headH + height + footH) * 2;
  ctx.scale(2, 2);
  ctx.fillStyle = theme().card;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme().ink;
  ctx.font = `700 21px ${FONT}`;
  ctx.fillText(spec.title, pad, pad + 10);
  ctx.fillStyle = theme().text3;
  ctx.font = `400 14px ${FONT}`;
  top.forEach((t, i) => ctx.fillText(t, pad, pad + 41 + i * 21));
  bottom.forEach((t, i) => ctx.fillText(t, pad, headH + height + 24 + i * 21));
  ctx.save();
  ctx.translate(pad, headH);
  draw(ctx);
  ctx.restore();
  return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b.arrayBuffer()) : reject(new Error('無法產生圖片')), 'image/png'));
}

// Redraws the live chart at a fixed size, copies it, then puts it back
const isNarrow = chart => chart.width < 480;

function chartPicture(chart, width, height) {
  return {
    width, height,
    draw(ctx) {
      const before = [chart.width, chart.height];
      const redraw = (ratio, w, h) => {
        chart.stop();
        chart.options.devicePixelRatio = ratio;
        chart.resize(w, h);
        chart.update('none');
      };
      redraw(2, width, height);
      ctx.drawImage(chart.canvas, 0, 0, width, height);
      redraw(undefined, ...before);
    }
  };
}

function drawCell(ctx, text, x, y, w, h, { align = 'center', size = 14, weight = 400, color = theme().text2, bg, radius = 0, border } = {}) {
  if (bg || border) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    if (bg) { ctx.fillStyle = bg; ctx.fill(); }
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.stroke(); }
  }
  if (!text) return;
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillText(text, align === 'left' ? x + 12 : align === 'right' ? x + w - 14 : x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
}

function yoyPicture(years) {
  const t = theme();
  const w = [190, ...state.yoyMetrics.flatMap(() => [100, 100, 150])];
  const x = w.map((_, i) => w.slice(0, i).reduce((a, b) => a + b, 0));
  const width = w.reduce((a, b) => a + b, 0);
  const rowH = 38;
  const changeText = {
    price: v => v === null ? '無法比較' : Math.abs(v * 100) < 0.05 ? '持平' : `${v < 0 ? '▼ 降' : '▲ 漲'} ${Math.abs(v * 100).toFixed(1)}%`,
    discount: v => v === null ? '無法比較' : v === 0 ? '持平' : `${v < 0 ? '▼ 加深' : '▲ 變淺'} ${Number(Math.abs(v).toFixed(1))}折`
  };
  return {
    width, height: rowH * (state.yoyRows.length + 2),
    draw(ctx) {
      drawCell(ctx, '', 0, 0, width, rowH * 2, { bg: t.track });
      drawCell(ctx, '月份', 0, rowH, w[0], rowH, { align: 'left', weight: 600, color: t.ink });
      state.yoyMetrics.forEach((metric, g) => {
        const c = 1 + g * 3;
        drawCell(ctx, metric.label, x[c], 0, w[c] * 2 + w[c + 2], rowH, { weight: 600, color: t.ink });
        [`${years[0]}`, `${years[1]}`, '變化'].forEach((h, i) => drawCell(ctx, h, x[c + i], rowH, w[c + i], rowH, { align: i < 2 ? 'right' : 'center', weight: 500, color: t.ink }));
      });
      state.yoyRows.forEach((r, i) => {
        const y = rowH * (i + 2);
        const total = r.kind === 'total';
        const bg = total ? t.line : r.kind === 'quarter' ? t.quarter : t.card;
        drawCell(ctx, r.label, 0, y, width, rowH, { bg, align: 'left', weight: r.kind === 'month' ? 500 : 700, color: total ? t.text1 : t.ink });
        if (r.kind === 'quarter') drawCell(ctx, '', 0, y, 4, rowH, { bg: t.primary });
        if (!total) drawCell(ctx, '', 0, y + rowH - 0.5, width, 1, { bg: t.line });
        state.yoyMetrics.forEach(({ type: key }, g) => {
          const c = 1 + g * 3;
          const pair = r.values[g];
          const fmt = v => v === null ? '–' : key === 'price' ? `$${v.toFixed(1)}` : formatDiscountZh(v);
          drawCell(ctx, fmt(pair[0]), x[c], y, w[c], rowH, { align: 'right', weight: 600, color: t.text1 });
          drawCell(ctx, fmt(pair[1]), x[c + 1], y, w[c + 1], rowH, { align: 'right', color: t.text2 });
          const text = changeText[key](CHANGE[key](pair));
          const style = text[0] === '▼' ? { bg: t.mark, color: t.markInk } : text[0] === '▲' ? { bg: t.up, color: t.upInk } : { color: t.text2 };
          drawCell(ctx, text, x[c + 2] + 14, y + 6, w[c + 2] - 28, rowH - 12, { ...style, weight: 600, size: 13, radius: 8 });
        });
      });
    }
  };
}

function channelPicture() {
  const { channels, rows, shade } = state.channelTable;
  const first = 190, cell = 150, head = 58, rowH = 50;
  const width = first + channels.length * cell;
  return {
    width, height: head + rowH * rows.length,
    draw(ctx) {
      const t = theme();
      drawCell(ctx, '', 0, 0, width, head, { bg: t.track });
      drawCell(ctx, '品牌', 0, 0, first, head, { align: 'left', weight: 600, color: t.ink });
      channels.forEach((c, i) => {
        drawCell(ctx, c.name, first + i * cell, 8, cell, 22, { weight: 600, color: t.ink });
        drawCell(ctx, c.period, first + i * cell, 30, cell, 20, { size: 12, color: t.text3 });
      });
      rows.forEach((r, i) => {
        const y = head + i * rowH;
        drawCell(ctx, r.brand, 0, y, first, rowH, { align: 'left', weight: 600, color: t.text1 });
        r.cells.forEach((c, j) => {
          const x = first + j * cell;
          if (!c) return drawCell(ctx, '–', x, y, cell, rowH, { color: t.lineStrong });
          const bg = shade(c.discount);
          drawCell(ctx, '', x + 3, y + 2, cell - 6, rowH - 4, { bg, radius: 8 });
          drawCell(ctx, formatDiscountZh(c.discount), x, y + 5, cell, 22, { weight: 600, size: 15, color: inkOn(bg) });
          drawCell(ctx, `${c.count} 支`, x, y + 26, cell, 18, { size: 12, color: inkOn(bg) });
        });
      });
    }
  };
}

function matrixPicture(chartKey) {
  const { head, flavors, rows } = state.matrix[chartKey];
  const color = FLAVOR_CHARTS[chartKey].seasonal ? theme().accent : theme().primary;
  const first = 150, cell = 74, last = 110, rowH = 46;
  const width = first + flavors.length * cell + last;
  return {
    width, height: rowH * (rows.length + 1),
    draw(ctx) {
      const ink = theme().ink;
      drawCell(ctx, '', 0, 0, width, rowH, { bg: theme().track });
      drawCell(ctx, head, 0, 0, first, rowH, { align: 'left', weight: 600, color: ink });
      flavors.forEach((f, i) => drawCell(ctx, f.replace('系列', ''), first + i * cell, 0, cell, rowH, { weight: 600, size: 13, color: ink }));
      drawCell(ctx, '合計', width - last, 0, last, rowH, { weight: 600, size: 13, color: ink });
      rows.forEach((r, i) => {
        const y = rowH * (i + 1);
        drawCell(ctx, r.label, 0, y, first, rowH, { align: 'left', weight: 600, color: theme().text1 });
        r.counts.forEach((n, j) => {
          const x = first + j * cell;
          if (!n) return drawCell(ctx, '–', x, y, cell, rowH, { color: theme().lineStrong });
          const share = r.total > 0 ? n / r.total : 0;
          const bg = heatColor(color, share);
          drawCell(ctx, '', x + 2, y + 2, cell - 4, rowH - 4, { bg, radius: 8 });
          drawCell(ctx, String(n), x, y + 5, cell, 20, { weight: 600, color: inkOn(bg) });
          drawCell(ctx, `${(share * 100).toFixed(0)}%`, x, y + 23, cell, 18, { size: 12, color: inkOn(bg) });
        });
        drawCell(ctx, `${r.total}支・${r.products}款`, width - last, y, last, rowH, { weight: 600, color: theme().text1 });
      });
    }
  };
}

async function saveFile(filename, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function runExport(btn) {
  const { export: target, kind } = btn.dataset;
  const text = btn.querySelector('span');
  const label = text.textContent;
  btn.disabled = true;
  let done = '已下載';
  try {
    const spec = EXPORTS[target]();
    const filename = `RTD_${spec.file.replace(/[\\/:*?"<>|\s]/g, '').slice(0, 60)}.${kind}`;
    if (kind === 'png') await saveFile(filename, await buildPicture(spec), 'image/png');
    else await saveFile(filename, buildWorkbook(spec), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  } catch (err) {
    done = '下載失敗';
    showBanner(`${kind === 'png' ? '圖片' : 'Excel'} 下載失敗：${err.message}`, 'error');
  }
  btn.disabled = false;
  text.textContent = done;
  setTimeout(() => { text.textContent = label; }, 2000);
}

document.querySelectorAll('[data-export]').forEach(btn => btn.addEventListener('click', () => runExport(btn)));

document.getElementById('flavorPickClearBtn').addEventListener('click', clearFlavorPicks);

function renderFlavorChart(canvasId, chartKey, mode, totalMap, byMonthMap, byBrandMap, accentColor) {
  const linkedFromOther = state.flavorPicks.length > 0 && state.flavorPicks[0].src !== chartKey;
  if (linkedFromOther) {
    const g = groupFlavorSkus(flavorChartRows(chartKey));
    [totalMap, byMonthMap, byBrandMap] = [g.all, g.byMonth, g.byBrand];
  }
  const ctx = document.getElementById(canvasId).getContext('2d');
  if (state.charts[chartKey]) state.charts[chartKey].destroy();

  const sortedFlavors = Array.from(totalMap.entries())
    .map(([flv, set]) => ({ flv, count: set.size, products: countProducts(set) }))
    .sort((a, b) => /^其他/.test(a.flv) - /^其他/.test(b.flv) || b.count - a.count);

  const matrix = document.getElementById(canvasId.replace('Chart', 'Matrix'));
  const showMatrix = mode !== 'overview' && sortedFlavors.length > 0;
  matrix.classList.toggle('hidden', !showMatrix);
  // The month and brand views have many columns, so both cards take the full width
  const wide = state.flavorOverallMode !== 'overview' || state.flavorSeasonalMode !== 'overview';
  document.querySelectorAll('.flavor-card').forEach(c => { c.classList.toggle('xl:col-span-6', !wide); c.classList.toggle('xl:col-span-12', wide); });
  document.getElementById(canvasId).parentElement.classList.toggle('hidden', showMatrix);
  if (showMatrix) {
    state.charts[chartKey] = null;
    renderFlavorMatrix(matrix, chartKey, mode, mode === 'month' ? byMonthMap : byBrandMap, sortedFlavors.map(x => x.flv), accentColor);
    return;
  }

  if (sortedFlavors.length === 0) {
    state.charts[chartKey] = new Chart(ctx, {
      type: 'bar',
      data: { labels: ['無資料'], datasets: [{ label: '支數', data: [0], backgroundColor: theme().line, borderRadius: 6 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, datalabels: { display: false } } }
    });
    return;
  }

  document.getElementById(canvasId).parentElement.style.height = `${Math.max(200, sortedFlavors.length * 31 + 40)}px`;
  if (mode === 'overview') {
    const totalSum = linkedFromOther ? flavorTotal(chartKey) : sortedFlavors.reduce((s, x) => s + x.count, 0);
    state.charts[chartKey] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: sortedFlavors.map(x => x.flv),
        datasets: [{
          label: '去重 SKU 支數',
          data: sortedFlavors.map(x => x.count),
          backgroundColor: softColor(accentColor, chartKey === 'flavorSeasonal' ? 0.55 : 0.5),
          borderRadius: 6,
          barPercentage: 0.68,
          ...(linkedFromOther ? { maxBarThickness: 26 } : {})
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: c => ({ right: isNarrow(c.chart) ? 74 : 138 }) },
        plugins: {
          legend: { display: false },
          datalabels: {
            anchor: 'end',
            align: 'right',
            offset: 6,
            color: theme().text2,
            font: c => ({ size: isNarrow(c.chart) ? 11 : 12.5, weight: '600' }),
            formatter: (v, c) => {
              const share = `${totalSum > 0 ? ((v / totalSum) * 100).toFixed(1) : 0}%`;
              const count = sortedFlavors[c.dataIndex].products;
              return isNarrow(c.chart) ? `${v}支・${count}款\n${share}` : `${v} 支・${count} 款（${share}）`;
            }
          }
        },
        scales: {
          x: { display: false, beginAtZero: true },
          y: { grid: { display: false }, border: { display: false }, ticks: { autoSkip: false, color: theme().text2, font: c => ({ size: isNarrow(c.chart) ? 12 : 13 }), callback(v) { const name = this.getLabelForValue(v); return isNarrow(this.chart) ? name.replace('系列', '') : name; } } }
        }
      }
    });
    enableFlavorPicking(chartKey);
  }
}

// Rows of the detail table after filters, chart selection, search and sorting
