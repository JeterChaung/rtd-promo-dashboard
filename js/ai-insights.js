// AI STRATEGY INSIGHTS (CLAUDE + GEMINI + OPENAI)

const aiProviderSelect = document.getElementById('aiProviderSelect');
const aiApiKeyInput = document.getElementById('aiApiKeyInput');
const toggleApiKeyVisibilityBtn = document.getElementById('toggleApiKeyVisibilityBtn');
const apiKeyFormatBadge = document.getElementById('apiKeyFormatBadge');
const generateAiBtn = document.getElementById('generateAiBtn');
const aiOutputArea = document.getElementById('aiOutputArea');

const CLAUDE_MODEL = 'claude-opus-5-6';
const AI_PROVIDER_NAMES = { claude: 'Claude', gemini: 'Google Gemini（AQ. 或 AIza）', openai: 'OpenAI' };
const AI_MODEL_NAMES = { claude: 'Claude Opus 5.6', gemini: 'Gemini 3.5 Flash-Lite', openai: 'GPT-4o-mini' };

// API keys stay in the page's memory only and are never stored
const apiKeys = { claude: '', gemini: '', openai: '' };
const AI_PROVIDER_KEY = 'rtd_ai_provider';
try {
  const savedProvider = localStorage.getItem(AI_PROVIDER_KEY);
  if (savedProvider in apiKeys) aiProviderSelect.value = savedProvider;
} catch { /* storage is blocked, so nothing was saved */ }

function updateApiKeyUI() {
  const provider = aiProviderSelect.value;
  const key = aiApiKeyInput.value.trim();

  aiApiKeyInput.placeholder = provider === 'claude'
    ? '貼上 Claude API Key（sk-ant-...）'
    : provider === 'gemini'
    ? '貼上 Gemini API Key（AQ. 或 AIza）'
    : '貼上 OpenAI API Key（sk-...）';

  if (!key) {
    apiKeyFormatBadge.classList.add('hidden');
    return;
  }

  apiKeyFormatBadge.classList.remove('hidden');
  if (provider === 'gemini') {
    if (key.startsWith('AQ.')) {
      apiKeyFormatBadge.textContent = '新版 AQ. 授權金鑰';
      apiKeyFormatBadge.className = 'inline-flex items-center px-2 py-0.5 rounded-full font-medium border bg-[color:var(--soft)] text-[color:var(--ink)] border-[color:var(--line)]';
    } else if (key.startsWith('AIza')) {
      apiKeyFormatBadge.textContent = '標準 AIza 金鑰';
      apiKeyFormatBadge.className = 'inline-flex items-center px-2 py-0.5 rounded-full font-medium border bg-[color:var(--soft)] text-[color:var(--ink)] border-[color:var(--line)]';
    } else {
      apiKeyFormatBadge.textContent = '非標準開頭（仍可送出）';
      apiKeyFormatBadge.className = 'inline-flex items-center px-2 py-0.5 rounded-full font-medium border bg-[color:var(--mark)] text-[color:var(--mark-ink)] border-[color:var(--accent)]';
    }
  } else if (provider === 'claude') {
    const standard = key.startsWith('sk-ant-');
    apiKeyFormatBadge.textContent = standard ? 'Claude 金鑰' : '非 sk-ant- 開頭（仍可送出）';
    apiKeyFormatBadge.className = `inline-flex items-center px-2 py-0.5 rounded-full font-medium border ${standard ? 'bg-[color:var(--soft)] text-[color:var(--ink)] border-[color:var(--line)]' : 'bg-[color:var(--mark)] text-[color:var(--mark-ink)] border-[color:var(--accent)]'}`;
  } else {
    if (key.startsWith('sk-')) {
      apiKeyFormatBadge.textContent = 'OpenAI 金鑰';
      apiKeyFormatBadge.className = 'inline-flex items-center px-2 py-0.5 rounded-full font-medium border bg-[color:var(--soft)] text-[color:var(--ink)] border-[color:var(--line)]';
    } else {
      apiKeyFormatBadge.textContent = '非 sk- 開頭（仍可送出）';
      apiKeyFormatBadge.className = 'inline-flex items-center px-2 py-0.5 rounded-full font-medium border bg-[color:var(--mark)] text-[color:var(--mark-ink)] border-[color:var(--accent)]';
    }
  }
}

