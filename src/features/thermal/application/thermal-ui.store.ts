// What the Rooms layer shows (metric, range, aggregate, colours: remembered in the global setting `housey-thermal`) and which thermal panel is open (not remembered).
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { dbStorage } from '@/core/services/db/db-storage.utils';
import { isRecord } from '@/core/utils/guards.utils';
import { PALETTES, type PaletteName } from '@/features/live/domain/heatmap-palette.utils';
import {
  aggregatesFor,
  RANGES,
  type Aggregate,
  type RangeKey,
} from '@/features/thermal/domain/thermal-metrics.utils';
import { isThermalMetric, type ThermalMetric } from '@/features/thermal/domain/thermal.model';

export type ThermalPanel = 'hours' | 'why' | 'overheat' | null;
/** The day the overheating layer studies: today, tomorrow (from the weather forecast) or the summer design day. */
export type OverheatDay = 'today' | 'tomorrow' | 'summer';
export const OVERHEAT_DAYS: readonly OverheatDay[] = ['today', 'tomorrow', 'summer'];

type State = {
  metric: ThermalMetric;
  range: RangeKey;
  agg: Aggregate;
  palette: PaletteName;
  /** The panel that is open, the room it is about and (for "why") the instant asked about. */
  panel: ThermalPanel;
  roomId: string | null;
  whyAt: number | null;
  /** Overheating layer: the day studied and the hour of the time slider (not remembered). */
  ohDay: OverheatDay;
  ohHour: number;
  setOhDay: (d: OverheatDay) => void;
  setOhHour: (h: number) => void;
  setMetric: (m: ThermalMetric) => void;
  setRange: (r: RangeKey) => void;
  setAgg: (a: Aggregate) => void;
  setPalette: (p: PaletteName) => void;
  open: (panel: Exclude<ThermalPanel, null>, roomId?: string | null, whyAt?: number | null) => void;
  close: () => void;
};

const storage = dbStorage('housey-thermal', 'settings', 0);

/** The aggregate a metric can show: a stale "time above comfort" on a metric without a band falls back to the average. */
const validAgg = (metric: ThermalMetric, agg: Aggregate): Aggregate =>
  aggregatesFor(metric).includes(agg) ? agg : 'mean';

export const useThermalUi = create<State>()(
  persist(
    (set) => ({
      metric: 'temperature',
      range: 'now',
      agg: 'mean',
      palette: 'turbo',
      panel: null,
      roomId: null,
      whyAt: null,
      ohDay: 'summer',
      ohHour: 15,
      setOhDay: (ohDay) => set({ ohDay }),
      setOhHour: (ohHour) => set({ ohHour: Math.min(23, Math.max(0, Math.round(ohHour))) }),
      setMetric: (metric) => set((s) => ({ metric, agg: validAgg(metric, s.agg) })),
      setRange: (range) => set({ range }),
      setAgg: (agg) => set((s) => ({ agg: validAgg(s.metric, agg) })),
      setPalette: (palette) => set({ palette }),
      open: (panel, roomId, whyAt) =>
        set((s) => ({
          panel,
          roomId: roomId === undefined ? s.roomId : roomId,
          whyAt: whyAt === undefined ? null : whyAt,
        })),
      close: () => set({ panel: null }),
    }),
    {
      name: 'housey-thermal',
      storage: createJSONStorage(() => storage),
      partialize: (s) => ({ metric: s.metric, range: s.range, agg: s.agg, palette: s.palette }),
      // a stale or hand-edited value must not leave the layer on an unknown metric
      merge: (persisted, current) => {
        const p = isRecord(persisted) ? persisted : {};
        const metric = isThermalMetric(p.metric) ? p.metric : 'temperature';
        const agg = aggregatesFor(metric).find((a) => a === p.agg) ?? 'mean';
        return {
          ...current,
          metric,
          agg,
          range: RANGES.find((r) => r === p.range) ?? 'now',
          palette: PALETTES.find((x) => x === p.palette) ?? 'turbo',
        };
      },
    },
  ),
);
storage.bind(() => void useThermalUi.persist.rehydrate());
