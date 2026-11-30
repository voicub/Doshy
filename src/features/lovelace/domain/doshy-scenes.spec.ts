import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';
import {
  ACTIVE_MINUTES_DEFAULT,
  SCENE_DOMAINS,
  SCENE_SORTS,
} from '@/features/lovelace/domain/lovelace-home-scenes.utils';
import type { FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

const ROW_FIELDS: readonly FieldSpec[] = [
  {
    key: 'entity',
    kind: 'entity',
    label: 'Scene, script, automation or button',
    domains: SCENE_DOMAINS,
    required: true,
  },
  { key: 'name', kind: 'text', label: 'Name' },
  { key: 'icon', kind: 'icon', label: 'Icon' },
  {
    key: 'color',
    kind: 'color',
    label: 'Poster colour',
    help: 'Instead of the colour made from the name. Any CSS colour.',
  },
  {
    key: 'picture',
    kind: 'text',
    label: 'Picture address',
    help: 'An https:// address or one starting with /local/. Shown behind the name.',
  },
  { key: 'tap_action', kind: 'action', label: 'Tap action', help: 'Instead of running it.' },
  {
    key: 'hold_action',
    kind: 'action',
    label: 'Hold action',
    help: 'Instead of opening the details.',
  },
];

/** doshy-scenes: posters for scenes, scripts, automations and buttons, in a snapping carousel, a grid, a list or chips. */
export const SCENES_SPEC = makeSpec({
  type: 'doshy-scenes',
  name: 'Doshy Scenes',
  description:
    'Posters with a colour made from each name (or your picture) for scenes, scripts, automations and buttons. Tap to run, the active one glows. Carousel, grid, list or chips.',
  icon: 'mdi:palette-swatch',
  heading: true,
  fields: [
    {
      key: 'entities',
      kind: 'list',
      label: 'Posters',
      itemLabel: 'Poster',
      item: ROW_FIELDS,
      help: 'Scenes, scripts, automations, buttons. In YAML a row may be just an entity id.',
    },
    {
      key: 'layout',
      kind: 'select',
      label: 'Layout',
      choices: ['carousel', 'grid', 'list', 'chips'].map((v) => ({ value: v, label: v })),
      default: 'carousel',
    },
    {
      key: 'sort',
      kind: 'select',
      label: 'Order',
      choices: SCENE_SORTS.map((v) => ({
        value: v,
        label: { none: 'as listed', name: 'by name', recent: 'most recent first' }[v],
      })),
      default: 'none',
    },
    {
      key: 'columns',
      kind: 'slider',
      label: 'Posters per row',
      min: 2,
      max: 6,
      step: 1,
      default: 2,
      when: { key: 'layout', equals: 'grid' },
    },
    {
      key: 'poster_width',
      kind: 'slider',
      label: 'Poster width (px)',
      min: 90,
      max: 260,
      step: 5,
      default: 140,
      when: { key: 'layout', equals: 'carousel' },
    },
    {
      key: 'poster_height',
      kind: 'slider',
      label: 'Poster height (px)',
      min: 64,
      max: 240,
      step: 2,
      default: 104,
      when: { key: 'layout', equals: 'carousel' },
    },
    { key: 'show_names', kind: 'boolean', label: 'Show names', default: true },
    { key: 'show_icons', kind: 'boolean', label: 'Show icons', default: true },
    {
      key: 'show_last',
      kind: 'boolean',
      label: 'Show when it last ran',
      default: false,
      help: '"5 minutes ago". Scenes and buttons keep the time as their state, scripts and automations as last_triggered.',
    },
    {
      key: 'active_minutes',
      kind: 'number',
      label: 'Active for (minutes)',
      min: 0,
      max: 1440,
      step: 1,
      default: ACTIVE_MINUTES_DEFAULT,
      help: 'Home Assistant does not say which scene is applied, only when it ran: a scene that ran within this many minutes is shown active. 0 turns it off. A running script is always active.',
    },
    {
      key: 'fade_edges',
      kind: 'boolean',
      label: 'Fade the edges of the carousel',
      default: true,
      when: { key: 'layout', equals: 'carousel' },
    },
    {
      key: 'haptic',
      kind: 'boolean',
      label: 'Buzz on tap',
      default: true,
      help: 'A short vibration on phones that have one.',
    },
  ],
  elements: [
    { id: 'title', label: 'Title', groups: ['text', 'icon', 'visibility'] },
    {
      id: 'poster',
      label: 'Poster',
      groups: ['box', 'text', 'anim', 'visibility', 'actions'],
      tap: { action: 'doshy-scene' },
      hold: { action: 'more-info' },
    },
    { id: 'icon', label: 'Poster icon', groups: ['icon', 'anim', 'visibility'] },
    { id: 'name', label: 'Poster name', groups: ['text', 'visibility'] },
    { id: 'last', label: 'Last ran', groups: ['text', 'visibility'] },
    { id: 'badge', label: 'Active badge', groups: ['icon', 'box', 'anim', 'visibility'] },
  ],
  stub: { entities: { key: 'entities', domains: ['scene', 'script'], count: 5 } },
  grid: { columns: 12, rows: 2, minColumns: 4, minRows: 2 },
});