function loadApiKeyForProvider() {
  aiApiKeyInput.value = apiKeys[aiProviderSelect.value];
  updateApiKeyUI();
}
loadApiKeyForProvider();

aiProviderSelect.addEventListener('change', () => {
  try { localStorage.setItem(AI_PROVIDER_KEY, aiProviderSelect.value); } catch { /* the choice then lasts for this visit only */ }
  loadApiKeyForProvider();
});

aiApiKeyInput.addEventListener('input', () => {
  apiKeys[aiProviderSelect.value] = aiApiKeyInput.value.trim();
  updateApiKeyUI();
});

toggleApiKeyVisibilityBtn.addEventListener('click', () => {
  const isPassword = aiApiKeyInput.type === 'password';
  aiApiKeyInput.type = isPassword ? 'text' : 'password';
  toggleApiKeyVisibilityBtn.textContent = isPassword ? '隱藏' : '顯示';
});

/**
 * Structured Markdown-to-Cards Renderer for AI Insights
 * Splits by ### headings into distinct visual sections with numbered badges,
 * left gradient accent bars, custom bullets, and highlighted **bold** metrics.
 */
function renderFormattedInsights(markdownText) {
  const formatInline = (str) => {
    return escapeHtml(str)
      .replace(/\*\*(.+?)\*\*/g, '<strong class="bg-[color:var(--soft)] text-[color:var(--ink)] px-1.5 py-0.5 rounded-md font-semibold">$1</strong>');
  };

  const lines = String(markdownText || '').split('\n');
  const sections = [];
  let currentSection = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const headingMatch = line.match(/^#{1,4}\s*(.+)$/);
    if (headingMatch) {
      currentSection = { title: headingMatch[1].replace(/\*\*/g, '').trim(), items: [] };
      sections.push(currentSection);
      continue;
    }

    if (!currentSection) {
      currentSection = { title: '策略摘要重點', items: [] };
      sections.push(currentSection);
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      currentSection.items.push({ type: 'bullet', text: bulletMatch[1] });
    } else {
      currentSection.items.push({ type: 'para', text: line });
    }
  }

  if (sections.length === 0) {
    return `<p class="text-sm text-[color:var(--text3)]">未取得有效分析內容。</p>`;
  }

  return sections.map((sec, idx) => {
    const isAccentCoral = idx === sections.length - 1;
    const barGradient = isAccentCoral
      ? 'from-[color:var(--accent)] to-[color:var(--accent)]'
      : 'from-[color:var(--primary)] to-[color:var(--cta-to)]';
    const badgeCls = isAccentCoral
      ? 'bg-[color:var(--mark)] text-[color:var(--mark-ink)]'
      : 'bg-[color:var(--soft)] text-[color:var(--ink)]';
    const dotColor = isAccentCoral ? 'bg-[color:var(--accent)]' : 'bg-[color:var(--primary)]';

    // Strip leading number prefix like "1. " if already present in title
    const cleanTitle = sec.title.replace(/^\d+[\.、]\s*/, '');

    const bodyHtml = sec.items.map(item => {
      if (item.type === 'bullet') {
        return `
          <li class="flex items-start gap-2 text-sm text-[color:var(--text2)] leading-relaxed">
            <span class="w-1.5 h-1.5 rounded-full ${dotColor} mt-2 shrink-0"></span>
            <span>${formatInline(item.text)}</span>
          </li>
        `;
      }
      return `<p class="text-sm text-[color:var(--text2)] leading-relaxed">${formatInline(item.text)}</p>`;
    }).join('');

    return `
      <div class="relative bg-[color:var(--field)] border border-[color:var(--line-soft)] rounded-2xl p-4 pl-5 overflow-hidden">
        <div class="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b ${barGradient}"></div>
        <div class="flex items-center gap-2 mb-2 pb-1.5 border-b border-[color:var(--line-soft)]">
          <span class="inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-bold ${badgeCls}">${idx + 1}</span>
          <h3 class="text-sm font-bold text-[color:var(--text1)]">${escapeHtml(cleanTitle)}</h3>
        </div>
        <ul class="space-y-1.5">${bodyHtml}</ul>
      </div>
    `;
  }).join('');
}

