import type {
  ColorMode,
  GaugeStyle,
} from '@/features/lovelace/domain/lovelace-gauge-options.constants';
import type { Tick } from '@/features/lovelace/domain/lovelace-gauge-arc.utils';
import type { ColorStop, Zone } from '@/features/lovelace/domain/lovelace-gauge-zones.utils';

/** One extra marker on a gauge (the target, a configured marker, the lowest or highest value of a period). */
export type GaugeMark = {
  value: number;
  label?: string;
  color?: string;
  kind: 'target' | 'marker' | 'extreme';
};

/** Everything a gauge renderer needs, worked out once per paint from the config, the state and the history. */
export type GaugeModel = {
  style: GaugeStyle;
  value: number | null;
  unit: string;
  gone: boolean;
  /** text to show instead of a number */ text?: string;
  min: number;
  max: number;
  fraction: number;
  decimals?: number;
  /** the colour of the value arc, CSS */ color: string;
  mode: ColorMode;
  zones: Zone[];
  stops: ColorStop[];
  ticks: Tick[];
  showTicks: boolean;
  showTickLabels: boolean;
  needle: boolean;
  rounded: boolean;
  thickness?: number;
  marks: GaugeMark[];
  showValue: boolean;
  showLimits: boolean;
  /** the value text is the element `text` setting (no count-up) */ valueOverride?: string;
  /** escaped HTML */ secondary: string;
  countUp: boolean;
  /** the entrance animation is running: draw the start position first */ animated: boolean;
  /** an id prefix that is unique to this card (masks and gradients) */ uid: string;
  vertical: boolean;
  locale?: string;
};
