import { describe, expect, it } from 'vitest';
import {
  LEVEL_VIEWS,
  SEL_VIEWS,
  VIEWS,
  viewAllowsTool,
  type Tool,
  type View,
} from '@/features/plans/domain/plan-view-state.model';

const DRAWING_TOOLS: Tool[] = [
  'wall',
  'room',
  'door',
  'window',
  'pillar',
  'paint',
  'stairwell',
  'garden',
  'lines',
  'pipes',
  'ruler',
  'annotate',
];

describe('viewAllowsTool', () => {
  it.each(VIEWS)('lets the %s view use the select tool', (view) => {
    expect(viewAllowsTool(view, 'select')).toBe(true);
  });

  it.each(DRAWING_TOOLS)('lets the Plan view use the %s tool', (tool) => {
    expect(viewAllowsTool('plan', tool)).toBe(true);
  });

  it('keeps the Plan view from placing catalogue pieces', () => {
    expect(viewAllowsTool('plan', 'add:ektorp')).toBe(false);
  });

  it('lets the Furniture view place any catalogue piece and paint, and nothing else', () => {
    expect(viewAllowsTool('furniture', 'add:ektorp')).toBe(true);
    expect(viewAllowsTool('furniture', 'add:anything-at-all')).toBe(true);
    expect(viewAllowsTool('furniture', 'paint')).toBe(true);
    for (const tool of DRAWING_TOOLS.filter((t) => t !== 'paint'))
      expect(viewAllowsTool('furniture', tool)).toBe(false);
  });

  it.each<View>(['live', 'ha'])('lets the %s view use no tool but select', (view) => {
    for (const tool of [...DRAWING_TOOLS, 'add:ektorp'] as Tool[])
      expect(viewAllowsTool(view, tool)).toBe(false);
  });
});

describe('what each view selects', () => {
  it('selects nothing in the live view', () => {
    expect(SEL_VIEWS.live).toEqual([]);
  });

  it('selects the building parts in Plan mode, and only items in Furniture mode', () => {
    expect(SEL_VIEWS.plan).toEqual(
      expect.arrayContaining(['wall', 'room', 'opening', 'void', 'item', 'ground', 'path']),
    );
    expect(SEL_VIEWS.furniture).toEqual(['item']);
  });

  it('lets Home Assistant mode link items, rooms and openings, but not walls', () => {
    expect([...SEL_VIEWS.ha].sort()).toEqual(['item', 'opening', 'room']);
  });

  it('has an entry for every view', () => {
    expect(Object.keys(SEL_VIEWS).sort()).toEqual([...VIEWS].sort());
  });
});

describe('the lists of views', () => {
  it('names the four views and the three level views once each', () => {
    expect(VIEWS).toEqual(['live', 'plan', 'furniture', 'ha']);
    expect(LEVEL_VIEWS).toEqual(['all', 'upTo', 'only']);
  });
});
