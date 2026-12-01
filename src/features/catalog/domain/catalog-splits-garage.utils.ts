import type { SplitSpec } from './catalog-split-kit.utils';
import { group } from './catalog-splits-outdoor-kit.utils';

// Garage pieces with tools and storage boxes baked in. Part indices refer to the legacy kind's `parts` in catalog-garage.utils.ts.
// The EV wallbox keeps its charging cable (it is permanently attached) and the tool chest has nothing separable.
export const GARAGE_SPLITS: SplitSpec[] = [
  {
    kind: 'gar_workbench',
    carcass: {
      kind: 'gar_workbench_empty',
      label: 'Workbench, empty',
      tags: 'workbench garage bench',
    },
    lift: [
      group('gar_workbench_drill', 'Cordless drill, blue', 8, 9, 10, 20),
      group('gar_workbench_toolbox', 'Small toolbox, red', 11, 12),
      group('gar_workbench_hammer', 'Hammer', 13, 14),
    ],
  },
  {
    kind: 'gar_tool_wall',
    carcass: {
      kind: 'gar_tool_wall_empty',
      label: 'Tool wall panel, empty',
      tags: 'pegboard tool panel',
    },
    lift: [
      group('gar_tool_wall_hammer', 'Hammer', 1, 2),
      group('gar_tool_wall_saw', 'Hand saw, red handle', 3, 4),
      group('gar_tool_wall_wrench_a', 'Spanner', 5, 6),
      group('gar_tool_wall_wrench_b', 'Spanner', 7, 8),
      group('gar_tool_wall_screwdriver_yellow', 'Screwdriver, yellow', 9, 10),
      group('gar_tool_wall_screwdriver_red', 'Screwdriver, red', 11, 12),
      group('gar_tool_wall_pliers', 'Pliers, red', 13, 14),
    ],
  },
  {
    kind: 'gar_shelf_rack',
    carcass: {
      kind: 'gar_shelf_rack_empty',
      label: 'Metal shelving rack, empty',
      tags: 'shelving rack storage shelf',
    },
    lift: [
      group('gar_rack_bin_blue_s', 'Storage bin with lid, blue', 16, 17, 18),
      group('gar_rack_jar_red', 'Screw jar, red lid', 22, 23),
      group('gar_rack_jar_green', 'Screw jar, green lid', 24, 25),
      group('gar_rack_jar_white', 'Screw jar, white lid', 26, 27),
      group('gar_rack_crate_wood', 'Wooden crate with lid', 28, 29, 30),
      group('gar_rack_bin_blue_l', 'Storage bin with lid, blue, large', 31, 32, 33),
      group('gar_rack_bin_steel', 'Storage bin with lid, grey', 34, 35, 36),
      group('gar_rack_box_wood', 'Wooden box with lid, wide', 37, 38, 39),
    ],
  },
  {
    kind: 'gar_ceiling_rack',
    carcass: {
      kind: 'gar_ceiling_rack_empty',
      label: 'Overhead storage rack, empty',
      tags: 'ceiling storage rack',
    },
    lift: [
      group('gar_ceiling_bin_blue', 'Storage bin with lid, blue', 8, 9, 10),
      group('gar_ceiling_bin_blue', 'Storage bin with lid, blue', 11, 12, 13),
      group('gar_ceiling_bin_yellow', 'Storage bin with lid, yellow', 14, 15, 16),
      group('gar_ceiling_crate', 'Wooden crate', 17),
    ],
  },
];
