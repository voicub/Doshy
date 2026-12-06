import {
  ArmchairIcon,
  BlueprintIcon,
  CubeIcon,
  PlugsConnectedIcon,
  type Icon,
} from '@phosphor-icons/react';
import type { View } from '@/features/plans/domain/plan-view-state.model';

/** The four modes: the label on the bar, its icon and the line the mode introduces itself with (Plan mode shows it above the bar for a few seconds). The persisted value of Link is still `ha`. */
export const MODES: Record<View, { label: string; icon: Icon; hint: string }> = {
  live: { label: 'Live', icon: CubeIcon, hint: '' },
  plan: {
    label: 'Plan',
    icon: BlueprintIcon,
    hint: 'Plan: walls, rooms, doors, windows and pillars. Furniture lives in Furniture mode.',
  },
  furniture: {
    label: 'Furniture',
    icon: ArmchairIcon,
    hint: 'Furniture: pick from the catalog, click the floor to place, drag to move.',
  },
  ha: {
    label: 'Link',
    icon: PlugsConnectedIcon,
    hint: 'Link: select furniture, a room or a door and link a Home Assistant entity, or place a marker for a sensor.',
  },
};
