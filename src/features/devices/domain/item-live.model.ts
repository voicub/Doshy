import type { Color } from 'three';
import type { Family, RunStatus } from '@/features/devices/domain/running.utils';
import type { SensorInfo } from '@/features/devices/domain/sensors.utils';
import type { WashBadge, WashView } from '@/lib/washdata';

export type RunLive = {
  family: Family;
  status: RunStatus;
  watts: number | null;
  running: boolean;
  tint?: Color; // glow colour while running
  steam: boolean; // kettle / coffee machine
  flicker: boolean; // TV
  pulse: boolean; // dishwasher
};

/** An item linked to a WashData device: its normalised view, the marker text and the glow colour. */
export type WashLive = { view: WashView; badge: WashBadge; tint: Color };

export type ItemLive = { sensor?: SensorInfo; run?: RunLive; wash?: WashLive };
