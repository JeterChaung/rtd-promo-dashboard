// CHART.JS REGISTRATION & COLOUR HELPERS

if (window.Chart && window.ChartDataLabels) {
  Chart.register(ChartDataLabels);
}

const theme = () => THEMES[currentTheme];
const hexRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const rgbHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const luminance = hex => hexRgb(hex).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrastOf = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
// Same hue, darkened only as far as text on white needs
const readableInk = hex => {
  let c = hex;
  while (contrastOf(c, '#FFFFFF') < 5) c = rgbHex(hexRgb(c).map(v => v * 0.94));
  return c;
};
const inkOn = hex => contrastOf(hex, '#FFFFFF') > contrastOf(hex, theme().text1) ? '#FFFFFF' : theme().text1;
// The same hue mixed with white, for large areas and lines that should not shout
const softColor = (hex, strength) => rgbHex(hexRgb(hex).map(v => 255 + (v - 255) * strength));
// Matrix cell: the larger the share, the closer to the full colour
const heatColor = (hex, share) => {
  const a = 0.06 + Math.min(share, 0.6) * 0.74;
  return rgbHex(hexRgb(hex).map(v => 255 + (v - 255) * a));
};
