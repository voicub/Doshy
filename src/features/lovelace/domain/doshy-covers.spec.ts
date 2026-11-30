import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';
import { COVER_KINDS } from '@/features/lovelace/domain/lovelace-media-covers.utils';
import type { ElementSpec, FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

const choices = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));
const flag = (key: string, label: string, def: boolean, help?: string): FieldSpec => ({
  key,
  kind: 'boolean',
  label,
  default: def,
  ...(help ? { help } : {}),
});
const MORE_INFO = { action: 'more-info' } as const;
const BUTTON = ['icon', 'box', 'anim', 'visibility', 'actions'] as const;

const COVER_ROW: readonly FieldSpec[] = [
  { key: 'entity', kind: 'entity', label: 'Cover', domains: ['cover'], required: true },
  { key: 'name', kind: 'text', label: 'Name shown' },
  {
    key: 'kind',
    kind: 'select',
    label: 'Looks like',
    choices: choices(COVER_KINDS),
    help: 'Empty: from the device class of the cover.',
  },
  {
    key: 'invert',
    kind: 'boolean',
    label: 'Position counts the other way',
    help: 'For covers that report 100 when they are closed.',
  },
];

const ELEMENTS: readonly ElementSpec[] = [
  {
    id: 'graphic',
    label: 'Cover picture (drag it to set the position)',
    groups: ['box', 'anim', 'visibility', 'actions'],
  },
  { id: 'frame', label: 'Window frame (colour, width)', groups: ['line', 'visibility'] },
  { id: 'sky', label: 'View behind the cover (colour, fill)', groups: ['area', 'visibility'] },
  { id: 'shade', label: 'Blind, curtain or door itself (colour, fill)', groups: ['area'] },
  { id: 'name', label: 'Name', groups: ['text', 'visibility', 'actions'], tap: MORE_INFO },
  { id: 'state', label: 'Position text', groups: ['text', 'visibility'] },
  { id: 'btn_open', label: 'Open button', groups: BUTTON },
  { id: 'btn_stop', label: 'Stop button', groups: BUTTON },
  { id: 'btn_close', label: 'Close button', groups: BUTTON },
  {
    id: 'slider',
    label:
      'Position slider in list and compact (colour = fill, background = track, width = thickness)',
    groups: ['line', 'box', 'visibility'],
  },
  {
    id: 'handle',
    label: 'Slider handle (width = diameter)',
    groups: ['line', 'box', 'visibility'],
  },
  { id: 'tilt', label: 'Tilt slider', groups: ['line', 'box', 'visibility'] },
  {
    id: 'group',
    label: 'All covers bar (the text and the surface)',
    groups: ['text', 'box', 'visibility'],
  },
  { id: 'group_btn', label: 'Open all, stop all and close all buttons', groups: BUTTON },
];

/** doshy-covers: blinds, shutters, curtains, awnings, gates and garage doors, dragged to a position with a live picture. */
export const COVERS_SPEC = makeSpec({
  type: 'doshy-covers',
  name: 'Doshy Covers',
  description:
    'Blinds, shutters, curtains, awnings, gates and garage doors: drag the picture to a position, open, stop and close, tilt, and open or close them all.',
  icon: 'mdi:blinds-horizontal',
  fields: [
    {
      key: 'entities',
      kind: 'entities',
      label: 'Covers',
      domains: ['cover'],
      help: 'Cover entities. Leave empty when you list them under per cover options.',
    },
    {
      key: 'covers',
      kind: 'list',
      label: 'Per cover options',
      itemLabel: 'Cover',
      item: COVER_ROW,
      help: 'A name, a look (blind, shutter, shade, curtain, garage, awning, gate) and the direction of the position for one cover; added to the card when not listed above.',
    },
    {
      key: 'layout',
      kind: 'select',
      label: 'Layout',
      choices: choices(['cards', 'list', 'compact']),
      default: 'cards',
      help: 'cards: a big picture per cover. list: a row with a small picture and a slider. compact: a slim row.',
    },
    {
      key: 'drag',
      kind: 'select',
      label: 'Drag the picture',
      choices: choices(['auto', 'vertical', 'horizontal']),
      default: 'auto',
      help: 'auto: curtains and gates sideways, everything else up and down.',
    },
    flag('show_name', 'Show the name', true),
    flag('show_state', 'Show the position', true),
    flag('show_buttons', 'Open, stop and close buttons', true),
    flag('show_tilt', 'Tilt slider (when the cover supports it)', true),
    flag('show_group', 'Open all and close all (with two or more covers)', true),
    flag(
      'invert_position',
      'Position counts the other way, for every cover',
      false,
      'For covers that report 100 when they are closed.',
    ),
    {
      key: 'throttle',
      kind: 'number',
      label: 'Position update interval',
      unit: 'ms',
      min: 50,
      max: 2000,
      step: 10,
      default: 250,
      tab: 'advanced',
      help: 'While you drag, at most one call goes out per interval.',
    },
  ],
  elements: ELEMENTS,
  stub: { entities: { domains: ['cover'], count: 3 } },
  grid: { columns: 12, rows: 4, minColumns: 4, minRows: 2 },
});
