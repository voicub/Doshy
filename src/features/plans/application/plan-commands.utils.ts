'use client';
import type { Cmd, PaletteMode } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { canSeparate } from '@/features/plan-editor/domain/split-composite.utils';
import type { Dashboard } from '@/features/plans/domain/dashboard.model';
import { sortedLevels } from '@/features/plans/domain/levels.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { countsText } from '@/features/plans/domain/plan-labels.utils';
import type { View } from '@/features/plans/domain/plan-view-state.model';
import type { PlansIntent } from '@/features/plans/domain/plans-intent.model';
import { createPlan } from './active-plan.store';
import { exportPlan } from './plan-file.service';
import { copyPlanLink, goToPlan, say } from './plan-ui.store';
import { useStore } from './plans.store';

type Ctx = {
  list: Dashboard[] | null;
  activeId: number | null;
  onPlans: (intent?: PlansIntent) => void;
  showPlans: () => void;
};

const store = () => useStore.getState();
const goLive = () => store().setView('live');

/** "Switch plan..." narrows the palette to one row per plan; picking a row shows that plan. */
export function switchCommands(list: Dashboard[] | null, activeId: number | null): Cmd[] {
  return (list ?? []).map((d) => ({
    id: `plan:${d.id}`,
    group: 'Plans',
    label: d.name,
    hay: `switch plan ${d.name} ${d.description}`,
    meta: d.id === activeId ? 'Shown now' : countsText(d.summary),
    run: () => void goToPlan(d.id),
  }));
}

/** The plan actions of the palette. Rename and Delete open the plan manager on that plan (a name needs a form, a delete needs its question). */
export function planCommands({ list, activeId, onPlans, showPlans }: Ctx): Cmd[] {
  const out: Cmd[] = [];
  const act = (id: string, label: string, run: () => void, meta?: string, stay?: boolean) =>
    out.push({
      id: `plans:${id}`,
      group: 'Plans',
      label,
      hay: `${label} ${meta ?? ''} plan dashboard`,
      meta,
      run,
      stay,
    });
  if ((list?.length ?? 0) > 1)
    act('switch', 'Switch plan...', showPlans, 'Pick another plan', true);
  act('new', 'New plan', () => onPlans({ do: 'new' }), 'Blank, starter, copy or file');
  if (activeId !== null) {
    act(
      'duplicate',
      'Duplicate this plan',
      () =>
        void createPlan({ from: 'duplicate', sourceId: activeId }).then(
          (d) => say(`Copied as "${d.name}" and shown now.`),
          () => undefined, // a failure is shown by the plan messages
        ),
      'A copy to try things on',
    );
    act(
      'rename',
      'Rename this plan',
      () => onPlans({ do: 'edit', id: activeId }),
      'Name, icon, colour',
    );
    act(
      'delete',
      'Delete this plan',
      () => onPlans({ do: 'delete', id: activeId }),
      'Asks first, Undo right after',
    );
    act(
      'link',
      'Copy link to this plan',
      () => void copyPlanLink(activeId),
      'Opens this plan on any device',
    );
  }
  act('manage', 'Manage plans', () => onPlans(), 'All your plans');
  act(
    'homes',
    'Manage homes',
    () => onPlans({ do: 'homes' }),
    'Connect another Home Assistant, one per plan',
  );
  return out;
}

/** One "Focus <room>" row per room. */
export function roomCommands(plan: Plan): Cmd[] {
  return plan.rooms.map((r) => ({
    id: `room:${r.id}`,
    group: 'Rooms',
    label: `Focus ${r.name}`,
    hay: `focus room ${r.name}`,
    meta: 'Room',
    run: () => {
      goLive();
      store().setFocusRoom(r.id);
    },
  }));
}

