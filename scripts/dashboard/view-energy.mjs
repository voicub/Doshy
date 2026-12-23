// The Energy view: the power of the whole house now, its energy over time and cost, and who uses it, by room. A phone gets a stat in place of the diagram and the bars.
import { SCREEN, top } from './cards.mjs';
import { deviceName, labelled } from './names.mjs';

/** Rows of a ranking: each device with its room in front of its name. */
const ranked = (home, ids) =>
  ids.map((entity) => ({ entity, name: deviceName(labelled(home, entity)) }));

function now(home, { doshy, section }) {
  const { housePower, devicePowers } = home.energy;
  if (!housePower) return null;
  const price = home.priceEntity ? { price_entity: home.priceEntity } : {};
  return section(
    'Power now',
    'mdi:lightning-bolt-outline',
    [
      doshy(
        'power-now',
        { entity: housePower, name: 'House', sparkline: 'area', minutes: 60, ...price },
        { cols: 12, show: SCREEN.notPhone },
      ),
      doshy(
        'stat',
        {
          entity: housePower,
          name: 'House power',
          layout: 'horizontal',
          graph: 'area',
          period: 'hour',
        },
        { cols: 12, show: SCREEN.phone },
      ),
      doshy(
        'energy-flow',
        {
          layout: 'diagram',
          source: 'entities',
          home: { entity: housePower },
          devices: top(ranked(home, devicePowers), 4),
          consumers_in_home: false,
          show_stats: false,
        },
        { cols: 12, rows: 6, show: SCREEN.desktop },
      ),
    ],
    { span: 2 },
  );
}

function over(home, { doshy, ha, section }) {
  const { houseEnergy } = home.energy;
  const price = home.priceEntity ? { price_entity: home.priceEntity } : {};
  const cards = [
    houseEnergy &&
      doshy(
        'energy-bars',
        {
          source: 'manual',
          grid_import_entities: [houseEnergy],
          period: 'day',
          show_rings: false,
          show_co2: false,
          ...price,
        },
        { cols: 12, show: SCREEN.notPhone },
      ),
    home.energyDashboard &&
      ha('energy-distribution', { link_dashboard: true }, { cols: 12, show: SCREEN.desktop }),
    home.energyDashboard && ha('energy-usage-graph', {}, { cols: 12, show: SCREEN.desktop }),
  ].filter(Boolean);
  return cards.length ? section('Energy and cost', 'mdi:chart-bar', cards, { span: 2 }) : null;
}

function usage(home, { doshy, section }) {
  const { devicePowers, energies, houseEnergy } = home.energy;
  const rank = (name, icon, ids, unit) =>
    ids.length &&
    doshy(
      'bar',
      {
        name,
        icon,
        mode: 'ranking',
        sort: 'desc',
        entities: ranked(home, ids),
        show_rank: true,
        unit,
      },
      { cols: 12 },
    );
  const cards = [
    rank('Power by device and room', 'mdi:flash-outline', devicePowers, 'W'),
    rank(
      'Energy by device and room',
      'mdi:counter',
      energies.filter((id) => id !== houseEnergy),
      'kWh',
    ),
  ].filter(Boolean);
  return cards.length ? section('Who uses it', 'mdi:home-lightning-bolt-outline', cards) : null;
}

export function energyView(home, c) {
  const sections = [now(home, c), over(home, c), usage(home, c)].filter(Boolean);
  if (!sections.length) return null;
  return {
    title: 'Energy',
    path: 'energy',
    icon: 'mdi:lightning-bolt-outline',
    type: 'sections',
    max_columns: 4,
    dense_section_placement: true,
    sections,
  };
}
