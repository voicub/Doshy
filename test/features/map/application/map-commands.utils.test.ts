import { describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { mapCommandProvider } from '@/features/map/application/map-commands.utils';
import { useMapUi } from '@/features/map/application/map.store';

describe('mapCommandProvider', () => {
  it('adds the map row in its slot', () => {
    const [block] = mapCommandProvider.blocks(makePaletteContext());

    expect(block.slot).toBe(COMMAND_SLOT.map);
    expect(block.rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      [
        'act:map',
        'Actions',
        'Open the map',
        'Zones and people on a real map; add and change zones',
      ],
    ]);
  });

  it('running it shows the map', () => {
    const show = vi.spyOn(useMapUi.getState(), 'show');

    mapCommandProvider.blocks(makePaletteContext())[0].rows[0].run();

    expect(show).toHaveBeenCalledTimes(1);
  });
});