function buildAiSummaryPayload() {
  const agg = state.lastAggregates;
  if (!agg) return null;

  const activeFilters = {};
  ALL_FILTER_DIMENSIONS.forEach(d => {
    if (state.filters[d.key].size > 0) {
      activeFilters[d.label] = Array.from(state.filters[d.key]).map(v => d.displayFn ? d.displayFn(v) : v);
    }
  });

  const topProductsSummary = agg.rankedProducts.slice(0, 6).map(prod => {
    const mMap = agg.productSeriesMap.get(prod);
    const pts = {};
    if (mMap) {
      mMap.forEach((v, ym) => {
        pts[ym] = `$${v.price.toFixed(1)} (${formatDiscountZh(v.discount)})`;
      });
    }
    return { 品名: prod, 各月加權均價與折數: pts };
  });

  const brandFlavors = {};
  agg.overallFlavorByBrand.forEach((fMap, brand) => {
    brandFlavors[brand] = {};
    fMap.forEach((set, flv) => {
      brandFlavors[brand][flv] = set.size;
    });
  });

  // Own brands vs competitors: promotion depth, SKU counts and seasonal flavours
  const groups = new Map();
  for (const r of state.filteredData) {
    const b = trendLineName(r['品牌']);
    if (!groups.has(b)) groups.set(b, []);
    groups.get(b).push(r);
  }
  // Discounts and counts per channel come from the 通路 × 品牌 table, so every figure can be found on the page
  const table = computeChannelTable(agg);
  const comparison = Array.from(groups.entries())
    .sort((a, b) => (isOwnBrand(b[0]) - isOwnBrand(a[0])) || (b[1].length - a[1].length))
    .slice(0, 12)
    .map(([brand, rows]) => {
      const seasonal = rows.filter(r => r['季限or長銷'] === '季限');
      const byChannel = {};
      const cells = table.rows.find(x => x.brand === brand)?.cells || [];
      table.channels.forEach((c, i) => {
        if (cells[i]) byChannel[c.name] = { 平均折數: formatDiscountZh(cells[i].discount), 支數: cells[i].count, 檔期數: rows.filter(r => r['通路'] === c.name).length };
      });
      const flavors = {};
      groupFlavorSkus(seasonal).all.forEach((set, f) => { flavors[f] = set.size; });
      return {
        品牌: brand,
        我方品牌: isOwnBrand(brand),
        檔期數: rows.length,
        促銷支數: new Set(rows.map(r => r._skuKey)).size,
        季限支數: new Set(seasonal.map(r => r._skuKey)).size,
        季限口味支數: flavors,
        各通路: byChannel
      };
    });
  const coverage = {};
  for (const r of state.rawData) {
    const c = coverage[r['通路']] ||= [r['歸屬年月'], r['歸屬年月']];
    if (r['歸屬年月'] < c[0]) c[0] = r['歸屬年月'];
    if (r['歸屬年月'] > c[1]) c[1] = r['歸屬年月'];
  }
  const trend = computeTrendSeries(agg);
  const trendNames = state.trendMode === 'brand' ? trend.shown : trend.ranked.slice(0, 6);

  return {
    我方與競品對比: comparison,
    各通路資料期間: Object.fromEntries(Object.entries(coverage).map(([k, v]) => [k, v.join('～')])),
    趨勢圖目前比較: {
      容量: trend.text,
      各月均價與折數: Object.fromEntries(trendNames.map(n => [n, Object.fromEntries(Array.from(trend.series.get(n)).sort()
        .map(([ym, v]) => [ym, `$${v.price.toFixed(1)} (${formatDiscountZh(v.discount)})`]))]))
    },
    篩選條件: Object.keys(activeFilters).length > 0 ? activeFilters : '全市場',
    符合筆數: state.filteredData.length,
    YoY彙總: {
      品牌: yoyBrandLabel(),
      比較年度: document.getElementById('yoySubtitle').textContent.match(/\d{4}/g)?.slice(0, 2).join(' 年對 ').concat(' 年'),
      比較基準: state.yoyBasis === 'same' ? '同基期' : '全部資料',
      說明: document.getElementById('yoyNote').textContent,
      各期: state.yoyRows.map(r => {
        const money = v => v === null ? '無資料' : `$${v.toFixed(1)}`, zhe = v => v === null ? '無資料' : formatDiscountZh(v);
        return Object.fromEntries([['期間', r.label], ...state.yoyMetrics.map((x, i) => {
          const [c, p] = r.values[i], change = CHANGE[x.type](r.values[i]), show = x.type === 'price' ? money : zhe;
          const word = change === null ? '無法比較' : x.type === 'price' ? `${change > 0 ? '+' : ''}${(change * 100).toFixed(1)}%` : change === 0 ? '持平' : `${change < 0 ? '加深' : '變淺'} ${Math.abs(change)}折`;
          return [x.label, `當期 ${show(c)}、去年 ${show(p)}（${word}）`];
        })]);
      })
    },
    各月促銷支數: Object.fromEntries(agg.sortedYms.map(ym => {
      const x = agg.skuByMonth.get(ym);
      return [ym, `共 ${x.total.size} 支（季限 ${x.seasonal.size}、長銷 ${x.regular.size}）`];
    })),
    前幾大品名價格折數趨勢: topProductsSummary,
    各品牌口味佈局: brandFlavors,
    季限專屬口味分布: Array.from(agg.seasonalFlavorSkus.entries())
      .map(([k, v]) => ({ 口味: k, 支數: v.size }))
      .sort((a, b) => b.支數 - a.支數)
  };
}

