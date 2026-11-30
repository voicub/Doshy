import { BAR_MODES } from '@/features/lovelace/domain/lovelace-energy-stats-bars.utils';
import { ENERGY_UNITS } from '@/features/lovelace/domain/lovelace-energy-stats-metrics.utils';
import {
  STATS_UNITS,
  WEEK_STARTS,
} from '@/features/lovelace/domain/lovelace-energy-stats-period.utils';
import { DELTA_METRICS } from '@/features/lovelace/domain/lovelace-energy-stats-summary.utils';
import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';
import {
  ENERGY_PRICE_FIELDS,
  ENERGY_SOURCE_FIELDS,
} from '@/features/lovelace/domain/lovelace-energy-stats-fields.constants';

const pick = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));

/** doshy-energy-bars: consumption and production over a day, week, month or year as animated bars, with self-sufficiency rings, totals, cost and CO2. */
export const ENERGY_BARS_SPEC = makeSpec({
  type: 'doshy-energy-bars',
  name: 'Doshy Energy Bars',
  description:
    'Day, week, month and year energy bars from your statistics: grid import, solar, battery and export, with self-sufficiency rings, totals, cost, CO2 and a comparison with the previous period.',
  icon: 'mdi:chart-bar-stacked',
  fields: [
    {
      key: 'period',
      kind: 'select',
      label: 'Starting period',
      choices: pick(STATS_UNITS),
      default: 'day',
    },
    {
      key: 'periods',
      kind: 'multiselect',
      label: 'Periods in the switcher',
      choices: pick(STATS_UNITS),
      help: 'Leave empty for all four. One period hides the switcher.',
    },
    {
      key: 'first_weekday',
      kind: 'select',
      label: 'Week starts on',
      choices: pick(Object.keys(WEEK_STARTS)),
      default: 'monday',
    },
    ...ENERGY_SOURCE_FIELDS,
    {
      key: 'mode',
      kind: 'select',
      label: 'Bars',
      choices: pick(BAR_MODES),
      default: 'stacked',
      help: 'stacked: sources above the line, export and battery charge below. grouped: consumption and production side by side. consumption or production: one plain bar.',
    },
    {
      key: 'unit',
      kind: 'select',
      label: 'Energy unit',
      choices: pick(ENERGY_UNITS),
      default: 'auto',
      help: 'auto picks Wh, kWh or MWh by size.',
    },
    {
      key: 'chart_height',
      kind: 'number',
      label: 'Chart height (px)',
      min: 100,
      max: 600,
      step: 10,
      help: 'Empty: fits the card.',
    },
    {
      key: 'zoom',
      kind: 'boolean',
      label: 'Tap a bar to zoom in',
      default: true,
      help: 'A month bar opens its days, a day bar its hours.',
    },
    { key: 'show_rings', kind: 'boolean', label: 'Show the rings', default: true },
    { key: 'show_totals', kind: 'boolean', label: 'Show the totals', default: true },
    { key: 'show_legend', kind: 'boolean', label: 'Show the legend', default: true },
    { key: 'compare', kind: 'boolean', label: 'Compare with the previous period', default: true },
    {
      key: 'delta_metric',
      kind: 'select',
      label: 'Compare what',
      choices: pick(DELTA_METRICS),
      default: 'consumption',
      when: { key: 'compare', equals: true },
    },
    ...ENERGY_PRICE_FIELDS,
    {
      key: 'show_cost',
      kind: 'boolean',
      label: 'Show the cost',
      default: true,
      help: 'Needs a price: here or in the Energy dashboard.',
    },
    {
      key: 'co2_entity',
      kind: 'entity',
      label: 'CO2 intensity entity',
      domains: ['sensor', 'input_number'],
      help: 'Grams of CO2 per kWh of grid electricity, right now.',
    },
    {
      key: 'co2_factor',
      kind: 'number',
      label: 'CO2 grams per kWh',
      min: 0,
      step: 1,
      help: 'Used when there is no entity.',
    },
    {
      key: 'show_co2',
      kind: 'boolean',
      label: 'Show the CO2',
      default: true,
      help: 'Needs an entity or a factor.',
    },
  ],
  elements: [
    { id: 'title', label: 'Title', groups: ['text', 'icon', 'visibility'] },
    { id: 'period', label: 'Period switch and navigation', groups: ['text', 'anim', 'visibility'] },
    { id: 'axis_x', label: 'Horizontal axis labels', groups: ['text', 'visibility'] },
    { id: 'axis_y', label: 'Vertical axis labels', groups: ['text', 'visibility'] },
    { id: 'grid', label: 'Grid lines', groups: ['line', 'visibility'] },
    {
      id: 'bar_consumption',
      label: 'Consumption bars',
      groups: ['area', 'line', 'anim', 'visibility'],
    },
    { id: 'bar_solar', label: 'Solar bars', groups: ['area', 'line', 'anim', 'visibility'] },
    { id: 'bar_import', label: 'Grid import bars', groups: ['area', 'line', 'anim', 'visibility'] },
    { id: 'bar_export', label: 'Grid export bars', groups: ['area', 'line', 'anim', 'visibility'] },
    { id: 'bar_battery', label: 'Battery bars', groups: ['area', 'line', 'anim', 'visibility'] },
    {
      id: 'ring_self_sufficiency',
      label: 'Self-sufficiency ring',
      groups: ['line', 'text', 'anim', 'visibility'],
    },
    {
      id: 'ring_self_consumption',
      label: 'Self-consumption ring',
      groups: ['line', 'text', 'anim', 'visibility'],
    },
    { id: 'total', label: 'Totals', groups: ['text', 'box', 'visibility'] },
    { id: 'cost', label: 'Cost', groups: ['text', 'box', 'visibility'] },
    { id: 'co2', label: 'CO2', groups: ['text', 'box', 'visibility'] },
    { id: 'delta', label: 'Comparison chip', groups: ['text', 'box', 'anim', 'visibility'] },
    { id: 'legend', label: 'Legend', groups: ['text', 'visibility'] },
    { id: 'tooltip', label: 'Tooltip', groups: ['text', 'box'] },
  ],
  stub: {},
  grid: { columns: 12, rows: 6, minColumns: 6, minRows: 4 },
});
