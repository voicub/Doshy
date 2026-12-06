import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeDeviceActionsService } from '@test/features/devices/application/device-actions.service.fake';
import { FakeScenesClient } from '@test/features/scenes/data/scenes.http.repository.fake';
import { STATES } from '@test/features/scenes/domain/scene.fixture';
import { useStore } from '@/features/plans/application/plans.store';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import {
  dismissSceneRun,
  restorePrevious,
  runScene,
  runSteps,
  useSceneRun,
} from '@/features/scenes/application/scenes-run.store';
import { SCENES_TYPES } from '@/features/scenes/domain/scenes.types';
import { sceneActions, type SceneStep } from '@/features/scenes/domain/scenes.utils';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const LAMP: SceneStep = { entity: 'light.living_main', on: true, brightness: 20 };
const BLIND: SceneStep = { entity: 'cover.living_blind', position: 100 };
const GONE: SceneStep = { entity: 'light.gone_missing', on: false };

let client: FakeScenesClient;
let devices: FakeDeviceActionsService;
let refreshes: number;

beforeEach(() => {
  vi.useFakeTimers();
  client = bindFake(SCENES_TYPES.Client, new FakeScenesClient());
  devices = bindFake(DEVICES_TYPES.ActionsService, new FakeDeviceActionsService());
  refreshes = 0;
  useStore.setState(
    { ...useStore.getInitialState(), states: STATES, refreshStates: async () => void refreshes++ },
    true,
  );
  dismissSceneRun();
});
afterEach(() => {
  vi.useRealTimers();
  resetFakes();
});

const run = () => useSceneRun.getState().run;

describe('runSteps', () => {
  it('shows running at once, sends the actions of the steps, then says done', async () => {
    const release = client.holdNext('postScene');
    const pending = runSteps('Movie night', [LAMP, BLIND]);
    expect(run()).toMatchObject({
      name: 'Movie night',
      phase: 'running',
      command: false,
      problems: [],
    });
    release();
    await pending;
    expect(client.callsTo('postScene')[0].args[0]).toEqual(sceneActions({ steps: [LAMP, BLIND] }));
    expect(run()).toMatchObject({ phase: 'done', problems: [] });
  });

  it('shows the change right away on the cached devices', async () => {
    await runSteps('x', [LAMP, BLIND]);
    const patches = devices.callsTo('patchState').map((c) => c.args);
    expect(patches).toEqual([
      ['light.living_main', { brightness: Math.round(0.2 * 255) }, 'on'],
      ['cover.living_blind', { current_position: 100 }, 'open'],
    ]);
  });

  it('keeps the state it saw before, for Restore previous', async () => {
    await runSteps('x', [LAMP]);
    expect(run()?.before).toEqual({ 'light.living_main': STATES['light.living_main'] });
  });

  it('re-reads the states after 700 ms and 3 s, and hides the toast 12 s after a clean run', async () => {
    await runSteps('x', [LAMP]);
    expect(refreshes).toBe(0);
    await vi.advanceTimersByTimeAsync(700);
    expect(refreshes).toBe(1);
    await vi.advanceTimersByTimeAsync(2300);
    expect(refreshes).toBe(2);
    expect(run()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(9000);
    expect(run()).toBeNull();
  });

  it('says partial and names the device that did not answer', async () => {
    client.answer = () => [
      { ok: true },
      { ok: false, error: 'Home Assistant refused it (HTTP 500)' },
    ];
    await runSteps('x', [LAMP, BLIND]);
    expect(run()).toMatchObject({
      phase: 'partial',
      problems: ['Living blind: Home Assistant had a problem and could not answer.'],
    });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(run()).not.toBeNull(); // a problem stays on screen until dismissed
  });

  it('says failed when every device failed, with a reason or "no answer"', async () => {
    client.answer = () => [{ ok: false }, { ok: false, error: 'offline' }];
    await runSteps('x', [LAMP, BLIND]);
    expect(run()).toMatchObject({
      phase: 'failed',
      problems: ['Living main: no answer', 'Living blind: Doshy cannot reach Home Assistant.'],
    });
  });

  it('says failed with a plain sentence when the batch is refused', async () => {
    client.failNext('postScene', new Error('Action 1: nope'));
    await runSteps('x', [LAMP]);
    expect(run()).toMatchObject({ phase: 'failed', problems: ['Home Assistant did not answer.'] });
  });

  it('leaves out devices Home Assistant does not know and says so', async () => {
    await runSteps('x', [LAMP, GONE]);
    expect(client.callsTo('postScene')[0].args[0]).toEqual(sceneActions({ steps: [LAMP] }));
    expect(run()).toMatchObject({
      phase: 'partial',
      problems: ['1 device is not in Home Assistant any more.'],
    });
    await runSteps('y', [LAMP, GONE, { ...GONE, entity: 'light.gone_too' }]);
    expect(run()?.problems).toEqual(['2 devices are not in Home Assistant any more.']);
  });

  it('does not call the server when none of the devices are known, or there are none', async () => {
    await runSteps('x', [GONE]);
    expect(run()).toMatchObject({
      phase: 'failed',
      problems: ['None of these devices are known to Home Assistant any more.'],
    });
    await runSteps('x', []);
    expect(run()).toMatchObject({ phase: 'failed', problems: ['There is nothing to do yet.'] });
    expect(client.callsTo('postScene')).toHaveLength(0);
  });

  it('marks a typed command so the toast words it as an action', async () => {
    await runSteps('Turn off the lights', [LAMP], true);
    expect(run()?.command).toBe(true);
  });
});

describe('runScene and dismissSceneRun', () => {
  it('runs the steps of a scene under its name', async () => {
    await runScene({ name: 'Evening', steps: [BLIND] });
    expect(run()).toMatchObject({ name: 'Evening', phase: 'done' });
  });

  it('dismiss clears the toast', async () => {
    await runScene({ name: 'Evening', steps: [BLIND] });
    dismissSceneRun();
    expect(run()).toBeNull();
  });
});

describe('restorePrevious', () => {
  it('puts the devices back as they were before, once', async () => {
    await runSteps('x', [LAMP, BLIND]);
    await restorePrevious();
    const back = client.callsTo('postScene')[1].args[0];
    expect(back).toEqual(
      sceneActions({
        steps: [
          {
            entity: 'light.living_main',
            on: true,
            brightness: 78,
            kelvin: undefined,
            rgb: undefined,
          },
          { entity: 'cover.living_blind', position: 0 },
        ],
      }),
    );
    expect(run()).toMatchObject({ restoring: false, restored: true, phase: 'done' });
    await restorePrevious();
    expect(client.callsTo('postScene')).toHaveLength(2);
  });

  it('does nothing when no scene ran', async () => {
    await restorePrevious();
    expect(client.calls).toHaveLength(0);
  });

  it('is simply done when there is nothing to put back', async () => {
    await runSteps('x', [{ entity: 'scene.evening', run: true }]);
    await restorePrevious();
    expect(client.callsTo('postScene')).toHaveLength(1);
    expect(run()).toMatchObject({ restored: true, phase: 'done', problems: [] });
  });
});