async function callGeminiWithFallback(apiKey, prompt) {
  const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview'];
  const requestBody = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.4 }
  });

  let lastError = null;

  for (const modelName of candidateModels) {
    const baseUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;
    let primaryError = null;

    try {
      const res = await fetch(baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: requestBody
      });

      if (res.ok) {
        const data = await res.json();
        return data?.candidates?.[0]?.content?.parts?.[0]?.text || '未取得回應內容。';
      }

      const errData = await res.json().catch(() => ({}));
      primaryError = {
        status: res.status,
        message: errData?.error?.message || `HTTP ${res.status}`
      };

      if (res.status === 404) {
        const err = new Error(`HTTP 404：${primaryError.message}`);
        err.httpStatus = 404;
        lastError = err;
        continue;
      }

      if (![400, 401, 403].includes(res.status)) {
        const err = new Error(`HTTP ${primaryError.status}：${primaryError.message}`);
        err.httpStatus = primaryError.status;
        throw err;
      }
    } catch (err) {
      if (err.httpStatus && ![400, 401, 403].includes(err.httpStatus)) {
        throw err;
      }
      if (!(err instanceof TypeError) && primaryError && ![400, 401, 403].includes(primaryError.status)) {
        throw err;
      }
      if (!primaryError) {
        primaryError = { status: 'CORS/Network', message: err.message };
      }
    }

    const fallbackUrl = `${baseUrl}?key=${encodeURIComponent(apiKey)}`;
    const fallbackRes = await fetch(fallbackUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: requestBody
    });

    if (fallbackRes.ok) {
      const data = await fallbackRes.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text || '未取得回應內容。';
    }

    const errData = await fallbackRes.json().catch(() => ({}));
    const status = fallbackRes.status;
    const msg = errData?.error?.message || `HTTP ${status}`;
    const err = new Error(`HTTP ${status}：${msg}`);
    err.httpStatus = status;

    if (status === 404) {
      lastError = err;
      continue;
    }
    throw err;
  }

  throw lastError || new Error('無法連線至 Gemini 模型，請稍後再試。');
}

