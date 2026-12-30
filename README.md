# RTD 競品價格與促銷儀表板

比較即飲調酒（RTD）各品牌、各通路促銷深度與支數的互動式儀表板。純前端，不需要伺服器，也不需要安裝，下載後直接開啟 `index.html` 就能使用。

**[▶ 線上展示](https://jeter-chuang.github.io/rtd-promo-dashboard/)**

> **所有資料皆為模擬。** 品牌、產品、通路、價格與促銷都由 [`scripts/generate_demo_data.py`](scripts/generate_demo_data.py) 隨機產生，與任何真實公司或市場無關。如有雷同，純屬巧合。

![儀表板畫面](docs/screenshot.png)

## 想解決的問題

業務團隊手上有上千筆促銷檔期，但很難直接回答「競品折得比我們深嗎？在哪個通路？跟去年比呢？」。這個儀表板把檔期明細整理成可以篩選、比較和下載的圖表。

## 功能

- **價格與折數趨勢**：依品牌或品名比較，不同容量分開畫，避免價格混在一起
- **通路 × 品牌折數表**：顏色越深折扣越深，點格子可看品項
- **去年同期比（YoY）**：可只比較兩年都有資料的通路和月份
- **促銷支數結構**：季限品與常態品，依月份、品牌或合計檢視
- **口味分佈**：點擊圖表會連動顯示對應的產品名稱
- **10 個維度的複選篩選**，剩餘筆數即時更新
- **下載**：各圖表可下載 Excel 和 PNG，檔期明細可下載 Excel
- **AI 洞察**：把篩選後的彙總數據交給 Claude、Gemini 或 OpenAI，產出 NOW、SO WHAT、NEXT STEP 三段分析（需自備 API Key，只留在頁面記憶體，不會儲存）

## 計算方式

| 指標 | 做法 |
| --- | --- |
| 加權促銷價與折數 | 把每個檔期展開成每一天，沒有促銷的日子以建議售價計入，再取當月平均 |
| 檔期重疊 | 同一天只算一次，採用折扣較深的檔期 |
| 支數與款數 | 同一產品在每個通路各算 1 支，款數則不重複計算 |
| 缺資料的月份 | 通路當月沒有任何資料時不列入平均，避免被誤看成沒有促銷 |

## 使用方式

直接用瀏覽器開啟 `index.html`。

**用自己的資料：** 依 [`data/demo_promotions.xlsx`](data/demo_promotions.xlsx) 的欄位準備 Excel，按右上角「上傳 Excel」。檔案只在瀏覽器裡讀取。自家品牌、預設比較的品牌和顏色在 [`js/config.js`](js/config.js) 設定。

**放上 GitHub Pages：** 在 repo 的 Settings → Pages，Source 選「Deploy from a branch」，Branch 選 `main` 和 `/ (root)`。

**修改後重新產生檔案：**

```bash
npm install && npm run build:css                 # 改了 Tailwind class
pip install openpyxl && npm run build:data       # 改了模擬資料的參數
pip install fonttools brotli                     # 頁面上有新的中文字
python3 scripts/build_fonts.py "NotoSansTC[wght].ttf"
```

字型原始檔可從 [Google Fonts](https://github.com/google/fonts/tree/main/ofl/notosanstc) 下載。

## 專案結構

```
index.html            頁面結構
css/                  頁面樣式與編譯後的 Tailwind CSS
js/config.js          品牌設定
js/dataset.js         欄位解析與資料清理
js/metrics.js         加權價格、折數與支數的計算
js/filters.js         多維度篩選
js/charts.js          圖表、通路表與 YoY 表
js/table.js           檔期明細表
js/exports.js         Excel 與 PNG 下載
js/ai-insights.js     彙總數據、prompt 與模型串接
js/demo-data.js       模擬資料（自動產生）
scripts/              產生模擬資料與字型的程式
```

## 使用技術

JavaScript（無框架）、Chart.js、SheetJS、Tailwind CSS、Python（產生模擬資料）

## In English

An interactive dashboard that compares promotion depth, price and SKU counts of ready-to-drink cocktails across brands and retailers. It runs entirely in the browser: try the [live demo](https://jeter-chuang.github.io/rtd-promo-dashboard/) or open `index.html`. **All data is simulated**; brands, retailers and prices are fictional.

## 授權

程式碼採 [MIT License](LICENSE)。第三方套件與字型見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
