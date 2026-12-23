/**
 * `Date.parse` that also takes `2026-05-01 08:00` and `2026-05-01 08:00:30` (a space instead of the `T`). Chrome accepts that form, Safari (so the Home Assistant iOS app) answers
 * NaN, and a time a user typed into a card, or a sensor that reports its time that way, would silently vanish there. Anything else goes to `Date.parse` untouched.
 */
export const parseDateText = (raw: string): number =>
  Date.parse(raw.trim().replace(/^(\d{4}-\d{2}-\d{2}) (?=\d)/, '$1T'));
