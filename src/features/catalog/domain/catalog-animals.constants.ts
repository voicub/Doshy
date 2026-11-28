import type { Def } from './catalog.utils';
import { BIRDS } from './animals/birds.utils';
import { CAGES } from './animals/cages.utils';
import { HOUSES } from './animals/houses.utils';
import { MAMMALS } from './animals/mammals.utils';

// Animals and pet houses (dogs, cats, chickens, farm animals, coops, kennels ...), with idle behaviour: see src/lib/critters.ts and src/components/scene/Critter.tsx.
// The living ones carry `Def.critter` (bones that move); houses, cages and the fish tank are plain parts.
export const ANIMALS: Record<string, Def> = { ...MAMMALS, ...BIRDS, ...CAGES, ...HOUSES };
