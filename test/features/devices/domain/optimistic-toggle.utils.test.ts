import { describe, expect, it } from 'vitest';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  flipStates,
  holdFlips,
  revertFlips,
  toggleFailureText,
} from '@/features/devices/domain/optimistic-toggle.utils';

const map = (...sts: HAState[]) => Object.fromEntries(sts.map((s) => [s.entity_id, s]));

describe('flipStates', () => {
  it('flips on and off lights, keeping attributes and untouched entities', () => {
    const a = makeHaState('light.a', 'on', { brightness: 5 }, { last_changed: 'x' });
    const b = makeHaState('switch.b', 'off');
    const c = makeHaState('light.c', 'on');
    const states = map(a, b, c);
    const { next, flipped } = flipStates(states, ['light.a', 'switch.b']);
    expect(next['light.a']).toEqual({ ...a, state: 'off' });
    expect(next['switch.b'].state).toBe('on');
    expect(next['light.c']).toBe(c);
    expect(flipped).toEqual({
      'light.a': { from: 'on', to: 'off' },
      'switch.b': { from: 'off', to: 'on' },
    });
    expect(states['light.a']).toBe(a);
  });

  it('leaves covers, unavailable and unknown entities alone and returns the same map', () => {
    const states = map(
      makeHaState('cover.g', 'open'),
      makeHaState('light.u', 'unavailable'),
      makeHaState('switch.k', 'unknown'),
    );
    const { next, flipped } = flipStates(states, ['cover.g', 'light.u', 'switch.k', 'light.none']);
    expect(next).toBe(states);
    expect(flipped).toEqual({});
  });
});

describe('revertFlips', () => {
  it('puts the old state back only where the entity still shows the new one', () => {
    const states = map(makeHaState('light.a', 'off'), makeHaState('light.b', 'on'));
    const next = revertFlips(states, {
      'light.a': { from: 'on', to: 'off' },
      'light.b': { from: 'on', to: 'off' },
    });
    expect(next['light.a'].state).toBe('on');
    expect(next['light.b']).toBe(states['light.b']);
  });

  it('returns the same map when nothing reverts', () => {
    const states = map(makeHaState('light.b', 'on'));
    expect(revertFlips(states, { 'light.b': { from: 'on', to: 'off' } })).toBe(states);
  });
});

describe('holdFlips', () => {
  const pending = { 'light.a': { to: 'off', until: 1000 } };

  it('re-applies a flip the server has not confirmed', () => {
    const next = map(makeHaState('light.a', 'on'));
    const held = holdFlips(next, pending, 500);
    expect(held.states['light.a'].state).toBe('off');
    expect(held.pending).toEqual(pending);
  });

  it('drops the entry once the server agrees', () => {
    const next = map(makeHaState('light.a', 'off'));
    const held = holdFlips(next, pending, 500);
    expect(held.states).toBe(next);
    expect(held.pending).toEqual({});
  });

  it('drops an expired entry and shows the server value', () => {
    const next = map(makeHaState('light.a', 'on'));
    const held = holdFlips(next, pending, 1000);
    expect(held.states).toBe(next);
    expect(held.pending).toEqual({});
  });
});

describe('toggleFailureText', () => {
  const states = map(
    makeHaState('light.a'),
    makeHaState('switch.b'),
    makeHaState('fan.c'),
    makeHaState('cover.d', 'open'),
  );
  const text = (ids: string[]) => toggleFailureText(ids, states);

  it('names the shared kind with the right plural', () => {
    expect(text(['light.a'])).toBe('Could not reach Home Assistant. Tried 1 light.');
    expect(text(['light.a', 'light.a', 'light.a'])).toBe(
      'Could not reach Home Assistant. Tried 3 lights.',
    );
    expect(text(['switch.b', 'switch.b'])).toBe(
      'Could not reach Home Assistant. Tried 2 switches.',
    );
    expect(text(['fan.c', 'fan.c'])).toBe('Could not reach Home Assistant. Tried 2 fans.');
  });

  it('says device for other or mixed kinds', () => {
    expect(text(['cover.d'])).toBe('Could not reach Home Assistant. Tried 1 device.');
    expect(text(['light.a', 'switch.b'])).toBe('Could not reach Home Assistant. Tried 2 devices.');
  });
});
