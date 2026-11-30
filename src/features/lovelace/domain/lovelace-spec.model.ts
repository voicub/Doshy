import type { ActionConfig, ElementStyle } from '@/features/lovelace/domain/lovelace-config.model';

// A card describes itself as DATA: its fields, its elements, how a stub config is chosen and its grid size. The visual editor is built from this description (ha-form schemas),
// the config validator checks against it, and docs/lovelace-cards.md lists it. Pure types.

export type EditorTab = 'content' | 'look' | 'elements' | 'actions' | 'advanced';

export type FieldKind =
  | 'text'
  | 'number'
  | 'slider'
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'entity'
  | 'entities'
  | 'icon'
  | 'color'
  | 'action'
  | 'object'
  | 'list';

export type Choice = { value: string; label: string };

export type FieldSpec = {
  /** the config key; a dotted key (`look.palette.accent`) is a nested value */ key: string;
  kind: FieldKind;
  label: string;
  help?: string;
  default?: unknown;
  tab?: EditorTab;
  choices?: readonly Choice[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** entity pickers: only these domains, and one device class */ domains?: readonly string[];
  deviceClass?: string;
  multiline?: boolean;
  /** `list`: the fields of one row */ item?: readonly FieldSpec[];
  /** `list`: what a row is called ("Series") */ itemLabel?: string;
  required?: boolean;
  /** shown only while another key has one of these values */ when?: {
    key: string;
    equals: unknown;
  };
};

/** Which groups of style fields an element offers in the editor. */
export const ELEMENT_GROUPS = [
  'text',
  'icon',
  'box',
  'line',
  'area',
  'anim',
  'visibility',
  'actions',
] as const;
export type ElementGroup = (typeof ELEMENT_GROUPS)[number];

export type ElementSpec = {
  id: string;
  label: string;
  groups: readonly ElementGroup[];
  /** what the element looks like when the config says nothing (the card's own defaults, shown as placeholders) */ defaults?: ElementStyle;
  /** what a tap does when the config says nothing */ tap?: ActionConfig;
  /** what a hold does when the config says nothing */ hold?: ActionConfig;
};

export type StubSpec = {
  /** `entity:` is set to the first usable entity of these domains */ entity?: {
    domains: readonly string[];
    deviceClass?: string;
  };
  /** `<key>:` is set to a list of up to `count` usable entities of these domains */ entities?: {
    key?: string;
    domains: readonly string[];
    count: number;
    deviceClass?: string;
  };
  /** more keys to put in the stub */ extra?: Record<string, unknown>;
};

export type GridSpec = { columns: number; rows: number; minColumns?: number; minRows?: number };

export type CardSpec = {
  /** the element name and the `type: custom:<type>` of the card */ type: string;
  name: string;
  description: string;
  /** `mdi:...`, for the picker and the docs */ icon: string;
  fields: readonly FieldSpec[];
  elements: readonly ElementSpec[];
  stub: StubSpec;
  grid: GridSpec;
  /** the card draws its own heading from `name` and `icon` (most do): shows the `name` and `icon` fields in the editor */ heading?: boolean;
};

/** One entry of an `ha-form` schema, as Home Assistant's `ha-form` reads it. */
export type FormItem =
  | { name: string; required?: boolean; default?: unknown; selector: Record<string, unknown> }
  | { type: 'grid'; name: ''; schema: FormItem[] }
  | { type: 'expandable'; name: string; title: string; schema: FormItem[] };
