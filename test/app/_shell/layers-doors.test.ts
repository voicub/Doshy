import { describe, expect, it, vi } from 'vitest';
import '@/app/_shell/tools.registry';
import { useToolRegistry } from '@/features/tools/application/tool-registry.store';
import { toolsCommandProvider } from '@/features/tools/application/tools-commands.utils';
import { groupTools, searchTools } from '@/features/tools/application/tool-select.utils';
import type { ToolEnv } from '@/features/tools/application/tool.model';
import type { PaletteContext } from '@/features/commands/domain/command.model';

vi.mock('@/core/di/container', () => {
  const inert: unknown = new Proxy(() => undefined, { get: () => inert, apply: () => inert });
  return { getInjection: () => inert, registerModule: () => undefined };
});

const tools = () => useToolRegistry.getState().tools;
const byId = (id: string) => tools().find((t) => t.id === id);
const env = (view: ToolEnv['view'], compact: boolean): ToolEnv => ({
  view,
  compact,
  kiosk: false,
  hasTv: false,
});
const inSheet = (id: string, e: ToolEnv) =>
  groupTools(tools(), e).some((g) => g.tools.some((t) => t.id === id));

describe('one door to the layers, time and events of the Live view', () => {
  it('has one Layers tile in Live on both layouts and none in the editing modes', () => {
    for (const compact of [false, true]) {
      expect(inSheet('layers', env('live', compact))).toBe(true);
      expect(inSheet('layers', env('plan', compact))).toBe(false);
      expect(inSheet('layers', env('furniture', compact))).toBe(false);
    }
  });

  it('keeps History and Events as palette rows only: no tile in the Tools sheet, no pin, no sheet search hit', () => {
    for (const id of ['history', 'events']) {
      const t = byId(id)!;
      expect(t.tile).toBe(false);
      for (const compact of [false, true]) {
        expect(inSheet(id, env('live', compact))).toBe(false);
        expect(searchTools(tools(), t.label, env('live', compact)).map((x) => x.id)).not.toContain(
          id,
        );
      }
    }
    const rows = toolsCommandProvider.blocks({ handlers: {} } as unknown as PaletteContext)[0].rows;
    expect(rows.map((r) => r.id)).toEqual(
      expect.arrayContaining(['act:layers', 'act:history', 'act:events']),
    );
  });

  it('finds the Layers tile when searching for history, events, heat or Wi-Fi in the sheet', () => {
    for (const q of ['history', 'events', 'replay', 'heat', 'wifi', 'overheating'])
      expect(searchTools(tools(), q, env('live', false)).map((t) => t.id)).toContain('layers');
  });

  it('still shows the Y key on History', () => {
    expect(byId('history')?.hotkey).toBe('Y');
  });
});
