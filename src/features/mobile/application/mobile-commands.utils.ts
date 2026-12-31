import type { MobileSummary } from '@/features/mobile/domain/mobile-dashboard.model';
import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { retainMobileDashboards, useMobile } from './mobile-dashboards.store';
import { useMobileConfigUi } from './mobile-config-ui.store';

/** The palette's rows for mobile dashboards: the list, a new one, and "Edit ..." for each dashboard (a name needs no extra step, the editor opens on it). */
export function mobileCommands(list: readonly MobileSummary[] | null): Cmd[] {
  const show = useMobileConfigUi.getState().show;
  const out: Cmd[] = [
    {
      id: 'mobile:list',
      group: 'Actions',
      label: 'Mobile dashboards',
      hay: 'Mobile dashboards phone cards configurator',
      meta: 'Card dashboards for phones',
      run: () => show(),
    },
    {
      id: 'mobile:new',
      group: 'Actions',
      label: 'New mobile dashboard',
      hay: 'New mobile dashboard phone cards create',
      meta: 'From a template or blank',
      run: () => show({ do: 'new' }),
    },
  ];
  for (const d of list ?? []) {
    out.push({
      id: `mobile:edit:${d.id}`,
      group: 'Actions',
      label: `Edit mobile dashboard: ${d.name}`,
      hay: `Edit mobile dashboard ${d.name} phone cards`,
      meta: `${d.cards} ${d.cards === 1 ? 'card' : 'cards'}`,
      run: () => show({ do: 'edit', id: d.id }),
    });
  }
  return out;
}

/** The mobile dashboards in the palette. The list is loaded when the palette mounts (it is mounted only while open, so the rows are fresh each time). */
export const mobileCommandProvider: ICommandProvider = {
  blocks: () => [{ slot: COMMAND_SLOT.mobile, rows: mobileCommands(useMobile.getState().list) }],
  watch: (notify) => {
    const release = retainMobileDashboards();
    const stop = useMobile.subscribe((state, prev) => {
      if (state.list !== prev.list) notify();
    });
    return () => {
      stop();
      release();
    };
  },
};
