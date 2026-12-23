// The Climate and energy view: heating, the rooms now, the rhythm of the temperature, and where the power goes. A phone gets stats and sparklines in place of the
// diagrams and charts (screen conditions); every id comes from `home`.
import { SCREEN, top } from './cards.mjs';
import { HUMIDITY_LIMITS, TEMP_LIMITS } from './rooms-parts.mjs';

const label = (name) => name.replace(/\s+(current\s+)?power$/i, '').trim() || name;

/** One reading per room: the room's own sensor with the room's name; with no areas, every indoor sensor of that kind by its own name. */
function roomReadings(home, pick, all, outside) {
  const byArea = home.areas
    .map((area) => ({ entity: pick(home.room(area)), name: area.name }))
    .filter((r) => r.entity);
  if (byArea.length) return byArea;
  return all
    .filter((id) => id !== outside && id !== home.meanTemp && id !== home.meanHumidity)
    .map((entity) => ({ entity, name: home.name(entity) }));
}

function heating(home, { doshy }) {
  const stat = (entity, name, icon) =>
    entity &&
    doshy('stat', { entity, name, icon, graph: 'area', period: 'day' }, { cols: 6, rows: 3 });
  const cards = [
    ...home.climates.map((entity, i) =>
      doshy(
        'climate',
        {
          entity,
          ...(home.humidifiers[i] ? { humidifier: home.humidifiers[i] } : {}),
          dial_size: 240,
        },
        { cols: 12, rows: 7 },
      ),
    ),
    stat(home.meanTemp, 'Indoors', 'mdi:home-thermometer-outline'),
    stat(home.meanHumidity, 'Indoor humidity', 'mdi:water-percent'),
    stat(home.outsideTemp, 'Outside', 'mdi:thermometer'),
    stat(home.outsideHumidity, 'Outside humidity', 'mdi:water-outline'),
  ].filter(Boolean);
  return cards.length ? ['Heating', 'mdi:radiator', cards, {}] : null;
}

function roomsNow(home, { doshy }, temps, humidities) {
  const wall = (name, icon, list, limits) =>
    list.length &&
    doshy(
      'sensors',
      {
        name,
        icon,
        entities: list.map((r) => ({ ...r, ...limits, sparkline: true })),
        layout: 'tiles',
        columns: 0,
      },
      { cols: 12 },
    );
  const cards = [
    wall('Temperature', 'mdi:thermometer', temps, TEMP_LIMITS),
    wall('Humidity', 'mdi:water-percent', humidities, HUMIDITY_LIMITS),
  ].filter(Boolean);
  return cards.length ? ['Rooms now', 'mdi:home-thermometer-outline', cards, {}] : null;
}

function rhythm(home, { doshy }, temps) {
  if (!temps.length) return null;
  const heatmapEntity = home.meanTemp ?? temps[0].entity;
  const cards = [
    doshy(
      'heatmap',
      { entity: heatmapEntity, name: 'Through the day', mode: 'hours', statistic: 'mean' },
      { cols: 12, rows: 5, show: SCREEN.notPhone },
    ),
    doshy(
      'chart',
      {
        name: 'Rooms today',
        series: temps.map(({ entity, name }) => ({ entity, name })),
        chart_type: 'spline',
        period: 'day',
        show_legend: true,
      },
      { cols: 12, rows: 6, show: SCREEN.notPhone },
    ),
    doshy(
      'sparkline',
      { entities: temps, variant: 'wall', mode: 'line', period: 'day', columns: 2 },
      { cols: 12, show: SCREEN.phone },
    ),
  ];
  return ['Temperature rhythm', 'mdi:chart-line', cards, { span: 2 }];
}

function energy(home, { doshy, ha }) {
  const { housePower, devicePowers, houseEnergy } = home.energy;
  const devices = top(devicePowers, 4).map((entity) => ({
    entity,
    name: label(home.name(entity)),
  }));
  const price = home.priceEntity ? { price_entity: home.priceEntity } : {};
  const cards = [
    housePower &&
      doshy(
        'power-now',
        { entity: housePower, name: 'House', sparkline: 'area', minutes: 60, ...price },
        { cols: 12, show: SCREEN.notPhone },
      ),
    housePower &&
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
    housePower &&
      doshy(
        'energy-flow',
        {
          layout: 'diagram',
          source: 'entities',
          home: { entity: housePower },
          devices,
          consumers_in_home: false,
          show_stats: false,
        },
        { cols: 12, rows: 6, show: SCREEN.desktop },
      ),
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
    devicePowers.length &&
      doshy(
        'bar',
        {
          name: 'Who uses the power',
          icon: 'mdi:flash-outline',
          mode: 'ranking',
          sort: 'desc',
          entities: devicePowers.map((entity) => ({ entity, name: label(home.name(entity)) })),
          show_rank: true,
        },
        { cols: 12 },
      ),
    home.energyDashboard &&
      ha('energy-distribution', { link_dashboard: true }, { cols: 12, show: SCREEN.desktop }),
    home.energyDashboard && ha('energy-usage-graph', {}, { cols: 12, show: SCREEN.desktop }),
  ].filter(Boolean);
  return cards.length ? ['Energy', 'mdi:lightning-bolt-outline', cards, { span: 2 }] : null;
}

export function climateView(home, c) {
  const temps = roomReadings(home, (room) => room.temperature, home.temperatures, home.outsideTemp);
  const humidities = roomReadings(
    home,
    (room) => room.humidity,
    home.humidities,
    home.outsideHumidity,
  );
  const parts = [
    heating(home, c),
    roomsNow(home, c, temps, humidities),
    rhythm(home, c, temps),
    energy(home, c),
  ].filter(Boolean);
  if (!parts.length) return null;
  return {
    title: 'Climate and energy',
    path: 'climate',
    icon: 'mdi:thermometer-lines',
    type: 'sections',
    max_columns: 4,
    dense_section_placement: true,
    sections: parts.map(([title, icon, cards, opts]) => c.section(title, icon, cards, opts)),
  };
}
