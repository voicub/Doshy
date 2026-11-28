import type { Def } from './catalog.utils';
import { FEATURES } from '@/lib/garden/features';
import { FURNITURE } from '@/lib/garden/furniture';
import { LIGHTS } from '@/lib/garden/lights';
import { PLAY } from '@/lib/garden/play';
import { RAILINGS } from '@/lib/garden/railings';

// Garden furniture, play, structures and garden/LED lighting (bush lights, path lights, string lights, swings, tables ...). Ids start with "gd_".
export const GARDEN: Record<string, Def> = {
  ...LIGHTS,
  ...FURNITURE,
  ...PLAY,
  ...FEATURES,
  ...RAILINGS,
};
