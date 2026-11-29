import type { AutoDownload } from '@/features/cars/domain/car-import.model';
import { DEFAULT_CALIB, type CarModelEntry } from '@/features/cars/domain/car-models.utils';
import type { ModelAttribution } from '@/features/models/domain/model-library.model';

const UID = 'a'.repeat(32);

/** The credits of a downloaded Sketchfab model. */
export function makeAttribution(overrides: Partial<ModelAttribution> = {}): ModelAttribution {
  return {
    source: 'sketchfab',
    uid: UID,
    name: 'Hatchback',
    author: 'Some Author',
    authorUrl: 'https://sketchfab.com/some-author',
    license: 'by',
    licenseLabel: 'CC Attribution',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    sourceUrl: `https://sketchfab.com/3d-models/hatchback-${UID}`,
    line: '"Hatchback" by Some Author, CC Attribution',
    ...overrides,
  };
}

/** A real model assigned to a car: kept in the model store as `resource`, fitted by the default calibration. */
export function makeCarModelEntry(overrides: Partial<CarModelEntry> = {}): CarModelEntry {
  return {
    resource: 'carmodel-aaaaaaaa-abc123',
    calib: { ...DEFAULT_CALIB },
    attribution: makeAttribution(),
    triangles: 20000,
    bytes: 1_500_000,
    addedAt: 1_700_000_000_000,
    ...overrides,
  };
}

/** What the server answers to an automatic pick: three bytes of "model" with its credits and no alternatives. */
export function makeAutoDownload(overrides: Partial<AutoDownload> = {}): AutoDownload {
  return {
    buf: new Uint8Array([1, 2, 3]).buffer,
    attribution: makeAttribution(),
    report: { triangles: 20000, materials: 4, textures: 2, bytes: 3 },
    pick: { uid: UID, score: 90, heavy: false },
    alternatives: [],
    ...overrides,
  };
}
