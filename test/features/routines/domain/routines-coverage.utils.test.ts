import { describe, expect, it } from 'vitest';
import { coversOfConfig } from '@/features/routines/domain/routines-coverage.utils';

describe('coversOfConfig', () => {
  it('reads a classic automation: what it does to which device, and when', () => {
    const covers = coversOfConfig({
      trigger: [
        { platform: 'time', at: '23:00:00' },
        { platform: 'state', entity_id: 'binary_sensor.hall_motion', to: 'off' },
      ],
      action: [{ service: 'light.turn_off', target: { entity_id: ['light.hall', 'light.desk'] } }],
    });
    expect(covers.map((c) => c.entity).sort()).toEqual(['light.desk', 'light.hall']);
    expect(covers[0]).toEqual({
      entity: 'light.hall',
      verbs: ['turn_off'],
      at: [1380],
      sun: [],
      sensors: ['binary_sensor.hall_motion'],
    });
  });

  it('reads the new key names, nested choices and sun offsets', () => {
    const covers = coversOfConfig({
      triggers: [
        { trigger: 'sun', event: 'sunset', offset: '-00:30:00' },
        { trigger: 'time', at: ['06:30', 'input_datetime.wake'] },
      ],
      actions: [
        {
          choose: [
            {
              conditions: [],
              sequence: [{ action: 'cover.close_cover', target: { entity_id: 'cover.bed' } }],
            },
          ],
        },
        { action: 'light.toggle', entity_id: 'light.porch' },
      ],
    });
    expect(covers.find((c) => c.entity === 'cover.bed')).toEqual({
      entity: 'cover.bed',
      verbs: ['close'],
      at: [390],
      sun: [{ event: 'sunset', offset: -30 }],
      sensors: [],
    });
    expect(covers.find((c) => c.entity === 'light.porch')?.verbs).toEqual(['turn_on', 'turn_off']);
  });

  it('is empty for what moves no device or is not an automation', () => {
    expect(
      coversOfConfig({
        action: [
          { service: 'notify.phone', data: { message: 'hi' } },
          { service: 'scene.turn_on', target: { entity_id: 'scene.evening' } },
        ],
      }),
    ).toEqual([]);
    expect(coversOfConfig('nonsense')).toEqual([]);
    expect(
      coversOfConfig({
        action: [{ service: 'light.turn_off', target: { entity_id: 'not an id' } }],
      }),
    ).toEqual([]);
  });
});
