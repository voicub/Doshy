// This device's theme choice (Display settings, command palette) as React state. src/app/_shell/theme-class.tsx applies it to <html> and keeps it in localStorage (src/core/lib/theme-apply.utils.ts).
// The choice belongs to the screen, not to the plan or the account: the wall display can stay dark while a phone is light.
import { create } from 'zustand';
import {
  cleanTheme,
  DEFAULT_THEME,
  THEME_DEFAULTS,
  THEME_STORAGE_KEY,
  type ThemeId,
  type ThemeSettings,
} from './theme.utils';

/** The settings stored on this device; the defaults when nothing usable is stored (or the browser blocks storage). */
export function loadTheme(): ThemeSettings {
  try {
    return cleanTheme(JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) ?? 'null'));
  } catch {
    return THEME_DEFAULTS;
  }
}

type ThemeState = {
  settings: ThemeSettings;
  /** The theme in force now (Auto resolved), and why an accent colour was refused (null when fine). Written by ThemeClass. */
  theme: ThemeId;
  accentError: string | null;
  set: (patch: Partial<ThemeSettings>) => void;
  reset: () => void;
  applied: (theme: ThemeId, accentError: string | null) => void;
};

export const useTheme = create<ThemeState>((set) => ({
  settings: typeof localStorage === 'undefined' ? THEME_DEFAULTS : loadTheme(),
  theme: DEFAULT_THEME,
  accentError: null,
  // choosing a theme is what makes the settings a person's own (a patch that carries `chosen`, as a sync from another tab does, keeps it as it is)
  set: (patch) =>
    set((s) => ({
      settings: {
        ...s.settings,
        ...patch,
        chosen: patch.chosen ?? (patch.theme !== undefined ? true : s.settings.chosen),
      },
    })),
  reset: () => set({ settings: THEME_DEFAULTS }),
  applied: (theme, accentError) => set({ theme, accentError }),
}));
