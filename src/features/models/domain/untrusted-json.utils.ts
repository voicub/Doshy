import { isRecord } from '@/core/utils/guards.utils';

// glTF and Sketchfab JSON are untrusted and walked defensively everywhere: values stay `unknown` until `obj` / `list` / `num` / `str` read them.
export type Json = Record<string, unknown>;

export const obj = (v: unknown): Json => (isRecord(v) ? v : {});
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Text from upstream with control characters and angle brackets turned into spaces, collapsed and trimmed. */
export const clean = (t: string) =>
  t
    // eslint-disable-next-line no-control-regex -- stripping control characters is the point
    .replace(/[\u0000-\u001f\u007f-\u009f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const str = (v: unknown, max = 120) => (typeof v === 'string' ? clean(v).slice(0, max) : '');

/** An https link on sketchfab.com, else the empty text. */
export const sketchfabUrl = (v: unknown) => {
  try {
    const u = new URL(String(v));
    return u.protocol === 'https:' && /(^|\.)sketchfab\.com$/.test(u.hostname) ? u.href : '';
  } catch {
    return '';
  }
};

/** An https link, else the empty text. */
export const httpsUrl = (v: unknown) => {
  try {
    const u = new URL(String(v));
    return u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
};
