// Rack equipment (`rg_*`): servers, NAS, Pi trays, switches, patch panels, UPS, PDUs, shelves, blanking panels. Each kind is an ordinary Def with `gear` (src/features/racks/domain/rack.model.ts);
// the 3D rig draws it from its parts when it is mounted in a rack. Themed files: compute, network, power, fill.
import type { Def } from './catalog.utils';
import { GEAR_COMPUTE } from './catalog-rack-gear-compute.utils';
import { GEAR_FILL } from './catalog-rack-gear-fill.utils';
import { GEAR_NETWORK } from './catalog-rack-gear-network.utils';
import { GEAR_POWER } from './catalog-rack-gear-power.utils';

export const RACK_GEAR: Record<string, Def> = {
  ...GEAR_COMPUTE,
  ...GEAR_NETWORK,
  ...GEAR_POWER,
  ...GEAR_FILL,
};
