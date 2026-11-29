import type { MobileCardKind, MobileMotion } from './mobile-dashboard.model';
import { isMobileKind } from './mobile-cards.utils';

/** Plain words for the few settings that have no number. Pure: the configurator draws them, the tests pin them. */

export const GLOW_CHOICES: { value: 0 | 1 | 2; label: string; hint: string }[] = [
  { value: 0, label: 'Off', hint: 'No light around cards.' },
  { value: 1, label: 'Soft', hint: 'A faint accent light.' },
  { value: 2, label: 'Strong', hint: 'A bold accent light.' },
];

export const MOTION_CHOICES: { value: MobileMotion; label: string; hint: string }[] = [
  {
    value: 'full',
    label: 'Full',
    hint: "Cards slide in, numbers count up and lines flow. Slower devices and 'reduce motion' still turn it down by themselves.",
  },
  {
    value: 'calm',
    label: 'Calm',
    hint: 'Only gentle fades and the live flow of energy; nothing bounces.',
  },
  {
    value: 'off',
    label: 'Off',
    hint: 'Everything stays still. Best for a wall display or an old device.',
  },
];

/** What the Layout setting means in words. */
export const LAYOUT_CHOICES: { value: 'tabs' | 'split'; label: string; hint: string }[] = [
  { value: 'tabs', label: 'Tabs', hint: 'One tab at a time, with a bar to switch.' },
  {
    value: 'split',
    label: 'Side by side',
    hint: 'On a wide screen up to three tabs show next to each other; on a phone it is plain tabs.',
  },
];

/** Section titles of the card gallery, each with the kinds it holds (kinds this build does not know are skipped). */
const GROUPS: { title: string; kinds: string[] }[] = [
  {
    title: 'Control',
    kinds: ['lights', 'scenes', 'quick', 'climate', 'covers', 'media', 'shortcuts', 'entities'],
  },
  {
    title: 'Live and charts',
    kinds: ['graph', 'gauge', 'stat', 'energyflow', 'energy', 'sensors', 'table', 'ticker'],
  },
  {
    title: 'People and places',
    kinds: ['presence', 'people', 'rooms', 'floorplan', 'cameras', 'weather'],
  },
  { title: 'Extras', kinds: ['clock', 'note', 'embed'] },
];

export const cardGroups = (): { title: string; kinds: MobileCardKind[] }[] =>
  GROUPS.map((g) => ({ title: g.title, kinds: g.kinds.filter(isMobileKind) }));
