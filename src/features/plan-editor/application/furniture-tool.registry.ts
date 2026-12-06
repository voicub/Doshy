// Registers the Furniture and Link mode tools in the tool registry; imported once by src/app/_shell/tools.registry.ts.
// They show in the Edit group of the Tools sheet on the regular layout; the tool rail (src/app/_shell/tool-rail.tsx, groups in rail-groups.utils.ts) starts the same tools on every layout.
import {
  ArmchairIcon,
  ArrowClockwiseIcon,
  ArrowsSplitIcon,
  CopyIcon,
  CursorIcon,
  FlowArrowIcon,
  LockSimpleIcon,
  MapTrifoldIcon,
  PaintBucketIcon,
  StackIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { useFlowUi } from '@/features/plan-editor/application/flow-ui.store';
import {
  duplicateItem,
  once,
  toggleLock,
  turnItem,
} from '@/features/plan-editor/application/item-ops.service';
import { canSeparate } from '@/features/plan-editor/domain/split-composite.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { registerTool } from '@/features/tools/application/tool-registry.store';

const furniture = {
  group: 'edit',
  modes: ['furniture'],
  needs: 'regular',
  palette: false,
} as const;

/** The selected piece of furniture, if one is selected. */
const selectedItem = (): Item | undefined => {
  const s = useStore.getState();
  return s.sel?.type === 'item' ? s.plan.items.find((i) => i.id === s.sel?.id) : undefined;
};
const useNoPiece = () => useStore((s) => s.sel?.type !== 'item');

registerTool({
  ...furniture,
  id: 'furniture-select',
  label: 'Select',
  hint: 'Select and move pieces',
  icon: CursorIcon,
  panel: 'select',
  useActive: () => useStore((s) => s.tool === 'select'),
});
registerTool({
  ...furniture,
  id: 'catalog',
  label: 'Catalog',
  hint: 'Pick furniture and devices to place',
  icon: ArmchairIcon,
  hotkey: 'F',
  panel: 'catalog',
  useActive: () => useStore((s) => s.tool.startsWith('add:')),
});
registerTool({
  ...furniture,
  id: 'furniture-paint',
  label: 'Paint',
  hint: 'Pick a material and colour, then click pieces',
  icon: PaintBucketIcon,
  hotkey: 'B',
  run: () => {
    const s = useStore.getState();
    s.setTool(s.tool === 'paint' ? 'select' : 'paint');
  },
  useActive: () => useStore((s) => s.tool === 'paint'),
});
registerTool({
  ...furniture,
  id: 'duplicate',
  label: 'Duplicate',
  hint: 'Copy the selected piece',
  icon: CopyIcon,
  run: () => {
    const item = selectedItem();
    if (item) duplicateItem(item);
  },
  useDisabled: useNoPiece,
});
registerTool({
  ...furniture,
  id: 'rotate',
  label: 'Rotate',
  hint: 'Turn the selected piece 90 degrees',
  icon: ArrowClockwiseIcon,
  hotkey: 'R',
  run: () => {
    const item = selectedItem();
    if (item && !item.locked) turnItem(item.id, 90);
  },
  useDisabled: () => useStore((s) => s.sel?.type !== 'item'),
});
registerTool({
  ...furniture,
  id: 'lock',
  label: 'Lock',
  hint: 'Lock the selected piece in place, or unlock it',
  icon: LockSimpleIcon,
  run: () => {
    const item = selectedItem();
    if (item) toggleLock(item.id);
  },
  useActive: () =>
    useStore(
      (s) => s.sel?.type === 'item' && !!s.plan.items.find((i) => i.id === s.sel?.id)?.locked,
    ),
  useDisabled: useNoPiece,
});
registerTool({
  ...furniture,
  id: 'delete',
  label: 'Delete',
  hint: 'Remove the selected piece',
  icon: TrashIcon,
  hotkey: 'DEL',
  run: () => {
    const item = selectedItem();
    if (item) once(() => useStore.getState().remove('item', item.id));
  },
  useDisabled: useNoPiece,
});
registerTool({
  ...furniture,
  id: 'pick-through',
  label: 'Pick through',
  hint: 'A click selects what is behind',
  icon: StackIcon,
  run: () => useEditUi.getState().set({ passThrough: !useEditUi.getState().passThrough }),
  useActive: () => useEditUi((s) => s.passThrough),
});
registerTool({
  ...furniture,
  id: 'separate-parts',
  label: 'Separate parts',
  hint: 'Split the sinks, hobs and cushions built into older pieces into pieces of their own',
  icon: ArrowsSplitIcon,
  run: () => useStore.getState().separateAllParts(),
  useDisabled: () => useStore((s) => !s.plan.items.some((i) => canSeparate(i.kind))),
});

const link = { group: 'edit', modes: ['ha'], needs: 'regular', palette: false } as const;

registerTool({
  ...link,
  id: 'areas',
  label: 'Map areas',
  hint: 'Match Home Assistant areas to the rooms of the plan',
  icon: MapTrifoldIcon,
  panel: 'areas',
});
registerTool({
  ...link,
  id: 'connect-energy',
  label: 'Connect energy',
  hint: 'Draw how power flows between devices',
  icon: FlowArrowIcon,
  run: () => {
    useFlowUi.getState().setOn(!useFlowUi.getState().on);
    useStore.getState().select(null);
  },
  useActive: () => useFlowUi((s) => s.on),
});
