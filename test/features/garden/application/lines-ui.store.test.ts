import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '@/features/plans/application/plans.store';
import { openLines, useLinesUi } from '@/features/garden/application/lines-ui.store';
import { LIGHT_KINDS, PATH_KINDS } from '@/features/garden/domain/line-kinds.utils';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const ui = () => useLinesUi.getState();

describe('lines ui store', () => {
  beforeEach(() => {
    useLinesUi.setState(useLinesUi.getInitialState(), true);
    useStore.setState(useStore.getInitialState(), true);
  });

  it('starts on the first road with that road width and the first lamp spacing', () => {
    expect(ui()).toMatchObject({
      family: 'road',
      pathKind: PATH_KINDS[0].id,
      width: PATH_KINDS[0].look.width,
      spacing: LIGHT_KINDS[0].spacing,
      options: {},
    });
  });

  it('picking a path kind switches to its family and resets width and options', () => {
    ui().setOption({ marks: 'solid' });

    ui().pickPath('walk_stones');

    expect(ui()).toMatchObject({
      family: 'walkway',
      pathKind: 'walk_stones',
      width: 0.5,
      options: {},
    });
  });

  it('ignores an unknown path or light id', () => {
    const before = ui();

    ui().pickPath('nope');
    ui().pickLight('nope');

    expect(ui()).toBe(before);
  });

  it('switching to the other path family lands on that family first kind, switching back keeps the kind', () => {
    ui().pickPath('road_gravel');

    ui().setFamily('walkway');
    expect(ui().pathKind).toBe('walk_paved');

    ui().setFamily('road');
    expect(ui().pathKind).toBe(PATH_KINDS[0].id);
  });

  it('keeps the width when the family switch keeps the kind', () => {
    ui().pickPath('road_gravel');
    ui().setWidth(4);

    ui().setFamily('road');

    expect(ui()).toMatchObject({ pathKind: 'road_gravel', width: 4 });
  });

  it('picking a light takes its spacing, and the lights family keeps the picked lamp spacing', () => {
    ui().pickLight('light_solar');
    expect(ui()).toMatchObject({ family: 'lights', light: 'light_solar', spacing: 2 });

    ui().setFamily('fence');
    ui().setSpacing(3);
    ui().setFamily('lights');
    expect(ui().spacing).toBe(2); // the kind's own spacing again
  });

  it('picking a fence selects the fence family; options merge', () => {
    ui().pickFence('hedge');
    ui().setOption({ marks: 'solid' });
    ui().setOption({ pavement: 'both' });

    expect(ui()).toMatchObject({ family: 'fence', fence: 'hedge' });
    expect(ui().options).toEqual({ marks: 'solid', pavement: 'both' });
  });

  it('openLines goes to Plan mode, selects the tool, then applies the pick', () => {
    openLines((u) => u.pickFence('fence_iron'));

    expect(useStore.getState()).toMatchObject({ view: 'plan', tool: 'lines' });
    expect(ui()).toMatchObject({ family: 'fence', fence: 'fence_iron' });
  });
});
