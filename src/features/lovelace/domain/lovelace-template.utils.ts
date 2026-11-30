import { domainOf, nameOf, unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';

/**
 * JS-free text templates for the cards: `{{ state }}`, `{{ attr.brightness_pct }}`, `{{ name | upper }}`, `{{ states('sensor.x') | float * 2 | round(1) }}`. A small subset of
 * Jinja that is parsed here (never evaluated as JavaScript): names, `states()` `state_attr()` `is_state()`, numbers and strings, `+ - * /`, and filters. Anything it does not
 * understand renders empty instead of throwing; `{% ... %}` blocks need real Jinja (`templating: jinja` on the card, Home Assistant renders them). Pure.
 */

export type TemplateContext = {
  entity?: HassEntity;
  states: HassStates;
  /** other values a card exposes (`value`, `min`, `max`, `label`) */ extra?: Record<
    string,
    unknown
  >;
};

export const needsJinja = (tpl: string): boolean => /\{%/.test(tpl) || /\{#/.test(tpl);
export const hasTemplate = (tpl: string): boolean => tpl.includes('{{');

type Tok = {
  k: 'num' | 'str' | 'id' | 'op' | 'pipe' | 'lp' | 'rp' | 'comma' | 'dot' | 'lb' | 'rb';
  v: string;
};

function tokenize(src: string): Tok[] | null {
  const out: Tok[] = [];
  const re =
    /\s*(?:(\d+(?:\.\d+)?)|'([^']*)'|"([^"]*)"|([A-Za-z_][A-Za-z0-9_]*)|([+\-*/])|(\|)|(\()|(\))|(,)|(\.)|(\[)|(\]))/y;
  let i = 0;
  while (i < src.length) {
    if (/^\s*$/.test(src.slice(i))) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) return null;
    i = re.lastIndex;
    const kinds: Tok['k'][] = [
      'num',
      'str',
      'str',
      'id',
      'op',
      'pipe',
      'lp',
      'rp',
      'comma',
      'dot',
      'lb',
      'rb',
    ];
    const idx = m.slice(1).findIndex((x) => x !== undefined);
    out.push({ k: kinds[idx], v: m[idx + 1] });
  }
  return out;
}

type Val = string | number | boolean | undefined | unknown[] | Record<string, unknown>;

const num = (v: Val): number => (typeof v === 'number' ? v : Number(v));
const text = (v: Val): string =>
  v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);

const FILTERS: Record<string, (v: Val, args: Val[]) => Val> = {
  round: (v, [d]) => {
    const n = num(v);
    if (!Number.isFinite(n)) return v;
    const f = 10 ** (Number(d) || 0);
    return Math.round(n * f) / f;
  },
  int: (v, [d]) =>
    Number.isFinite(parseInt(text(v), 10)) ? parseInt(text(v), 10) : ((d as number) ?? 0),
  float: (v, [d]) => (Number.isFinite(num(v)) ? num(v) : ((d as number) ?? 0)),
  abs: (v) => Math.abs(num(v)),
  upper: (v) => text(v).toUpperCase(),
  lower: (v) => text(v).toLowerCase(),
  title: (v) => text(v).replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()),
  capitalize: (v) => text(v).charAt(0).toUpperCase() + text(v).slice(1).toLowerCase(),
  trim: (v) => text(v).trim(),
  default: (v, [d]) =>
    v === undefined || v === '' || v === 'unknown' || v === 'unavailable' ? d : v,
  replace: (v, [a, b]) => text(v).split(text(a)).join(text(b)),
  truncate: (v, [n]) =>
    text(v).length > Number(n) ? `${text(v).slice(0, Math.max(0, Number(n) - 1))}...` : text(v),
  length: (v) => (Array.isArray(v) ? v.length : text(v).length),
  string: (v) => text(v),
  fmt: (v, [d]) => formatNumber(num(v), d === undefined ? undefined : Number(d)),
  percent: (v, [d]) => `${formatNumber(num(v) * 100, d === undefined ? 0 : Number(d))}%`,
};

class Parser {
  private p = 0;
  constructor(
    private readonly t: Tok[],
    private readonly ctx: TemplateContext,
  ) {}

  run(): Val {
    const v = this.sum();
    if (this.p < this.t.length) throw new Error('trailing');
    return v;
  }
  private peek = (): Tok | undefined => this.t[this.p];
  private eat = (): Tok => this.t[this.p++];

