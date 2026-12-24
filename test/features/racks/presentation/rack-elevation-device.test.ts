import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RackElevationDevice from '@/features/racks/presentation/rack-elevation-device';
import { elevationOf, gridOf } from '@/features/racks/domain/rack-elevation.utils';
import type { Chip, RackStatus } from '@/features/racks/domain/rack-readout.utils';
import { gearItem, rackItem } from '@test/features/racks/domain/rack-core.fixture';

const rack = rackItem('r');
const grid = gridOf(42, false);

function html(
  kind: string,
  mount: { u: number; slot?: 0 | 1 },
  over: Partial<{
    status: RackStatus;
    selected: boolean;
    editable: boolean;
    services: number;
    stopped: number;
    chips: number;
    label: string;
  }> = {},
) {
  const item = gearItem(
    'g',
    kind,
    { rack: 'r', ...mount },
    {
      gear: { label: over.label ?? 'Dream Machine Pro' },
      ...(over.services
        ? {
            services: Array.from({ length: over.services }, (_, i) => ({
              label: `s${i}`,
              kind: 'vm' as const,
            })),
          }
        : {}),
    },
  );
  const d = elevationOf(rack, [rack, item], 'front')!.devices[0];
  return renderToStaticMarkup(
    createElement(
      'svg',
      null,
      createElement(RackElevationDevice, {
        d,
        grid,
        status: over.status ?? 'on',
        chips: (
          [
            { id: 'sensor.a', label: 'Power', text: '410 W', level: 'ok' },
            { id: 'sensor.b', label: 'Temp', text: '31 °C', level: 'warn' },
            { id: 'sensor.c', label: 'CPU', text: '12%', level: 'ok' },
          ] satisfies Chip[]
        ).slice(0, over.chips ?? 3),
        stopped: over.stopped,
        selected: over.selected ?? false,
        tab: true,
        editable: over.editable ?? true,
        dy: 0,
        dragging: false,
        onBegin: () => {},
        onTap: () => {},
      }),
    ),
  );
}

describe('RackElevationDevice', () => {
  it('is an option named with its place, status and readings, for a screen reader', () => {
    const out = html('rg_server_2u', { u: 10 });
    expect(out).toContain('role="option"');
    expect(out).toContain(
      'aria-label="Dream Machine Pro, U10 to 11, on, Power 410 W, Temp 31 °C, CPU 12%"',
    );
  });

  it('draws the status by shape as well as colour: dot, dashed ring, triangle', () => {
    expect(html('rg_server_1u', { u: 1 }, { status: 'on' })).toContain(
      '<circle class="rk-led rack-led-on"',
    );
    expect(html('rg_server_1u', { u: 1 }, { status: 'unknown' })).toContain('rack-led-unknown');
    expect(html('rg_server_1u', { u: 1 }, { status: 'problem' })).toContain(
      '<polygon class="rk-led rack-led-problem"',
    );
  });

  it('shows the readings beside the name of a 1U piece and under it on a taller one', () => {
    expect(html('rg_server_1u', { u: 1 })).toContain('>410 W<');
    expect(html('rg_server_2u', { u: 1 })).toContain('>Power 410 W<');
  });

  it('shows no readings on a half width 1U piece (there is no room)', () => {
    expect(html('rg_switch_half_8', { u: 1, slot: 0 })).not.toContain('rk-chip');
  });

  it('has a drag grip only while selected and editable', () => {
    expect(html('rg_server_1u', { u: 1 }, { selected: true })).toContain('rk-grip');
    expect(html('rg_server_1u', { u: 1 }, { selected: true, editable: false })).not.toContain(
      'rk-grip',
    );
    expect(html('rg_server_1u', { u: 1 })).not.toContain('rk-grip');
  });

  it('shows a service count chip and names it, with the stopped ones, in the label', () => {
    const out = html('rg_server_1u', { u: 1 }, { services: 5, stopped: 1, chips: 1 });
    expect(out).toContain('>5 services<');
    expect(out).toContain('Power 410 W, 5 services, 1 stopped"');
    expect(html('rg_server_1u', { u: 1 }, { services: 5, stopped: 1 })).toContain(
      'CPU 12%, 5 services, 1 stopped"',
    );
    expect(html('rg_server_1u', { u: 1 }, { services: 1, chips: 1 })).toContain('>1 service<');
    expect(html('rg_server_1u', { u: 1 })).not.toContain('service');
  });

  it('shows the count first: under the name of a taller piece, beside the name of a 1U or half width one, readings take what is left', () => {
    expect(html('rg_server_2u', { u: 1 }, { services: 3, chips: 1 })).toContain('>3 services<');
    const wide = html('rg_server_1u', { u: 1 }, { services: 3 });
    expect(wide).toContain('>3 services<');
    expect(wide.match(/rk-chip/g)?.length).toBeLessThan(4);
    const half = html('rg_switch_half_8', { u: 1, slot: 0 }, { services: 1, label: 'Thor' });
    expect(half).toContain('>1 service<');
    expect(half).not.toContain('>410 W<');
  });
});