/** The modes (Live, Plan, Furniture, Link) and, while a room is focused, its release. Link is still found by "home assistant". */
export function modeCommands(view: View, focusRoom: string | null): Cmd[] {
  const out = [actionRow('live', 'Mode: Live', goLive, view === 'live' ? 'Current' : undefined)];
  for (const [v, name, also] of [
    ['plan', 'Plan', ''],
    ['furniture', 'Furniture', ''],
    ['ha', 'Link', ' home assistant ha'],
  ] as const) {
    const row = actionRow(
      `mode:${v}`,
      `Mode: ${name}`,
      () => store().setView(v),
      view === v ? 'Current' : undefined,
    );
    out.push({ ...row, hay: row.hay + also });
  }
  if (focusRoom)
    out.push(actionRow('unfocus', 'Release room focus', () => store().setFocusRoom(null), 'Esc'));
  return out;
}

/** The environment, the cut-away, the cinema mode and the plan export. */
export function sceneCommands(): Cmd[] {
  return [
    ...(['studio', 'garden'] as const).map((e) =>
      actionRow(`env:${e}`, `Environment: ${e}`, () => store().setEnvironment(e)),
    ),
    actionRow('cutaway', 'Toggle cut-away (all walls / auto)', () =>
      store().setCutaway(!store().cutaway),
    ),
    actionRow(
      'cinema',
      'Cinema mode',
      () => {
        goLive();
        store().setCinema(true);
      },
      'C',
    ),
    actionRow('export', 'Export plan', () => exportPlan(store().plan)),
  ];
}

/** While the plan holds legacy composites (a kitchen unit with its sink built in, a sofa with its cushions): one row that separates every one of them (one undo step). */
export function separateCommands(plan: Plan): Cmd[] {
  const n = plan.items.filter((i) => canSeparate(i.kind)).length;
  if (!n) return [];
  return [
    actionRow(
      'separate-parts',
      'Separate built-in parts in this plan',
      () => store().separateAllParts(),
      `${n} ${n === 1 ? 'piece' : 'pieces'}`,
    ),
  ];
}

/** One "Level: <name>" row when the plan has several levels, and the building dialog. */
export function levelCommands(plan: Plan, onBuilding: () => void): Cmd[] {
  const out: Cmd[] = [];
  const levels = sortedLevels(plan);
  if (levels.length > 1)
    for (const l of levels)
      out.push(
        actionRow(
          `level:${l.id}`,
          `Level: ${l.name}`,
          () => store().setActiveLevel(l.id),
          `${l.elevation >= 0 ? '+' : '-'}${Math.abs(l.elevation).toFixed(2)} m`,
        ),
      );
  out.push(
    actionRow('building', 'Building and levels...', () => {
      store().setView('plan');
      onBuilding();
    }),
  );
  return out;
}

const MODES: readonly PaletteMode[] = ['all', 'plans'];

/** The plans feature in the palette: rooms, the plan actions (and, narrowed, the plans to switch to), the modes, the scene switches and the levels. */
export const plansCommandProvider: ICommandProvider = {
  modes: MODES,
  blocks: (ctx) => {
    const switching: Cmd[] = switchCommands(ctx.plans, ctx.activePlanId);
    if (ctx.mode === 'plans') return [{ slot: COMMAND_SLOT.plans, rows: switching }];
    return [
      { slot: COMMAND_SLOT.rooms, rows: roomCommands(ctx.plan) },
      {
        slot: COMMAND_SLOT.plans,
        rows: planCommands({
          list: ctx.plans,
          activeId: ctx.activePlanId,
          onPlans: ctx.handlers.onPlans,
          showPlans: () => ctx.narrow('plans'),
        }),
      },
      { slot: COMMAND_SLOT.modes, rows: modeCommands(ctx.view, ctx.focusRoom) },
      { slot: COMMAND_SLOT.scene, rows: [...sceneCommands(), ...separateCommands(ctx.plan)] },
      { slot: COMMAND_SLOT.levels, rows: levelCommands(ctx.plan, ctx.handlers.onBuilding) },
    ];
  },
};
