import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useExploded } from '@/core/lib/exploded.store';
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

  it('offers one walk per room', () => {
    const plan = makePlan({
      rooms: [
        makeRoom({ id: 'liv', name: 'Living room' }),
        makeRoom({ id: 'bath', name: 'Bathroom' }),
      ],
    });

    const commands = walkCommands(plan);

    expect(commands.map((c) => [c.id, c.group, c.label])).toEqual([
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

    expect(walkCommands(plan).map((c) => c.id)).toEqual(['walk:liv']);
  });

  it('a plan without rooms offers no walk row (the walk tool is the registry row)', () => {
    expect(walkCommands(makePlan({ rooms: [] }))).toEqual([]);
  });

  it('running a command starts the walk from that room', () => {
    const [living] = walkCommands(
      makePlan({ rooms: [makeRoom({ id: 'liv', name: 'Living room' })] }),
    );

    living.run();

    expect(walkHere.mock.calls).toEqual([['liv']]);
  });

  it('can be found by words', () => {
    const [living] = walkCommands(
      makePlan({ rooms: [makeRoom({ id: 'liv', name: 'Living room' })] }),
    );

    expect(living.hay).toContain('walk in Living room');
  });
});

describe('the walk commands while the house is exploded', () => {
  afterEach(() => useExploded.getState().setAmount(0));

  it('offers one hint row that puts the house back together instead of a walk per room', () => {
    const plan = makePlan({ rooms: [makeRoom({ id: 'liv', name: 'Living room' })] });
    useExploded.getState().setAmount(0.5);

    const rows = walkCommands(plan);

    expect(rows.map((r) => r.id)).toEqual(['walk:exploded']);
    rows[0].run();
    expect(useExploded.getState().amount).toBe(0);
    expect(walkCommands(plan).map((r) => r.id)).toEqual(['walk:liv']);
  });
});

describe('walkCommandProvider', () => {
  it('puts the rooms in the walk slot', () => {
    const plan = makePlan({ rooms: [makeRoom({ id: 'liv', name: 'Living room' })] });

    const blocks = walkCommandProvider.blocks(makePaletteContext({ plan }));

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.walk]);
    expect(blocks[0].rows.map((r) => r.id)).toEqual(['walk:liv']);
  });
});
