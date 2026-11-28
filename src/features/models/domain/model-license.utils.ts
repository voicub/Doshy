import type { LicenseSlug } from './model-library.model';

export const SLUGS: LicenseSlug[] = ['by', 'by-sa', 'cc0'];

export const LICENSE_LABELS: Record<LicenseSlug, string> = {
  cc0: 'CC0 1.0',
  by: 'CC BY 4.0',
  'by-sa': 'CC BY-SA 4.0',
};

export const LICENSE_URLS: Record<LicenseSlug, string> = {
  cc0: 'https://creativecommons.org/publicdomain/zero/1.0/',
  by: 'https://creativecommons.org/licenses/by/4.0/',
  'by-sa': 'https://creativecommons.org/licenses/by-sa/4.0/',
};

const BY_UPSTREAM_LABEL: Record<string, LicenseSlug> = {
  'cc attribution': 'by',
  'cc attribution-sharealike': 'by-sa',
  'cc0 public domain': 'cc0',
};

export const isUid = (s: unknown): s is string => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s);

/** Maps an upstream licence label or a slug to an allowed slug; everything else (NC, ND, Standard, Editorial, unknown) is null. */
export function licenseSlug(labelOrSlug: unknown): LicenseSlug | null {
  if (typeof labelOrSlug !== 'string') return null;
  const t = labelOrSlug.trim().toLowerCase();
  return (SLUGS as string[]).includes(t) ? (t as LicenseSlug) : (BY_UPSTREAM_LABEL[t] ?? null);
}

export function attributionLine(a: {
  name: string;
  author: string;
  authorUrl: string;
  license: LicenseSlug;
  sourceUrl: string;
}): string {
  const who = a.authorUrl ? `${a.author} (${a.authorUrl})` : a.author;
  const terms =
    a.license === 'cc0'
      ? 'is dedicated to the public domain (CC0 1.0)'
      : `is licensed under ${LICENSE_LABELS[a.license]} (${LICENSE_URLS[a.license]})`;
  return `"${a.name}" by ${who} ${terms}. Source: ${a.sourceUrl}. Provided by Sketchfab.`;
}
