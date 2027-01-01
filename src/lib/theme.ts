export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEMES: readonly Theme[] = ['light', 'dark', 'system'];

export function getCurrentTheme(storage: Storage): Theme {
  try {
    const saved = storage.getItem('folio-theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // localStorage unavailable
  }
  return 'system';
}

export function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return theme;
}

export function cycleTheme(current: Theme): Theme {
  const idx = THEMES.indexOf(current);
  return THEMES[(idx + 1) % THEMES.length];
}

export function persistTheme(storage: Storage, theme: Theme): void {
  try {
    storage.setItem('folio-theme', theme);
  } catch {
    // localStorage unavailable — preference won't persist across sessions
  }
}

export function themeLabel(theme: Theme): string {
  if (theme === 'system') return 'Theme: system';
  return 'Theme: ' + theme.charAt(0).toUpperCase() + theme.slice(1);
}
