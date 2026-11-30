import { SOURCE_MODES } from '@/features/lovelace/domain/lovelace-energy-stats-sources.utils';
import type { FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

// The editor fields both energy statistics cards share: where the energy comes from, and what it costs.

const pick = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));

/** The fields that choose where the energy comes from (the sankey adds live power on top). */
export const ENERGY_SOURCE_FIELDS: readonly FieldSpec[] = [
  {
    key: 'source',
    kind: 'select',
    label: 'Where the energy comes from',
    choices: pick(SOURCE_MODES),
    default: 'auto',
    help: 'auto: the lists below where you fill them in, the Energy dashboard for the rest. energy_dashboard: only the Energy dashboard. manual: only the lists below.',
  },
  {
    key: 'solar_entities',
    kind: 'entities',
    label: 'Solar production',
    domains: ['sensor'],
    deviceClass: 'energy',
    help: 'Energy statistics (kWh) of what the panels produce.',
  },
  {
    key: 'grid_import_entities',
    kind: 'entities',
    label: 'Grid import',
    domains: ['sensor'],
    deviceClass: 'energy',
    help: 'Energy bought from the grid.',
  },
  {
    key: 'grid_export_entities',
    kind: 'entities',
    label: 'Grid export',
    domains: ['sensor'],
    deviceClass: 'energy',
    help: 'Energy sent back to the grid.',
  },
  {
    key: 'battery_out_entities',
    kind: 'entities',
    label: 'Battery discharge',
    domains: ['sensor'],
    deviceClass: 'energy',
  },
  {
    key: 'battery_in_entities',
    kind: 'entities',
    label: 'Battery charge',
    domains: ['sensor'],
    deviceClass: 'energy',
  },
  {
    key: 'device_entities',
    kind: 'list',
    label: 'Devices',
    itemLabel: 'Device',
    item: [
      {
        key: 'entity',
        kind: 'entity',
        label: 'Energy sensor',
        domains: ['sensor'],
        deviceClass: 'energy',
      },
      { key: 'name', kind: 'text', label: 'Name (empty: the sensor name)' },
    ],
    help: 'Individual devices. In YAML a plain list of entity ids works too.',
  },
];

export const ENERGY_PRICE_FIELDS: readonly FieldSpec[] = [
  {
    key: 'price_entity',
    kind: 'entity',
    label: 'Price entity',
    domains: ['sensor', 'input_number'],
    help: 'Price of one kWh bought from the grid. Wins over the fixed price and the Energy dashboard price.',
  },
  { key: 'price', kind: 'number', label: 'Fixed price per kWh', min: 0, step: 0.001 },
  {
    key: 'export_price_entity',
    kind: 'entity',
    label: 'Export price entity',
    domains: ['sensor', 'input_number'],
    help: 'What the grid pays for one kWh you send back.',
  },
  { key: 'export_price', kind: 'number', label: 'Fixed export price per kWh', min: 0, step: 0.001 },
];
