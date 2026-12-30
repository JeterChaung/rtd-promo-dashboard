// FILTER CONFIGURATION & GLOBAL STATE

const ALL_FILTER_DIMENSIONS = [
  { key: '年份', label: '年份', displayFn: v => `${v} 年` },
  { key: '月份', label: '月份', displayFn: v => `${parseInt(v, 10)} 月` },
  { key: '通路', label: '通路' },
  { key: '品牌', label: '品牌' },
  { key: '品名', label: '品名' },
  { key: '口味類別', label: '口味類別' },
  { key: '容量', label: '容量' },
  { key: '酒精%', label: '酒精%' },
  { key: '季限or長銷', label: '季限 / 長銷' },
  { key: '有糖/無糖', label: '有糖 / 無糖' }
];

const DETAIL_COLUMNS = [
  { key: '歸屬年月', label: '歸屬年月', align: 'left' },
  { key: '通路', label: '通路', align: 'left' },
  { key: '品牌', label: '品牌', align: 'left' },
  { key: '品名', label: '品名', align: 'left' },
  { key: '容量', label: '容量', align: 'left' },
  { key: '酒精%', label: '酒精%', align: 'right' },
  { key: '口味類別', label: '口味類別', align: 'left' },
  { key: '季限or長銷', label: '季限/長銷', align: 'center' },
  { key: '促銷檔期', label: '促銷檔期', align: 'left' },
  { key: '建議售價', label: '建議售價', align: 'right', isNum: true },
  { key: '促銷內容(價格折扣)', label: '促銷內容', align: 'left' },
  { key: '促銷折數', label: '促銷折數', align: 'right', isNum: true },
  { key: '促銷後價格', label: '促銷後價格', align: 'right', isNum: true }
];

const state = {
  rawData: [],
  filteredData: [],
  sourceLabel: '',
  filters: ALL_FILTER_DIMENSIONS.reduce((acc, d) => {
    acc[d.key] = new Set();
    return acc;
  }, {}),
  searchQueries: ALL_FILTER_DIMENSIONS.reduce((acc, d) => {
    acc[d.key] = '';
    return acc;
  }, {}),
  openDropdown: null,
  trendMode: 'brand',
  flavorPicks: [],
  trendTopN: '5',
  skuMode: 'month',
  flavorOverallMode: 'overview',
  flavorSeasonalMode: 'overview',
  tableSearch: '',
  tablePage: 1,
  tablePageSize: 20,
  sortCol: '歸屬年月',
  sortDir: 'desc',
  lastAggregates: null,
  yoyRows: [],
  yoyMetrics: [],
  yoyBrand: '',
  yoyBasis: 'same',
  channelTable: null,
  channelShowAll: false,
  channelPick: null,
  aiDebounceTimer: null,
  aiRun: 0,
  aiFilterKey: null,
  skuShowAll: false,
  skuBrandLines: null,
  skuTable: [],
  matrix: {},
  charts: {
    priceTrend: null,
    skuCount: null,
    flavorOverall: null,
    flavorSeasonal: null
  }
};
