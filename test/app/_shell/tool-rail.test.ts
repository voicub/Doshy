import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import '@/app/_shell/tools.registry';
import { PLAN_TOOLS } from '@/features/plan-editor/application/plan-tools.constants';
import {
  PLAN_MENU,
  RAIL_GROUPS,
  activeItem,
  railMode,
  shownItem,
  unplacedPlanTools,
  type RailMode,
  type RailState,
} from '@/features/plan-editor/application/rail-groups.utils';
import { useToolRegistry } from '@/features/tools/application/tool-registry.store';
import { modesOf } from '@/features/tools/application/tool-select.utils';

// Every store resolves its repositories when it loads; the registry never calls them, so an inert stand-in is enough here.
vi.mock('@/core/di/container', () => {
  const inert: unknown = new Proxy(() => undefined, { get: () => inert, apply: () => inert });
  return { getInjection: () => inert, registerModule: () => undefined };
});

const tools = () => useToolRegistry.getState().tools;
const byId = (id: string) => tools().find((t) => t.id === id);
const read = (path: string) => readFileSync(path, 'utf8');

/** Where each control of the old edit strip (the strip of the compact layouts before phase 5, by its accessible name) went. `rail`: a registry tool in a rail group of that mode. `menu`: the Plan menu. `context`: the context bar. `history`: the undo and redo buttons. */
type Where =
  { rail: string } | { menu: string } | { context: string } | { history: 'Undo' | 'Redo' };
const OLD: { mode: RailMode; label: string; now: Where }[] = [
  ...PLAN_TOOLS.map((t) => ({
    mode: 'plan' as const,
    label: t.label,
    now: { rail: `draw-${t.tool}` },
  })),
  { mode: 'plan', label: 'Building and levels', now: { menu: 'building' } },
  { mode: 'plan', label: 'Surroundings', now: { menu: 'site' } },
  { mode: 'plan', label: 'Sunlight', now: { menu: 'daylight' } },
  { mode: 'plan', label: 'Trace image', now: { menu: 'trace' } },
  { mode: 'plan', label: 'Sync from Home Assistant', now: { menu: 'twin-sync' } },
  { mode: 'plan', label: 'Templates', now: { menu: 'templates' } },
  { mode: 'plan', label: 'Export plan', now: { menu: 'export-plan' } },
  { mode: 'plan', label: 'Import plan', now: { menu: 'import-plan' } },
  { mode: 'plan', label: 'Reset to starter', now: { menu: 'reset-plan' } },
  { mode: 'plan', label: 'Done', now: { context: 'Done' } },
  { mode: 'furniture', label: 'Select and move', now: { rail: 'furniture-select' } },
  { mode: 'furniture', label: 'Catalog', now: { rail: 'catalog' } },
  { mode: 'furniture', label: 'Paint', now: { rail: 'furniture-paint' } },
  { mode: 'furniture', label: 'Pick through', now: { rail: 'pick-through' } },
  { mode: 'furniture', label: 'Separate built-in parts', now: { rail: 'separate-parts' } },
  { mode: 'furniture', label: 'Duplicate (quick toolbar)', now: { rail: 'duplicate' } },
  { mode: 'furniture', label: 'Rotate (quick toolbar)', now: { rail: 'rotate' } },
  { mode: 'furniture', label: 'Lock (quick toolbar)', now: { rail: 'lock' } },
  { mode: 'furniture', label: 'Delete (quick toolbar)', now: { rail: 'delete' } },
  { mode: 'furniture', label: 'Cancel placing', now: { context: 'Cancel' } },
  { mode: 'furniture', label: 'Turn while placing', now: { context: 'Turn' } },
  { mode: 'furniture', label: 'Place', now: { context: 'Place' } },
  {
    mode: 'furniture',
    label: 'Quick buttons of the selected piece',
    now: { context: 'QuickToolbar' },
  },
  { mode: 'ha', label: 'Entities', now: { rail: 'entities' } },
  { mode: 'ha', label: 'Map areas to rooms', now: { rail: 'areas' } },
  { mode: 'ha', label: 'Sync from Home Assistant', now: { rail: 'twin-sync' } },
  { mode: 'ha', label: 'Connect energy', now: { rail: 'connect-energy' } },
  ...(['plan', 'furniture', 'ha'] as const).flatMap((mode) => [
    { mode, label: 'Undo', now: { history: 'Undo' as const } },
    { mode, label: 'Redo', now: { history: 'Redo' as const } },
  ]),
  ...(['plan', 'furniture'] as const).map((mode) => ({
    mode,
    label: 'Edit (the inspector sheet)',
    now: { context: 'Edit' } as Where,
  })),
];