async function callClaude(apiKey, prompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2026-10-21',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      messages: [{ role: 'user', content: prompt }]
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}：${data?.error?.message || res.statusText}`);
    err.httpStatus = res.status;
    throw err;
  }
  if (data.stop_reason === 'refusal') throw new Error('Claude 沒有回答這次的內容，請調整篩選後再試');
  if (data.stop_reason === 'max_tokens') throw new Error('回答太長被截斷，請縮小篩選範圍');
  return (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('') || '未取得回應內容。';
}

function buildAiPrompt(summary) {
  return `你是 ${BRAND_CONFIG.company}的 RTD 通路策略顧問，讀者是公司的業務團隊（Sales Team）。請站在 ${BRAND_CONFIG.company}的立場，根據以下目前篩選範圍的數據，幫他們看懂自家品牌與競品在促銷深度、促銷支數、季限口味上的差異，並拿去和通路談檔期。數據中「我方品牌」是自家品牌，其餘都是競品。

【嚴格輸出格式要求】
1. 只輸出以下三個標題（以 ### 開頭），不可增減或更改名稱，也不要寫前言或結語：
### 1. NOW？現在發生什麼事
### 2. SO WHAT？這對我們代表什麼
### 3. NEXT STEP？接下來該做什麼
2. 每個標題下寫 3 點，每點以「- 」開頭，一到兩句話，最重要的放第一點。
3. 關鍵數字、折數、品牌、口味以 **粗體** 標記。

【各區塊寫法】
- NOW：只陳述數據看得到的事實，三點分別談促銷深度、促銷支數、季限口味，並拿我方和主要競品對比。
- SO WHAT：說明對我方的風險或機會，要能從 NOW 的事實導出；不確定的地方直接說不確定。
- NEXT STEP：每點都要有對象（通路、產品或規格）和具體做法。做法不限於加深折扣，也可以是檔期時間、機制門檻、季限口味或組合。

【判讀規則】
- 數據沒有銷量、市占率、毛利或消費者資料。不可推測賣得好不好，也不可編造數字；需要這些資料才能判斷時，把「先確認什麼」寫進 NEXT STEP。
- 76折代表原價的 76%，9折就是 90折，數字越小折扣越深。所有折數與均價都把沒促銷的日子以建議售價計入，不是檔期當下的折數。談折數時直接引用數據裡的數字，不要自行平均。
- 支數是同一產品在不同通路各計 1 支。各通路支數含前一期延續過來的檔期，加總可能比「促銷支數」多。
- 促銷價依容量分開列出（例如 350ml、500ml，「×6入」是整組價）。不同容量的價格不可互相比較，也不可合併平均；「折數（全部容量）」才是跨容量的數字。
- 「各通路資料期間」以外的月份是沒有資料，不是沒有促銷。YoY 若受此影響，不可解讀為支數減少。
- 用台灣業務習慣的繁體中文，句子簡短，不用統計術語。

