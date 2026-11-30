import { isRecord } from '@/core/utils/guards.utils';
import { ACTION_KINDS, RULE_OPERATORS } from '@/features/lovelace/domain/lovelace-config.model';
import { pickEntities } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  ACTION_FIELDS,
  GROUP_FIELDS,
  STYLE_FIELDS,
} from '@/features/lovelace/domain/lovelace-style-fields.constants';
import type {
  CardSpec,
  ElementSpec,
  FieldSpec,
  FormItem,
} from '@/features/lovelace/domain/lovelace-spec.model';

// What a CardSpec is good for: nested values by dotted key, validating a config with plain messages, the ha-form schema of a field list and the stub config of a new card. Pure.

export const ENTITY_ID_RE = /^[a-z0-9_]+\.[a-z0-9_]+$/;

export function getPath(obj: unknown, path: string): unknown {
  let cur = obj;
  for (const k of path.split('.')) {
    if (!isRecord(cur)) return undefined;
    cur = cur[k];
  }
  return cur;
}

/** A copy of `obj` with `path` set; `undefined`, `null` or '' removes the key and any parent left empty. */
export function setPath<T extends Record<string, unknown>>(
  obj: T,
  path: string,
  value: unknown,
): T {
  const [head, ...rest] = path.split('.');
  const out: Record<string, unknown> = { ...obj };
  const gone = value === undefined || value === null || value === '';
  if (!rest.length) {
    if (gone) delete out[head];
    else out[head] = value;
    return out as T;
  }
  const child = setPath(isRecord(out[head]) ? out[head] : {}, rest.join('.'), value);
  if (Object.keys(child).length) out[head] = child;
  else delete out[head];
  return out as T;
}

/** The values of `fields` as one flat object keyed by field key (dotted keys stay dotted): what an `ha-form` edits. */
export const flatten = (config: unknown, fields: readonly FieldSpec[]): Record<string, unknown> =>
  Object.fromEntries(
    fields.flatMap((f) =>
      getPath(config, f.key) === undefined ? [] : [[f.key, getPath(config, f.key)]],
    ),
  );

// ---- validation ---------------------------------------------------------------------------------------------------------------------

const label = (f: FieldSpec): string => `"${f.key}"`;

function checkField(f: FieldSpec, v: unknown, out: string[]): void {
  if (v === undefined || v === null || v === '') {
    if (f.required) out.push(`${label(f)} is required (${f.label}).`);
    return;
  }
  switch (f.kind) {
    case 'number':
    case 'slider':
      if (typeof v !== 'number' || !Number.isFinite(v)) out.push(`${label(f)} must be a number.`);
      break;
    case 'boolean':
      if (typeof v !== 'boolean') out.push(`${label(f)} must be true or false.`);
      break;
    case 'text':
    case 'color':
    case 'icon':
      if (typeof v !== 'string' && typeof v !== 'number') out.push(`${label(f)} must be text.`);
      break;
    case 'select':
      if (f.choices && !f.choices.some((c) => c.value === v))
        out.push(`${label(f)} must be one of: ${f.choices.map((c) => c.value).join(', ')}.`);
      break;
    case 'multiselect':
      if (!Array.isArray(v) || (f.choices && v.some((x) => !f.choices?.some((c) => c.value === x))))
        out.push(
          `${label(f)} must be a list of: ${(f.choices ?? []).map((c) => c.value).join(', ')}.`,
        );
      break;
    case 'entity':
      if (typeof v !== 'string' || !ENTITY_ID_RE.test(v))
        out.push(`${label(f)} must be an entity id such as ${f.domains?.[0] ?? 'sensor'}.kitchen.`);
      break;
    case 'entities':
      if (
        !Array.isArray(v) ||
        v.some(
          (x) =>
            !(typeof x === 'string'
              ? ENTITY_ID_RE.test(x)
              : isRecord(x) && typeof x.entity === 'string' && ENTITY_ID_RE.test(x.entity)),
        )
      )
        out.push(`${label(f)} must be a list of entity ids (or { entity: ... } rows).`);
      break;
    case 'action':
      if (!isRecord(v) || !(ACTION_KINDS as readonly string[]).includes(String(v.action)))
        out.push(`${label(f)} needs an action: one of ${ACTION_KINDS.join(', ')}.`);
      break;
    case 'list':
      if (!Array.isArray(v)) out.push(`${label(f)} must be a list.`);
      else
        v.forEach((row, i) => {
          if (typeof row === 'string' && f.item?.some((x) => x.key === 'entity')) {
            if (!ENTITY_ID_RE.test(row))
              out.push(`${label(f)} row ${i + 1} must be an entity id such as sensor.kitchen.`);
            return; // a plain entity id is a row with nothing else set (Home Assistant's own entities lists allow it)
          }
          if (!isRecord(row)) {
            out.push(`${label(f)} row ${i + 1} must be an object.`);
            return;
          }
          for (const sub of f.item ?? []) {
            const subOut: string[] = [];
            checkField(sub, getPath(row, sub.key), subOut);
            out.push(...subOut.map((m) => `${label(f)} row ${i + 1}: ${m}`));
          }
        });
      break;
    default:
      break;
  }
}

