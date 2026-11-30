// Escaping for the HTML strings the cards render. Every dynamic value (entity names, states, config text) goes through `esc` before it reaches markup. Pure.

/** Text safe for HTML content and attribute values. */
export const esc = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** A class list from the truthy parts. */
export const cx = (...parts: (string | false | null | undefined)[]): string =>
  parts.filter(Boolean).join(' ');

/** `a="1" b="2"` from a record, skipping undefined, null and false; `true` writes the bare attribute. */
export const attrs = (a: Record<string, string | number | boolean | null | undefined>): string =>
  Object.entries(a)
    .flatMap(([k, v]) =>
      v === undefined || v === null || v === false ? [] : [v === true ? k : `${k}="${esc(v)}"`],
    )
    .join(' ');