聚合數據如下：
${JSON.stringify(summary, null, 2)}`;
}

// The same prompt and data, to paste into any AI tool
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = document.createElement('textarea');
    box.value = text;
    box.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(box);
    box.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* the caller then shows the text to copy by hand */ }
    box.remove();
    return copied;
  }
}

const copyAiPromptBtn = document.getElementById('copyAiPromptBtn');
copyAiPromptBtn.addEventListener('click', async () => {
  const manual = document.getElementById('aiManualCopy');
  manual.classList.add('hidden');
  const summary = buildAiSummaryPayload();
  const empty = !summary || summary.符合筆數 === 0;
  const text = empty ? '' : buildAiPrompt(summary);
  const copied = !empty && await copyText(text);
  if (!empty && !copied) {
    manual.classList.remove('hidden');
    const box = manual.querySelector('textarea');
    box.value = text;
    box.focus();
    box.select();
  }
  copyAiPromptBtn.textContent = empty ? '目前篩選無資料' : copied ? '已複製，可貼上' : '請手動複製';
  clearTimeout(state.copyTimer);
  state.copyTimer = setTimeout(() => { copyAiPromptBtn.textContent = '複製分析內容'; }, 2500);
});

const filterKey = () => JSON.stringify(ALL_FILTER_DIMENSIONS.map(d => Array.from(state.filters[d.key]).sort()));
function renderAiStale() {
  document.getElementById('aiStale').classList.toggle('hidden', state.aiFilterKey === null || state.aiFilterKey === filterKey());
}

async function runAiInsights() {
  const provider = aiProviderSelect.value;
  const apiKey = aiApiKeyInput.value.trim();
  if (!apiKey) {
    aiOutputArea.innerHTML = `<div class="bg-[color:var(--mark)] border border-[color:var(--accent)] rounded-2xl p-3.5 text-xs text-[color:var(--mark-ink)] font-medium">請先輸入 ${AI_PROVIDER_NAMES[provider]} API Key。</div>`;
    return;
  }

  const summary = buildAiSummaryPayload();
  if (!summary || summary.符合筆數 === 0) {
    aiOutputArea.innerHTML = `<div class="bg-[color:var(--field)] rounded-2xl p-3.5 text-xs text-[color:var(--text3)]">目前篩選無資料，無法進行分析。</div>`;
    return;
  }

  const run = ++state.aiRun;
  state.aiFilterKey = filterKey();
  renderAiStale();
  generateAiBtn.disabled = true;
  generateAiBtn.textContent = '分析中...';
  aiOutputArea.innerHTML = `<div class="bg-[color:var(--field)] border border-[color:var(--line-soft)] rounded-2xl p-4 text-xs text-[color:var(--primary)] font-medium animate-pulse">正在彙整聚合數據並呼叫 ${AI_MODEL_NAMES[provider]} 產出結構化策略洞察...</div>`;

  const prompt = buildAiPrompt(summary);

  try {
    let text = '';
    if (provider === 'claude') {
      text = await callClaude(apiKey, prompt);
    } else if (provider === 'gemini') {
      text = await callGeminiWithFallback(apiKey, prompt);
    } else {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: '你是資深 FMCG RTD 酒類通路負責人，擅長價格與促銷策略分析。' },
            { role: 'user', content: prompt }
          ],
          temperature: 0.4
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(`HTTP ${res.status}：${errData?.error?.message || res.statusText}`);
      }
      const data = await res.json();
      text = data?.choices?.[0]?.message?.content || '未取得回應內容。';
    }

    if (run !== state.aiRun) return;
    aiOutputArea.innerHTML = `<div class="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start">${renderFormattedInsights(text)}</div>`;
  } catch (err) {
    if (run !== state.aiRun) return;
    const isAqKey = provider === 'gemini' && apiKey.startsWith('AQ.');
    const isAuthOrNetworkErr = !err.httpStatus || [400, 401, 403].includes(err.httpStatus);
    let extraHints = '';

    if (err.httpStatus === 429) {
      extraHints = `<p class="mt-2 text-xs text-[color:var(--text2)]">目前請求次數已達免費額度或頻率上限，請稍候 10～30 秒後再試。</p>`;
    } else if (err.httpStatus === 404) {
      extraHints = `<p class="mt-2 text-xs text-[color:var(--text2)]">此 API 金鑰已完成驗證，但指定的模型版本目前無法使用，請確認 Google AI Studio 中可用的最新模型名稱。</p>`;
    } else if (isAqKey && isAuthOrNetworkErr) {
      extraHints = `<ul class="mt-2 ml-4 list-disc text-xs text-[color:var(--text2)] space-y-1">
          <li>請確認該 <code class="font-mono">AQ.</code> 授權金鑰所屬的專案已啟用 <strong>Generative Language API</strong>。</li>
          <li>請確認金鑰未設定不符的 <strong>HTTP Referrer 網域限制</strong>。</li>
          <li>請確認該授權金鑰尚未過期、未被撤銷，且對應服務帳戶具備呼叫權限。</li>
        </ul>`;
    }

    aiOutputArea.innerHTML = `
      <div class="bg-[color:var(--mark)] border border-[color:var(--accent)] rounded-2xl p-3.5 text-xs">
        <p class="text-[color:var(--mark-ink)] font-semibold">API 呼叫失敗（${escapeHtml(err.message)}）</p>
        ${extraHints}
      </div>
    `;
  } finally {
    if (run === state.aiRun) {
      generateAiBtn.disabled = false;
      generateAiBtn.textContent = '產生策略洞察';
    }
  }
}

const aiIntroHtml = aiOutputArea.innerHTML;
generateAiBtn.addEventListener('click', runAiInsights);
