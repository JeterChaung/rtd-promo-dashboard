// MULTI-SELECT DROPDOWN UI & FILTER SYNC

function renderFilterPanel() {
  const container = document.getElementById('filterGrid');
  // Ticking an option rebuilds the panel, so keep the open list where it was
  const keptScroll = container.querySelector(`[data-options-list="${CSS.escape(state.openDropdown || '')}"]`)?.scrollTop || 0;
  const active = document.activeElement;
  const keptFocus = active?.dataset?.dim ? { dim: active.dataset.dim, val: active.dataset.val } : null;
  container.innerHTML = '';

  for (const dim of ALL_FILTER_DIMENSIONS) {
    const selectedSet = state.filters[dim.key];

    const crossFiltered = filterRows(state.rawData, [dim.key]);
    const countMap = new Map();
    for (const r of crossFiltered) {
      const val = r[dim.key];
      countMap.set(val, (countMap.get(val) || 0) + 1);
    }

    const allValuesSet = new Set(state.rawData.map(r => r[dim.key]));
    const allValues = Array.from(allValuesSet).sort((a, b) => {
      if (dim.key === '年份' || dim.key === '月份') return parseInt(a, 10) - parseInt(b, 10);
      return String(a).localeCompare(String(b), 'zh-Hant');
    });

    const wrapper = document.createElement('div');
    wrapper.className = 'relative';
    wrapper.dataset.filterDim = dim.key;

    const isOpen = state.openDropdown === dim.key;
    const selectedCount = selectedSet.size;
    let btnSummary = '全部';
    if (selectedCount === 1) {
      const onlyVal = Array.from(selectedSet)[0];
      btnSummary = dim.displayFn ? dim.displayFn(onlyVal) : onlyVal;
    } else if (selectedCount > 1) {
      btnSummary = `已選 ${selectedCount} 項`;
    }

    wrapper.innerHTML = `
      <button type="button" data-toggle-dim="${escapeHtml(dim.key)}"
        class="filter-btn w-full h-[58px] flex items-center justify-between px-3.5 text-left text-sm rounded-xl border transition-all ${
          selectedCount > 0
            ? 'bg-[color:var(--soft)] border-[color:var(--accent)] text-[color:var(--ink)] font-semibold'
            : 'bg-[color:var(--field)] border-[color:var(--line)] text-[color:var(--text2)] hover:border-[color:var(--accent)]'
        }">
        <span class="min-w-0">
          <span class="block text-xs font-medium leading-5 text-[color:var(--text2)]">${escapeHtml(dim.label)}</span>
          <span class="block truncate leading-5">${escapeHtml(btnSummary)}</span>
        </span>
        <span class="ml-2 text-[11px] text-[color:var(--text2)] shrink-0">${isOpen ? '▲' : '▼'}</span>
      </button>
      <div class="${isOpen ? '' : 'hidden'} dropdown-panel absolute left-0 right-0 mt-1.5 bg-white border border-[color:var(--line)] rounded-2xl z-40 p-2.5 min-w-[220px]">
        <input type="text" data-search-dim="${escapeHtml(dim.key)}" value="${escapeHtml(state.searchQueries[dim.key])}"
          placeholder="搜尋${escapeHtml(dim.label)}..."
          class="w-full text-xs bg-[color:var(--field)] border border-[color:var(--line)] rounded-xl px-3 py-1.5 mb-2 focus:outline-none focus:ring-2 focus:ring-[color:var(--line-strong)]" />
        <div class="flex items-center justify-between gap-2 pb-2 mb-1.5 border-b border-[color:var(--line-soft)] text-[12px]">
          <button type="button" data-select-all="${escapeHtml(dim.key)}" class="font-semibold text-[color:var(--primary)] hover:text-[color:var(--primary-hover)]">全選目前清單</button>
          <button type="button" data-clear-dim="${escapeHtml(dim.key)}" class="font-semibold text-[color:var(--text3)] hover:text-[color:var(--accent)]">清除</button>
        </div>
        <div class="max-h-52 overflow-y-auto space-y-0.5 pr-1" data-options-list="${escapeHtml(dim.key)}"></div>
      </div>
    `;

    container.appendChild(wrapper);

    const listEl = wrapper.querySelector(`[data-options-list="${CSS.escape(dim.key)}"]`);
    const renderOptions = (queryStr) => {
      const q = queryStr.trim().toLowerCase();
      listEl.innerHTML = '';
      const matched = allValues.filter(v => {
        const disp = dim.displayFn ? dim.displayFn(v) : String(v);
        return !q || disp.toLowerCase().includes(q) || String(v).toLowerCase().includes(q);
      });

      if (matched.length === 0) {
        listEl.innerHTML = `<div class="text-xs text-[color:var(--text3)] py-2 text-center">無符合項目</div>`;
        return;
      }

      for (const val of matched) {
        const cnt = countMap.get(val) || 0;
        const checked = selectedSet.has(val);
        const disp = dim.displayFn ? dim.displayFn(val) : String(val);

        const item = document.createElement('label');
        item.className = `flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
          checked ? 'bg-[color:var(--soft)] text-[color:var(--ink)] font-medium' : 'hover:bg-[color:var(--field)] text-[color:var(--text2)]'
        } ${cnt === 0 && !checked ? 'opacity-45' : ''}`;

        item.innerHTML = `
          <span class="flex items-center gap-2 min-w-0">
            <input type="checkbox" ${checked ? 'checked' : ''} data-dim="${escapeHtml(dim.key)}" data-val="${escapeHtml(val)}"
              class="rounded border-[color:var(--line-strong)] text-[color:var(--primary)] focus:ring-[color:var(--primary)] shrink-0" />
            <span class="truncate">${escapeHtml(disp)}</span>
          </span>
          <span class="text-[12px] tabular-nums text-[color:var(--text3)] shrink-0">${cnt}</span>
        `;
        listEl.appendChild(item);
      }
    };

    renderOptions(state.searchQueries[dim.key]);

    wrapper.querySelector(`[data-toggle-dim]`).addEventListener('click', (e) => {
      e.stopPropagation();
      state.openDropdown = state.openDropdown === dim.key ? null : dim.key;
      renderFilterPanel();
      if (state.openDropdown === dim.key) {
        const inp = document.querySelector(`[data-search-dim="${CSS.escape(dim.key)}"]`);
        if (inp) inp.focus();
      }
    });

    const searchInp = wrapper.querySelector(`[data-search-dim]`);
    searchInp.addEventListener('click', e => e.stopPropagation());
    searchInp.addEventListener('input', e => {
      state.searchQueries[dim.key] = e.target.value;
      renderOptions(e.target.value);
    });

    wrapper.querySelector(`[data-select-all]`).addEventListener('click', e => {
      e.stopPropagation();
      const q = state.searchQueries[dim.key].trim().toLowerCase();
      for (const val of allValues) {
        const disp = dim.displayFn ? dim.displayFn(val) : String(val);
        if (!q || disp.toLowerCase().includes(q) || String(val).toLowerCase().includes(q)) {
          if ((countMap.get(val) || 0) > 0) selectedSet.add(val);
        }
      }
      applyAllFilters();
    });

    wrapper.querySelector(`[data-clear-dim]`).addEventListener('click', e => {
      e.stopPropagation();
      selectedSet.clear();
      applyAllFilters();
    });

    listEl.addEventListener('click', e => e.stopPropagation());
    listEl.addEventListener('change', e => {
      const cb = e.target;
      if (cb.type !== 'checkbox') return;
      const v = cb.dataset.val;
      if (cb.checked) selectedSet.add(v);
      else selectedSet.delete(v);
      applyAllFilters();
    });
  }

  const openList = container.querySelector(`[data-options-list="${CSS.escape(state.openDropdown || '')}"]`);
  if (openList) openList.scrollTop = keptScroll;
  if (keptFocus) Array.from(container.querySelectorAll('input[data-dim]')).find(i => i.dataset.dim === keptFocus.dim && i.dataset.val === keptFocus.val)?.focus({ preventScroll: true });

  renderActiveBadges();
}

