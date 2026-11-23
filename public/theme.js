const KEY = 'vdc:v1:theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');
export function getTheme() {
  const value = localStorage.getItem(KEY);
  return ['system', 'light', 'dark'].includes(value) ? value : 'system';
}
export function applyTheme() {
  const preference = getTheme();
  const theme = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="color-scheme"]').content = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#161513' : '#f7f5f0';
}
export function setTheme(value) {
  localStorage.setItem(KEY, value);
  applyTheme();
}
media.addEventListener('change', () => { if (getTheme() === 'system') applyTheme(); });
