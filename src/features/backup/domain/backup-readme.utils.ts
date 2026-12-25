import type { BackupPart, Manifest } from './backup.model';

/** A CSV cell. A name that starts like a spreadsheet formula gets a leading apostrophe, so opening the file in a spreadsheet never runs anything. */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export type CsvRow = { kind: string; name: string; mime: string; size: number; hash: string };

/** `resources.csv`: one line per stored file, for looking at what a bundle holds without a program. */
export function resourcesCsv(rows: readonly CsvRow[]): string {
  const lines = rows.map((r) => [r.kind, r.name, r.mime, r.size, r.hash].map(csvCell).join(','));
  return ['kind,name,mime,size,hash', ...lines].join('\n') + '\n';
}

const PART_LABEL: Record<BackupPart, string> = {
  plans: 'plans (their saved versions and the view of each plan)',
  pieces: 'my pieces',
  models: '3D model files',
  pictures: 'pictures and textures (plan pictures, floor textures, city models, lighting pictures)',
  mobile: 'mobile dashboards',
  preferences: 'preferences (a fixed list of display settings and favourites)',
};

/** `README.txt`: what the zip is and how to use it. Plain text, no tool needed to read it. */
export function readmeText(m: Manifest): string {
  const counts = Object.entries(m.counts)
    .map(([k, n]) => `  ${k}: ${n}`)
    .join('\n');
  return [
    'Doshy backup',
    '============',
    '',
    `Made ${m.createdAt} by Doshy ${m.appVersion} (bundle format ${m.format}).`,
    '',
    'Included:',
    ...m.include.map((p) => `  ${PART_LABEL[p]}`),
    '',
    'Counts:',
    counts,
    '',
    'Never included: Home Assistant connections and tokens, guest links, API keys and any other secret.',
    '',
    'Files:',
    '  manifest.json          format version, Doshy version, date and counts',
    '  dashboards.json        the identity of each plan: name, icon, colour, home plan, order, thumbnail',
    '  plans.json             each plan: the working plan, its view and its saved versions',
    '  mobile-dashboards.json mobile dashboards',
    '  settings.json          the preferences',
    '  resources/index.json   every stored file: kind, id, name, type, hash, details',
    '  resources/<hash>       the file itself, named by its SHA-256',
    '  resources.csv          the same list for a spreadsheet',
    '',
    'To use it: open Doshy, Tools, Backup and move, Import everything, and choose this file.',
    'Doshy shows what it would do first. "Add what is missing" never deletes or overwrites anything.',
    '',
  ].join('\n');
}
