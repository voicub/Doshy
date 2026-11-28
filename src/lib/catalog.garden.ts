import type { Def } from "./catalog";
import { FEATURES } from "./garden/features";
import { FURNITURE } from "./garden/furniture";
import { LIGHTS } from "./garden/lights";
import { PLAY } from "./garden/play";
import { RAILINGS } from "./garden/railings";

// Garden furniture, play, structures and garden/LED lighting (bush lights, path lights, string lights, swings, tables ...). Ids start with "gd_".
export const GARDEN: Record<string, Def> = { ...LIGHTS, ...FURNITURE, ...PLAY, ...FEATURES, ...RAILINGS };
