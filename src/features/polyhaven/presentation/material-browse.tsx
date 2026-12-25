'use client';
import type { MaterialRef } from '@/features/polyhaven/domain/material-ref.utils';
import { useTexture as downloadTexture } from '@/features/polyhaven/domain/material-apply.utils';
import { materialDetail } from '@/features/plans/domain/plan-materials.utils';
import PolyHavenBrowser from './poly-haven-browser';
import type { MaterialUse } from '@/features/polyhaven/domain/material-use.model';

const TITLES: Record<MaterialUse, string> = {
  floor: 'Poly Haven textures for floors',
  wall: 'Poly Haven textures for walls',
  ground: 'Poly Haven textures for the garden',
  model: 'Poly Haven textures for this model',
};
const BUTTONS: Record<MaterialUse, string> = {
  floor: 'Use this floor',
  wall: 'Use this wall',
  ground: 'Use this ground',
  model: 'Use this texture',
};

/**
 * "Material from Poly Haven...": the browse dialog for PBR textures. Choosing one downloads it through this server, keeps it and hands the plan reference to `onUse`, which lays it
 * on the selected floor, wall face or ground (one undo step: the caller calls `editPlan` once). The dialog closes when that is done.
 */
export default function MaterialBrowse({
  use,
  onUse,
  onClose,
}: {
  use: MaterialUse;
  onUse: (ref: MaterialRef) => void;
  onClose: () => void;
}) {
  return (
    <PolyHavenBrowser
      type="textures"
      title={TITLES[use]}
      initialFilter={use === 'model' ? undefined : use}
      pickLabel={BUTTONS[use]}
      detail={materialDetail}
      onClose={onClose}
      onPick={async (item) => {
        onUse(await downloadTexture(item));
        onClose();
      }}
    />
  );
}
