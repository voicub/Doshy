import { describe, expect, it } from 'vitest';
import {
  EVENT_FILTERS,
  filterEvents,
  lanes,
  meaning,
  neighbourEvent,
  toEvents,
  type EntityInfo,
  type TwinEvent,
} from '@/features/time-machine/domain/events.utils';
import type { LogEntry } from '@/features/time-machine/domain/events.model';

const e = (t: number, entity: string, state: string, by?: string): LogEntry => ({
  t,
  entity,
  state,
  ...(by && { by }),
});

describe('meaning', () => {
  it.each([
    ['binary_sensor.d', 'on', 'door', 'open', 'opened'],
    ['binary_sensor.d', 'off', 'window', 'close', 'closed'],
    ['binary_sensor.m', 'on', 'motion', 'motion', 'saw motion'],
    ['binary_sensor.m', 'off', 'occupancy', 'still', 'went still'],
    ['binary_sensor.w', 'on', 'moisture', 'alert', 'raised an alert'],
    ['binary_sensor.w', 'off', 'smoke', 'ok', 'cleared'],
    ['binary_sensor.x', 'on', undefined, 'on', 'turned on'],
    ['binary_sensor.x', 'off', 'plug', 'off', 'turned off'],
    ['cover.blind', 'open', undefined, 'open', 'opened'],
    ['cover.blind', 'closed', undefined, 'close', 'closed'],
    ['cover.blind', 'stopped', undefined, 'other', 'is stopped'],
    ['lock.door', 'locked', undefined, 'lock', 'locked'],
    ['lock.door', 'unlocked', undefined, 'unlock', 'unlocked'],
    ['light.a', 'on', undefined, 'on', 'turned on'],
    ['switch.a', 'off', undefined, 'off', 'turned off'],
    ['fan.a', 'on', undefined, 'on', 'turned on'],
    ['climate.c', 'off', undefined, 'idle', 'turned off'],
    ['climate.c', 'heat', undefined, 'heat', 'set to heat'],
    ['person.p', 'home', undefined, 'home', 'came home'],
    ['person.p', 'not_home', undefined, 'away', 'left home'],
    ['device_tracker.p', 'Work', undefined, 'away', 'is at Work'],
    ['media_player.tv', 'playing', undefined, 'play', 'started playing'],
    ['media_player.tv', 'paused', undefined, 'stop', 'paused'],
    ['media_player.tv', 'off', undefined, 'stop', 'stopped'],
    ['alarm_control_panel.a', 'armed_home', undefined, 'lock', 'was armed'],
    ['alarm_control_panel.a', 'disarmed', undefined, 'unlock', 'was disarmed'],
    ['alarm_control_panel.a', 'triggered', undefined, 'alert', 'went off'],
  ])('%s %s (%s) is %s "%s"', (entity, state, deviceClass, kind, verb) => {
    expect(meaning(entity, state, deviceClass ? { name: 'x', deviceClass } : undefined)).toEqual({
      kind,
      verb,
    });
  });

  it.each([
    ['binary_sensor.d', 'unavailable'],
    ['light.a', 'unknown'],
    ['cover.blind', 'opening'],
    ['cover.blind', 'closing'],
    ['lock.door', 'jammed'],
    ['media_player.tv', 'buffering'],
    ['alarm_control_panel.a', 'pending'],
    ['sensor.temp', '21'],
  ])('%s %s is noise', (entity, state) => {
    expect(meaning(entity, state)).toBeNull();
  });
});

