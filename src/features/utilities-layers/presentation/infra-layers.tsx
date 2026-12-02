'use client';
// Registers the four layers of this feature in the overlay registry (src/features/time-machine/application/overlay-layer.registry.ts): Electrical, Water and Network stack as
// hidden layers; Wi-Fi coverage is an analysis wash (one at a time with the heat and comfort layers). Imported once by src/app/_shell/overlay-layers.registry.ts.
import { DropIcon, LightningIcon, PlugsConnectedIcon, WifiHighIcon } from '@phosphor-icons/react';
import { useStore } from '@/features/plans/application/plans.store';
import {
  registerOverlayLayer,
  type OverlayLegend,
} from '@/features/time-machine/application/overlay-layer.registry';
import { circuitsOf, PANEL_KIND } from '@/features/utilities-layers/domain/circuits.utils';
import { networkItems } from '@/features/utilities-layers/domain/network.utils';
import { accessPoints } from '@/features/utilities-layers/domain/wifi-model.utils';
import { dbmColor } from '@/features/utilities-layers/domain/wifi-grid.utils';
import { leakRows, valveRows } from '@/features/utilities-layers/domain/water-layer.utils';
import { useInfraUi } from '@/features/utilities-layers/application/infra-ui.store';
import { BAND_LABEL } from '@/features/utilities-layers/domain/wifi-model.utils';
import CircuitLines from './circuit-lines';
import CircuitPanel from './circuit-panel';
import NetworkLines from './network-lines';
import NetworkPanel from './network-panel';
import WaterMarkers from './water-markers';
import WaterPanel from './water-panel';
import WifiPanel from './wifi-panel';
import WifiWash from './wifi-wash';

const css = (c: [number, number, number]) => `rgb(${c[0]} ${c[1]} ${c[2]})`;
const HIDDEN = { eco: 'static', low: 'static' } as const; // these layers never animate: every tier draws the same still picture

registerOverlayLayer({
  id: 'circuits',
  label: 'Circuits',
  hint: 'Which breaker feeds what, and its load',
  icon: LightningIcon,
  group: 'infrastructure',
  tiers: HIDDEN,
  Scene: CircuitLines,
  Controls: CircuitPanel,
  useAvailable: () =>
    useStore(
      (s) => s.plan.items.some((i) => i.kind === PANEL_KIND) || circuitsOf(s.plan).length > 0,
    ),
  useLegend: (): OverlayLegend => ({
    title: 'Circuits',
    items: [
      { label: 'Load under 80%', color: '#4fd16a' },
      { label: 'Close to the rating', color: '#ffb02e' },
      { label: 'Above the rating', color: '#ff3b2e' },
    ],
    note: 'Lines show which breaker feeds what, not where the cable really runs. Without a power sensor a circuit keeps its own colour.',
  }),
  replayEntities: (plan) => circuitsOf(plan).flatMap((c) => (c.entity ? [c.entity] : [])),
});

registerOverlayLayer({
  id: 'water',
  label: 'Water and pipes',
  hint: 'Pipes, shut-off valves and leak sensors',
  icon: DropIcon,
  group: 'infrastructure',
  tiers: HIDDEN,
  Scene: WaterMarkers,
  Controls: WaterPanel,
  useAvailable: () =>
    useStore(
      (s) =>
        !!s.plan.utilities?.length ||
        valveRows(s.plan, {}).length > 0 ||
        leakRows(s.plan, s.states).length > 0,
    ),
  useLegend: (): OverlayLegend => ({
    title: 'Water and gas',
    items: [
      { label: 'Valve open', color: '#4fd16a' },
      { label: 'Valve closed', color: '#ff5a4a' },
      { label: 'State unknown', color: '#8aa0ad' },
      { label: 'Leak sensor wet', color: '#ff3b2e' },
    ],
    note: 'A drawn model, not an engineered plan. Closing a valve always asks first.',
  }),
});

registerOverlayLayer({
  id: 'network',
  label: 'Network',
  hint: 'Routers, switches, access points and cables',
  icon: PlugsConnectedIcon,
  group: 'infrastructure',
  tiers: HIDDEN,
  Scene: NetworkLines,
  Controls: NetworkPanel,
  useAvailable: () => useStore((s) => networkItems(s.plan).length > 0),
  useLegend: (): OverlayLegend => ({
    title: 'Network',
    items: [
      { label: 'Online', color: '#4fd16a' },
      { label: 'Offline', color: '#ff5a4a' },
      { label: 'Not linked or unknown', color: '#8aa0ad' },
    ],
  }),
});

registerOverlayLayer({
  id: 'wifi',
  label: 'Wi-Fi coverage',
  hint: 'Estimated signal strength from your access points',
  icon: WifiHighIcon,
  group: 'analysis',
  tiers: HIDDEN,
  Scene: WifiWash,
  Controls: WifiPanel,
  useAvailable: () => useStore((s) => accessPoints(s.plan).length > 0),
  useLegend: (): OverlayLegend => {
    const band = useInfraUi((s) => s.band);
    return {
      title: `Wi-Fi ${BAND_LABEL[band]}`,
      unit: 'dBm',
      ramp: [-90, -80, -72, -65, -55, -45].map((v) => ({
        value: v,
        color: css(dbmColor(v)),
        label: String(v),
      })),
      note: 'An estimate from walls and distance. Record your phone signal in Plan mode to calibrate it.',
    };
  },
});
