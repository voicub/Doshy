// What a Home Assistant entity IS, in one place: a light, a fan, a heater, a smart plug or a plain switch. Home Assistant only says "switch", and a two gang wall switch with a
// "Fan" and a "Light" gang is two switches, so the name decides, then the id, then the icon, then the plan piece it is drawn as. Everything that counts, draws, tells or switches
// "the lights" asks here (rooms, the glance strip, the 3D markers, scenes, voice commands, routines, Twin health). Pure; the table of words is entity-class-words.constants.ts.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { domainOf, type HAState } from './ha-state.model';
import {
  FAN_TERMS,
  HEATER_TERMS,
  LIGHT_TERMS,
  OUTLET_TERMS,
  type Term,
} from './entity-class-words.constants';

export type EntityClass = 'light' | 'fan' | 'heater' | 'outlet' | 'switch' | 'other';
/** What decided it: Home Assistant's domain, the friendly name, the id, the icon, the device class, the plan piece (a light fixture), or nothing (a plain switch). */
export type ClassBy = 'domain' | 'name' | 'id' | 'icon' | 'device-class' | 'fixture' | 'default';

export type ClassInput = {
  entity: string;
  /** The friendly name. */
  name?: string;
  deviceClass?: string;
  /** The `icon` attribute (`mdi:fan`). */
  icon?: string;
  /** The catalog kind of the plan piece the entity is linked to. */
  kind?: string;
};

export type EntityClassification = {
  cls: EntityClass;
  by: ClassBy;
  /** One calm sentence for the UI: "Named Fan, so it counts as a fan, not a light." */
  why: string;
};

/** A word for lists and tooltips. */
export const CLASS_LABEL: Record<EntityClass, string> = {
  light: 'light',
  fan: 'fan',
  heater: 'heater',
  outlet: 'smart plug',
  switch: 'switch',
  other: 'device',
};

/** The plan kinds that are a fan. A fan entity (or a switch that says fan) belongs on one of these, a light fixture is wrong for it. */
export const FAN_KINDS: readonly string[] = [
  'ap_extractor_fan',
  'ap_ceiling_fan',
  'ap_fan_floor',
  'ap_fan_tower',
];

const strip = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const wordsOf = (s: string): string[] =>
  strip(s)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const has = (words: readonly string[], terms: readonly Term[]): boolean =>
  words.some((w) =>
    terms.some(({ term, mode }) =>
      mode === 'word'
        ? w === term || w === `${term}s`
        : mode === 'prefix'
          ? w.startsWith(term)
          : w.includes(term),
    ),
  );

type Families = { fan: boolean; light: boolean; heater: boolean; outlet: boolean };
const familiesOf = (text: string): Families => {
  const w = wordsOf(text);
  return {
    fan: has(w, FAN_TERMS),
    light: has(w, LIGHT_TERMS),
    heater: has(w, HEATER_TERMS),
    outlet: has(w, OUTLET_TERMS),
  };
};

/** True for a catalog kind that is a light fixture (it has a light of its own). */
export const isLightKind = (kind: string | undefined): boolean => !!kind && !!CATALOG[kind]?.light;
export const isFanKind = (kind: string | undefined): boolean => !!kind && FAN_KINDS.includes(kind);

const SWITCHLIKE = ['switch', 'input_boolean'];

/** Which family a piece of text names, or null when it names none. A text naming a fan and a light ("Fan light") is a light: the light is what you switch. */
function fromText(f: Families, kindLight: boolean): EntityClass | null {
  if (f.fan && !f.light) return 'fan';
  if (f.heater && !f.light && !f.fan) return 'heater';
  if (f.outlet && !f.fan && !f.heater) return kindLight ? 'light' : 'outlet';
  if (f.light) return 'light';
  return null;
}

function why(cls: EntityClass, by: ClassBy, shown: string, notLight: boolean): string {
  if (by === 'domain')
    return `Home Assistant lists it as ${cls === 'light' ? 'a light' : 'a fan'}.`;
  if (by === 'fixture') return 'It drives a light fixture, so it counts as a light.';
  if (by === 'default') return 'A plain switch.';
  const source =
    by === 'name'
      ? `Named ${shown}`
      : by === 'id'
        ? `Its id says ${CLASS_LABEL[cls]}`
        : `Its icon says ${CLASS_LABEL[cls]}`;
  if (cls === 'fan') return `${source}, so it counts as a fan${notLight ? ', not a light' : ''}.`;
  if (cls === 'light') return `${source}, so it counts as a light.`;
  if (cls === 'heater')
    return `${source}, so it counts as a heater${notLight ? ', not a light' : ''}.`;
  return `${source}, so it is a smart plug.`;
}

/**
 * What the entity is. A `light.*` is a light and a `fan.*` is a fan. A `switch.*` or `input_boolean.*` is decided by the first of these that names a family:
 * its friendly name, its id, its icon; then a smart plug device class; then a light fixture as plan piece; else it is a plain switch. So a switch named "Fan" is a fan even
 * when the plan draws it as a ceiling light, a switch named "Light" is a light, and a smart plug is a light only when its piece is a light fixture.
 */
export function classifyEntity(i: ClassInput): EntityClassification {
  const domain = domainOf(i.entity);
  if (domain === 'light')
    return { cls: 'light', by: 'domain', why: why('light', 'domain', '', false) };
  if (domain === 'fan') return { cls: 'fan', by: 'domain', why: why('fan', 'domain', '', false) };
  if (!SWITCHLIKE.includes(domain)) return { cls: 'other', by: 'default', why: '' };

  const kindLight = isLightKind(i.kind);
  const name = i.name?.trim() ?? '';
  const signals: [ClassBy, string][] = [
    ['name', name],
    ['id', i.entity.slice(i.entity.indexOf('.') + 1)],
    ['icon', i.icon ?? ''],
  ];
  for (const [by, text] of signals) {
    const cls = text ? fromText(familiesOf(text), kindLight) : null;
    if (cls) return { cls, by, why: why(cls, by, name, kindLight) };
  }
  if (i.deviceClass?.toLowerCase() === 'outlet')
    return kindLight
      ? { cls: 'light', by: 'fixture', why: why('light', 'fixture', '', false) }
      : { cls: 'outlet', by: 'device-class', why: 'Home Assistant lists it as a smart plug.' };
  if (kindLight) return { cls: 'light', by: 'fixture', why: why('light', 'fixture', '', false) };
  return { cls: 'switch', by: 'default', why: why('switch', 'default', '', false) };
}

/** The input for a state (the usual caller has a state, an entity id and maybe the plan piece's kind). */
export const classInputOf = (
  entity: string,
  st: HAState | undefined,
  kind?: string,
): ClassInput => ({
  entity,
  name: st?.attributes.friendly_name,
  deviceClass: st?.attributes.device_class,
  icon: st?.attributes.icon,
  ...(kind ? { kind } : {}),
});

export const classifyState = (
  entity: string,
  st: HAState | undefined,
  kind?: string,
): EntityClassification => classifyEntity(classInputOf(entity, st, kind));

/** A light by this rule: the single question "is this a light?" every counter and marker asks. */
export const isLightEntity = (entity: string, st: HAState | undefined, kind?: string): boolean =>
  classifyState(entity, st, kind).cls === 'light';

export const isFanEntity = (entity: string, st: HAState | undefined, kind?: string): boolean =>
  classifyState(entity, st, kind).cls === 'fan';
