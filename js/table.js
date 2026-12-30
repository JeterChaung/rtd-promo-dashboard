function sortedDetailRows() {
  const q = state.tableSearch.trim().toLowerCase();
  let rows = pickedRows();
  if (q) {
    rows = rows.filter(r =>
      String(r['品名']).toLowerCase().includes(q) ||
      String(r['品牌']).toLowerCase().includes(q) ||
      String(r['通路']).toLowerCase().includes(q) ||
      String(r['促銷內容(價格折扣)']).toLowerCase().includes(q)
    );
  }

  const sortMeta = DETAIL_COLUMNS.find(c => c.key === state.sortCol);
  return [...rows].sort((a, b) => {
    let va = a[state.sortCol];
    let vb = b[state.sortCol];
    let cmp = 0;
    if (sortMeta?.isNum) {
      cmp = (Number(va) || 0) - (Number(vb) || 0);
    } else {
      cmp = String(va ?? '').localeCompare(String(vb ?? ''), 'zh-Hant');
    }
    return state.sortDir === 'asc' ? cmp : -cmp;
  });
}

function renderDetailTable() {
  const headerRow = document.getElementById('detailTableHeaderRow');
  const tbody = document.getElementById('detailTableBody');
  const summaryEl = document.getElementById('tableSummaryText');
  const pageInd = document.getElementById('pageIndicator');
  const prevBtn = document.getElementById('prevPageBtn');
  const nextBtn = document.getElementById('nextPageBtn');

  headerRow.innerHTML = DETAIL_COLUMNS.map(col => {
    const isSorted = state.sortCol === col.key;
    const arrow = isSorted ? (state.sortDir === 'asc' ? ' ▲' : ' ▼') : '';
    const alignCls = col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';
    return `<th data-sort-col="${escapeHtml(col.key)}" class="px-3 py-3 ${alignCls} font-semibold whitespace-nowrap cursor-pointer hover:bg-[color:var(--soft)] transition-colors">${escapeHtml(col.label)}${arrow}</th>`;
  }).join('');

  headerRow.querySelectorAll('th').forEach(th => {
    th.addEventListener('click', () => {
      const colKey = th.dataset.sortCol;
      if (state.sortCol === colKey) {
        state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortCol = colKey;
        state.sortDir = 'asc';
      }
      state.tablePage = 1;
      renderDetailTable();
    });
  });

  const sorted = sortedDetailRows();
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / state.tablePageSize));
  if (state.tablePage > totalPages) state.tablePage = totalPages;

  const start = (state.tablePage - 1) * state.tablePageSize;
  const pageRows = sorted.slice(start, start + state.tablePageSize);

  summaryEl.textContent = `顯示第 ${total === 0 ? 0 : start + 1}～${Math.min(start + state.tablePageSize, total)} 筆，共 ${total} 筆促銷明細`;
  pageInd.textContent = `${state.tablePage} / ${totalPages}`;
  prevBtn.disabled = state.tablePage <= 1;
  nextBtn.disabled = state.tablePage >= totalPages;

  if (pageRows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${DETAIL_COLUMNS.length}" class="px-4 py-8 text-center text-[color:var(--text3)]">無符合條件的促銷明細</td></tr>`;
    return;
  }

  tbody.innerHTML = pageRows.map(r => {
    const isSeas = r['季限or長銷'] === '季限';
    const tagHtml = isSeas
      ? `<span class="inline-block px-2.5 py-0.5 rounded-full text-[12px] font-semibold bg-[color:var(--mark)] text-[color:var(--mark-ink)]">季限</span>`
      : `<span class="inline-block px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-[color:var(--soft)] text-[color:var(--ink)]">長銷</span>`;
    return `
      <tr class="hover:bg-[color:var(--field)] transition-colors">
        <td class="px-3 py-2.5 whitespace-nowrap font-semibold text-[color:var(--ink)]">${escapeHtml(r['歸屬年月'])}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-[color:var(--text2)]">${escapeHtml(r['通路'])}</td>
        <td class="px-3 py-2.5 whitespace-nowrap font-medium text-[color:var(--text1)]">${escapeHtml(r['品牌'])}</td>
        <td class="px-3 py-2.5 min-w-[180px] text-[color:var(--text1)]">${escapeHtml(r['品名'])}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-[color:var(--text2)]">${escapeHtml(r['容量'])}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-right text-[color:var(--text2)]">${escapeHtml(r['酒精%'])}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-[color:var(--text2)]">${escapeHtml(r['口味類別'])}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-center">${tagHtml}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-[color:var(--text2)]">${escapeHtml(r['促銷檔期'])}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-right text-[color:var(--text2)]">$${r['建議售價'].toFixed(0)}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-[color:var(--text2)]">${escapeHtml(r['促銷內容(價格折扣)'])}</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-right font-medium text-[color:var(--primary)]">${formatDiscountZh(r['促銷折數'])} (${r['促銷折數'].toFixed(2)})</td>
        <td class="px-3 py-2.5 whitespace-nowrap text-right font-semibold text-[color:var(--text1)]">$${r['促銷後價格'].toFixed(2)}</td>
      </tr>
    `;
  }).join('');
}

