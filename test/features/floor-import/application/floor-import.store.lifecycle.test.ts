import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  expectInitDestroyCycle,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { useFloorImport } from '@/features/floor-import/application/floor-import.store';
import {
  previewFor,
  previewsHeld,
} from '@/features/floor-import/application/import-preview.selectors';
import type { ParsedFloor } from '@/features/floor-import/domain/floor-import.model';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import { flat } from '@test/features/floor-import/domain/floor-import.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const parsed = (): ParsedFloor => ({
  source: 'dxf',
  measured: flat(),
  unit: 'm',
  layers: [{ name: 'WALLS', walls: 6 }],
  notes: [],
});
const GROUND = [{ id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 }];

/** Review a file: the store starts, and the panel's preview is computed (and cached) for it. */
function review() {
  useFloorImport.getState().start(parsed(), 'a.dxf', { x: 0, y: 0 }, 'L0', false);
  const s = useFloorImport.getState();
  previewFor([s.parsed!, s.tidy!, s.place, s.match, s.options, makePlan({ levels: GROUND })]);
}

describe('floor import lifecycle', () => {
  let fakes: BrowserFakes;
  beforeEach(() => {
    fakes = installBrowserFakes();
    useFloorImport.setState(useFloorImport.getInitialState(), true);
  });
  afterEach(() => fakes.restore());

  it('clear (the panel closing) drops the file, the settings and the cached preview', async () => {
    await expectInitDestroyCycle({
      fakes,
      init: review,
      destroy: () => useFloorImport.getState().clear(),
      large: () => (useFloorImport.getState().parsed ? 1 : 0) + previewsHeld(),
      opens: false,
    });
  });

  it('holds the plan only while a file is under review', () => {
    expect(previewsHeld()).toBe(0);
    review();
    expect(previewsHeld()).toBe(2);
    useFloorImport.getState().clear();
    expect(previewsHeld()).toBe(0);
  });
});
