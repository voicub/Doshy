/** The most tools a person can pin. How many show in the mode bar depends on the screen (`barPinCount`). */
export const MAX_PINS = 6;

/** What the bar pins until the person chooses: Scenes, Climate and Energy on a compact screen (phone, Pi), plus Statistics on the regular layout. */
export const DEFAULT_PINS: Record<'compact' | 'regular', readonly string[]> = {
  compact: ['scenes', 'climate', 'energy'],
  regular: ['scenes', 'climate', 'energy', 'stats'],
};

/** The screen classes the bar fits differently. */
export type BarFit = 'regular' | 'small' | 'tiny-landscape' | 'tiny-portrait';

/** How many pins the bar shows: six on the desktop, five on 1024x600, four on the Pi, none on a phone (its pins are the first row of the Tools sheet). */
export const barPinCount = (fit: BarFit): number =>
  fit === 'regular' ? 6 : fit === 'small' ? 5 : fit === 'tiny-landscape' ? 4 : 0;

export const barFitOf = (vp: 'tiny' | 'small' | 'regular', portrait: boolean): BarFit =>
  vp === 'regular'
    ? 'regular'
    : vp === 'small'
      ? 'small'
      : portrait
        ? 'tiny-portrait'
        : 'tiny-landscape';

/** The saved pins as a clean list: text only, none twice, at most `MAX_PINS`. Anything that is not a list gives null (use the defaults). Ids of tools that no longer exist are skipped when the bar reads them. */
export function cleanPins(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  for (const id of raw) if (typeof id === 'string' && !out.includes(id)) out.push(id);
  return out.slice(0, MAX_PINS);
}

/** Pins with `id` added at the end (when there is room) or removed. `current` is what the bar shows now (the defaults until the first change). */
export function togglePin(current: readonly string[], id: string): string[] {
  if (current.includes(id)) return current.filter((p) => p !== id);
  return current.length >= MAX_PINS ? [...current] : [...current, id];
}