function applyAllFilters() {
  state.filteredData = filterRows(state.rawData);
  state.flavorPicks = state.flavorPicks.filter(p => state.filteredData.some(r => matchesPick(r, p)));
  renderFlavorPickPanel();
  state.tablePage = 1;

  const statusPill = document.getElementById('datasetStatusPill');
  statusPill.textContent = `${state.sourceLabel}｜${state.filteredData.length} / ${state.rawData.length} 筆`;

  renderFilterPanel();

  const agg = computeAllAggregates();
  state.lastAggregates = agg;

  renderTrendChart(agg);
  renderChannelTable(agg);
  renderYoYTable();
  renderSkuCountChart(agg);
  renderFlavorChart(
    'flavorOverallChart', 'flavorOverall', state.flavorOverallMode,
    agg.overallFlavorSkus, agg.overallFlavorByMonth, agg.overallFlavorByBrand, theme().primary
  );
  renderFlavorChart(
    'flavorSeasonalChart', 'flavorSeasonal', state.flavorSeasonalMode,
    agg.seasonalFlavorSkus, agg.seasonalFlavorByMonth, agg.seasonalFlavorByBrand, theme().accent
  );
  renderDetailTable();

  document.getElementById('aiManualCopy').classList.add('hidden');
  renderAiStale();
  const autoCb = document.getElementById('aiAutoAnalyzeCheckbox');
  if (autoCb.checked && aiApiKeyInput.value.trim()) {
    clearTimeout(state.aiDebounceTimer);
    state.aiDebounceTimer = setTimeout(() => runAiInsights(), 600);
  }
}

// Toggle Buttons
const setPillToggle = (btn, active, activeBg = 'bg-[color:var(--primary)]') => {
  btn.className = active
    ? `px-3 py-1 text-xs font-semibold rounded-full ${activeBg} text-white shadow-sm transition-all`
    : 'px-3 py-1 text-xs font-semibold rounded-full text-[color:var(--text2)] hover:text-[color:var(--primary)] transition-all';
};

// Label size and scrolling depend on the space per month
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  clearTimeout(state.resizeTimer);
  state.resizeTimer = setTimeout(() => { if (state.lastAggregates) { renderTrendChart(state.lastAggregates); renderYoYTable(); } }, 200);
});

document.getElementById('trendModeProductBtn').addEventListener('click', () => {
  state.trendMode = 'product';
  setPillToggle(document.getElementById('trendModeProductBtn'), true);
  setPillToggle(document.getElementById('trendModeBrandBtn'), false);
  if (state.lastAggregates) renderTrendChart(state.lastAggregates);
});

