// Colour themes. Each entry is the single source for both the page (CSS variables) and the charts
const THEMES = {
  classic: {
    label: '經典靛藍',
    page: '#E9EFF8',
    bg: '#F5F8FD',
    card: '#FFFFFF',
    navFrom: '#3F52A3',
    navTo: '#1E4E79',
    primary: '#4E5EC8',
    primaryHover: '#3F52A3',
    ctaTo: '#2B7AA3',
    accent: '#EE8A5B',
    soft: '#EEF2FF',
    field: '#F5F8FD',
    track: '#E8EEF7',
    line: '#D3DDF0',
    lineSoft: '#E5ECF6',
    lineStrong: '#B3C2E0',
    ink: '#3F52A3',
    text1: '#1E293B',
    text2: '#3F4C60',
    text3: '#55647A',
    quarter: '#F0F4FC',
    mark: '#FFEBE1',
    markInk: '#A33E12',
    up: '#E4E9FC',
    upInk: '#3F52A3',
    lines: ['#5458CD', '#E36D3A', '#39A0BF', '#1C456D', '#9A251F', '#D2A932', '#39A0BF', '#9A251F', '#E36D3A', '#1C456D'],
    dashes: [[], [], [], [], [], [], [7, 4], [7, 4], [7, 4], [7, 4]]
  },
  azure: {
    label: '晴空琥珀',
    page: '#E4EEF9',
    bg: '#F4F8FD',
    card: '#FFFFFF',
    navFrom: '#2563C4',
    navTo: '#123A78',
    primary: '#2563C4',
    primaryHover: '#1B4C9B',
    ctaTo: '#1F78B0',
    accent: '#F5B041',
    soft: '#E6F0FD',
    field: '#F4F8FD',
    track: '#E3ECF8',
    line: '#CDDCF0',
    lineSoft: '#E2EAF5',
    lineStrong: '#A9C1E2',
    ink: '#1D51A3',
    text1: '#152238',
    text2: '#3A4A63',
    text3: '#50607A',
    quarter: '#ECF3FD',
    mark: '#FDEFD2',
    markInk: '#7F4B00',
    up: '#DFEBFC',
    upInk: '#1D51A3',
    lines: ['#1759BA', '#E29426', '#AE6092', '#1FB7C3', '#762F26', '#3C8744', '#AE6092', '#762F26', '#E29426', '#1FB7C3'],
    dashes: [[], [], [], [], [], [], [7, 4], [7, 4], [7, 4], [7, 4]]
  }
};
const THEME_KEY = 'rtd_theme';
// Kept here and not in <html data-theme>, which the page that embeds the dashboard can overwrite
let currentTheme = 'classic';
function setTheme(id) {
  const name = THEMES[id] ? id : 'classic';
  const root = document.documentElement;
  currentTheme = name;
  Object.entries(THEMES[name]).forEach(([k, v]) => {
    if (typeof v === 'string' && v[0] === '#') root.style.setProperty('--' + k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), v);
  });
}
// Storage can be unavailable, for example inside an embedded page
setTheme((() => { try { return localStorage.getItem(THEME_KEY); } catch { return null; } })());
