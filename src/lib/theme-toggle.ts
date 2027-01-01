import { cycleTheme, getCurrentTheme, persistTheme, resolveTheme, themeLabel } from './theme.ts';
import type { Theme } from './theme.ts';

const SVG_DARK = '<circle cx="12" cy="12" r="5" /><path d="M12 1v2m0 18v2M4.22 4.22l1.42 1.42m12.72 12.72 1.42 1.42M1 12h2m18 0h2M-4.22 19.78l1.42-1.42m12.72-12.72 1.42-1.42" />';
const SVG_LIGHT = '<path d="M20.354 15.908A9 9 0 0112 19c-4.971 0-9-4.029-9-9s4.029-9 9-9c.992 0 1.945.202 2.856.563a4.25 4.25 0 00-1.435-1.435C8.856 4.202 7.905 4 6.92 4c-4.971 0-9 4.029-9 9s4.029 9 9 9c1.015 0 1.966-.202 2.856-.563a4.25 4.25 0 001.435 1.435C11.809 18.798 12.756 19 13.756 19h.001z" />';

export function setupThemeToggle(): void {
  const button = document.getElementById('theme-toggle');
  const icon = document.getElementById('theme-toggle-icon');
  const labelEl = document.getElementById('theme-toggle-label');
  const body = document.querySelector('body.dev');

  if (!button || !icon || !labelEl || !body) return;

  let currentTheme: Theme = getCurrentTheme(localStorage);

  function setIcon(resolved: 'light' | 'dark'): void {
    icon!.innerHTML = resolved === 'dark' ? SVG_DARK : SVG_LIGHT;
  }

  function apply(theme: Theme): void {
    const resolved = resolveTheme(theme);
    body!.setAttribute('data-theme', resolved);
    setIcon(resolved);
    labelEl!.textContent = themeLabel(theme);
    persistTheme(localStorage, theme);
  }

  apply(currentTheme);

  button.addEventListener('click', () => {
    currentTheme = cycleTheme(currentTheme);
    apply(currentTheme);
  });

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', () => {
    if (currentTheme === 'system') {
      apply('system');
    }
  });
}
