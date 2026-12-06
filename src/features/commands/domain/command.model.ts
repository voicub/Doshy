import type { QualityChoice } from '@/core/lib/quality.store';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Dashboard } from '@/features/plans/domain/dashboard.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { View } from '@/features/plans/domain/plan-view-state.model';
import type { PlansIntent } from '@/features/plans/domain/plans-intent.model';

export type CommandGroup =
  | 'Rooms'
  | 'Lights'
  | 'Appliances'
  | 'Sensors'
  | 'Device cards'
  | 'Plans'
  | 'Scenes'
  | 'Actions'
  | 'Recent'
  | 'Suggested';

/** One row of the command palette. `stay`: running it narrows the palette (to device cards, to plans) instead of closing it. */
export type Cmd = {
  id: string;
  group: CommandGroup;
  label: string;
  hay: string;
  meta?: string;
  color?: string;
  on?: boolean;
  stay?: boolean;
  run: () => void;
  /** Shift+Enter: open the entity's device card */
  card?: () => void;
};

/** What the palette lists: everything, only the linked devices ("Open device card..."), only the plans ("Switch plan..."), or the command box ("Ask Doshy..."). */
export type PaletteMode = 'all' | 'cards' | 'plans' | 'ask';

/** The panels and dialogs the dashboard opens for the palette rows that only call back (the shell supplies them). */
export type PaletteHandlers = {
  onHelp: () => void;
  onBrowser: (q?: string) => void;
  onClimate: () => void;
  onDevice: (entity: string) => void;
  onStats: () => void;
  onPlex: () => void;
  onBuilding: () => void;
  onSite: () => void;
  onDaylight: () => void;
  onTrace: () => void;
  onData: () => void;
  onGraphics: () => void;
  onPlans: (intent?: PlansIntent) => void;
  onScenes: () => void;
};

/** What a provider sees when the palette builds its list: the home as it stands, the palette mode and the shell's callbacks. */
export type PaletteContext = {
  mode: PaletteMode;
  plan: Plan;
  states: Record<string, HAState>;
  view: View;
  focusRoom: string | null;
  time: string;
  timeMode: string;
  weatherMode: string;
  quality: QualityChoice;
  plans: Dashboard[] | null;
  activePlanId: number | null;
  handlers: PaletteHandlers;
  /** Narrows the palette to one list: "Open device card..." to `cards`, "Switch plan..." to `plans`, "Ask Doshy..." to `ask`. */
  narrow: (mode: PaletteMode) => void;
};
