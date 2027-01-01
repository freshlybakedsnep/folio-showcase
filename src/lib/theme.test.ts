import { describe, expect, it, vi } from 'vitest';
import {
  cycleTheme,
  getCurrentTheme,
  persistTheme,
  resolveTheme,
  themeLabel,
  THEMES,
} from './theme';

describe('THEMES', () => {
  it('contains light, dark, and system', () => {
    expect(THEMES).toEqual(['light', 'dark', 'system']);
  });
});

describe('getCurrentTheme', () => {
  it('returns saved theme from localStorage', () => {
    const storage = new MapStorage();
    storage.setItem('folio-theme', 'dark');
    expect(getCurrentTheme(storage)).toBe('dark');
  });

  it('returns system when no theme is saved', () => {
    const storage = new MapStorage();
    expect(getCurrentTheme(storage)).toBe('system');
  });

  it('returns system when localStorage throws', () => {
    const throwingStorage = new ThrowingStorage();
    expect(getCurrentTheme(throwingStorage)).toBe('system');
  });
});

describe('persistTheme', () => {
  it('saves theme to localStorage', () => {
    const storage = new MapStorage();
    persistTheme(storage, 'dark');
    expect(storage.getItem('folio-theme')).toBe('dark');
  });

  it('does not throw when localStorage throws', () => {
    const throwingStorage = new ThrowingStorage();
    expect(() => persistTheme(throwingStorage, 'dark')).not.toThrow();
  });
});

describe('resolveTheme', () => {
  it('resolves system to dark when system prefers dark', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    expect(resolveTheme('system')).toBe('dark');
  });

  it('resolves system to light when system prefers light', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    expect(resolveTheme('system')).toBe('light');
  });

  it('returns light as-is', () => {
    expect(resolveTheme('light')).toBe('light');
  });

  it('returns dark as-is', () => {
    expect(resolveTheme('dark')).toBe('dark');
  });
});

describe('cycleTheme', () => {
  it('cycles light -> dark', () => {
    expect(cycleTheme('light')).toBe('dark');
  });

  it('cycles dark -> system', () => {
    expect(cycleTheme('dark')).toBe('system');
  });

  it('cycles system -> light', () => {
    expect(cycleTheme('system')).toBe('light');
  });
});

describe('themeLabel', () => {
  it('returns Theme: system for system', () => {
    expect(themeLabel('system')).toBe('Theme: system');
  });

  it('returns Theme: Light for light', () => {
    expect(themeLabel('light')).toBe('Theme: Light');
  });

  it('returns Theme: Dark for dark', () => {
    expect(themeLabel('dark')).toBe('Theme: Dark');
  });
});

// Minimal Storage shim for testing without real localStorage
class MapStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  [key: string]: unknown;
  [index: number]: string;
}

class ThrowingStorage implements Storage {
  get length(): number {
    throw new Error('Storage unavailable');
  }
  clear(): void {
    throw new Error('Storage unavailable');
  }
  getItem(_key: string): string | null {
    throw new Error('Storage unavailable');
  }
  key(_index: number): string | null {
    throw new Error('Storage unavailable');
  }
  removeItem(_key: string): void {
    throw new Error('Storage unavailable');
  }
  setItem(_key: string, _value: string): void {
    throw new Error('Storage unavailable');
  }
  [key: string]: unknown;
  [index: number]: string;
}