describe('toEvents', () => {
  const names: Record<string, EntityInfo> = {
    'binary_sensor.window': { name: 'Kitchen window', deviceClass: 'window' },
    'light.hall': { name: 'Hall light' },
  };
  const info = (id: string) => names[id];

  it('turns lines into events oldest first, with a name, the cause and the earlier state', () => {
    const out = toEvents(
      [
        e(30, 'binary_sensor.window', 'off'),
        e(10, 'binary_sensor.window', 'on', 'Ann'),
        e(20, 'light.hall', 'on'),
      ],
      info,
    );
    expect(out).toEqual([
      {
        t: 10,
        entity: 'binary_sensor.window',
        kind: 'open',
        text: 'Kitchen window opened',
        state: 'on',
        by: 'Ann',
      },
      { t: 20, entity: 'light.hall', kind: 'on', text: 'Hall light turned on', state: 'on' },
      {
        t: 30,
        entity: 'binary_sensor.window',
        kind: 'close',
        text: 'Kitchen window closed',
        state: 'off',
        prev: 'on',
      },
    ]);
  });

  it('drops a repeat of the same state, and noise, and still tracks the state through noise', () => {
    const out = toEvents(
      [
        e(1, 'light.hall', 'on'),
        e(2, 'light.hall', 'on'),
        e(3, 'light.hall', 'unavailable'),
        e(4, 'light.hall', 'on'),
        e(5, 'sensor.t', '4'),
      ],
      info,
    );
    expect(out.map((x) => [x.t, x.prev])).toEqual([
      [1, undefined],
      [4, 'unavailable'],
    ]);
  });

  it('uses the entity id as the name when nothing is known and does not change its input', () => {
    const input = [e(2, 'light.z', 'on'), e(1, 'light.z', 'off')];
    const out = toEvents(input, () => undefined);
    expect(out[0].text).toBe('light.z turned off');
    expect(input[0].t).toBe(2);
  });
});

describe('filterEvents', () => {
  const events = toEvents(
    [
      e(1, 'lock.door', 'locked'),
      e(2, 'light.a', 'on'),
      e(3, 'climate.c', 'heat'),
      e(4, 'person.p', 'home'),
    ],
    () => undefined,
  );

  it('keeps the kinds the chosen chips stand for', () => {
    expect(filterEvents(events, ['doors']).map((x) => x.entity)).toEqual(['lock.door']);
    expect(filterEvents(events, ['devices', 'heating']).map((x) => x.entity)).toEqual([
      'light.a',
      'climate.c',
    ]);
    expect(filterEvents(events, ['motion']).map((x) => x.entity)).toEqual(['person.p']);
    expect(filterEvents(events, ['alerts'])).toEqual([]);
  });

  it('keeps everything, as a copy, when no chip is chosen', () => {
    const all = filterEvents(events, []);
    expect(all).toEqual(events);
    expect(all).not.toBe(events);
  });

  it('has chips with distinct ids', () => {
    expect(new Set(EVENT_FILTERS.map((f) => f.id)).size).toBe(EVENT_FILTERS.length);
  });
});

describe('lanes', () => {
  const ev = (t: number, entity: string): TwinEvent => ({
    t,
    entity,
    kind: 'on',
    text: '',
    state: 'on',
  });
  const events = [ev(1, 'light.b'), ev(2, 'light.a'), ev(3, 'light.b'), ev(4, 'light.c')];

  it('gives one lane per entity, the busiest first, ties by name', () => {
    const out = lanes(events, (id) => ({ name: id === 'light.c' ? 'Alpha' : id }));
    expect(out.map((l) => [l.entity, l.name, l.events.length])).toEqual([
      ['light.b', 'light.b', 2],
      ['light.c', 'Alpha', 1],
      ['light.a', 'light.a', 1],
    ]);
  });

  it('keeps at most `max` lanes', () => {
    expect(lanes(events, () => undefined, 1)).toHaveLength(1);
  });
});

describe('neighbourEvent', () => {
  const ev = (t: number): TwinEvent => ({
    t,
    entity: 'light.a',
    kind: 'on',
    text: '',
    state: 'on',
  });
  const events = [ev(1000), ev(5000), ev(9000)];

  it('finds the next event more than half a second after t', () => {
    expect(neighbourEvent(events, 1000, 1)?.t).toBe(5000);
    expect(neighbourEvent(events, 4600, 1)?.t).toBe(9000);
    expect(neighbourEvent(events, 9000, 1)).toBeUndefined();
  });

  it('finds the previous event more than half a second before t', () => {
    expect(neighbourEvent(events, 9000, -1)?.t).toBe(5000);
    expect(neighbourEvent(events, 5600, -1)?.t).toBe(5000);
    expect(neighbourEvent(events, 5400, -1)?.t).toBe(1000);
    expect(neighbourEvent(events, 1000, -1)).toBeUndefined();
  });
});
