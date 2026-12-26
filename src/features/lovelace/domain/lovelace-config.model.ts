// The configuration every Doshy card shares (docs/lovelace-cards.md, "The config model"). Cards add their own keys (`entities`, `series`, ...). Pure types; the validators are in
// lovelace-config.utils.ts and lovelace-schema.utils.ts.

export const ACTION_KINDS = [
  'more-info',
  'toggle',
  'perform-action',
  'call-service',
  'navigate',
  'url',
  'doshy-scene',
  'none',
] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

/** Home Assistant's own action object (`tap_action: { action: toggle }`), plus `doshy-scene`: run the entity as a scene, script or automation. */
export type ActionConfig = {
  action: ActionKind;
  entity?: string;
  /** `perform-action` / `call-service`: `light.turn_on` */ perform_action?: string;
  service?: string;
  data?: Record<string, unknown>;
  target?: Record<string, unknown>;
  service_data?: Record<string, unknown>;
  navigation_path?: string;
  url_path?: string;
  /** `true`, or `{ text: 'Sure?' }`: ask first */ confirmation?: boolean | { text?: string };
};

export const ANIMATIONS = ['none', 'pulse', 'breathe', 'spin', 'bloom'] as const;
export type Animation = (typeof ANIMATIONS)[number];

/** What any element of a card may be styled with. A card declares which of these apply to which element (its `ElementSpec`). */
export type ElementStyle = {
  /** any CSS colour, a theme variable (`var(--primary-color)`), `accent`, `accent2`, `text`, or `state` (the entity's own colour) */ color?: string;
  /** 0..1 */ opacity?: number;
  /** px: icon size, dot size, ring thickness */ size?: number;
  /** px: line width, bar thickness */ width?: number;
  /** SVG dash pattern, `4 3` */ dash?: string;
  /** 0..1 fill opacity of an area or a bar */ fill?: number;
  /** area and bar fills fade out */ gradient?: boolean;
  gradient_to?: string;
  background?: string;
  font_family?: string;
  /** px */ font_size?: number;
  /** 100..900 */ font_weight?: number;
  /** px */ letter_spacing?: number;
  align?: 'left' | 'center' | 'right';
  /** px */ padding?: number;
  /** px */ radius?: number;
  /** px */ border?: number;
  border_color?: string;
  /** 0..100 */ shadow?: number;
  /** 0..100 */ glow?: number;
  /** px, backdrop blur */ blur?: number;
  animation?: Animation;
  /** 0.25..4, 1 = normal */ animation_speed?: number;
  /** `false` hides the element */ visible?: boolean;
  /** `mdi:...`, or empty for the entity's own icon */ icon?: string;
  picture?: string;
  /** text of the element, with `{{ state }}` style templates */ text?: string;
};
export type ElementConfig = ElementStyle & {
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
};

export const RULE_OPERATORS = [
  '=',
  '!=',
  '<',
  '>',
  '<=',
  '>=',
  'in',
  'between',
  'contains',
] as const;
export type RuleOperator = (typeof RULE_OPERATORS)[number];
export type RuleValue = string | number | boolean;

/** If the entity's state (or attribute) meets the test, `style` is applied on `element` (`card` is the card itself, `*` every element). Later rules win. */
export type RuleConfig = {
  /** default: the card's own entity */ entity?: string;
  /** default: the state itself */ attribute?: string;
  operator?: RuleOperator;
  value?: RuleValue | RuleValue[];
  /** upper end of `between` */ value2?: number;
  /** element id, `card` (default) or `*` */ element?: string;
  style?: ElementStyle;
};

export type ConditionConfig = {
  condition: 'state' | 'numeric_state' | 'screen' | 'user' | 'and' | 'or' | 'not';
  entity?: string;
  attribute?: string;
  state?: string | string[];
  state_not?: string | string[];
  above?: number | string;
  below?: number | string;
  media_query?: string;
  users?: string[] | string;
  conditions?: ConditionConfig[];
};

export type PerformanceMode = 'auto' | 'eco' | 'full';
export type ThemeMode = 'auto' | 'light' | 'dark';

export type DoshyBaseConfig = {
  type: string;
  /** the card's main entity, when it has one */ entity?: string;
  /** a name that replaces the entity's friendly name */ name?: string;
  icon?: string;
  /** a Look: `ha` (the default: follow the Home Assistant theme), a preset id, or an object with a preset id and sparse overrides (palette, card, shape, type, fx, icons), the JSON the Look studio exports; unknown keys are dropped */ look?:
    string | Record<string, unknown>;
  performance?: PerformanceMode;
  theme?: ThemeMode;
  /** `simple` (default): `{{ state }}` templates evaluated here; `jinja`: Home Assistant renders text templates (any Jinja) */ templating?:
    'simple' | 'jinja';
  /** px, a minimum height for the card */ height?: number;
  elements?: Record<string, ElementConfig>;
  rules?: RuleConfig[];
  visibility?: ConditionConfig[];
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
};
