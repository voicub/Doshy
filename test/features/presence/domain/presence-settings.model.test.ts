import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  PALETTE,
  colorOf,
  letterOf,
  parseSettings,
} from '@/features/presence/domain/presence-settings.model';

test('stored settings: valid fields are kept, damaged ones fall back, unknown shapes give the defaults', () => {
  const ok = parseSettings({
    show: false,
    people: {
      'person.anna': {
        enabled: false,
        where: 'fixed',
        room: ' Kitchen ',
        sensor: 'sensor.anna_room',
        color: PALETTE[2],
        letter: '  Abc ',
      },
      'light.nope': { enabled: false },
      'person.bob': { where: 'teleport', color: 'red', sensor: 'not an entity', letter: '' },
    },
    trackers: ['device_tracker.phone', 'device_tracker.phone', 'light.lamp', 7],
  });
  assert.equal(ok.show, false);
  assert.deepEqual(ok.people['person.anna'], {
    enabled: false,
    where: 'fixed',
    room: 'Kitchen',
    sensor: 'sensor.anna_room',
    color: PALETTE[2],
    letter: 'Ab',
  });
  assert.deepEqual(ok.people['person.bob'], { enabled: true, where: 'auto' });
  assert.equal(ok.people['light.nope'], undefined);
  assert.deepEqual(ok.trackers, ['device_tracker.phone']);
  for (const junk of [null, 'x', 3, [], { people: 'no', trackers: 'no' }])
    assert.deepEqual(parseSettings(junk), { show: true, people: {}, trackers: [] });
});

test("colour and letter: the owner's choice, else a steady default from the id and the name", () => {
  const prefs = { enabled: true, where: 'auto' as const };
  assert.equal(colorOf('person.anna', prefs), colorOf('person.anna', prefs));
  assert.ok(PALETTE.some((c) => c === colorOf('person.bob', prefs)));
  assert.equal(colorOf('person.anna', { ...prefs, color: PALETTE[5] }), PALETTE[5]);
  assert.equal(letterOf('Anna Popescu', prefs), 'AP');
  assert.equal(letterOf('Anna Popescu', { ...prefs, letter: 'Z' }), 'Z');
});
