import type { PlanFileParts } from '@/features/plans/domain/plan-file.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { FloorPhotoBlocks } from '@/features/floor-photo/domain/plan-floor-photo-file.utils';

/** The floor photo textures of a plan, in and out of a plan file. */
export interface IFloorPhotoPlanFileUseCase {
  /** The textures the plan's rooms use, for its file; null when it uses none. A texture the server cannot give now is left out. */
  blocksFor(plan: Plan): Promise<FloorPhotoBlocks | null>;
  /** A plan file's plan with its floor photos put back on this server (a texture already here is never overwritten); a photo that cannot be restored is taken off its rooms and `note` says why. */
  restore(parts: PlanFileParts): Promise<{ plan: Plan; note: string | null }>;
}
