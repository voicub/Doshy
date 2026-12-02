// What the Electrical and Wi-Fi tools and layers have selected right now. Not persisted: a reload starts clean (the layers' on/off is the Layers panel's setting).
import { create } from 'zustand';
import type { Pt } from '@/features/plans/domain/plan.model';
import type { WifiBand } from '@/features/utilities-layers/domain/infra.model';

type InfraUi = {
  /** The circuit being edited or highlighted (the Circuits tool, the circuit map). */
  circuit: string | null;
  /** The band the Wi-Fi wash and the survey use. */
  band: WifiBand;
  /** The spot the next reading is for (the survey tool), in plan metres. */
  at: Pt | null;
  /** The reading to record, dBm. */
  dbm: number;
  /** A recorded reading picked on the plan (the survey tool offers to remove it). */
  sample: string | null;
  set: (p: Partial<Omit<InfraUi, 'set'>>) => void;
};

export const useInfraUi = create<InfraUi>((set) => ({
  circuit: null,
  band: '5',
  at: null,
  dbm: -65,
  sample: null,
  set: (p) => set(p),
}));
