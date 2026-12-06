import { describe, expect, it, vi } from 'vitest';
import { TIER_ORDER } from '@/core/lib/quality.store';
import { STATUS_PALETTES, THEME_CHOICES } from '@/core/lib/theme.utils';
import { ALERT_MODES } from '@/features/alerts/domain/alerts.utils';
import type { PaletteContext } from '@/features/commands/domain/command.model';
import { buildCommandRows } from '@/features/commands/domain/command-rank.utils';
import { HEAT_METRICS } from '@/features/live/domain/heatmap.utils';
import { TIME_CHOICES, WEATHER_CHOICES } from '@/features/sky/application/sky-controls.utils';
import { HOLIDAY_IDS, SEASONS } from '@/features/vegetation/domain/season.utils';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_PROVIDERS } from '@/app/_shell/command-providers.registry';
import { useToolRegistry } from '@/features/tools/application/tool-registry.store';
import '@/app/_shell/tools.registry';

// Every store resolves its repositories when it loads; the rows never call them, so an inert stand-in is enough here.
vi.mock('@/core/di/container', () => {
  const inert: unknown = new Proxy(() => undefined, { get: () => inert, apply: () => inert });
  return { getInjection: () => inert, registerModule: () => undefined };
});

/** The tool rows are one block (slot 15), in registry order: one `act:<id>` per tool the palette lists. */
const TOOL_IDS = useToolRegistry
  .getState()
  .tools.filter((t) => t.palette !== false)
  .map((t) => `act:${t.id}`);

/** The order the palette had when one file built the whole list (equal scores rank by it), for an empty plan with one level in Live mode. */
const FULL_LIST = [
  'plans:new',
  'plans:manage',
  'plans:homes',
  'act:ask',
  'act:automations',
  'act:arrival',
  'act:departure',
  'act:snapshot',
  'act:video',
  'act:link',
  'act:pack',
  ...THEME_CHOICES.map((c) => `act:theme:${c}`),
  ...STATUS_PALETTES.map((p) => `act:status:${p}`),
  'act:live',
  'act:mode:plan',
  'act:mode:furniture',
  'act:mode:ha',
  ...TIME_CHOICES.map((t) => `act:time:${t}`),
  ...WEATHER_CHOICES.map((w) => `act:weather:${w}`),
  ...['auto', ...SEASONS].map((s) => `act:season:${s}`),
  ...['auto', 'none', ...HOLIDAY_IDS].map((h) => `act:holiday:${h}`),
  'act:env:studio',
  'act:env:garden',
  'act:cutaway',
  'act:cinema',
  'act:export',
  ...TOOL_IDS,
  ...['off', 'heat', 'humidity', 'presence', 'power', 'pipes'].map((l) => `act:layer:${l}`),
  ...[...HEAT_METRICS, 'off'].map((m) => `act:heat:${m}`),
  'act:building',
  'act:lines:road',
  'act:lines:walkway',
  'act:lines:fence',
  'act:lines:lights',
  'act:site',
  'act:trace',
  'act:measure',
  'act:notes',
  'act:pipes',
  'act:export-all',
  'act:import-all',
  'act:lighting',
  'act:people',
  ...['auto', ...TIER_ORDER].map((c) => `act:graphics:${c}`),
  'act:alerts:ack',
  ...ALERT_MODES.map((m) => `act:alerts:${m}`),
  'act:energy-sources',
  'act:cards',
  'mobile:list',
  'mobile:new',
];

describe('COMMAND_PROVIDERS', () => {
  it('keeps every row the palette always had, in the order it always had (new rows may be added between them)', () => {
    const ids = buildCommandRows(COMMAND_PROVIDERS, makePaletteContext()).map((r) => r.id);
    const kept = ids.filter((id) => FULL_LIST.includes(id));
    expect(kept).toEqual(FULL_LIST);
  });

  it('keeps the row ids unique', () => {
    const ids = buildCommandRows(COMMAND_PROVIDERS, makePaletteContext()).map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('lists only the plans to switch to when the palette is narrowed to plans', () => {
    const plans = [{ id: 7, name: 'Cabin', description: '' }] as unknown as PaletteContext['plans'];
    const rows = buildCommandRows(
      COMMAND_PROVIDERS,
      makePaletteContext({ mode: 'plans', plans, activePlanId: 7 }),
    );
    expect(rows.map((r) => [r.id, r.meta])).toEqual([['plan:7', 'Shown now']]);
  });

  it('lists only the device cards when narrowed to cards, and nothing in ask mode', () => {
    expect(buildCommandRows(COMMAND_PROVIDERS, makePaletteContext({ mode: 'cards' }))).toEqual([]);
    expect(buildCommandRows(COMMAND_PROVIDERS, makePaletteContext({ mode: 'ask' }))).toEqual([]);
  });
});