function renderActiveBadges() {
  const container = document.getElementById('activeBadgesContainer');
  const list = document.getElementById('activeBadgesList');
  list.innerHTML = '';

  let hasAny = false;
  for (const dim of ALL_FILTER_DIMENSIONS) {
    for (const val of state.filters[dim.key]) {
      hasAny = true;
      const disp = dim.displayFn ? dim.displayFn(val) : val;
      const badge = document.createElement('span');
      badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[color:var(--soft)] text-[color:var(--ink)] border border-[color:var(--line)]';
      badge.innerHTML = `
        <span class="text-[color:var(--text3)]">${escapeHtml(dim.label)}：</span>
        <span>${escapeHtml(disp)}</span>
        <button type="button" class="ml-0.5 text-[color:var(--primary)] hover:text-[color:var(--accent)] font-bold" aria-label="移除">×</button>
      `;
      badge.querySelector('button').addEventListener('click', () => {
        state.filters[dim.key].delete(val);
        applyAllFilters();
      });
      list.appendChild(badge);
    }
  }

  container.classList.toggle('hidden', !hasAny);
}

document.addEventListener('click', () => {
  if (state.openDropdown !== null) {
    state.openDropdown = null;
    renderFilterPanel();
  }
});

function clearSubFilters() {
  state.flavorPicks = [];
  state.channelPick = null;
  state.yoyBrand = '';
  state.tableSearch = '';
  document.getElementById('tableSearchInput').value = '';
}

document.getElementById('resetAllFiltersBtn').addEventListener('click', () => {
  ALL_FILTER_DIMENSIONS.forEach(d => {
    state.filters[d.key].clear();
    state.searchQueries[d.key] = '';
  });
  state.openDropdown = null;
  clearSubFilters();
  applyAllFilters();
});
