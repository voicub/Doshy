// Health is the owner's, on the owner's dashboard, and nowhere else. These tests fail when a path that guests, the wall display, the mobile dashboards or an export use
// starts to import the health feature (by construction nothing there can show a reading), and when a list or a guest link would print one.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deviceCommands } from '@/features/devices/application/devices-commands.utils';
import { stateText } from '@/features/devices/domain/entity-suggest.utils';
import { guestPlan, guestStates } from '@/features/guests/domain/guest-plan.utils';
import { HIDDEN_VALUE } from '@/features/health/domain/health-privacy.utils';
import { st } from '@test/features/health/health.fixture';

const ROOT = join(__dirname, '../../..');
const SRC = join(ROOT, 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}
const rel = (p: string) => p.slice(ROOT.length + 1).replaceAll('\\', '/');
const HEALTH_IMPORT = /['"]@\/features\/health\/(application|presentation)\//;

describe('who may import the health feature (application and presentation)', () => {
  const allowed = [
    'src/app/_shell/dashboard.tsx', // opens and mounts the panel
    'src/app/_shell/lazy-panels.tsx',
    'src/app/_shell/tools.registry.ts',
    'src/features/occupancy/presentation/occupancy-figures.tsx', // the activity glyph on a marker
    'src/features/occupancy/presentation/occupancy.sheet.tsx', // the glyph and a Health button in Who is where
    'src/features/presence/presentation/presence-avatar.tsx',
  ];

  it('only the owner dashboard shell, the person marker and Who is where reach it', () => {
    const users = files(SRC)
      .filter((f) => !rel(f).startsWith('src/features/health/'))
      .filter((f) => HEALTH_IMPORT.test(readFileSync(f, 'utf8')))
      .map(rel)
      .sort();
    expect(users).toEqual([...allowed].sort());
  });

  it('nothing a guest, the wall display, a mobile dashboard, a share, a snapshot or a plan export uses mentions the health feature at all', () => {
    const quiet = [
      'src/features/guests',
      'src/features/wall-display',
      'src/features/mobile',
      'src/features/sharing',
      'src/features/snapshots',
      'src/features/offline',
      'src/features/offline-cache',
      'src/app/_shell/guest-page.tsx',
      'src/app/_shell/guest-scene.tsx',
      'src/app/_shell/embed-dashboard.tsx',
      'src/app/_shell/wall-display.tsx',
      'src/app/_shell/wall-slides.tsx',
      'src/app/_shell/mobile-viewer.tsx',
      'src/app/_shell/mobile-panels.tsx',
      'src/app/view',
      'src/features/plans/application/plan-file.service.ts',
      'src/features/plans/domain',
    ];
    const hits = files(SRC)
      .filter((f) => quiet.some((q) => rel(f) === q || rel(f).startsWith(`${q}/`)))
      .filter((f) => /features\/health\//.test(readFileSync(f, 'utf8')))
      .map(rel);
    // the guest link drops health entities through the one pure check, and only that
    expect(hits).toEqual(['src/features/guests/domain/guest-plan.utils.ts']);
  });

  it('the screensaver and the wall display close the panel', () => {
    const panel = readFileSync(join(SRC, 'features/health/presentation/health.sheet.tsx'), 'utf8');
    expect(panel).toMatch(/useDisplay\(\(s\) => s\.idle\)/);
    expect(panel).toMatch(/healthAllowed\(/);
  });

  it('health code never logs and never writes to Home Assistant', () => {
    for (const f of files(join(SRC, 'features/health'))) {
      const text = readFileSync(f, 'utf8');
      expect(text, rel(f)).not.toMatch(/console\.(log|info|debug|warn|error|trace)/);
      expect(text, rel(f)).not.toMatch(/callService|\/api\/ha\/service|method: 'POST'/);
      expect(text, rel(f)).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    }
  });
});

describe('a health reading is never printed by a list, the palette or a guest link', () => {
  const steps = st('sensor.voicus_iphone_health_steps', '4200', { unit_of_measurement: 'steps' });

  it('entity pickers and the entity browser say "health data" instead of the value', () => {
    expect(stateText(steps)).toBe(HIDDEN_VALUE);
    expect(stateText(st('sensor.kitchen_temperature', '21.5', { unit_of_measurement: '°C' }))).toBe(
      '21.5 °C',
    );
  });

  it('the palette rows of a linked sensor carry no value', () => {
    const plan = { items: [{ id: 'i', kind: 'lamp', entity: steps.entity_id }] } as never;
    const rows = deviceCommands(plan, { [steps.entity_id]: steps }, false, {
      onDevice: () => undefined,
      onTool: () => undefined,
    });
    const cards = deviceCommands(plan, { [steps.entity_id]: steps }, true, {
      onDevice: () => undefined,
      onTool: () => undefined,
    });
    for (const r of [...rows, ...cards])
      expect(JSON.stringify([r.label, r.meta, r.hay])).not.toContain('4200');
  });

  it('a guest link, even with live states, never carries a health entity or its value', () => {
    const raw = {
      rooms: [{ id: 'r', name: 'Hall', x: 0, y: 0, w: 4, h: 4, floor: 'wood', color: '#fff' }],
      items: [
        { id: 'a', kind: 'lamp', x: 1, y: 1, rot: 0, entity: steps.entity_id },
        { id: 'b', kind: 'lamp', x: 2, y: 1, rot: 0, entity: 'light.hall' },
      ],
    };
    const g = guestPlan(raw, { location: false, live: true });
    expect([...g.entities.values()]).toEqual(['light.hall']);
    const text = JSON.stringify(g.plan);
    expect(text).not.toContain('steps');
    expect(text).not.toContain('voicus');
    const live = guestStates(g.entities, [steps, st('light.hall', 'on')]);
    expect(JSON.stringify(live)).not.toContain('4200');
  });
});
