import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  makePaletteContext,
  makeHandlers,
} from '@test/features/commands/domain/palette-context.fixture';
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

  it('with no scene offers only the Scenes row, inviting to make one', () => {
    const rows = sceneCommands(makePlan(), {}, vi.fn());

    expect(rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      ['act:scenes', 'Scenes', 'Scenes...', 'Make one'],
    ]);
  });

  it('lists the Scenes row then one run row per scene, counting the devices that still exist', () => {
    const rows = sceneCommands(makePlan({ scenes: [movie, morning] }), states, vi.fn());

    expect(rows.map((r) => [r.id, r.label, r.meta])).toEqual([
      ['act:scenes', 'Scenes...', '2 saved'],
      ['scene:s1', 'Run scene: Movie night', '1 devices'],
      ['scene:s2', 'Run scene: Good morning', '1 devices'],
    ]);
  });

  it('running the Scenes row calls onScenes and a scene row runs that scene', () => {
    const onScenes = vi.fn();
    const rows = sceneCommands(makePlan({ scenes: [movie] }), states, onScenes);

    rows[0].run();
    rows[1].run();

    expect(onScenes).toHaveBeenCalledTimes(1);
    expect(runScene).toHaveBeenCalledWith(movie);
  });
});

describe('scenesCommandProvider', () => {
  it('puts the rows in the scenes slot and wires onScenes from the handlers', () => {
    const onScenes = vi.fn();
    const blocks = scenesCommandProvider.blocks(
      makePaletteContext({ handlers: makeHandlers({ onScenes }) }),
    );

    blocks[0].rows[0].run();

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.scenes]);
    expect(onScenes).toHaveBeenCalledTimes(1);
  });
});
