import type { LicenseSlug } from './model-library.model';

export const SLUGS: LicenseSlug[] = ['by', 'by-sa', 'cc0'];

export const LICENSE_LABELS: Record<LicenseSlug, string> = {
  cc0: 'CC0 1.0',
  by: 'CC BY 4.0',
  'by-sa': 'CC BY-SA 4.0',
  pd: 'Public domain',
  other: 'Other licence',
};

export const LICENSE_URLS: Record<LicenseSlug, string> = {
  cc0: 'https://creativecommons.org/publicdomain/zero/1.0/',
  by: 'https://creativecommons.org/licenses/by/4.0/',
  'by-sa': 'https://creativecommons.org/licenses/by-sa/4.0/',
  pd: 'https://creativecommons.org/publicdomain/mark/1.0/',
  other: '',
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

/** `via` names the library whose terms the line follows ("Sketchfab", "Poly Haven"); the line ends with "Provided by <via>." */
export function attributionLine(a: {
  name: string;
  author: string;
  authorUrl: string;
  license: LicenseSlug;
  /** The licence as the library wrote it ("CC BY 3.0"); the standard label when absent. */
  licenseLabel?: string;
  licenseUrl?: string;
  sourceUrl: string;
  via?: string;
}): string {
  const who = a.authorUrl ? `${a.author} (${a.authorUrl})` : a.author;
  const label = a.licenseLabel || LICENSE_LABELS[a.license];
  const url = a.licenseUrl ?? LICENSE_URLS[a.license];
  const link = url ? ` (${url})` : '';
  const terms =
    a.license === 'cc0'
      ? `is dedicated to the public domain (${label})`
      : a.license === 'pd'
        ? `is in the public domain${link}`
        : `is licensed under ${label}${link}`;
  return `"${a.name}" by ${who} ${terms}. Source: ${a.sourceUrl}. Provided by ${a.via ?? 'Sketchfab'}.`;
}
