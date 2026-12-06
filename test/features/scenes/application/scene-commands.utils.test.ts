import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import {
  sceneCommands,
  scenesCommandProvider,
} from '@/features/scenes/application/scene-commands.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';

const runScene = vi.hoisted(() => vi.fn());
vi.mock('@/features/scenes/application/scenes-run.store', () => ({ runScene }));

const movie = {
  id: 's1',
  name: 'Movie night',
  icon: 'custom' as const,
  steps: [
    { entity: 'light.a', on: false },
    { entity: 'light.gone', on: false },
  ],
};
const morning = {
  id: 's2',
  name: 'Good morning',
  icon: 'custom' as const,
  steps: [{ entity: 'light.a', on: true }],
};
const states = { 'light.a': { entity_id: 'light.a', state: 'on', attributes: {} } } as Record<
  string,
  HAState
>;

describe('sceneCommands', () => {
  beforeEach(() => runScene.mockClear());

  it('with no scene offers no row', () => {
    expect(sceneCommands(makePlan(), {})).toEqual([]);
  });

  it('lists one run row per scene, counting the devices that still exist', () => {
    const rows = sceneCommands(makePlan({ scenes: [movie, morning] }), states);

    expect(rows.map((r) => [r.id, r.label, r.meta])).toEqual([
      ['scene:s1', 'Run scene: Movie night', '1 devices'],
      ['scene:s2', 'Run scene: Good morning', '1 devices'],
    ]);
  });

  it('running a scene row runs that scene', () => {
    sceneCommands(makePlan({ scenes: [movie] }), states)[0].run();

    expect(runScene).toHaveBeenCalledWith(movie);
  });
});

describe('scenesCommandProvider', () => {
  it('puts the rows in the scenes slot', () => {
    const blocks = scenesCommandProvider.blocks(
      makePaletteContext({ plan: makePlan({ scenes: [movie] }), states }),
    );

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.scenes]);
    expect(blocks[0].rows.map((r) => r.id)).toEqual(['scene:s1']);
  });
});
