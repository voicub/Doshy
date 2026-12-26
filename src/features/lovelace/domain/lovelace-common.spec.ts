import {
  BACKGROUND_KINDS,
  CARD_STYLES,
  CORNERS,
  ICON_STYLES,
  LOOK_PRESETS,
  NUMERALS,
  FONT_FAMILIES,
} from '@/features/lovelace/domain/look.adapter';
import { HA_LOOK, HA_LOOK_LABEL } from '@/features/lovelace/domain/lovelace-ha-look.utils';
import {
  ACTION_KINDS,
  RULE_OPERATORS,
  type ActionConfig,
} from '@/features/lovelace/domain/lovelace-config.model';
import {
  ACTION_FIELDS,
  STYLE_FIELDS,
} from '@/features/lovelace/domain/lovelace-style-fields.constants';
import type {
  CardSpec,
  Choice,
  ElementSpec,
  FieldSpec,
  GridSpec,
  StubSpec,
} from '@/features/lovelace/domain/lovelace-spec.model';

// The fields every Doshy card has (heading, Look, rules, visibility, actions, height) and `makeSpec`, which turns what a card declares into its full CardSpec.

const pick = (values: readonly string[]): Choice[] => values.map((v) => ({ value: v, label: v }));
const hex = (key: string, label: string): FieldSpec => ({
  key,
  kind: 'color',
  label,
  tab: 'look',
  help: 'A #rrggbb colour. The Look keeps text readable on it.',
});
const slider = (key: string, label: string, min: number, max: number, step = 1): FieldSpec => ({
  key,
  kind: 'slider',
  label,
  min,
  max,
  step,
  tab: 'look',
});

export const LOOK_FIELD_SPECS: readonly FieldSpec[] = [
  {
    key: 'look.preset',
    kind: 'select',
    label: 'Look',
    tab: 'look',
    choices: [
      { value: HA_LOOK, label: HA_LOOK_LABEL },
      ...LOOK_PRESETS.map((p) => ({ value: p.id, label: p.label })),
    ],
    default: HA_LOOK,
    help: "Follow Home Assistant draws the card from your theme's own colours, radius and font (the default). Atelier, Aurora and the others bring their own colours.",
  },
  {
    key: 'theme',
    kind: 'select',
    label: 'Light or dark',
    tab: 'look',
    choices: pick(['auto', 'light', 'dark']),
    default: 'auto',
  },
  {
    key: 'performance',
    kind: 'select',
    label: 'Performance',
    tab: 'look',
    choices: pick(['auto', 'eco', 'full']),
    default: 'auto',
    help: 'Eco: no animation, no blur. Auto: Eco when the device asks for reduced motion.',
  },
  {
    key: 'look.card.style',
    kind: 'select',
    label: 'Card style',
    tab: 'look',
    choices: pick(CARD_STYLES),
  },
  slider('look.card.blur', 'Glass blur (px)', 0, 40),
  slider('look.card.border', 'Border (px)', 0, 4),
  slider('look.card.shadow', 'Shadow', 0, 100),
  slider('look.card.tint', 'Surface tint', 0, 100),
  slider('look.shape.radius', 'Corner radius (px)', 0, 40),
  {
    key: 'look.shape.corners',
    kind: 'select',
    label: 'Corner shape',
    tab: 'look',
    choices: pick(CORNERS),
  },
  hex('look.palette.accent', 'Accent colour'),
  hex('look.palette.accent2', 'Second accent'),
  hex('look.palette.text', 'Text colour'),
  hex('look.palette.bg1', 'Background 1'),
  hex('look.palette.bg2', 'Background 2'),
  hex('look.palette.bg3', 'Background 3'),
  {
    key: 'look.background.kind',
    kind: 'select',
    label: 'Background',
    tab: 'look',
    choices: pick(BACKGROUND_KINDS.filter((k) => k !== 'photo' && k !== 'weather')),
  },
  slider('look.background.angle', 'Background angle', 0, 360),
  slider('look.fx.glow', 'Glow', 0, 100),
  slider('look.fx.grain', 'Grain', 0, 100),
  { key: 'look.fx.scanlines', kind: 'boolean', label: 'Scanlines', tab: 'look' },
  {
    key: 'look.type.family',
    kind: 'select',
    label: 'Font',
    tab: 'look',
    choices: pick(FONT_FAMILIES),
  },
  slider('look.type.scale', 'Text size', 0.85, 1.25, 0.01),
  slider('look.type.weight', 'Text weight', 400, 800, 50),
  {
    key: 'look.type.numerals',
    kind: 'select',
    label: 'Numbers',
    tab: 'look',
    choices: pick(NUMERALS),
  },
  {
    key: 'look.icons.style',
    kind: 'select',
    label: 'Icon style',
    tab: 'look',
    choices: pick(ICON_STYLES),
  },
  slider('look.icons.size', 'Icon size', 0.8, 1.4, 0.05),
];

