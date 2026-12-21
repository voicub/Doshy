'use client';
import { HIDDEN_VALUE, isHealthEntity } from '@/features/health/domain/health-privacy.utils';
import { getInjection } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Cmd, PaletteHandlers } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IEverythingRepository } from '@/features/devices/domain/everything.repository.interface';
import { lightInfo, rgbCss } from '@/features/devices/domain/light.utils';
import { classifyState } from '@/features/devices/domain/entity-class.utils';
import {
  domainOf,
  isActive,
  TOGGLEABLE,
  type HAState,
} from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';

/** Every entity linked to furniture: lights and light-fixture switches, other toggleable appliances, and read-only sensors (or, with `cards`, one device-card entry each). */
export function deviceCommands(
  plan: Plan,
  states: Record<string, HAState>,
  cards: boolean,
  { onDevice, onTool }: Pick<PaletteHandlers, 'onDevice' | 'onTool'>,
): Cmd[] {
  const out: Cmd[] = [];
  const seen: Record<string, true> = {};
  for (const it of plan.items) {
    const id = it.entity;
    if (!id || seen[id] || !states[id]) continue;
    seen[id] = true;
    const st = states[id];
    const def = CATALOG[it.kind];
    const domain = domainOf(id);
    const name = st.attributes.friendly_name ?? id;
    const hay = `${name} ${id} ${def?.label ?? ''}`;
    if (cards) {
      out.push({
        id: `card:${id}`,
        group: 'Device cards',
        label: name,
        hay,
        meta: isHealthEntity(id) ? HIDDEN_VALUE : st.state,
        run: () => onDevice(id),
      });
      continue;
    }
    const card = () => onDevice(id);
    if (!TOGGLEABLE.includes(domain)) {
      const unit = st.attributes.unit_of_measurement;
      out.push({
        id: `ent:${id}`,
        group: 'Sensors',
        label: name,
        hay,
        meta: isHealthEntity(id) ? HIDDEN_VALUE : unit ? `${st.state} ${unit}` : st.state,
        run: card,
        card,
      });
      continue;
    }
    const isLight = classifyState(id, st, it.kind).cls === 'light';
    const info = lightInfo(st, def?.light?.color ?? '#ffc680');
    const on = isLight ? info.on : isActive(st);
    out.push({
      id: `ent:${id}`,
      group: isLight ? 'Lights' : 'Appliances',
      label: name,
      hay,
      meta: on ? 'On' : 'Off',
      on,
      color: isLight ? rgbCss(info.rgb) : '#5ad7ff',
      run:
        domain === 'climate' ? () => onTool('climate') : () => void useStore.getState().toggle(id),
      card,
    });
  }
  return out;
}

/** "Export everything (one file)". */
export function exportAllCommands(): Cmd[] {
  return [
    actionRow(
      'export-all',
      'Export everything (one file)',
      () => {
        const everything = getInjection<IEverythingRepository>(DEVICES_TYPES.EverythingRepository);
        void everything
          .buildEverything()
          .then(({ blob, name }) => everything.download(blob, name))
          .catch(() => undefined);
      },
      'Plan, settings, pieces, models',
    ),
  ];
}

/** The devices feature in the palette: the linked devices (narrowed: their device cards) and the export of everything. */
export const devicesCommandProvider: ICommandProvider = {
  modes: ['all', 'cards'],
  blocks: (ctx) => {
    const devices = {
      slot: COMMAND_SLOT.devices,
      rows: deviceCommands(ctx.plan, ctx.states, ctx.mode === 'cards', ctx.handlers),
    };
    return ctx.mode === 'cards'
      ? [devices]
      : [devices, { slot: COMMAND_SLOT.exportAll, rows: exportAllCommands() }];
  },
};
