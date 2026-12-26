import {
  HA_TOKENS,
  HA_TOKEN_NAMES,
  haDefaults,
  parseCssColor,
  type HaColors,
} from '@/features/lovelace/domain/lovelace-ha-look.utils';

// Asks the browser which colours the Home Assistant theme gives a card: the computed value of each theme variable (`--primary-text-color`, `--card-background-color`...) read on the
// card element, turned into a colour by a hidden probe element (so `hsl()`, `color-mix()`, a named colour or a variable chain all work). The answer is kept until a variable
// changes, so a card paints without asking again; a theme switch changes the variables and the next paint asks anew.

const VARS = [...new Set(HA_TOKEN_NAMES.flatMap((t) => HA_TOKENS[t].vars))];

export type HaThemeReader = (dark: boolean) => HaColors;

/** `host` is the card element (it inherits the theme variables), `probe` a hidden element inside the card. */
export function haThemeReader(host: HTMLElement, probe: HTMLElement): HaThemeReader {
  let key = '';
  let colors: HaColors | undefined;
  return (dark) => {
    const cs = getComputedStyle(host);
    const raw = new Map(VARS.map((v) => [v, cs.getPropertyValue(v).trim()]));
    const next = `${dark ? 'd' : 'l'}|${[...raw.values()].join('|')}`;
    if (colors && next === key) return colors;
    const out = haDefaults(dark);
    for (const token of HA_TOKEN_NAMES) {
      for (const v of HA_TOKENS[token].vars) {
        const value = raw.get(v);
        if (!value) continue;
        probe.style.color = '';
        probe.style.color = value;
        if (!probe.style.color) continue;
        const c = parseCssColor(getComputedStyle(probe).color);
        if (!c) continue;
        out[token] = c;
        break;
      }
    }
    key = next;
    colors = out;
    return out;
  };
}
