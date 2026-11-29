import { describe, expect, it, vi } from 'vitest';
import { activeLv } from '@/features/plan-editor/application/edit-level.service';
import { useStore } from '@/features/plans/application/plans.store';
import { makePlan } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const levels = [
  { id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 },
  { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 },
];

describe('activeLv', () => {
  it('is the level being edited with the height of its floor', () => {
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({ plan: makePlan({ levels }), activeLevel: 'L1' });
    expect(activeLv()).toEqual({ id: 'L1', y: 2.78 });
  });

  it('falls back to the first level when the stored id is stale', () => {
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({ plan: makePlan({ levels }), activeLevel: 'gone' });
    expect(activeLv()).toEqual({ id: 'L0', y: 0 });
  });
});
