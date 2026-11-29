import { describe, expect, it } from 'vitest';
import type { ArrivalStep } from '@/features/arrival/domain/arrival.utils';
import {
  PREVIEW_MAX_GAP_MS,
  previewStates,
  previewTimes,
} from '@/features/arrival/domain/arrival-play.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';

const st = (entity_id: string, state: string, attributes: HAState['attributes'] = {}): HAState => ({
  entity_id,
  state,
  attributes,
});
const live: Record<string, HAState> = {
  'light.hall': st('light.hall', 'on', { brightness: 255 }),
  'light.den': st('light.den', 'off'),
  'cover.blind': st('cover.blind', 'open', { current_position: 100 }),
  'media_player.tv': st('media_player.tv', 'off'),
  'switch.fan': st('switch.fan', 'off'),
};

describe('previewTimes', () => {
  it('adds the waits up and shortens a long wait to the preview maximum', () => {
    const steps: ArrivalStep[] = [
      { entity: 'light.hall', on: true, delayMs: 0 },
      { entity: 'light.den', on: true, delayMs: 1500 },
      { entity: 'light.den', on: true, delayMs: 60000 },
    ];
    expect(previewTimes(steps)).toEqual([0, 1500, 1500 + PREVIEW_MAX_GAP_MS]);
    expect(previewTimes(steps, 1000)).toEqual([0, 1000, 2000]);
  });
});

describe('previewStates', () => {
  const steps: ArrivalStep[] = [
    { entity: 'light.hall', on: true, brightness: 50, delayMs: 0 },
    { entity: 'light.den', on: true, rgb: [255, 0, 0], delayMs: 100 },
    { entity: 'switch.fan', on: true, delayMs: 100 },
    { entity: 'cover.blind', position: 0, delayMs: 100 },
    { entity: 'media_player.tv', on: true, delayMs: 100 },
    { entity: 'light.ghost', on: true, delayMs: 100 },
  ];

  it('starts with every switchable device of the sequence off and leaves the rest alone', () => {
    const start = previewStates(live, steps, 0);
    expect(start['light.hall'].state).toBe('off');
    expect(start['cover.blind']).toBe(live['cover.blind']);
    expect(start['media_player.tv']).toBe(live['media_player.tv']);
    expect(start['light.ghost']).toBeUndefined(); // Home Assistant does not report it
  });

  it('applies the first steps in order: brightness as 1 to 255, colour, switches, covers', () => {
    const one = previewStates(live, steps, 1);
    expect(one['light.hall']).toMatchObject({ state: 'on', attributes: { brightness: 128 } });
    const all = previewStates(live, steps, steps.length);
    expect(all['light.den']).toMatchObject({ state: 'on', attributes: { rgb_color: [255, 0, 0] } });
    expect(all['switch.fan'].state).toBe('on');
    expect(all['cover.blind']).toMatchObject({
      state: 'closed',
      attributes: { current_position: 0 },
    });
    expect(all['media_player.tv']).toBe(live['media_player.tv']); // not drawn by the scene
  });

  it('never changes the states it was given', () => {
    const before = JSON.stringify(live);
    previewStates(live, steps, steps.length);
    expect(JSON.stringify(live)).toBe(before);
  });
});
