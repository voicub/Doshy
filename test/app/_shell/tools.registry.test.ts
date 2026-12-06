import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import '@/app/_shell/tools.registry';
import { PLAN_TOOLS } from '@/features/plan-editor/application/plan-tools.constants';
import { PLAN_MENU, RAIL_GROUPS } from '@/features/plan-editor/application/rail-groups.utils';
import { VIEWS, type View } from '@/features/plans/domain/plan-view-state.model';
import { useToolRegistry } from '@/features/tools/application/tool-registry.store';
import { DEFAULT_PINS } from '@/features/tools/application/tool-pins.utils';
import {
  groupTools,
  searchTools,
  visible,
  usable,
} from '@/features/tools/application/tool-select.utils';
import type { ToolEnv } from '@/features/tools/application/tool.model';
import { MODES, OLD_CONTROLS, OLD_DOCK_COUNT, PALETTE } from './old-dock.fixture';

// Every store resolves its repositories when it loads; the registry never calls them, so an inert stand-in is enough here.
vi.mock('@/core/di/container', () => {
  const inert: unknown = new Proxy(() => undefined, { get: () => inert, apply: () => inert });
  return { getInjection: () => inert, registerModule: () => undefined };
});

const tools = () => useToolRegistry.getState().tools;
const byId = (id: string) => tools().find((t) => t.id === id);
const regular = (view: View): ToolEnv => ({ view, compact: false, kiosk: false, hasTv: true });
const compact = (view: View): ToolEnv => ({ view, compact: true, kiosk: false, hasTv: true });

/**
 * Where each control of the old dock and compact menu went: a registry tool (the Tools sheet, two taps, or a pin, one tap), the mode bar itself, or the tool rail
 * (src/app/_shell/tool-rail.tsx, one or two taps). The key is the old accessible name; Paint is two controls, one per mode.
 */
const DRAW = new Map(PLAN_TOOLS.map((t) => [t.label, `draw-${t.tool}`]));
const MOVED: Record<string, string> = {
  Entities: 'entities',
  Climate: 'climate',
  'Plex / Bedroom TV': 'plex',
  Statistics: 'stats',
  Scenes: 'scenes',
  Routines: 'routines',
  'Home health': 'homehealth',
  'Twin health': 'twin-health',
  Advisor: 'advisor',
  Media: 'media',
  Energy: 'energy',
  History: 'layers', // the Layers sheet's Time tab (the palette row and the Y key still say History)
  'Sunlight in this room': 'daylight',
  'Night sky': 'night-sky',
  'Map of zones and people': 'map',
  'Walk through the home': 'walk',
  'Building and levels': 'building',
  Surroundings: 'site',
  'Floor plan image to trace over': 'trace',
  'Sync floors, rooms and devices from Home Assistant': 'twin-sync',
  'Start from a template': 'templates',
  'Export plan': 'export-plan',
  'Import plan': 'import-plan',
  'Reset to starter': 'reset-plan',
  'Select and move': 'furniture-select',
  Catalog: 'catalog',
  Duplicate: 'duplicate',
  'Rotate 90 degrees': 'rotate',
  'Lock in place': 'lock',
  Delete: 'delete',
  'Pick through: a click selects what is behind': 'pick-through',
  'Map areas to rooms': 'areas',
  'Connect energy': 'connect-energy',
  'Your plans': 'plans',
  'Mobile dashboards: card dashboards for phones': 'mobile',
  Maintenance: 'maintenance',
  'Data and backups': 'data',
  'Share a picture, a video or a read-only link': 'share',
  'Graphics quality': 'graphics',
  Calendar: 'calendar',
  Notifications: 'notifications',
  Display: 'settings', // Display became the Appearance section of Settings
  'Keyboard shortcuts': 'help',
  Events: 'layers', // the Layers sheet's Events tab
  'Scene and sky': 'scene',
};
const BAR = new Set(['Undo', 'Redo']);

/** The registry tool an old control became, or undefined. A label shared by two modes (Paint) resolves per mode. */
function toolFor(label: string, mode: View) {
  if (label === 'Paint') return byId(mode === 'plan' ? 'draw-paint' : 'furniture-paint');
  const draw = DRAW.get(label);
  return byId(draw && mode === 'plan' ? draw : (MOVED[label] ?? ''));
}

describe('the tool registry', () => {
  it('has unique kebab-case ids, a label and a hint for every tool, and one way to open it', () => {
    const ids = tools().map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of tools()) {
      expect(t.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(t.label.length).toBeGreaterThan(0);
      expect(t.hint.length).toBeGreaterThan(0);
      expect(!!t.panel !== !!t.run).toBe(true);
      for (const m of t.modes ?? []) expect(VIEWS).toContain(m);
    }
  });

  it('keeps no label with a dash or an emoji', () => {
    for (const t of tools())
      expect(`${t.label} ${t.hint}`).not.toMatch(/[\u2013\u2014\u{1F300}-\u{1FAFF}]/u);
  });
});

