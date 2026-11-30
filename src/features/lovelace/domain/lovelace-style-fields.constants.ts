import { ANIMATIONS, type ElementStyle } from '@/features/lovelace/domain/lovelace-config.model';
import { FONT_FAMILIES } from '@/features/lovelace/domain/look.adapter';
import type { ElementGroup, FieldSpec } from '@/features/lovelace/domain/lovelace-spec.model';

// Every style field an element can have: its kind, range and plain words. The validator, the editor and the docs all read this one table.

const choices = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }));

export const STYLE_FIELDS: { [K in keyof ElementStyle]-?: FieldSpec } = {
  color: {
    key: 'color',
    kind: 'color',
    label: 'Colour',
    help: 'Any CSS colour (#ff8800, rgb(...)), a theme variable (var(--primary-color)), accent, accent2, text, or state (the entity colour).',
  },
  opacity: { key: 'opacity', kind: 'slider', label: 'Opacity', min: 0, max: 1, step: 0.05 },
  size: { key: 'size', kind: 'number', label: 'Size', unit: 'px', min: 4, max: 400, step: 1 },
  width: {
    key: 'width',
    kind: 'number',
    label: 'Line width',
    unit: 'px',
    min: 0,
    max: 40,
    step: 0.5,
  },
  dash: {
    key: 'dash',
    kind: 'text',
    label: 'Dash pattern',
    help: 'SVG dashes, for example 4 3. Empty is a solid line.',
  },
  fill: { key: 'fill', kind: 'slider', label: 'Fill opacity', min: 0, max: 1, step: 0.05 },
  gradient: { key: 'gradient', kind: 'boolean', label: 'Fade the fill out' },
  gradient_to: { key: 'gradient_to', kind: 'color', label: 'Gradient end colour' },
  background: { key: 'background', kind: 'color', label: 'Background' },
  font_family: {
    key: 'font_family',
    kind: 'select',
    label: 'Font',
    choices: choices([...FONT_FAMILIES]),
  },
  font_size: {
    key: 'font_size',
    kind: 'number',
    label: 'Font size',
    unit: 'px',
    min: 6,
    max: 200,
    step: 1,
  },
  font_weight: {
    key: 'font_weight',
    kind: 'number',
    label: 'Font weight',
    min: 100,
    max: 900,
    step: 100,
  },
  letter_spacing: {
    key: 'letter_spacing',
    kind: 'number',
    label: 'Letter spacing',
    unit: 'px',
    min: -5,
    max: 20,
    step: 0.5,
  },
  align: {
    key: 'align',
    kind: 'select',
    label: 'Alignment',
    choices: choices(['left', 'center', 'right']),
  },
  padding: {
    key: 'padding',
    kind: 'number',
    label: 'Padding',
    unit: 'px',
    min: 0,
    max: 80,
    step: 1,
  },
  radius: {
    key: 'radius',
    kind: 'number',
    label: 'Corner radius',
    unit: 'px',
    min: 0,
    max: 200,
    step: 1,
  },
  border: {
    key: 'border',
    kind: 'number',
    label: 'Border',
    unit: 'px',
    min: 0,
    max: 12,
    step: 0.5,
  },
  border_color: { key: 'border_color', kind: 'color', label: 'Border colour' },
  shadow: { key: 'shadow', kind: 'slider', label: 'Shadow', min: 0, max: 100, step: 1 },
  glow: { key: 'glow', kind: 'slider', label: 'Glow', min: 0, max: 100, step: 1 },
  blur: {
    key: 'blur',
    kind: 'number',
    label: 'Background blur',
    unit: 'px',
    min: 0,
    max: 60,
    step: 1,
  },
  animation: { key: 'animation', kind: 'select', label: 'Animation', choices: choices(ANIMATIONS) },
  animation_speed: {
    key: 'animation_speed',
    kind: 'slider',
    label: 'Animation speed',
    min: 0.25,
    max: 4,
    step: 0.25,
  },
  visible: { key: 'visible', kind: 'boolean', label: 'Visible', default: true },
  icon: { key: 'icon', kind: 'icon', label: 'Icon' },
  picture: { key: 'picture', kind: 'text', label: 'Picture address' },
  text: {
    key: 'text',
    kind: 'text',
    label: 'Text',
    help: 'Templates work: {{ state }}, {{ attr.brightness_pct }}, {{ name | upper }}, {{ states("sensor.x") | round(1) }}.',
  },
};

/** Which style fields each group of an element shows, in order. */
export const GROUP_FIELDS: Record<
  Exclude<ElementGroup, 'actions'>,
  readonly (keyof ElementStyle)[]
> = {
  text: ['text', 'color', 'font_family', 'font_size', 'font_weight', 'letter_spacing', 'align'],
  icon: ['icon', 'picture', 'color', 'size'],
  box: ['background', 'padding', 'radius', 'border', 'border_color', 'shadow', 'glow', 'blur'],
  line: ['color', 'width', 'dash', 'glow'],
  area: ['color', 'fill', 'gradient', 'gradient_to'],
  anim: ['animation', 'animation_speed'],
  visibility: ['visible', 'opacity'],
};

export const ACTION_FIELDS: readonly FieldSpec[] = [
  { key: 'tap_action', kind: 'action', label: 'Tap action' },
  { key: 'hold_action', kind: 'action', label: 'Hold action' },
  { key: 'double_tap_action', kind: 'action', label: 'Double tap action' },
];
