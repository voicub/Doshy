import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useStore } from '@/features/plans/application/plans.store';
import { rackCommandProvider } from '@/features/racks/application/rack-command-provider.utils';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import '@/features/racks/application/racks-tool.registry';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { useToolMessage } from '@/features/tools/application/tool-message.store';
import { toolById } from '@/features/tools/application/tool-registry.store';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { emptyPlan, rackItem } from '@test/features/racks/domain/rack-core.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const RACK = 'rk_cab_42u_800x1000';
const withRacks = () =>
  syncMounts(
    emptyPlan([
      rackItem('a', RACK, 2, 3, 0, { gear: { label: 'Main rack' } }),
      rackItem('b', RACK, 5, 3, 0, { gear: { label: 'Garage rack' } }),
    ]),
  );

beforeEach(() => {
  vi.useFakeTimers(); // the persisted store schedules its save with a timer
  useStore.setState(useStore.getInitialState(), true);
  useRackUi.setState({ open: null, selected: null });
  useToolMessage.setState({ text: null });
});

describe('the Racks tool', () => {
  it('is a Live tile in the Home group with the words people search for', () => {
    const tool = toolById('racks');
    expect(tool).toMatchObject({
      label: 'Racks',
      hint: 'Open a rack and see what is in it',
      group: 'home',
      modes: ['live'],
    });
    for (const word of ['rack', 'server', 'homelab', 'ups', 'patch panel', '19 inch'])
      expect(tool?.keywords).toContain(word);
  });

  it('says so calmly when the plan has no rack, and opens nothing', () => {
    toolById('racks')?.run?.('toggle');
    expect(useToolMessage.getState().text).toBe(
      'There is no rack in this plan yet. Add one from the catalog, under Rack.',
    );
    expect(useRackUi.getState().open).toBeNull();
  });

  it('opens the first rack, then the one seen last, and the tile closes the panel', () => {
    useStore.setState({ plan: withRacks() });
    const run = toolById('racks')?.run;
    run?.('toggle');
    expect(useRackUi.getState().open).toBe('a');
    run?.('toggle');
    expect(useRackUi.getState().open).toBeNull();
    useRackUi.getState().openRack('b');
    useRackUi.getState().closeRack();
    run?.('open');
    expect(useRackUi.getState().open).toBe('b');
  });
});

describe('the rack rows of the palette', () => {
  it('lists one Open rack row per rack in its slot, and none for a plan without racks', () => {
    expect(rackCommandProvider.blocks(makePaletteContext())[0].rows).toEqual([]);
    const [block] = rackCommandProvider.blocks(makePaletteContext({ plan: withRacks() }));
    expect(block.slot).toBe(COMMAND_SLOT.racks);
    expect(block.rows.map((r) => [r.group, r.label])).toEqual([
      ['Actions', 'Open rack Main rack'],
      ['Actions', 'Open rack Garage rack'],
    ]);
  });

  it('running a row opens that rack in the Live view', () => {
    useStore.setState({ plan: withRacks() });
    const [block] = rackCommandProvider.blocks(makePaletteContext({ plan: withRacks() }));
    block.rows[1].run();
    expect(useRackUi.getState().open).toBe('b');
    expect(useStore.getState().view).toBe('live');
  });
});