document.getElementById('trendModeBrandBtn').addEventListener('click', () => {
  state.trendMode = 'brand';
  setPillToggle(document.getElementById('trendModeProductBtn'), false);
  setPillToggle(document.getElementById('trendModeBrandBtn'), true);
  if (state.lastAggregates) renderTrendChart(state.lastAggregates);
});

document.getElementById('trendTopNSelect').addEventListener('change', (e) => {
  state.trendTopN = e.target.value;
  if (state.lastAggregates) renderTrendChart(state.lastAggregates);
});

document.getElementById('skuMoreBtn').addEventListener('click', () => {
  state.skuShowAll = !state.skuShowAll;
  renderSkuCountChart(state.lastAggregates);
});

const SKU_MODE_BUTTONS = { month: 'skuModeMonthBtn', brand: 'skuModeBrandBtn', brandTotal: 'skuModeBrandTotalBtn' };
Object.entries(SKU_MODE_BUTTONS).forEach(([mode, id]) => document.getElementById(id).addEventListener('click', () => {
  state.skuMode = mode;
  Object.entries(SKU_MODE_BUTTONS).forEach(([m, other]) => setPillToggle(document.getElementById(other), m === mode));
  if (state.lastAggregates) renderSkuCountChart(state.lastAggregates);
}));

document.querySelectorAll('.flavor-overall-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    state.flavorOverallMode = btn.dataset.flavorOverallMode;
    if (state.flavorPicks.length > 0 && state.flavorPicks[0].src === 'flavorOverall') clearFlavorPicks();
    document.querySelectorAll('.flavor-overall-btn').forEach(b => {
      const active = b === btn;
      b.className = active
        ? 'flavor-overall-btn px-2.5 py-1 text-xs font-semibold rounded-full bg-[color:var(--primary)] text-white shadow-sm transition-all'
        : 'flavor-overall-btn px-2.5 py-1 text-xs font-semibold rounded-full text-[color:var(--text2)] hover:text-[color:var(--primary)] transition-all';
    });
    if (state.lastAggregates) {
      renderFlavorChart(
        'flavorOverallChart', 'flavorOverall', state.flavorOverallMode,
        state.lastAggregates.overallFlavorSkus, state.lastAggregates.overallFlavorByMonth, state.lastAggregates.overallFlavorByBrand, theme().primary
      );
    }
  });
});

document.querySelectorAll('.flavor-seasonal-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    state.flavorSeasonalMode = btn.dataset.flavorSeasonalMode;
    if (state.flavorPicks.length > 0 && state.flavorPicks[0].src === 'flavorSeasonal') clearFlavorPicks();
    document.querySelectorAll('.flavor-seasonal-btn').forEach(b => {
      const active = b === btn;
      b.className = active
        ? 'flavor-seasonal-btn px-2.5 py-1 text-xs font-semibold rounded-full bg-[color:var(--primary)] text-white shadow-sm transition-all'
        : 'flavor-seasonal-btn px-2.5 py-1 text-xs font-semibold rounded-full text-[color:var(--text2)] hover:text-[color:var(--primary)] transition-all';
    });
    if (state.lastAggregates) {
      renderFlavorChart(
        'flavorSeasonalChart', 'flavorSeasonal', state.flavorSeasonalMode,
        state.lastAggregates.seasonalFlavorSkus, state.lastAggregates.seasonalFlavorByMonth, state.lastAggregates.seasonalFlavorByBrand, theme().accent
      );
    }
  });
});

document.getElementById('tableSearchInput').addEventListener('input', e => {
  state.tableSearch = e.target.value;
  state.tablePage = 1;
  renderDetailTable();
});

document.getElementById('pageSizeSelect').addEventListener('change', e => {
  state.tablePageSize = parseInt(e.target.value, 10) || 20;
  state.tablePage = 1;
  renderDetailTable();
});

document.getElementById('prevPageBtn').addEventListener('click', () => {
  if (state.tablePage > 1) {
    state.tablePage--;
    renderDetailTable();
  }
});

document.getElementById('nextPageBtn').addEventListener('click', () => {
  state.tablePage++;
  renderDetailTable();
});
