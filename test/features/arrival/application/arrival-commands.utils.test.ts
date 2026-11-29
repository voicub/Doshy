import { beforeEach, describe, expect, it } from 'vitest';
import { useArrivalUi } from '@/features/arrival/application/arrival-ui.store';
import {
  arrivalCommandProvider,
  arrivalCommands,
} from '@/features/arrival/application/arrival-commands.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';

describe('arrival palette rows', () => {
  beforeEach(() => useArrivalUi.setState(useArrivalUi.getInitialState(), true));

  it('offers Welcome home and Goodbye, in that order, in the arrival slot', () => {
    const blocks = arrivalCommandProvider.blocks(makePaletteContext());
    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.arrival]);
    expect(blocks[0].rows.map((r) => [r.id, r.label])).toEqual([
      ['act:arrival', 'Welcome home...'],
      ['act:departure', 'Goodbye...'],
    ]);
  });

  it('opens the sheet on the matching tab', () => {
    const [welcome, goodbye] = arrivalCommands();
    goodbye.run();
    expect(useArrivalUi.getState()).toMatchObject({ visible: true, kind: 'departure' });
    welcome.run();
    expect(useArrivalUi.getState()).toMatchObject({ visible: true, kind: 'arrival' });
  });
});
