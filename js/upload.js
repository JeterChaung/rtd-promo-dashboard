// EXCEL UPLOAD & STATUS BANNER

function showBanner(message, type = 'info') {
  const banner = document.getElementById('statusBanner');
  const inner = document.getElementById('statusBannerInner');
  const text = document.getElementById('statusBannerText');

  text.textContent = message;
  banner.classList.remove('hidden');

  if (type === 'error') {
    inner.className = 'text-xs sm:text-sm px-4 py-2.5 rounded-2xl border flex items-center justify-between bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]';
  } else {
    inner.className = 'text-xs sm:text-sm px-4 py-2.5 rounded-2xl border flex items-center justify-between bg-[color:var(--soft)] border-[color:var(--line)] text-[color:var(--ink)]';
  }
}

document.getElementById('closeStatusBanner').addEventListener('click', () => {
  document.getElementById('statusBanner').classList.add('hidden');
});

// Replaces the data on the page. Returns false when no row can be read
function loadDataset(jsonRows, label) {
  const normalized = normalizeDataset(jsonRows);
  if (normalized.length === 0) return false;

  state.rawData = normalized;
  clearSubFilters();
  state.sourceLabel = label;
  ALL_FILTER_DIMENSIONS.forEach(d => state.filters[d.key].clear());
  state.openDropdown = null;

  document.body.classList.add('has-data');
  aiOutputArea.innerHTML = aiIntroHtml;
  state.aiRun++;
  state.aiFilterKey = null;
  generateAiBtn.disabled = false;
  generateAiBtn.textContent = '產生策略洞察';
  document.getElementById('aiManualCopy').classList.add('hidden');
  applyAllFilters();
  return true;
}

document.getElementById('excelUploadInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = evt => {
    try {
      const data = new Uint8Array(evt.target.result);
      const workbook = XLSX.read(data, { type: 'array' });

      const targetSheetName = workbook.SheetNames.includes('總表')
        ? '總表'
        : workbook.SheetNames[0];
      const worksheet = workbook.Sheets[targetSheetName];
      const jsonRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

      if (!jsonRows || jsonRows.length === 0) {
        showBanner('匯入失敗：工作表中沒有可讀取的資料列。', 'error');
        return;
      }

      if (!loadDataset(jsonRows, `${file.name} (${targetSheetName})`)) {
        showBanner('匯入失敗：找不到有效的「歸屬年月」或日期資料，請確認欄位名稱。', 'error');
        return;
      }
      showBanner(`成功載入「${file.name}」（工作表：${targetSheetName}），共解析 ${state.rawData.length} 筆促銷紀錄。`, 'success');
    } catch (err) {
      showBanner(`檔案解析發生錯誤：${err.message}`, 'error');
    } finally {
      e.target.value = '';
    }
  };
  reader.readAsArrayBuffer(file);
});
