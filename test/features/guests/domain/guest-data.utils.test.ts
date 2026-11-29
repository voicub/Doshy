import { describe, expect, it } from 'vitest';
import { parseGuestReply, parseGuestStates } from '@/features/guests/domain/guest-data.utils';

const PLAN = { walls: [], openings: [], rooms: [], items: [] };
const REPLY = { v: 1, name: 'Home', rev: 3, plan: PLAN };

describe('parseGuestReply', () => {
  it('reads a good answer and gives the options their defaults', () => {
    const got = parseGuestReply(REPLY);

    expect(got).toMatchObject({
      name: 'Home',
      rev: 3,
      live: false,
      location: false,
      environment: 'studio',
      cutaway: true,
      pieces: [],
      models: [],
    });
    expect(got?.plan).toBe(PLAN);
  });

  it('reads the options the owner turned on', () => {
    expect(
      parseGuestReply({
        ...REPLY,
        live: true,
        location: true,
        environment: 'garden',
        cutaway: false,
      }),
    ).toMatchObject({ live: true, location: true, environment: 'garden', cutaway: false });
  });

  it('is null for anything that is not an answer of this server', () => {
    for (const bad of [
      null,
      'x',
      {},
      { ...REPLY, v: 2 },
      { ...REPLY, name: 5 },
      { ...REPLY, rev: '3' },
      { ...REPLY, plan: null },
      { ...REPLY, plan: { ...PLAN, walls: 'no' } },
    ]) {
      expect(parseGuestReply(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('keeps only models with a safe id and a known kind', () => {
    const models = [
      { id: 'm_1', ext: 'gltf' },
      { id: 'm_2', ext: 'obj' },
      { id: '../x', ext: 'glb' },
      { id: 5 },
      'junk',
    ];

    expect(parseGuestReply({ ...REPLY, models })?.models).toEqual([
      { id: 'm_1', ext: 'gltf' },
      { id: 'm_2', ext: 'glb' },
    ]);
  });
});

describe('parseGuestStates', () => {
  it('turns the answer into the scene state map, keeping only the numbers, colour and unit it knows', () => {
    const got = parseGuestStates({
      states: {
        'light.g1': {
          entity_id: 'light.g1',
          state: 'on',
          attributes: {
            brightness: 180,
            rgb_color: [1, 2, 3],
            unit_of_measurement: '%',
            friendly_name: 'Lamp',
            temperature: 'hot',
          },
        },
      },
    });

    expect(got).toEqual({
      'light.g1': {
        entity_id: 'light.g1',
        state: 'on',
        attributes: { brightness: 180, rgb_color: [1, 2, 3], unit_of_measurement: '%' },
      },
    });
  });

  it('leaves out entries that are not well formed', () => {
    const got = parseGuestStates({
      states: {
        a: { entity_id: 'b', state: 'on', attributes: {} },
        c: { entity_id: 'c', state: 5, attributes: {} },
        d: { entity_id: 'd', state: 'on' },
        e: 'x',
      },
    });

    expect(got).toEqual({});
  });

  it('is empty for an answer without states', () => {
    expect(parseGuestStates(null)).toEqual({});
    expect(parseGuestStates({ states: 'x' })).toEqual({});
  });
});
