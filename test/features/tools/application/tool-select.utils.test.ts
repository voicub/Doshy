import { describe, expect, it } from 'vitest';
import type { ToolDef, ToolEnv, ToolIcon } from '@/features/tools/application/tool.model';
import {
  groupTools,
  nextFocus,
  searchTools,
  usable,
  visible,
  type Box,
} from '@/features/tools/application/tool-select.utils';

const icon: ToolIcon = () => null;
const tool = (t: Partial<ToolDef> & Pick<ToolDef, 'id' | 'label'>): ToolDef => ({
  hint: '',
  icon,
  group: 'home',
  ...t,
});
const env = (e: Partial<ToolEnv> = {}): ToolEnv => ({
  view: 'live',
  compact: false,
  kiosk: false,
  hasTv: false,
  ...e,
});

describe('usable and visible', () => {
  it('shows a tool in every mode when it names none', () => {
    const t = tool({ id: 'a', label: 'A' });
    for (const view of ['live', 'plan', 'furniture', 'ha'] as const)
      expect(visible(t, env({ view }))).toBe(true);
  });

  it('shows a tool only in the modes it names', () => {
    const t = tool({ id: 'a', label: 'A', modes: ['live', 'ha'] });
    expect(visible(t, env({ view: 'ha' }))).toBe(true);
    expect(visible(t, env({ view: 'plan' }))).toBe(false);
  });

  it('hides the developer rows in kiosk mode only', () => {
    const t = tool({ id: 'a', label: 'A', kiosk: false });
    expect(usable(t, env({ kiosk: true }))).toBe(false);
    expect(usable(t, env({ kiosk: false }))).toBe(true);
    expect(usable(tool({ id: 'b', label: 'B' }), env({ kiosk: true }))).toBe(true);
  });

  it('needs a TV for the TV tool and its layout for a layout tool', () => {
    expect(usable(tool({ id: 'tv', label: 'TV', needs: 'tv' }), env({ hasTv: false }))).toBe(false);
    expect(usable(tool({ id: 'tv', label: 'TV', needs: 'tv' }), env({ hasTv: true }))).toBe(true);
    const compactOnly = tool({ id: 's', label: 'S', needs: 'compact' });
    expect(usable(compactOnly, env({ compact: true }))).toBe(true);
    expect(usable(compactOnly, env({ compact: false }))).toBe(false);
    const regularOnly = tool({ id: 'r', label: 'R', needs: 'regular' });
    expect(usable(regularOnly, env({ compact: false }))).toBe(true);
    expect(usable(regularOnly, env({ compact: true }))).toBe(false);
  });
});

describe('groupTools', () => {
  it('lists the visible tools by group in group order and drops empty groups', () => {
    const tools = [
      tool({ id: 'm', label: 'M', group: 'manage' }),
      tool({ id: 'h', label: 'H', group: 'home' }),
      tool({ id: 'h2', label: 'H2', group: 'home', modes: ['plan'] }),
    ];
    expect(groupTools(tools, env()).map((g) => [g.group, g.tools.map((t) => t.id)])).toEqual([
      ['home', ['h']],
      ['manage', ['m']],
    ]);
  });
});

describe('searchTools', () => {
  const tools = [
    tool({ id: 'stats', label: 'Statistics', hint: 'Charts of power', keywords: 'graphs' }),
    tool({ id: 'energy', label: 'Energy', hint: 'Solar and the statistics of use' }),
    tool({ id: 'plan', label: 'Plans', hint: 'Switch', modes: ['plan'] }),
    tool({ id: 'dev', label: 'Entities', hint: 'All entities', kiosk: false }),
  ];

  it('finds nothing for an empty query', () => {
    expect(searchTools(tools, '  ', env())).toEqual([]);
  });

  it('ranks a label that starts with the query above a hint match, and needs every word', () => {
    expect(searchTools(tools, 'stat', env()).map((t) => t.id)).toEqual(['stats', 'energy']);
    expect(searchTools(tools, 'stat charts', env()).map((t) => t.id)).toEqual(['stats']);
  });

  it('searches the keywords and every mode, as the palette does', () => {
    expect(searchTools(tools, 'graphs', env()).map((t) => t.id)).toEqual(['stats']);
    expect(searchTools(tools, 'plans', env({ view: 'live' })).map((t) => t.id)).toEqual(['plan']);
  });

  it('leaves out the developer rows in kiosk mode', () => {
    expect(searchTools(tools, 'entities', env({ kiosk: true }))).toEqual([]);
  });
});

describe('nextFocus', () => {
  // two rows of three tiles, 100 wide, 50 tall
  const grid: Box[] = Array.from({ length: 6 }, (_, i) => ({
    left: (i % 3) * 100,
    right: (i % 3) * 100 + 100,
    top: Math.floor(i / 3) * 50,
    bottom: Math.floor(i / 3) * 50 + 50,
  }));

  it('moves sideways in reading order and stops at the ends', () => {
    expect(nextFocus(grid, 1, 'ArrowRight')).toBe(2);
    expect(nextFocus(grid, 2, 'ArrowRight')).toBe(3);
    expect(nextFocus(grid, 5, 'ArrowRight')).toBe(5);
    expect(nextFocus(grid, 0, 'ArrowLeft')).toBe(0);
  });

  it('moves down and up to the tile of the next row nearest in x', () => {
    expect(nextFocus(grid, 1, 'ArrowDown')).toBe(4);
    expect(nextFocus(grid, 4, 'ArrowUp')).toBe(1);
    expect(nextFocus(grid, 4, 'ArrowDown')).toBe(4);
    expect(nextFocus(grid, 0, 'ArrowUp')).toBe(0);
  });

  it('skips to the first and last tile with Home and End', () => {
    expect(nextFocus(grid, 3, 'Home')).toBe(0);
    expect(nextFocus(grid, 3, 'End')).toBe(5);
  });

  it('goes to the nearest tile when the next row is shorter', () => {
    const uneven = [...grid.slice(0, 3), grid[3]];
    expect(nextFocus(uneven, 2, 'ArrowDown')).toBe(3);
  });
});