  private sum(): Val {
    let l = this.prod();
    for (let t = this.peek(); t?.k === 'op' && (t.v === '+' || t.v === '-'); t = this.peek()) {
      this.eat();
      const r = this.prod();
      l =
        t.v === '+'
          ? typeof l === 'string' || typeof r === 'string'
            ? text(l) + text(r)
            : num(l) + num(r)
          : num(l) - num(r);
    }
    return l;
  }
  private prod(): Val {
    let l = this.filtered();
    for (let t = this.peek(); t?.k === 'op' && (t.v === '*' || t.v === '/'); t = this.peek()) {
      this.eat();
      const r = this.filtered();
      l = t.v === '*' ? num(l) * num(r) : num(r) === 0 ? undefined : num(l) / num(r);
    }
    return l;
  }
  private filtered(): Val {
    let v = this.primary();
    while (this.peek()?.k === 'pipe') {
      this.eat();
      const name = this.eat();
      if (name?.k !== 'id') throw new Error('filter');
      const args: Val[] = [];
      if (this.peek()?.k === 'lp') this.args(args);
      const f = FILTERS[name.v];
      if (!f) throw new Error(`filter ${name.v}`);
      v = f(v, args);
    }
    return v;
  }
  private args(into: Val[]): void {
    this.eat(); // (
    while (this.peek() && this.peek()?.k !== 'rp') {
      into.push(this.sum());
      if (this.peek()?.k === 'comma') this.eat();
    }
    if (this.eat()?.k !== 'rp') throw new Error('paren');
  }
  private primary(): Val {
    const t = this.eat();
    if (!t) throw new Error('end');
    if (t.k === 'num') return Number(t.v);
    if (t.k === 'str') return t.v;
    if (t.k === 'op' && t.v === '-') return -num(this.primary());
    if (t.k === 'lp') {
      const v = this.sum();
      if (this.eat()?.k !== 'rp') throw new Error('paren');
      return v;
    }
    if (t.k !== 'id') throw new Error('token');
    if (this.peek()?.k === 'lp') {
      const args: Val[] = [];
      this.args(args);
      return this.call(t.v, args);
    }
    let v = this.name(t.v);
    for (;;) {
      const n = this.peek();
      if (n?.k === 'dot') {
        this.eat();
        v = this.member(v, this.eat()?.v ?? '');
      } else if (n?.k === 'lb') {
        this.eat();
        const key = this.sum();
        if (this.eat()?.k !== 'rb') throw new Error('bracket');
        v = this.member(v, text(key));
      } else return v;
    }
  }
  private member(v: Val, key: string): Val {
    return v && typeof v === 'object' ? ((v as Record<string, unknown>)[key] as Val) : undefined;
  }
  private name(id: string): Val {
    const { entity, states, extra } = this.ctx;
    switch (id) {
      case 'state':
        return entity?.state;
      case 'attr':
      case 'attributes':
        return entity?.attributes as Record<string, unknown> | undefined;
      case 'name':
        return entity ? nameOf(entity) : undefined;
      case 'entity_id':
        return entity?.entity_id;
      case 'unit':
        return unitOf(entity);
      case 'domain':
        return entity ? domainOf(entity.entity_id) : undefined;
      case 'last_changed':
        return entity?.last_changed;
      case 'true':
      case 'True':
        return true;
      case 'false':
      case 'False':
        return false;
      case 'states':
        return Object.fromEntries(Object.entries(states).map(([k, s]) => [k, s.state]));
      default:
        return extra?.[id] as Val;
    }
  }
  private call(fn: string, a: Val[]): Val {
    const st = (id: Val): HassEntity | undefined => this.ctx.states[text(id)];
    switch (fn) {
      case 'states':
        return st(a[0])?.state;
      case 'state_attr':
        return st(a[0])?.attributes[text(a[1])] as Val;
      case 'is_state':
        return st(a[0])?.state === text(a[1]);
      case 'has_value':
        return !['unavailable', 'unknown', undefined].includes(st(a[0])?.state);
      default:
        throw new Error(`function ${fn}`);
    }
  }
}

/** The value of one expression (the text between the braces), or undefined when it cannot be read. */
export function evalExpression(src: string, ctx: TemplateContext): Val {
  const toks = tokenize(src);
  if (!toks?.length) return undefined;
  try {
    return new Parser(toks, ctx).run();
  } catch {
    return undefined;
  }
}

/** A template with every `{{ ... }}` replaced; text without braces comes back unchanged. */
export function renderTemplate(tpl: string, ctx: TemplateContext): string {
  if (!hasTemplate(tpl)) return tpl;
  return tpl.replace(/\{\{([\s\S]*?)\}\}/g, (_m, expr: string) => {
    const v = evalExpression(expr, ctx);
    return typeof v === 'number' && !Number.isInteger(v)
      ? String(Math.round(v * 1e6) / 1e6)
      : text(v);
  });
}