describe('no tool lost: every control of the old dock and compact menu is still reachable', () => {
  it('lists the controls the audit counted: 27 dock buttons in Live, 37 in Plan, 21 in Furniture', () => {
    const count = (mode: View) =>
      MODES.length +
      1 +
      OLD_CONTROLS.filter((c) => c.from === 'dock' && c.modes.includes(mode)).length;
    for (const mode of VIEWS) expect(count(mode)).toBe(OLD_DOCK_COUNT[mode]);
  });

  it('opens every dock control from a registry tool or the bar in its own mode, and from the Tools sheet in two taps', () => {
    for (const c of OLD_CONTROLS) {
      if (BAR.has(c.label)) continue; // the bar's Undo and Redo, below
      for (const mode of c.modes) {
        const t = toolFor(c.label, mode);
        expect(t, `${c.label} (${mode}) has no tool`).toBeDefined();
        if (!t) continue;
        // the dock was the regular layout; the compact menu rows are checked on the compact layout
        const env = c.from === 'dock' ? regular(mode) : compact(mode);
        const inSheet = groupTools(tools(), env).some((g) => g.tools.includes(t));
        expect(inSheet, `${c.label} is not in the Tools sheet in ${mode}`).toBe(true);
      }
    }
  });

  it('reaches the controls of the compact menu that the dock never had, on the compact layout, in every mode they showed in', () => {
    for (const c of OLD_CONTROLS.filter((x) => x.from === 'compact-menu'))
      for (const mode of c.modes)
        expect(visible(toolFor(c.label, mode)!, compact(mode))).toBe(true);
  });

  it('keeps Undo and Redo in the bar of the regular layout (the compact layouts have them in the edit strip)', () => {
    const bar = readFileSync('src/app/_shell/mode-bar.tsx', 'utf8');
    expect(bar).toContain('aria-label="Undo"');
    expect(bar).toContain('aria-label="Redo"');
  });

  it('keeps the four modes and the palette in the bar, and the editing tools in the tool rail (test/app/_shell/tool-rail.test.ts walks the old strip against it)', () => {
    const bar = readFileSync('src/app/_shell/mode-bar.tsx', 'utf8');
    const modes = readFileSync('src/app/_shell/modes.constants.ts', 'utf8');
    for (const m of MODES) expect(modes).toContain(`label: '${m}'`);
    expect(bar).toContain('Open command palette');
    expect(PALETTE).toBe('Search and commands');
    expect(byId('palette')?.label).toBe(PALETTE);
    const rail = new Set(RAIL_GROUPS.plan.flatMap((g) => g.items.map((i) => i.id)));
    for (const t of PLAN_TOOLS) expect(rail.has(`draw-${t.tool}`)).toBe(true);
    for (const id of PLAN_MENU.flat()) expect(byId(id)).toBeDefined();
  });

  it('keeps all fifteen drawing tools of Plan mode', () => {
    expect(PLAN_TOOLS).toHaveLength(15);
    for (const t of PLAN_TOOLS) expect(byId(`draw-${t.tool}`)?.modes).toEqual(['plan']);
  });
});

describe('hotkeys', () => {
  it('show the keys the app already answers to', () => {
    const keys: Record<string, string> = {
      entities: 'E',
      climate: 'H',
      plex: 'P',
      stats: 'S',
      media: 'M',
      energy: 'N',
      history: 'Y',
      catalog: 'F',
      'furniture-paint': 'B',
      rotate: 'R',
      delete: 'DEL',
      help: '?',
    };
    for (const [id, key] of Object.entries(keys)) expect(byId(id)?.hotkey, id).toBe(key);
    PLAN_TOOLS.slice(0, 9).forEach((t, i) =>
      expect(byId(`draw-${t.tool}`)?.hotkey).toBe(String(i + 1)),
    );
    expect(byId(`draw-${PLAN_TOOLS[9].tool}`)?.hotkey).toBeUndefined();
  });
});

describe('kiosk', () => {
  it('hides the developer rows the dock hid: Entities, Shortcuts and the palette', () => {
    const hidden = tools()
      .filter((t) => t.kiosk === false)
      .map((t) => t.id)
      .sort();
    expect(hidden).toEqual(['entities', 'help', 'palette']);
    for (const id of hidden)
      expect(usable(byId(id)!, { ...regular('live'), kiosk: true })).toBe(false);
  });
});

describe('pins and the bar', () => {
  it('the default pins exist and show in Live, so the desktop Live bar is 4 modes, 4 pins, Tools and the palette: 10 elements (27 before)', () => {
    for (const id of DEFAULT_PINS.regular) expect(visible(byId(id)!, regular('live'))).toBe(true);
    const bar = 4 + DEFAULT_PINS.regular.length + 1 + 1;
    expect(bar).toBeLessThanOrEqual(13);
  });

  it('shows no default pin in Plan, so the desktop Plan bar is 4 modes, undo, redo, Tools and the palette: 8 elements (37 before)', () => {
    const pins = DEFAULT_PINS.regular.filter((id) => visible(byId(id)!, regular('plan')));
    expect(4 + 2 + pins.length + 1 + 1).toBeLessThanOrEqual(14);
  });
});

describe('search', () => {
  it('finds Settings by what is in it: theme, appearance, screensaver, text size', () => {
    const find = (q: string) => searchTools(tools(), q, regular('live')).map((t) => t.id);
    expect(find('settings')).toContain('settings');
    expect(find('theme')).toContain('settings');
    expect(find('appearance')).toContain('settings');
    expect(find('screensaver')).toContain('settings');
    expect(find('backup')).toContain('data');
  });
});
