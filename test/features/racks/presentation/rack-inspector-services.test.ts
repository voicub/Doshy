import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RackServices from '@/features/racks/presentation/rack-inspector-services';
import { gearItem } from '@test/features/racks/domain/rack-core.fixture';

const html = (services: { label: string; kind: 'vm' | 'app' }[]) =>
  renderToStaticMarkup(
    createElement(RackServices, {
      item: gearItem('g', 'rg_server_1u', { rack: 'r', u: 1 }, { services }),
    }),
  );

describe('RackServices', () => {
  const out = html([
    { label: 'Plex', kind: 'app' },
    { label: 'Home Assistant', kind: 'vm' },
  ]);

  it('lists each service by its label with the state in words and a shape', () => {
    expect(out).toContain('>Plex<');
    expect(out).toContain('>Home Assistant<');
    expect(out).toContain('>Unavailable<');
    expect(out).toContain('0 of 2 running');
    expect(out).toContain('rk-svc-mark is-unavailable');
  });

  it('has a disclosure per row that starts closed', () => {
    expect(out).toContain('aria-label="Details of Plex"');
    expect(out).toContain('aria-expanded="false"');
  });

  it('offers the add form while editing', () => {
    expect(out).toContain('Add service');
  });
});