function checkElements(spec: CardSpec, elements: unknown, out: string[]): void {
  if (elements === undefined) return;
  if (!isRecord(elements))
    return void out.push('"elements" must be an object of element settings.');
  const known = ['card', ...spec.elements.map((e) => e.id)];
  for (const [id, cfg] of Object.entries(elements)) {
    if (!known.includes(id)) {
      out.push(`Unknown element "${id}". Elements of ${spec.type}: ${known.join(', ')}.`);
      continue;
    }
    if (!isRecord(cfg)) {
      out.push(`elements.${id} must be an object of style settings.`);
      continue;
    }
    for (const [k, v] of Object.entries(cfg)) {
      const sf = STYLE_FIELDS[k as keyof typeof STYLE_FIELDS] as FieldSpec | undefined;
      const af = ACTION_FIELDS.find((a) => a.key === k);
      if (!sf && !af) out.push(`elements.${id}.${k} is not a style setting.`);
      else {
        const sub: string[] = [];
        checkField(sf ?? af!, v, sub);
        out.push(...sub.map((m) => `elements.${id}: ${m}`));
      }
    }
  }
}

function checkRules(rules: unknown, out: string[]): void {
  if (rules === undefined) return;
  if (!Array.isArray(rules)) return void out.push('"rules" must be a list.');
  rules.forEach((r, i) => {
    if (!isRecord(r)) {
      out.push(`rules row ${i + 1} must be an object.`);
      return;
    }
    if (
      r.operator !== undefined &&
      !(RULE_OPERATORS as readonly string[]).includes(String(r.operator))
    )
      out.push(`rules row ${i + 1}: operator must be one of ${RULE_OPERATORS.join(', ')}.`);
    if (r.entity !== undefined && !ENTITY_ID_RE.test(String(r.entity)))
      out.push(`rules row ${i + 1}: "entity" must be an entity id.`);
    if (r.style !== undefined && !isRecord(r.style))
      out.push(`rules row ${i + 1}: "style" must be an object of style settings.`);
  });
}

/** The problems of a config as plain sentences (empty = fine). Extra keys are left alone (Home Assistant adds some). */
export function validateConfig(spec: CardSpec, raw: unknown): string[] {
  if (!isRecord(raw)) return [`${spec.type} needs settings (at least type: custom:${spec.type}).`];
  const out: string[] = [];
  for (const f of spec.fields) {
    const sub: string[] = [];
    checkField(f, getPath(raw, f.key), sub);
    out.push(...sub);
  }
  checkElements(spec, raw.elements, out);
  checkRules(raw.rules, out);
  return out;
}

// ---- ha-form schemas ----------------------------------------------------------------------------------------------------------------

