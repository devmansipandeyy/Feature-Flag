// Minimal light/dark theme: toggles the `dark` class on <html>, persisted.
const KEY = 'theme';

export function getTheme() {
  return localStorage.getItem(KEY) || 'light';
}

export function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function setTheme(theme) {
  localStorage.setItem(KEY, theme);
  applyTheme(theme);
}
