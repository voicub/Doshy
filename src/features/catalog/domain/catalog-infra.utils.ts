// Pieces of the Electrical and Network layers (src/features/utilities-layers): a wall socket and switch to hang on a circuit, a network switch and a ceiling access point.
import type { Def } from './catalog.utils';
import { b, cy, WHITE, DARK } from './part-kit.utils';

const GRAPHITE = '#3a3d42';

const plate = (label: string, tags: string, parts: Def['parts']): Def => ({
  label,
  brand: 'Generic',
  cat: 'Lighting & devices',
  w: 0.09,
  d: 0.03,
  h: 0.34,
  wall: true,
  parts,
  tags,
});

export const INFRA: Record<string, Def> = {
  ut_socket: plate('Wall socket', 'electrical circuit outlet power plug socket breaker', [
    b(0, 0.3, 0, 0.09, 0.09, 0.012, WHITE),
    b(0, 0.3, 0.008, 0.06, 0.06, 0.008, '#e6e5e2'),
    cy(-0.012, 0.3, 0.013, 0.008, 0.004, DARK, { r: [Math.PI / 2, 0, 0] }),
    cy(0.012, 0.3, 0.013, 0.008, 0.004, DARK, { r: [Math.PI / 2, 0, 0] }),
  ]),
  ut_switch: plate('Wall light switch', 'electrical circuit light switch dimmer breaker', [
    b(0, 0.3, 0, 0.09, 0.09, 0.012, WHITE),
    b(0, 0.3, 0.012, 0.05, 0.07, 0.01, '#e6e5e2'),
  ]),
  ut_net_switch: {
    label: 'Network switch',
    brand: 'Generic',
    cat: 'Appliances',
    w: 0.28,
    d: 0.16,
    h: 0.05,
    parts: [
      b(0, 0.025, 0, 0.28, 0.05, 0.16, GRAPHITE),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
        b(-0.105 + i * 0.03, 0.025, 0.0805, 0.02, 0.014, 0.002, DARK),
      ),
      b(0.115, 0.04, 0.0805, 0.006, 0.006, 0.002, '#4fd16a', { glow: true }),
    ],
    tags: 'network ethernet switch poe lan cable',
  },
  ut_wifi_ap: {
    label: 'Ceiling Wi-Fi access point',
    brand: 'Generic',
    cat: 'Appliances',
    w: 0.2,
    d: 0.2,
    h: 0.04,
    wall: true,
    parts: [
      cy(0, 0.02, 0, 0.2, 0.04, WHITE),
      cy(0, 0.0405, 0, 0.05, 0.002, '#7ad1ff', { glow: true }),
    ],
    tags: 'network wifi wi-fi access point ap ceiling unifi mesh signal',
  },
};
