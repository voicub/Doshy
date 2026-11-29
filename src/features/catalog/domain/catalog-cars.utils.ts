import type { Def } from './catalog.utils';
import { carDef, carSpec } from '@/features/cars/domain/cars.utils';
import { CAR_TABLE } from '@/features/cars/domain/cars-data.constants';

// One catalog kind per row of src/features/cars/domain/cars-data.constants.ts (kind = car_<brand>_<model>); table order is the catalog order.
export const CARS: Record<string, Def> = Object.fromEntries(
  CAR_TABLE.map((row) => {
    const spec = carSpec(row);
    return [spec.id, carDef(spec)];
  }),
);
