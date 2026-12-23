import { describe, expect, it } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { alarmArmed, racksOpenWhileArmed } from '@/features/racks/domain/rack-notice.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { state } from '@test/features/twin-sync/twin-house.fixture';
import { emptyPlan, rackItem } from './rack-core.fixture';

const RACK = 'rk_cab_42u_800x1000';
const plan = syncMounts(
  emptyPlan([
    rackItem('a', RACK, 2, 3, 0, {
      gear: { label: 'Main rack' },
      rack: { door: 'binary_sensor.door_a' },
    }),
    rackItem('b', RACK, 5, 3, 0, {
      gear: { label: 'Garage rack' },
      rack: { rearDoor: 'binary_sensor.door_b' },
    }),
    rackItem('c', RACK, 8, 3, 0),
  ]),
);
const states = (alarm: string, a: string, b: string): Record<string, HAState> =>
  Object.fromEntries(
    [
      state('alarm_control_panel.house', alarm),
      state('binary_sensor.door_a', a),
      state('binary_sensor.door_b', b),
    ].map((s) => [s.entity_id, s]),
  );

describe('racks open while the alarm is armed', () => {
  it('names the racks whose front or rear door is open when a panel is armed', () => {
    expect(racksOpenWhileArmed(plan, states('armed_away', 'on', 'off'))).toEqual([
      { id: 'a', name: 'Main rack' },
    ]);
    expect(racksOpenWhileArmed(plan, states('armed_night', 'on', 'on')).map((r) => r.id)).toEqual([
      'a',
      'b',
    ]);
  });

  it('says nothing when the alarm is off, pending or unavailable, or the doors are closed or unknown', () => {
    for (const alarm of ['disarmed', 'pending', 'arming', 'unavailable'])
      expect(racksOpenWhileArmed(plan, states(alarm, 'on', 'on'))).toEqual([]);
    expect(racksOpenWhileArmed(plan, states('armed_home', 'off', 'unavailable'))).toEqual([]);
  });

  it('needs an alarm panel in the states', () => {
    const none = states('armed_away', 'on', 'on');
    delete none['alarm_control_panel.house'];
    expect(alarmArmed(none)).toBe(false);
    expect(racksOpenWhileArmed(plan, none)).toEqual([]);
  });
});
