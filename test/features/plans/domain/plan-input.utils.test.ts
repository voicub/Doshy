import { describe, expect, it } from 'vitest';
import {
  parsePlanBody,
  parseRestoreBody,
  parseVersionBody,
  planText,
} from '@/features/plans/domain/plan-input.utils';

const refused = (status: number) => expect.objectContaining({ status });
const plan = { walls: [{ id: 'w' }], openings: [], rooms: [], items: [] };

describe('planText', () => {
  it('embeds the stored plan text as is, so the reply is valid JSON of the same plan', () => {
    const text = planText({ rev: 3, updatedAt: 99, format: 15, json: JSON.stringify(plan) });
    expect(JSON.parse(text)).toEqual({ rev: 3, updatedAt: 99, format: 15, plan });
  });
});

describe('parsePlanBody', () => {
  it('returns what a save needs, with overwrite only for an explicit true', () => {
    const parsed = parsePlanBody({ plan, baseRev: 2, format: 15, overwrite: true });
    expect(parsed).toEqual({
      json: JSON.stringify(plan),
      summary: JSON.stringify({ items: 0, walls: 1, rooms: 0 }),
      baseRev: 2,
      format: 15,
      overwrite: true,
    });
    expect(parsePlanBody({ plan, baseRev: 0, format: 1, overwrite: 'yes' }).overwrite).toBe(false);
  });

  it.each([
    ['not an object', null],
    ['no plan', { baseRev: 0, format: 1 }],
    ['a plan missing a list', { plan: { walls: [] }, baseRev: 0, format: 1 }],
    ['no revision', { plan, format: 1 }],
    ['a negative revision', { plan, baseRev: -1, format: 1 }],
    ['a format over a million', { plan, baseRev: 0, format: 1_000_001 }],
  ])('refuses %s with 400', (_what, body) => {
    expect(() => parsePlanBody(body)).toThrow(refused(400));
  });
});

describe('parseVersionBody', () => {
  it('keeps the working plan when no plan is sent', () => {
    expect(parseVersionBody({ label: 'Before the move' })).toEqual({
      label: 'Before the move',
      plan: null,
    });
  });

  it('keeps the plan it is given with its format', () => {
    expect(parseVersionBody({ label: 'x', plan, format: 4 }).plan).toMatchObject({ format: 4 });
  });

  it('needs the format of a plan, and an object', () => {
    expect(() => parseVersionBody({ plan })).toThrow(refused(400));
    expect(() => parseVersionBody('x')).toThrow(refused(400));
  });
});

describe('parseRestoreBody', () => {
  it('reads the version id', () => expect(parseRestoreBody({ id: 9 })).toBe(9));

  it.each([null, {}, { id: '9' }, { id: -2 }])('refuses %j', (body) => {
    expect(() => parseRestoreBody(body)).toThrow(refused(400));
  });
});
