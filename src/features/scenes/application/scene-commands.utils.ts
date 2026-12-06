import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import type { Plan } from '@/features/plans/domain/plan.model';
import { runScene } from '@/features/scenes/application/scenes-run.store';

/** The palette entries of this feature: run each scene (opening the panel is the registry's row). */
export function sceneCommands(plan: Plan, states: Record<string, HAState>): Cmd[] {
  const scenes = plan.scenes ?? [];
  const live = (s: (typeof scenes)[number]) => s.steps.filter((x) => states[x.entity]).length;
  return [
    ...scenes.map((s): Cmd => ({
      id: `scene:${s.id}`,
      group: 'Scenes',
      label: `Run scene: ${s.name}`,
      hay: `run scene ${s.name}`,
      meta: `${live(s)} devices`,
      run: () => void runScene(s),
    })),
  ];
}

export const scenesCommandProvider: ICommandProvider = {
  blocks: (ctx) => [
    { slot: COMMAND_SLOT.scenes, rows: sceneCommands(ctx.plan, ctx.states) },
  ],
};