const RULE_ITEM: readonly FieldSpec[] = [
  { key: 'entity', kind: 'entity', label: 'Entity (default: the card entity)' },
  { key: 'attribute', kind: 'text', label: 'Attribute (empty: the state)' },
  { key: 'operator', kind: 'select', label: 'Test', choices: pick(RULE_OPERATORS), default: '=' },
  { key: 'value', kind: 'text', label: 'Value', help: 'For in: a comma separated list.' },
  { key: 'value2', kind: 'number', label: 'Upper value (between)' },
  {
    key: 'element',
    kind: 'text',
    label: 'Element to style',
    help: 'An element id, card (default) or * for all.',
  },
  { key: 'style.color', kind: 'color', label: 'Colour', help: STYLE_FIELDS.color.help },
  { key: 'style.background', kind: 'color', label: 'Background' },
  { key: 'style.opacity', kind: 'slider', label: 'Opacity', min: 0, max: 1, step: 0.05 },
  { key: 'style.glow', kind: 'slider', label: 'Glow', min: 0, max: 100 },
  { key: 'style.icon', kind: 'icon', label: 'Icon' },
  { key: 'style.text', kind: 'text', label: 'Text' },
  {
    key: 'style.animation',
    kind: 'select',
    label: 'Animation',
    choices: STYLE_FIELDS.animation.choices,
  },
  { key: 'style.visible', kind: 'boolean', label: 'Visible' },
];
const CONDITION_ITEM: readonly FieldSpec[] = [
  {
    key: 'condition',
    kind: 'select',
    label: 'Condition',
    choices: pick(['state', 'numeric_state', 'screen', 'user']),
    required: true,
  },
  { key: 'entity', kind: 'entity', label: 'Entity' },
  { key: 'attribute', kind: 'text', label: 'Attribute' },
  { key: 'state', kind: 'text', label: 'State is' },
  { key: 'state_not', kind: 'text', label: 'State is not' },
  { key: 'above', kind: 'number', label: 'Above' },
  { key: 'below', kind: 'number', label: 'Below' },
  {
    key: 'media_query',
    kind: 'text',
    label: 'Media query',
    help: 'For example (min-width: 768px)',
  },
  { key: 'users', kind: 'text', label: 'User ids', help: 'Comma separated.' },
];

export const ADVANCED_FIELD_SPECS: readonly FieldSpec[] = [
  {
    key: 'height',
    kind: 'number',
    label: 'Minimum height (px)',
    tab: 'advanced',
    min: 40,
    max: 1600,
    step: 10,
  },
  {
    key: 'templating',
    kind: 'select',
    label: 'Text templates',
    tab: 'advanced',
    choices: pick(['simple', 'jinja']),
    default: 'simple',
    help: 'simple: {{ state }} style templates evaluated in the card. jinja: Home Assistant renders them (any Jinja, needs the connection).',
  },
  {
    key: 'rules',
    kind: 'list',
    label: 'Style rules',
    itemLabel: 'Rule',
    tab: 'advanced',
    item: RULE_ITEM,
    help: 'If an entity state or attribute meets a test, style an element. Later rules win.',
  },
  {
    key: 'visibility',
    kind: 'list',
    label: 'Show the card only when',
    itemLabel: 'Condition',
    tab: 'advanced',
    item: CONDITION_ITEM,
    help: 'All conditions must hold. Nested and / or / not conditions: use the YAML editor.',
  },
];

const CARD_ELEMENT: ElementSpec = {
  id: 'card',
  label: 'Card surface',
  groups: ['box', 'text', 'anim', 'visibility'],
};
const HEADING_FIELDS: readonly FieldSpec[] = [
  { key: 'name', kind: 'text', label: 'Title', help: 'Empty: the entity name. Templates work.' },
  { key: 'icon', kind: 'icon', label: 'Icon' },
];

export type CardDeclaration = {
  type: string;
  name: string;
  description: string;
  icon: string;
  /** the card's own content fields (tab `content` unless a field says otherwise) */ fields: readonly FieldSpec[];
  elements: readonly ElementSpec[];
  stub: StubSpec;
  grid: GridSpec;
  heading?: boolean;
  /** what a tap and a hold on the card do when the config says nothing */ tap?: ActionConfig;
  hold?: ActionConfig;
};

/** The full spec: heading fields first, then the card's own, then Look, advanced and the card level actions. The `card` element is added to the elements. */
export function makeSpec(d: CardDeclaration): CardSpec {
  const elementChoices = ['card', ...d.elements.map((e) => e.id)];
  const rules = ADVANCED_FIELD_SPECS.map((f) =>
    f.key === 'rules' && f.item
      ? {
          ...f,
          item: f.item.map((i) =>
            i.key === 'element'
              ? { ...i, help: `One of: ${elementChoices.join(', ')}, or * for all.` }
              : i,
          ),
        }
      : f,
  );
  return {
    type: d.type,
    name: d.name,
    description: d.description,
    icon: d.icon,
    heading: d.heading,
    fields: [
      ...(d.heading === false ? [] : HEADING_FIELDS),
      ...d.fields,
      ...LOOK_FIELD_SPECS,
      ...rules,
      ...ACTION_FIELDS.map((a) => ({ ...a, tab: 'actions' as const })),
    ],
    elements: [
      ...d.elements,
      { ...CARD_ELEMENT, ...(d.tap ? { tap: d.tap } : {}), ...(d.hold ? { hold: d.hold } : {}) },
    ],
    stub: d.stub,
    grid: d.grid,
  };
}

export const ACTION_CHOICES: readonly Choice[] = pick(ACTION_KINDS);
