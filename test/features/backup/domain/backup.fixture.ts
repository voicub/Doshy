import type {
  BackupEstimate,
  BackupPreview,
  BackupResult,
  ResourceGroupPreview,
} from '@/features/backup/domain/backup.model';

const MB = 1024 * 1024;

export const makeEstimate = (overrides: Partial<BackupEstimate> = {}): BackupEstimate => ({
  parts: {
    plans: { count: 3, bytes: 1.2 * MB },
    pieces: { count: 23, bytes: 120 * 1024 },
    models: { count: 29, bytes: 43.6 * MB },
    pictures: { count: 1, bytes: 5.2 * MB },
    mobile: { count: 2, bytes: 4000 },
    preferences: { count: 16, bytes: 900 },
  },
  baseBytes: 2000,
  limit: 100 * MB,
  ...overrides,
});

const group = (overrides: Partial<ResourceGroupPreview> = {}): ResourceGroupPreview => ({
  total: 0,
  added: 0,
  present: 0,
  differs: 0,
  skipped: 0,
  newBytes: 0,
  names: [],
  ...overrides,
});

export const makePreview = (overrides: Partial<BackupPreview> = {}): BackupPreview => ({
  stageId: 'a'.repeat(32),
  bytes: 3 * MB,
  format: 1,
  appVersion: '0.9.0',
  createdAt: '2026-12-24T10:00:00.000Z',
  includes: ['plans', 'pieces'],
  plans: [
    { name: 'Home', versions: 2, exists: true, addedAs: 'Home 2', home: true, missingPieces: [] },
  ],
  resources: {
    pieces: group({ total: 2, added: 1, present: 1, names: ['Lamp'] }),
    models: group(),
    pictures: group(),
  },
  mobile: [],
  preferences: { fresh: ['a'], set: [] },
  missingModels: [],
  ignored: [],
  blockers: [],
  room: { needed: 3 * MB, free: 900 * MB },
  ...overrides,
});

export const makeResult = (overrides: Partial<BackupResult> = {}): BackupResult => ({
  mode: 'add',
  plans: { added: ['Home 2'], replaced: [] },
  resources: { added: 1, replaced: 0, kept: 1, skipped: 0 },
  mobile: { added: [], replaced: [] },
  preferences: { applied: 1, kept: 0 },
  homeChanged: false,
  ...overrides,
});
