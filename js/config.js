// Brand settings. Change these to use the dashboard with another market.
const BRAND_CONFIG = {
  // Whose point of view the AI prompt takes
  company: '晴川飲品（虛構公司）',

  // Sub-brands shown as one line when no brand filter is set
  families: [
    { name: '霜峰', pattern: /^霜峰/, note: '經典＋無糖' },
    { name: '赤嶺', pattern: /^赤嶺/, note: '含晴空、極烈' }
  ],

  // Compared by default in the trend and SKU charts
  compare: ['霜峰', '赤嶺'],

  // Own brands. All others are treated as competitors
  ownBrands: ['霜峰', '輕霧', '麥丘'],

  // Listed first in the channel table
  firstRows: ['霜峰', '赤嶺', '輕霧', '麥丘'],

  // Quick buttons above the YoY table
  yoyButtons: ['霜峰', '赤嶺', '輕霧'],

  // Index into THEMES[...].lines, so that a brand keeps its colour when filters change
  colorSlots: { '霜峰': 0, '霜峰經典': 0, '赤嶺': 1, '輕霧': 2, '霜峰無糖': 3, '赤嶺晴空': 4, '赤嶺極烈': 5 }
};
