import { makeSpec } from '@/features/lovelace/domain/lovelace-common.spec';
import type { ElementSpec, FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

const choices = (values: string[]) => values.map((v) => ({ value: v, label: v }));
const flag = (key: string, label: string, def: boolean, help?: string): FieldSpec => ({
  key,
  kind: 'boolean',
  label,
  default: def,
  ...(help ? { help } : {}),
});
const MORE_INFO = { action: 'more-info' } as const;
const BUTTON = ['icon', 'box', 'anim', 'visibility', 'actions'] as const;

const ELEMENTS: readonly ElementSpec[] = [
  {
    id: 'background',
    label: 'Blurred artwork background (blur = how soft, opacity = how strong)',
    groups: ['box', 'anim', 'visibility'],
  },
  {
    id: 'art',
    label: 'Artwork',
    groups: ['box', 'anim', 'icon', 'visibility', 'actions'],
    tap: MORE_INFO,
  },
  { id: 'player', label: 'Player name', groups: ['text', 'visibility'] },
  {
    id: 'title',
    label: 'Title',
    groups: ['text', 'anim', 'visibility', 'actions'],
    tap: MORE_INFO,
  },
  { id: 'artist', label: 'Artist', groups: ['text', 'visibility', 'actions'], tap: MORE_INFO },
  { id: 'album', label: 'Album', groups: ['text', 'visibility'] },
  { id: 'status', label: 'Idle or off text', groups: ['text', 'visibility'] },
  {
    id: 'progress',
    label: 'Progress bar (colour = fill, background = track, width = thickness)',
    groups: ['line', 'box', 'visibility'],
  },
  {
    id: 'handle',
    label: 'Progress handle (width = diameter)',
    groups: ['line', 'box', 'visibility'],
  },
  { id: 'time', label: 'Times', groups: ['text', 'visibility'] },
  { id: 'play', label: 'Play and pause button', groups: BUTTON },
  { id: 'previous', label: 'Previous button', groups: BUTTON },
  { id: 'next', label: 'Next button', groups: BUTTON },
  { id: 'shuffle', label: 'Shuffle button', groups: BUTTON },
  { id: 'repeat', label: 'Repeat button', groups: BUTTON },
  { id: 'power', label: 'Power button', groups: BUTTON },
  {
    id: 'volume',
    label: 'Volume slider (colour = fill, background = track, width = thickness)',
    groups: ['line', 'box', 'visibility'],
  },
  { id: 'mute', label: 'Mute button', groups: BUTTON },
  { id: 'chips', label: 'Source and sound mode chips', groups: ['text', 'box', 'visibility'] },
  { id: 'chip_active', label: 'The chip that is selected', groups: ['text', 'box'] },
  {
    id: 'group',
    label: 'Speaker group badge',
    groups: ['text', 'box', 'visibility', 'actions'],
    tap: MORE_INFO,
  },
];

/** doshy-media: the now playing card for a media_player. */
export const MEDIA_SPEC = makeSpec({
  type: 'doshy-media',
  name: 'Doshy Now Playing',
  description:
    'A now playing card: blurred artwork, live progress with seek, transport, shuffle and repeat, volume, source chips and speaker groups, in three layouts.',
  icon: 'mdi:music-circle',
  fields: [
    {
      key: 'entity',
      kind: 'entity',
      label: 'Media player',
      domains: ['media_player'],
      required: true,
    },
    {
      key: 'layout',
      kind: 'select',
      label: 'Layout',
      choices: choices(['full', 'compact', 'mini']),
      default: 'full',
      help: 'full: artwork, progress, controls, volume and chips. compact: a short row. mini: a slim bar.',
    },
    flag(
      'show_background',
      'Blurred artwork background',
      true,
      'Eco and reduced motion draw a soft generated gradient instead of the blur.',
    ),
    flag('show_album', 'Show the album', true),
    flag('show_progress', 'Show the progress bar', true),
    flag('show_time', 'Show the times', true),
    flag('show_shuffle', 'Shuffle button (when the player supports it)', true),
    flag('show_repeat', 'Repeat button (when the player supports it)', true),
    flag('show_volume', 'Volume slider', true),
    flag('show_mute', 'Mute button', true),
    flag('show_source', 'Source chips', true),
    flag('show_sound_mode', 'Sound mode chips', false),
    flag('show_group', 'Speaker group badge', true),
    flag('show_power', 'Power button (when the player supports it)', true),
    { key: 'max_chips', kind: 'number', label: 'Most chips', min: 1, max: 24, step: 1, default: 6 },
    {
      key: 'volume_throttle',
      kind: 'number',
      label: 'Volume update interval',
      unit: 'ms',
      min: 50,
      max: 1000,
      step: 10,
      default: 150,
      tab: 'advanced',
      help: 'While you drag the volume, at most one call goes out per interval.',
    },
    {
      key: 'idle_text',
      kind: 'text',
      label: 'Text when nothing plays',
      help: 'Empty: "Nothing playing" (or "Off"). Templates work.',
    },
  ],
  elements: ELEMENTS,
  stub: { entity: { domains: ['media_player'] } },
  grid: { columns: 12, rows: 6, minColumns: 4, minRows: 1 },
});
