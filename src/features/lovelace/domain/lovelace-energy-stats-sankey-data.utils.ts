import {
  allocateFlows,
  type DeviceShare,
  type Flows,
} from '@/features/lovelace/domain/lovelace-energy-stats-flows.utils';
import {
  liveFlowInputs,
  type LiveReadings,
} from '@/features/lovelace/domain/lovelace-energy-stats-sources.utils';
import {
  summarize,
  type EnergySeriesLike,
} from '@/features/lovelace/domain/lovelace-energy-stats-summary.utils';

// What the Sankey diagram is drawn from: the flows and the devices of a period (kWh per bucket in, totals out) or of this moment (the live power readings, in watts). Pure.

export type SankeyInput = { flows: Flows; devices: DeviceShare[] };
export type PeriodSeries = EnergySeriesLike & {
  devices: readonly { id: string; name?: string; values: readonly number[] }[];
};

const sum = (values: readonly number[]): number =>
  values.reduce((s, v) => s + (Number.isFinite(v) && v > 0 ? v : 0), 0);

/** The flows of a period (each bucket allocated on its own, then added) and the energy of every device. */
export function periodSankeyInput(
  series: PeriodSeries,
  length: number,
  nameOf: (id: string) => string,
): SankeyInput {
  const s = summarize(series, length);
  return {
    flows: s.flows,
    devices: series.devices.map((d) => ({
      id: d.id,
      name: d.name ?? nameOf(d.id),
      value: sum(d.values),
    })),
  };
}

/** The flows of this moment from the live readings (W) and the power of every device. */
export function liveSankeyInput(r: LiveReadings, nameOf: (id: string) => string): SankeyInput {
  return {
    flows: allocateFlows(liveFlowInputs(r)),
    devices: r.devices.map((d) => ({ id: d.id, name: d.name ?? nameOf(d.id), value: d.value })),
  };
}
