import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import {
  walkCommandProvider,
  walkCommands,
} from '@/features/walkthrough/application/walk-commands.utils';

const walkHere = vi.hoisted(() => vi.fn());
vi.mock('@/features/walkthrough/application/walk.store', () => ({ walkHere }));

describe('the walk commands of the palette', () => {
  beforeEach(() => walkHere.mockClear());

  it('offers the whole home first, then one walk per room', () => {
    const plan = makePlan({
      rooms: [
        makeRoom({ id: 'liv', name: 'Living room' }),
        makeRoom({ id: 'bath', name: 'Bathroom' }),
      ],
    });

    const commands = walkCommands(plan);

    expect(commands.map((c) => [c.id, c.group, c.label])).toEqual([
      ['act:walk', 'Actions', 'Walk through the home'],
      ['walk:liv', 'Rooms', 'Walk in Living room'],
      ['walk:bath', 'Rooms', 'Walk in Bathroom'],
    ]);
  });

  it('leaves an alcove out: it is part of its room', () => {
    const plan = makePlan({
      rooms: [
        makeRoom({ id: 'liv', name: 'Living room' }),
        makeRoom({ id: 'alc', name: 'Alcove', parent: 'liv' }),
      ],
    });

    expect(walkCommands(plan).map((c) => c.id)).toEqual(['act:walk', 'walk:liv']);
  });

  it('a plan without rooms still offers the walk from the front door', () => {
    expect(walkCommands(makePlan({ rooms: [] })).map((c) => c.id)).toEqual(['act:walk']);
  });

  it('running a command starts the walk from the front door or from that room', () => {
    const [home, living] = walkCommands(
      makePlan({ rooms: [makeRoom({ id: 'liv', name: 'Living room' })] }),
    );

    home.run();
    living.run();

    expect(walkHere.mock.calls).toEqual([[], ['liv']]);
  });

  it('can be found by words', () => {
    const [home, living] = walkCommands(
      makePlan({ rooms: [makeRoom({ id: 'liv', name: 'Living room' })] }),
    );

    expect(home.hay).toContain('first person');
    expect(living.hay).toContain('walk in Living room');
  });
});

describe('walkCommandProvider', () => {
  it('puts the home row then the rooms in the walk slot', () => {
    const plan = makePlan({ rooms: [makeRoom({ id: 'liv', name: 'Living room' })] });

    const blocks = walkCommandProvider.blocks(makePaletteContext({ plan }));

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.walk]);
    expect(blocks[0].rows.map((r) => r.id)).toEqual(['act:walk', 'walk:liv']);
  });
});
