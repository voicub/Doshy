import { describe, expect, it } from 'vitest';
import {
  parseCreateBody,
  parseDashboardId,
  parseIdBody,
  parseOrderBody,
  parsePatchBody,
} from '@/features/plans/domain/dashboard-input.utils';
import { MAX_DASHBOARDS } from '@/features/plans/domain/plans.constants';

const refused = (status: number, code?: string) =>
  expect.objectContaining({ status, ...(code ? { code } : {}) });
const emptyPlan = { walls: [], openings: [], rooms: [], items: [] };

describe('parseDashboardId', () => {
  it('reads up to nine digits', () => {
    expect([parseDashboardId('7'), parseDashboardId('123456789')]).toEqual([7, 123456789]);
  });

  it.each(['', 'abc', '-1', '1.5', '1e3', '1234567890', ' 1'])('answers 404 for %j', (raw) => {
    expect(() => parseDashboardId(raw)).toThrow(refused(404, 'not_found'));
  });
});

describe('parseCreateBody', () => {
  it('cleans the identity of a new plan', () => {
    expect(
      parseCreateBody({
        name: '  Garden <b>house</b> ',
        icon: 'tree',
        color: '#ABCDEF',
        description: ' out  back ',
      }),
    ).toEqual({
      name: 'Garden b house /b',
      icon: 'tree',
      color: '#abcdef',
      description: 'out back',
      plan: null,
      fromId: null,
    });
  });

  it('carries the first working plan as text with its counts', () => {
    const plan = { ...emptyPlan, items: [{ id: 'a' }, { id: 'b' }] };
    expect(parseCreateBody({ name: 'Flat', plan, format: 15 }).plan).toEqual({
      json: JSON.stringify(plan),
      summary: JSON.stringify({ items: 2, walls: 0, rooms: 0 }),
      format: 15,
    });
  });

  it('copies another plan when it says which, without needing a name', () => {
    expect(parseCreateBody({ fromId: 3 })).toEqual({ plan: null, fromId: 3 });
    expect(parseCreateBody({ fromId: 3, name: 'Copy' })).toMatchObject({ name: 'Copy', fromId: 3 });
  });

  it('means the main home for null, an empty id and "main"', () => {
    for (const haConnection of [null, '', 'main'])
      expect(parseCreateBody({ name: 'A', haConnection }).haConnection).toBeNull();
  });

  it.each([
    ['not an object', 'x'],
    ['no name', {}],
    ['a blank name', { name: '  <> ' }],
    ['a name that is not text', { name: 5 }],
    ['an icon with capitals', { name: 'A', icon: 'Tree' }],
    ['a colour that is not hex', { name: 'A', color: 'red' }],
    ['a description that is not text', { name: 'A', description: 1 }],
    ['a plan without its format', { name: 'A', plan: emptyPlan }],
    ['a plan missing a list', { name: 'A', plan: { walls: [] }, format: 1 }],
    ['a fromId that is not a count', { fromId: -1 }],
    ['an unknown home', { name: 'A', haConnection: 'no such home!' }],
  ])('refuses %s with 400', (_what, body) => {
    expect(() => parseCreateBody(body)).toThrow(refused(400));
  });
});

describe('parsePatchBody', () => {
  it('keeps only what is sent', () => {
    expect(parsePatchBody({ name: ' New ' })).toEqual({ name: 'New' });
    expect(parsePatchBody({ color: '' })).toEqual({ color: '' });
  });

  it('refuses a body that changes nothing or is not an object', () => {
    expect(() => parsePatchBody({})).toThrow(refused(400));
    expect(() => parsePatchBody([])).toThrow(refused(400));
  });
});

describe('parseIdBody', () => {
  it('reads the plan id', () => expect(parseIdBody({ id: 4 })).toBe(4));

  it.each([null, {}, { id: '4' }, { id: -1 }, { id: 1.5 }])('refuses %j', (body) => {
    expect(() => parseIdBody(body)).toThrow(refused(400));
  });
});

describe('parseOrderBody', () => {
  it('keeps the order as sent', () =>
    expect(parseOrderBody({ ids: [3, 1, 2] })).toEqual([3, 1, 2]));

  it('accepts twice the plan limit and no more', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => i);
    expect(parseOrderBody({ ids: ids(MAX_DASHBOARDS * 2) })).toHaveLength(MAX_DASHBOARDS * 2);
    expect(() => parseOrderBody({ ids: ids(MAX_DASHBOARDS * 2 + 1) })).toThrow(refused(400));
  });

  it.each([null, {}, { ids: 'x' }, { ids: [1, '2'] }, { ids: [-1] }])('refuses %j', (body) => {
    expect(() => parseOrderBody(body)).toThrow(refused(400));
  });
});