describe('the tool rail groups', () => {
  it('has a rail for Plan, Furniture and Link, and none for Live', () => {
    expect(railMode('plan')).toBe('plan');
    expect(railMode('furniture')).toBe('furniture');
    expect(railMode('ha')).toBe('ha');
    expect(railMode('live')).toBeNull();
  });

  it('puts the fifteen drawing tools of Plan mode in five groups, each tool once', () => {
    const groups = RAIL_GROUPS.plan;
    expect(groups.map((g) => g.label)).toEqual([
      'Select',
      'Build',
      'Surfaces',
      'Measure',
      'Systems',
    ]);
    const ids = groups.flatMap((g) => g.items.map((i) => i.id));
    expect(ids).toHaveLength(15);
    expect(new Set(ids).size).toBe(15);
    expect(unplacedPlanTools()).toEqual([]);
  });

  it('is six buttons in Plan mode: five tool groups and the Plan menu (twenty-four before)', () => {
    expect(RAIL_GROUPS.plan.length + 1).toBe(6);
    expect(PLAN_TOOLS.length + PLAN_MENU.flat().length).toBe(24);
  });

  it('names only tools that are registered, in the mode of their rail', () => {
    for (const [mode, groups] of Object.entries(RAIL_GROUPS))
      for (const g of groups)
        for (const i of g.items) {
          const t = byId(i.id);
          expect(t, `${mode}/${g.id}/${i.id} is not registered`).toBeDefined();
          expect(modesOf(t!), `${i.id} does not show in ${mode}`).toContain(mode);
        }
    for (const id of PLAN_MENU.flat()) {
      expect(byId(id), `${id} is not registered`).toBeDefined();
      expect(modesOf(byId(id)!)).toContain('plan');
    }
  });

  it('has unique group ids inside a mode', () => {
    for (const groups of Object.values(RAIL_GROUPS))
      expect(new Set(groups.map((g) => g.id)).size).toBe(groups.length);
  });
});

describe('no editor function lost: every control of the old edit strip is in the rail, the Plan menu or the context bar', () => {
  const rail = read('src/app/_shell/rail-buttons.tsx');
  const context = read('src/app/_shell/rail-context.tsx');

  for (const c of OLD) {
    it(`${c.mode}: ${c.label}`, () => {
      const w = c.now;
      if ('rail' in w) {
        const ids = RAIL_GROUPS[c.mode].flatMap((g) => g.items.map((i) => i.id));
        expect(ids).toContain(w.rail);
      } else if ('menu' in w) {
        expect(c.mode).toBe('plan');
        expect(PLAN_MENU.flat()).toContain(w.menu);
      } else if ('context' in w) {
        const label = w.context;
        expect(
          label === 'QuickToolbar'
            ? context.includes('<QuickToolbar docked')
            : context.includes(`label="${label}"`) || context.includes(`'${label}'`),
        ).toBe(true);
      } else {
        expect(rail).toContain(`label="${w.history}"`);
      }
    });
  }

  it('keeps every old control (the list has 15 drawing tools, 9 plan actions and the strip extras)', () => {
    expect(OLD.filter((c) => c.mode === 'plan' && 'rail' in c.now)).toHaveLength(15);
    expect(OLD.filter((c) => 'menu' in c.now)).toHaveLength(9);
  });
});

describe('which tool a group button shows', () => {
  const off: RailState = {
    tool: 'select',
    passThrough: false,
    catalog: false,
    browser: false,
    flow: false,
  };
  const build = RAIL_GROUPS.plan.find((g) => g.id === 'build')!;

  it('shows the tool that is on', () => {
    const s = { ...off, tool: 'door' };
    expect(activeItem(build, s)?.id).toBe('draw-door');
    expect(shownItem(build, s, { build: 'draw-wall' }).id).toBe('draw-door');
  });

  it('shows the tool used last when none is on, else the first', () => {
    expect(shownItem(build, off, { build: 'draw-window' }).id).toBe('draw-window');
    expect(shownItem(build, off, {}).id).toBe('draw-wall');
    expect(shownItem(build, off, { build: 'not-a-tool' }).id).toBe('draw-wall');
  });

  it('lights the Select group of Furniture only while the catalog is closed, and Catalog while a piece is being placed', () => {
    const select = RAIL_GROUPS.furniture.find((g) => g.id === 'select')!;
    const catalog = RAIL_GROUPS.furniture.find((g) => g.id === 'catalog')!;
    expect(activeItem(select, off)?.id).toBe('furniture-select');
    expect(activeItem(select, { ...off, catalog: true })).toBeUndefined();
    expect(activeItem(catalog, { ...off, tool: 'add:ektorp' })?.id).toBe('catalog');
    expect(activeItem(select, { ...off, passThrough: true })?.id).toBe('furniture-select');
  });
});
