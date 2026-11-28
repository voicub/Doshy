import { describe, expect, it } from 'vitest';
import {
  parseMobileCreate,
  parseMobileId,
  parseMobilePatch,
  requireConfirm,
} from '@/features/mobile/domain/mobile-dashboard-input.utils';

const refused = (status: number) => expect.objectContaining({ status });

describe('parseMobileCreate', () => {
  it('defaults to a blank dashboard with no plan and the main home', () => {
    expect(parseMobileCreate({})).toEqual({ template: 'blank', planId: null, haConnection: null });
  });

  it('keeps a trimmed name, a template, a plan and a home id', () => {
    expect(
      parseMobileCreate({
        name: '  Phone  ',
        template: 'overview',
        planId: 3,
        haConnection: 'abcdef123456',
      }),
    ).toEqual({ name: 'Phone', template: 'overview', planId: 3, haConnection: 'abcdef123456' });
  });

  it('reads "main" and the empty string as the main home', () => {
    expect(parseMobileCreate({ haConnection: 'main' }).haConnection).toBeNull();
    expect(parseMobileCreate({ haConnection: '' }).haConnection).toBeNull();
  });

  it.each([
    ['not an object', 'x'],
    ['an unknown template', { template: 'nope' }],
    ['a blank name', { name: '  ' }],
    ['a plan that is not a positive whole number', { planId: 0 }],
    ['a home id that is not one', { haConnection: 'x' }],
  ])('refuses %s with a 400', (_what, body) => {
    expect(() => parseMobileCreate(body)).toThrow(refused(400));
  });
});

describe('parseMobilePatch', () => {
  it('returns the base revision and only what the body names, cleaned', () => {
    const { baseRev, patch } = parseMobilePatch({
      baseRev: 4,
      name: ' Phone <i> ',
      columns: 3,
      accent: 'pink',
      view: 'both',
      density: 'compact',
      layout: 'split',
      motion: 'calm',
      style: { padding: 20, glow: 2 },
      tabs: [{ id: 'a', name: 'A', icon: 'house', cards: [{ kind: 'lights' }, { kind: 'bogus' }] }],
    });

    expect(baseRev).toBe(4);
    expect(patch).toMatchObject({
      name: 'Phone i',
      columns: 3,
      accent: 'pink',
      view: 'both',
      density: 'compact',
      layout: 'split',
      motion: 'calm',
    });
    expect(patch.style).toMatchObject({ padding: 20, glow: 2 });
    expect(patch.tabs?.[0].cards.map((c) => c.kind)).toEqual(['lights']);
    expect(Object.keys(parseMobilePatch({ baseRev: 1, columns: 2 }).patch)).toEqual(['columns']);
  });

  it('accepts null to unlink the plan and the main home', () => {
    expect(parseMobilePatch({ baseRev: 1, planId: null, haConnection: null }).patch).toEqual({
      planId: null,
      haConnection: null,
    });
  });

  it.each([
    ['no body', null],
    ['no revision', {}],
    ['a negative revision', { baseRev: -1 }],
    ['a revision as text', { baseRev: '1' }],
    ['columns out of range', { baseRev: 1, columns: 9 }],
    ['an icon that is not allowed', { baseRev: 1, icon: 'Bad Icon' }],
    ['an unknown accent', { baseRev: 1, accent: 'red' }],
    ['an unknown view', { baseRev: 1, view: 'grid' }],
    ['tabs that are not a list', { baseRev: 1, tabs: 'x' }],
    ['no tabs at all', { baseRev: 1, tabs: [] }],
    ['tabs with nothing usable', { baseRev: 1, tabs: [null] }],
    ['an unknown layout', { baseRev: 1, layout: 'grid' }],
    ['an unknown motion', { baseRev: 1, motion: 'wild' }],
    ['a style that is a list', { baseRev: 1, style: [] }],
    ['a style that is null', { baseRev: 1, style: null }],
    ['a blank name', { baseRev: 1, name: '' }],
    ['a plan id of 0', { baseRev: 1, planId: 0 }],
    ['a home id that is not one', { baseRev: 1, haConnection: 'x' }],
  ])('refuses %s with a 400', (_what, body) => {
    expect(() => parseMobilePatch(body)).toThrow(refused(400));
  });
});

describe('requireConfirm', () => {
  it('lets only { confirm: true } through', () => {
    expect(() => requireConfirm({ confirm: true })).not.toThrow();
    expect(() => requireConfirm({})).toThrow(refused(400));
    expect(() => requireConfirm({ confirm: 'yes' })).toThrow(refused(400));
    expect(() => requireConfirm(null)).toThrow(refused(400));
  });
});

describe('parseMobileId', () => {
  it('reads up to ten digits without a leading zero', () => {
    expect(parseMobileId('7')).toBe(7);
    expect(parseMobileId('4294967295')).toBe(4294967295);
  });

  it.each(['0', '1x', '-1', '', '01', '12345678901'])('answers 404 for "%s"', (raw) => {
    expect(() => parseMobileId(raw)).toThrow(refused(404));
  });
});
