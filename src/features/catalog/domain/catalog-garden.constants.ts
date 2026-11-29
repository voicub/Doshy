import type { Def } from './catalog.utils';
import { FEATURES } from '@/features/garden/domain/garden/features.utils';
import { FURNITURE } from '@/features/garden/domain/garden/furniture.utils';
import { LIGHTS } from '@/features/garden/domain/garden/lights.utils';
import { PLAY } from '@/features/garden/domain/garden/play.utils';
import { RAILINGS } from '@/features/garden/domain/garden/railings.utils';

// Garden furniture, play, structures and garden/LED lighting (bush lights, path lights, string lights, swings, tables ...). Ids start with "gd_".
export const GARDEN: Record<string, Def> = {
  ...LIGHTS,
  ...FURNITURE,
  ...PLAY,
  ...FEATURES,
  ...RAILINGS,
};
