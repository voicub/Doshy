import type { Def } from './catalog.utils';
import { carDef, carSpec } from '@/lib/cars';
import { CAR_TABLE } from '@/lib/cars.data';

// One catalog kind per row of src/lib/cars.data.ts (kind = car_<brand>_<model>); table order is the catalog order.
export const CARS: Record<string, Def> = Object.fromEntries(
  CAR_TABLE.map((row) => {
    const spec = carSpec(row);
    return [spec.id, carDef(spec)];
  }),
);
