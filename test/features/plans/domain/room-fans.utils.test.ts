import { describe, expect, it } from 'vitest';
import { addLevelTo } from '@/features/plan-editor/domain/plan-ops-levels.utils';
import { guestPlan } from '@/features/guests/domain/guest-plan.utils';
import { migratePlanState } from '@/features/plans/domain/plan-persist.utils';
import { splitPlanFile } from '@/features/plans/domain/plan-file.utils';
import { withDesign } from '@/features/plans/domain/design-fields.utils';
import {
  MAX_ROOM_FANS,
  areaFanSuggestions,
  explicitRoomFans,
  fanTargets,
  roomFanLabel,
  roomFanState,
  roomFans,
  sanitizeRoomFans,
  withRoomFans,
} from '@/features/plans/domain/room-fans.utils';
import { STARTER_VERSION } from '@/features/plans/domain/starter-plan.utils';
import {
  FAN,
  LIGHT,
  bathPlan,
  bathStates,
  st,
} from '@test/features/devices/domain/bathroom-switches.fixture';
import { makeItem, makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';

/** The owner's bathroom with no fan piece in it: the fan is only set on the room. */
const bathWithFan = (fans: string[] = [FAN]) =>
  makePlan({ rooms: [makeRoom({ id: 'bath', name: 'Bathroom', fans })] });

describe('sanitizeRoomFans', () => {
  it('keeps well-formed fan and switch ids once each, in order', () => {
    expect(sanitizeRoomFans([FAN, 'fan.loft', FAN, 'input_boolean.vent'])).toEqual([
      FAN,
      'fan.loft',
      'input_boolean.vent',
    ]);
  });

  it('drops anything else: other domains, markup, non strings, a path', () => {
    expect(
      sanitizeRoomFans(['light.hall', '../etc/passwd', 'Switch.X', 4, null, 'switch.ok']),
    ).toEqual(['switch.ok']);
    expect(sanitizeRoomFans('switch.a')).toBeUndefined();
    expect(sanitizeRoomFans([])).toBeUndefined();
  });

  it('is bounded', () => {
    const many = Array.from({ length: 20 }, (_, i) => `switch.fan_${i}`);
    expect(sanitizeRoomFans(many)).toHaveLength(MAX_ROOM_FANS);
  });
});

describe('a plan with room fans: save, load, file, guest, level copy', () => {
  it('survives the persisted state migration at the current version', () => {
    const next = migratePlanState({ plan: bathWithFan() }, STARTER_VERSION);
    expect(next.plan?.rooms[0].fans).toEqual([FAN]);
  });

  it('is cleaned when a hand edited plan has garbage in it', () => {
    const dirty = makePlan({
      rooms: [makeRoom({ fans: [FAN, 'light.no', '<x>', 7] as never })],
    });
    expect(migratePlanState({ plan: dirty }, STARTER_VERSION).plan?.rooms[0].fans).toEqual([FAN]);
    const none = makePlan({ rooms: [makeRoom({ fans: ['nope'] as never })] });
    const out = withDesign(none);
    expect('fans' in out.rooms[0]).toBe(false);
  });

  it('returns the same plan when it is valid, and a room without fans stays without the field', () => {
    const plan = bathWithFan();
    expect(withRoomFans(plan)).toBe(plan);
    const bare = makePlan({ rooms: [makeRoom()] });
    expect(withRoomFans(bare)).toBe(bare);
    expect('fans' in withDesign(bare).rooms[0]).toBe(false);
  });

  it('goes through a plan file (the .housey round trip) and back into a clean plan', () => {
    const file = JSON.parse(JSON.stringify({ ...bathWithFan(), custom: [] }));
    const { plan } = splitPlanFile(file);
    expect(withDesign(plan).rooms[0].fans).toEqual([FAN]);
  });

  it('never reaches a guest link', () => {
    const { plan } = guestPlan(bathWithFan(), { location: false, live: true });
    expect(JSON.stringify(plan)).not.toContain('bathroom_switch_left');
    expect('fans' in plan.rooms[0]).toBe(false);
  });

  it('is not copied to a duplicated level (a second storey must not drive the first one)', () => {
    const plan = makePlan({ rooms: [makeRoom({ id: 'bath', level: 'L0', fans: [FAN] })] });
    const { plan: out, id } = addLevelTo(
      plan,
      { copyFrom: 'L0' },
      (() => {
        let n = 0;
        return () => `n${++n}`;
      })(),
    );
    const copy = out.rooms.find((r) => r.level === id);
    expect(copy).toBeDefined();
    expect(copy?.fans).toBeUndefined();
    expect(out.rooms.find((r) => r.id === 'bath')?.fans).toEqual([FAN]);
  });
});

describe('roomFans', () => {
  it('lists the fans set on the room (the owner case: no fan piece anywhere)', () => {
    const plan = bathWithFan();
    expect(roomFans(plan, plan.rooms[0], bathStates())).toEqual([FAN]);
  });

  it('adds the fan pieces standing in the room, once each, after the explicit ones', () => {
    const plan = bathPlan(); // the Fan switch drawn as a ceiling light
    const withExplicit = {
      ...plan,
      rooms: [{ ...plan.rooms[0], fans: ['fan.loft', FAN] }],
    };
    expect(roomFans(plan, plan.rooms[0], bathStates())).toEqual([FAN]);
    expect(roomFans(withExplicit, withExplicit.rooms[0], bathStates())).toEqual(['fan.loft', FAN]);
  });

  it('does not take the light switch for a fan', () => {
    const plan = bathPlan(true);
    expect(roomFans(plan, plan.rooms[0], bathStates())).toEqual([FAN]);
    expect(roomFans(plan, plan.rooms[0], bathStates())).not.toContain(LIGHT);
  });

  it('counts a fan piece on a plainly named switch', () => {
    const plan = makePlan({
      rooms: [makeRoom({ id: 'r' })],
      items: [makeItem({ id: 'f', kind: 'ap_extractor_fan', x: 1, y: 1, entity: 'switch.gang_1' })],
    });
    expect(
      roomFans(plan, plan.rooms[0], { 'switch.gang_1': st('switch.gang_1', 'on', 'Gang 1') }),
    ).toEqual(['switch.gang_1']);
  });

  it('is the same for an alcove and its host (they share the chip)', () => {
    const plan = makePlan({
      rooms: [
        makeRoom({ id: 'host', fans: [FAN] }),
        makeRoom({ id: 'nook', parent: 'host', x: 4, w: 1, fans: ['fan.nook'] }),
      ],
    });
    const [host, nook] = plan.rooms;
    expect(roomFans(plan, host)).toEqual([FAN, 'fan.nook']);
    expect(roomFans(plan, nook)).toEqual([FAN, 'fan.nook']);
    expect(explicitRoomFans(plan, nook)).toEqual([FAN, 'fan.nook']);
  });

  it('ignores fans of other rooms', () => {
    const plan = makePlan({
      rooms: [
        makeRoom({ id: 'a', fans: [FAN] }),
        makeRoom({ id: 'b', x: 10, fans: ['fan.other'] }),
      ],
    });
    expect(roomFans(plan, plan.rooms[1])).toEqual(['fan.other']);
  });
});

describe('areaFanSuggestions', () => {
  const states = {
    ...bathStates(),
    'fan.attic': st('fan.attic', 'off', 'Attic fan'),
    'switch.hall_relay': st('switch.hall_relay', 'off', 'Hall relay'),
  };
  const areaOf = (e: string) =>
    ({ [FAN]: 'bath', [LIGHT]: 'bath', 'fan.attic': 'loft', 'switch.hall_relay': 'bath' })[e];

  it('offers the fans of the room areas, never lights or plain switches', () => {
    expect(areaFanSuggestions(states, areaOf, ['bath'], [])).toEqual([FAN]);
  });

  it('leaves out the ones the room has already', () => {
    expect(areaFanSuggestions(states, areaOf, ['bath'], [FAN])).toEqual([]);
  });
});

describe('roomFanState and fanTargets', () => {
  it('counts what is on, what answers and the highest speed', () => {
    const states = {
      'fan.a': st('fan.a', 'on', 'A', { percentage: 40 }),
      'fan.b': st('fan.b', 'on', 'B', { percentage: 70 }),
      'fan.c': st('fan.c', 'off', 'C'),
      'fan.d': st('fan.d', 'unavailable', 'D'),
    };
    expect(roomFanState(states, ['fan.a', 'fan.b', 'fan.c', 'fan.d', 'fan.gone'])).toEqual({
      total: 5,
      available: 3,
      on: 2,
      speedPct: 70,
    });
  });

  it('has no speed for a switch', () => {
    expect(roomFanState(bathStates(), [FAN])).toEqual({ total: 1, available: 1, on: 1 });
  });

  it('switches off what is on when any is on, else switches every fan that answers on', () => {
    const states = {
      'fan.a': st('fan.a', 'on', 'A'),
      'fan.b': st('fan.b', 'off', 'B'),
      'fan.d': st('fan.d', 'unavailable', 'D'),
    };
    expect(fanTargets(['fan.a', 'fan.b', 'fan.d'], states)).toEqual(['fan.a']);
    expect(fanTargets(['fan.b', 'fan.d'], states)).toEqual(['fan.b']);
    expect(fanTargets(['fan.d'], states)).toEqual([]);
  });
});

describe('roomFanLabel', () => {
  it('says what it is and what a tap does', () => {
    expect(roomFanLabel('Bathroom', { total: 1, available: 1, on: 1 })).toBe(
      'Bathroom fan, on. Switch off.',
    );
    expect(roomFanLabel('Bathroom', { total: 1, available: 1, on: 0 })).toBe(
      'Bathroom fan, off. Switch on.',
    );
    expect(roomFanLabel('Bathroom', { total: 1, available: 1, on: 1, speedPct: 60 })).toBe(
      'Bathroom fan, on at 60%. Switch off.',
    );
    expect(roomFanLabel('Loft', { total: 2, available: 2, on: 1 })).toBe(
      'Loft fans, 1 of 2 on. Switch off.',
    );
    expect(roomFanLabel('Bathroom', { total: 1, available: 0, on: 0 })).toBe(
      'Bathroom fan, unavailable.',
    );
  });
});
