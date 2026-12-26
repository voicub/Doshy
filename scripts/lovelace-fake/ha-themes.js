// Home Assistant themes for the fake Lovelace page: the CSS variables a real theme sets on <html>, so the native cards can be shown (and compared with built-in cards) in
// Home Assistant's default dark and light themes and in two custom ones. ?theme=ha-dark|ha-light|blue-dark|green-light (default: ha-dark, or ha-light with ?dark=0).
// STAND-IN values: they follow Home Assistant's frontend defaults as closely as the repository knows them, they are not read from a real install. Like a real theme
// they also publish `--rgb-*` with COMMAS (`rgba(var(--rgb-primary-color), .1)` is how Home Assistant itself uses them: a card that writes `rgb(var(x) / .1)` breaks on them).

const rgbVars = (vars) =>
  Object.fromEntries(
    Object.entries(vars)
      .filter(
        ([k, v]) =>
          /^--(primary|accent|primary-text|secondary-text|card-background|secondary-background|primary-background|error|warning|success|info)-color$/.test(
            k,
          ) && /^#/.test(v),
      )
      .map(([k, v]) => {
        const h = v.length === 4 ? [...v.slice(1)].map((c) => c + c).join('') : v.slice(1, 7);
        return [
          k.replace('--', '--rgb-'),
          [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', '),
        ];
      }),
  );

const COMMON = {
  '--primary-color': '#03a9f4',
  '--accent-color': '#ff9800',
  '--text-primary-color': '#ffffff',
  '--error-color': '#db4437',
  '--warning-color': '#ffa600',
  '--success-color': '#43a047',
  '--info-color': '#039be5',
  '--state-climate-heat-color': '#ff8100',
  '--state-climate-cool-color': '#2b9af9',
  '--state-icon-color': '#44739e',
  '--state-active-color': '#fdd835',
};
const HA_DARK = {
  ...COMMON,
  '--primary-text-color': '#e1e1e1',
  '--secondary-text-color': '#9b9b9b',
  '--disabled-text-color': '#6f6f6f',
  '--primary-background-color': '#111111',
  '--card-background-color': '#1c1c1c',
  '--secondary-background-color': '#282828',
  '--divider-color': 'rgba(225, 225, 225, 0.12)',
  '--state-icon-color': '#9b9b9b',
};
const HA_LIGHT = {
  ...COMMON,
  '--primary-text-color': '#212121',
  '--secondary-text-color': '#727272',
  '--disabled-text-color': '#bdbdbd',
  '--primary-background-color': '#fafafa',
  '--card-background-color': '#ffffff',
  '--secondary-background-color': '#e5e5e5',
  '--divider-color': 'rgba(0, 0, 0, 0.12)',
};
const BLUE_DARK = {
  ...HA_DARK,
  '--primary-color': '#3b82f6',
  '--accent-color': '#22d3ee',
  '--primary-text-color': '#e8eefc',
  '--secondary-text-color': '#9fb0cf',
  '--primary-background-color': '#08111f',
  '--card-background-color': '#0f1b2d',
  '--secondary-background-color': '#16263d',
  '--divider-color': '#24385a',
  '--success-color': '#34d399',
  '--warning-color': '#fbbf24',
  '--error-color': '#f87171',
  '--info-color': '#60a5fa',
  '--state-climate-heat-color': '#fb923c',
  '--state-climate-cool-color': '#38bdf8',
  '--ha-card-border-radius': '16px',
  '--ha-card-border-width': '0px',
  '--ha-card-box-shadow': '0 4px 14px rgba(0, 0, 0, 0.45)',
};
const GREEN_LIGHT = {
  ...HA_LIGHT,
  '--primary-color': '#2e9e4a',
  '--accent-color': '#c2410c',
  '--primary-text-color': '#1b2a1b',
  '--secondary-text-color': '#4d634d',
  '--primary-background-color': '#e8f3e8',
  '--card-background-color': '#f4fbf4',
  '--secondary-background-color': '#dcebdc',
  '--divider-color': 'rgba(30, 70, 30, 0.2)',
  '--success-color': '#2e7d32',
  '--warning-color': '#b45309',
  '--error-color': '#b91c1c',
  '--info-color': '#0369a1',
  '--state-climate-heat-color': '#c2410c',
  '--state-climate-cool-color': '#0369a1',
  '--ha-card-border-radius': '6px',
  '--ha-card-border-width': '2px',
  '--ha-card-border-color': '#b7d6b7',
  '--ha-font-family-body': 'Georgia, serif',
};

export const THEMES = {
  'ha-dark': { dark: true, vars: HA_DARK },
  'ha-light': { dark: false, vars: HA_LIGHT },
  'blue-dark': { dark: true, vars: BLUE_DARK },
  'green-light': { dark: false, vars: GREEN_LIGHT },
};

const applied = new Set();
/** Sets the theme's variables on <html> (removing the previous theme's) and returns { dark, name }: what `hass.themes` should say. */
export function applyTheme(name) {
  const theme = THEMES[name] ?? THEMES['ha-dark'];
  const root = document.documentElement;
  for (const k of applied) root.style.removeProperty(k);
  applied.clear();
  for (const [k, v] of Object.entries({ ...theme.vars, ...rgbVars(theme.vars) })) {
    root.style.setProperty(k, v);
    applied.add(k);
  }
  document.body.classList.toggle('light', !theme.dark);
  document.body.style.background = 'var(--primary-background-color)';
  return { dark: theme.dark, theme: THEMES[name] ? name : 'ha-dark' };
}

/** The theme a page asks for: `?theme=` wins, else dark or light by `?dark=`. */
export const themeName = (q) => q.get('theme') ?? (q.get('dark') === '0' ? 'ha-light' : 'ha-dark');
