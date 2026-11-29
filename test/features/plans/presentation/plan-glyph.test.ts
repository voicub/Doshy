import { HouseIcon } from '@phosphor-icons/react';
import { describe, expect, it } from 'vitest';
import { PLAN_COLORS, PLAN_ICONS, PlanGlyph } from '@/features/plans/presentation/plan-glyph';

describe('plan icons and colours', () => {
  it('has unique icon keys, since the server stores the key', () => {
    const keys = PLAN_ICONS.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('offers the house first, which is also the fallback', () => {
    expect(PLAN_ICONS[0]).toMatchObject({ key: 'house', Icon: HouseIcon });
  });

  it('has unique colours that are all six digit hex', () => {
    const values = PLAN_COLORS.map((c) => c.value);
    expect(new Set(values).size).toBe(values.length);
    for (const v of values) expect(v).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('labels every choice', () => {
    for (const x of [...PLAN_ICONS, ...PLAN_COLORS]) expect(x.label.length).toBeGreaterThan(0);
  });
});

describe('PlanGlyph', () => {
  const glyph = (icon: string, color: string) => {
    const el = PlanGlyph({ icon, color });
    const child = (el.props as { children: { type: unknown } }).children;
    return { style: (el.props as { style?: { color: string } }).style, icon: child.type };
  };

  it('draws the icon of its key in the plan colour', () => {
    const { style, icon } = glyph('garden', '#4fe3a1');
    expect(icon).toBe(PLAN_ICONS.find((i) => i.key === 'garden')?.Icon);
    expect(style).toEqual({ color: '#4fe3a1' });
  });

  it('shows the house for an icon from a newer version', () => {
    expect(glyph('spaceship', '#4fe3a1').icon).toBe(HouseIcon);
  });

  it('keeps the inherited colour when there is none', () => {
    expect(glyph('house', '').style).toBeUndefined();
  });
});
