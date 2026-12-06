// The drawing tools of Plan mode, in the order of their number keys (1 to 9 pick the first nine). Read by the edit strip, the hotkeys and the tool registry.
import {
  BrowserIcon,
  ColumnsIcon,
  CursorIcon,
  DoorIcon,
  DropIcon,
  FlowerIcon,
  LightningIcon,
  LineSegmentIcon,
  NotePencilIcon,
  PaintBucketIcon,
  RoadHorizonIcon,
  RulerIcon,
  SquareIcon,
  StairsIcon,
  WifiHighIcon,
  type Icon,
} from '@phosphor-icons/react';
import type { Tool } from '@/features/plans/domain/plan-view-state.model';

export const PLAN_TOOLS: readonly { tool: Tool; label: string; icon: Icon; hint: string }[] = [
  {
    tool: 'select',
    label: 'Select',
    icon: CursorIcon,
    hint: 'Drag to move. R rotates, Delete removes.',
  },
  {
    tool: 'wall',
    label: 'Wall',
    icon: LineSegmentIcon,
    hint: 'Click to start a wall, click again to continue. Esc to finish. Pick Fence in the strip to draw a fence.',
  },
  {
    tool: 'room',
    label: 'Room',
    icon: SquareIcon,
    hint: 'Drag a rectangle to paint a floor area, or tap two opposite corners.',
  },
  {
    tool: 'door',
    label: 'Door',
    icon: DoorIcon,
    hint: 'Click on a wall to place a door.',
  },
  {
    tool: 'window',
    label: 'Window',
    icon: BrowserIcon,
    hint: 'Click on a wall to place a window.',
  },
  {
    tool: 'pillar',
    label: 'Pillar',
    icon: ColumnsIcon,
    hint: 'Pick a shape in the panel, then click where the pillar stands. It snaps to wall ends and wall lines (Alt: free).',
  },
  {
    tool: 'paint',
    label: 'Paint',
    icon: PaintBucketIcon,
    hint: 'Pick a material and colour in the panel, then click walls and rooms. Alt-click picks up a colour.',
  },
  {
    tool: 'stairwell',
    label: 'Stairs opening',
    icon: StairsIcon,
    hint: 'Drag a rectangle where the stairs go up through the floor, or tap two opposite corners. The stairs themselves come from the Furniture catalog.',
  },
  {
    tool: 'garden',
    label: 'Garden',
    icon: FlowerIcon,
    hint: 'Pick a surface, then drag a patio, lawn or pond. Presets drop a ready-made size with one click.',
  },
  {
    tool: 'lines',
    label: 'Garden lines',
    icon: RoadHorizonIcon,
    hint: 'Roads, paths, fences and lights: pick a kind, click points on the plan, double-click to finish.',
  },
  {
    tool: 'ruler',
    label: 'Measure',
    icon: RulerIcon,
    hint: "Click two points to measure. Use the panel for wall lengths, room areas and 'Does it fit here?'.",
  },
  {
    tool: 'annotate',
    label: 'Notes',
    icon: NotePencilIcon,
    hint: 'Pick a note, arrow, dimension or zone, then click the plan. Click one to edit or delete it.',
  },
  {
    tool: 'pipes',
    label: 'Pipes',
    icon: DropIcon,
    hint: 'Draw water, gas and drain lines. Add valves, then link them in Home Assistant view.',
  },
  {
    tool: 'circuits',
    label: 'Circuits',
    icon: LightningIcon,
    hint: 'Pick a circuit, then tap the sockets, lights and rooms it feeds, or drag a rectangle. Place a fuse box first.',
  },
  {
    tool: 'wifi',
    label: 'Wi-Fi survey',
    icon: WifiHighIcon,
    hint: 'Tap where you stand, type the signal your phone shows, add the reading. A few readings calibrate the coverage layer.',
  },
];
