// INITIALIZATION (SANDBOX-SAFE)

// Theme switcher: the page follows the CSS variables, the charts are drawn again
function renderThemeSwitch() {
  const box = document.getElementById('themeSwitch');
  const current = currentTheme;
  box.innerHTML = Object.entries(THEMES).map(([id, t]) => `
    <button type="button" role="radio" class="theme-btn" data-theme-id="${id}" aria-checked="${id === current}" aria-label="${t.label}">
      <span class="theme-dots" aria-hidden="true"><i style="background:${t.primary}"></i><i style="background:${t.accent}"></i></span>
      <span class="${id === current ? 'theme-name' : 'theme-tip'}" aria-hidden="true">${t.label}</span>
    </button>`).join('');
  box.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
    setTheme(btn.dataset.themeId);
    try { localStorage.setItem(THEME_KEY, btn.dataset.themeId); } catch { /* the choice then lasts for this visit only */ }
    renderThemeSwitch();
    box.querySelector('[aria-checked="true"]').focus();
    if (!state.lastAggregates) return;
    renderTrendChart(state.lastAggregates);
    renderChannelTable(state.lastAggregates);
    renderSkuCountChart(state.lastAggregates);
    renderFlavorPicks();
  }));
}
renderThemeSwitch();

// The demo opens with the simulated dataset from js/demo-data.js
loadDataset(DEMO_DATA.rows.map(row => Object.fromEntries(DEMO_DATA.columns.map((c, i) => [c, row[i]]))), '模擬資料');
