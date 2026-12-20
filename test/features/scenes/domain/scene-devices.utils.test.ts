import { describe, expect, it } from 'vitest';
import { sceneDevices } from '@/features/scenes/domain/scene-devices.utils';
import { templateSteps } from '@/features/scenes/domain/scene-templates.utils';
import {
  FAN,
  LIGHT,
  bathPlan,
  bathStates,
} from '@test/features/devices/domain/bathroom-switches.fixture';

describe('scene devices: a fan switch is a fan, not a light', () => {
  const plan = bathPlan(true);
  const states = bathStates();
  const devices = sceneDevices(plan, states);

  it('lists the Fan gang as a fan and the Light gang as a light', () => {
    expect(devices.find((d) => d.entity === FAN)?.kind).toBe('fan');
    expect(devices.find((d) => d.entity === LIGHT)?.kind).toBe('light');
  });

  it('a template that turns the lights off leaves the fan alone, and one that turns everything off takes it', () => {
    const bed = templateSteps('bed', devices);
    expect(bed.map((s) => s.entity)).toEqual([LIGHT]);
    const away = templateSteps('away', devices);
    expect(away.map((s) => s.entity).sort()).toEqual([FAN, LIGHT].sort());
  });

  it('a fan with no light on the plan at all is still a fan', () => {
    const only = sceneDevices(bathPlan(), states);
    expect(only).toHaveLength(1);
    expect(only[0]).toMatchObject({ entity: FAN, kind: 'fan' });
  });
});