const opt = (v: object) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined));

/** The ha-form entry of a field, or null for the kinds the editor draws itself (`list`). */
export function fieldItem(f: FieldSpec): FormItem | null {
  const base = {
    name: f.key,
    ...(f.required ? { required: true } : {}),
    ...(f.default !== undefined ? { default: f.default } : {}),
  };
  const sel = (selector: Record<string, unknown>): FormItem => ({ ...base, selector });
  switch (f.kind) {
    case 'text':
    case 'color':
      return sel({ text: f.multiline ? { multiline: true } : {} });
    case 'number':
      return sel({
        number: opt({
          min: f.min,
          max: f.max,
          step: f.step ?? 1,
          mode: 'box',
          unit_of_measurement: f.unit,
        }),
      });
    case 'slider':
      return sel({
        number: opt({
          min: f.min ?? 0,
          max: f.max ?? 100,
          step: f.step ?? 1,
          mode: 'slider',
          unit_of_measurement: f.unit,
        }),
      });
    case 'boolean':
      return sel({ boolean: {} });
    case 'select':
      return sel({
        select: {
          mode: 'dropdown',
          options: (f.choices ?? []).map((c) => ({ value: c.value, label: c.label })),
        },
      });
    case 'multiselect':
      return sel({
        select: {
          mode: 'list',
          multiple: true,
          options: (f.choices ?? []).map((c) => ({ value: c.value, label: c.label })),
        },
      });
    case 'entity':
      return sel({
        entity: opt({
          domain: f.domains ? [...f.domains] : undefined,
          device_class: f.deviceClass,
        }),
      });
    case 'entities':
      return sel({
        entity: opt({
          multiple: true,
          domain: f.domains ? [...f.domains] : undefined,
          device_class: f.deviceClass,
        }),
      });
    case 'icon':
      return sel({ icon: {} });
    case 'action':
      return sel({ ui_action: {} });
    case 'object':
      return sel({ object: {} });
    default:
      return null;
  }
}

export const formSchema = (fields: readonly FieldSpec[]): FormItem[] =>
  fields.flatMap((f) => fieldItem(f) ?? []);

/** The fields an element offers, from its groups (a field two groups share is listed once). */
export function elementFields(el: ElementSpec): FieldSpec[] {
  const seen = new Set<string>();
  const out: FieldSpec[] = [];
  for (const g of el.groups) {
    const keys = g === 'actions' ? ACTION_FIELDS.map((a) => a.key) : GROUP_FIELDS[g];
    for (const k of keys) {
      if (seen.has(k)) continue;
      seen.add(k);
      const f =
        g === 'actions'
          ? ACTION_FIELDS.find((a) => a.key === k)
          : STYLE_FIELDS[k as keyof typeof STYLE_FIELDS];
      if (f) out.push(f);
    }
  }
  return out;
}

// ---- stubs --------------------------------------------------------------------------------------------------------------------------

/** A starting config for a new card from the picker: real entities of `hass` where the card wants some. */
export function stubConfig(
  spec: CardSpec,
  hass: Pick<Hass, 'states'> | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = { type: `custom:${spec.type}`, ...(spec.stub.extra ?? {}) };
  if (!hass) return out;
  if (spec.stub.entity) {
    const [id] = pickEntities(hass, spec.stub.entity.domains, 1, spec.stub.entity.deviceClass);
    if (id) out.entity = id;
  }
  if (spec.stub.entities) {
    const ids = pickEntities(
      hass,
      spec.stub.entities.domains,
      spec.stub.entities.count,
      spec.stub.entities.deviceClass,
    );
    const key = spec.stub.entities.key ?? 'entities';
    const asRows = spec.fields.find((f) => f.key === key)?.kind === 'list'; // a list field holds rows the editor can edit: { entity }
    if (ids.length) out[key] = asRows ? ids.map((entity) => ({ entity })) : ids;
  }
  return out;
}
