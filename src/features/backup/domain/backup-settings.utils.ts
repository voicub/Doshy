/**
 * Which settings rows a bundle carries. A WHITELIST: only these display and behaviour preferences travel. Everything else in `settings` is left out:
 * runtime memory (`housey-anomaly`, `curtain-automation`, `housey-routines`, `housey-advisor-reminders`), things tied to one Home Assistant's
 * entities and people (`housey-health`, `housey-presence`, `housey-pressure`), the per plan keys (`housey-plan.<id>`: a plan carries its own view in
 * plans.json, because plan ids differ between databases) and the layer choice per plan id (`housey-overlay-layers`). The quality tier and the theme are
 * kept by each browser, not by the server, so they are not in the database at all.
 */
export const PREFERENCE_KEYS: readonly string[] = [
  'housey-sky',
  'housey-paint',
  'housey-declutter',
  'housey-live-layer',
  'housey-ambient',
  'housey-alerts',
  'housey-heatmap',
  'housey-measure',
  'housey-walk',
  'housey-thermal',
  'housey-lighting',
  'housey-custom', // the starred catalog pieces
  'housey-recent',
  'housey-car-models',
  'housey-plate-fits',
  'housey-energy',
  'housey-occupancy',
];

/** A key that looks like it holds a credential. A whitelisted setting that carries one anyway is dropped: a bundle never moves a secret. */
const SECRET_NAME = /token|secret|passw|api[-_]?key|authoriz|bearer|credential|cookie/i;
const MAX_VALUE_BYTES = 256 * 1024;
const MAX_DEPTH = 12;

/** True when any object key in `value` names a secret. */
export function carriesSecret(value: unknown, depth = 0): boolean {
  if (depth > MAX_DEPTH) return true; // not a preference any more
  if (Array.isArray(value)) return value.some((v) => carriesSecret(v, depth + 1));
  if (value && typeof value === 'object')
    return Object.entries(value).some(
      ([k, v]) => SECRET_NAME.test(k) || carriesSecret(v, depth + 1),
    );
  return false;
}

export type CleanPreferences = {
  /** the rows to carry or apply */
  kept: Record<string, unknown>;
  /** keys that were left out, with the reason */
  ignored: string[];
};

/** The whitelisted rows of `settings` (the database's, or a bundle's: both are filtered the same way). */
export function cleanPreferences(settings: Record<string, unknown>): CleanPreferences {
  const kept: Record<string, unknown> = {};
  const ignored: string[] = [];
  for (const [key, value] of Object.entries(settings)) {
    if (!PREFERENCE_KEYS.includes(key)) ignored.push(`setting ${key}`);
    else if (carriesSecret(value)) ignored.push(`setting ${key} (it looks like it holds a secret)`);
    else if (Buffer.byteLength(JSON.stringify(value) ?? '') > MAX_VALUE_BYTES)
      ignored.push(`setting ${key} (too large)`);
    else kept[key] = value;
  }
  return { kept, ignored };
}
