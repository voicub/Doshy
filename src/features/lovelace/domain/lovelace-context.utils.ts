import type {
  Animation,
  ElementStyle,
  RuleConfig,
} from '@/features/lovelace/domain/lovelace-config.model';
import type { DoshyBaseConfig } from '@/features/lovelace/domain/lovelace-config.model';
import {
  iconOf,
  lampIconOf,
  nameOf,
  stateColor,
  stateLabel,
  stateOf,
} from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import { attrs, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { matchingRules, ruleStyle } from '@/features/lovelace/domain/lovelace-rules.utils';
import type { CardSpec } from '@/features/lovelace/domain/lovelace-spec.model';
import { animationOf, cssValue, styleToCss } from '@/features/lovelace/domain/lovelace-style.utils';
import {
  hasTemplate,
  needsJinja,
  renderTemplate,
} from '@/features/lovelace/domain/lovelace-template.utils';

/**
 * What a card's `content()` gets: the config, the states and the helpers that turn them into markup with the person's styling applied (element styles, rules, templates, icons,
 * action hooks). Every helper takes an ELEMENT id (declared in the card's spec) and optionally the entity that element shows; style = the card's defaults for the element, then
 * `elements.<id>`, then the matching rules (later wins). Pure: it only reads what it is given.
 */
export type ContextEnv = {
  /** `ha-state-icon` exists on this page: entity icons use it (it knows state based icons) */ stateIcon: boolean;
  /** text a Jinja template rendered by Home Assistant (key: `<entity>|<template>`), filled in by the card */ jinja: ReadonlyMap<
    string,
    string
  >;
  /** templates the card wants Home Assistant to render, collected during the render */ wanted: Map<
    string,
    { template: string; entity?: string }
  >;
  locale?: string;
  /** `hass.formatEntityState`, when Home Assistant has it */ format?: (st: HassEntity) => string;
};

export class CardContext {
  private readonly matched = new Map<string, RuleConfig[]>();
  private readonly specs: Map<string, CardSpec['elements'][number]>;

  constructor(
    readonly cfg: DoshyBaseConfig & Record<string, unknown>,
    readonly states: HassStates,
    readonly spec: CardSpec,
    readonly env: ContextEnv,
  ) {
    this.specs = new Map(spec.elements.map((e) => [e.id, e]));
  }

  /** The state of an entity (the card's own `entity` when `id` is omitted). */
  st(id?: string): HassEntity | undefined {
    return stateOf(this.states, id ?? this.cfg.entity);
  }

  /** The friendly name of an entity, or the card's `name` for the card's own entity. */
  name(id?: string): string {
    if (!id || id === this.cfg.entity)
      return this.cfg.name || nameOf(this.st(id), id ?? this.cfg.entity ?? '');
    return nameOf(this.st(id), id);
  }

  private rules(entityId?: string): RuleConfig[] {
    const key = entityId ?? '';
    let m = this.matched.get(key);
    if (!m) {
      m = matchingRules(this.cfg.rules, this.states, this.st(entityId));
      this.matched.set(key, m);
    }
    return m;
  }

  /** The full style of an element for the entity it shows. */
  style(element: string, entityId?: string): ElementStyle {
    const own = this.cfg.elements?.[element] ?? {};
    return {
      ...(this.specs.get(element)?.defaults ?? {}),
      ...stripEmpty(own),
      ...ruleStyle(this.rules(entityId), element),
    };
  }

  visible(element: string, entityId?: string): boolean {
    return this.style(element, entityId).visible !== false;
  }

  /** The `style` attribute value of an HTML element. */
  css(element: string, entityId?: string, extra = ''): string {
    const s = this.style(element, entityId);
    const sc = stateColor(this.st(entityId));
    return [styleToCss(s, sc), animationOf(s).style, extra].filter(Boolean).join(';');
  }

  /** The animation class (`anim-pulse`...) of an element, or ''. */
  anim(element: string, entityId?: string): string {
    return animationOf(this.style(element, entityId)).cls;
  }

  /** `class="..." style="..."` for an HTML element of the card. */
  at(element: string, classes = '', entityId?: string, extra = ''): string {
    return attrs({
      class: [classes, this.anim(element, entityId)].filter(Boolean).join(' ') || undefined,
      style: this.css(element, entityId, extra) || undefined,
    });
  }

  /** Template context for `{{ ... }}`. */
  private tpl(entityId?: string) {
    return { entity: this.st(entityId), states: this.states };
  }

  /** The text of an element, templates rendered and HTML escaped: its `text` setting, else `fallback`. Jinja mode asks Home Assistant (until it answers: the simple rendering). */
  text(element: string, fallback: string, entityId?: string): string {
    const raw = this.style(element, entityId).text ?? fallback;
    return esc(this.render(raw, entityId));
  }

  /** A template rendered to plain text (not escaped). */
  render(raw: string, entityId?: string): string {
    if (this.cfg.templating === 'jinja' && (hasTemplate(raw) || needsJinja(raw))) {
      const key = `${entityId ?? ''}|${raw}`;
      this.env.wanted.set(key, { template: raw, entity: entityId ?? this.cfg.entity });
      return this.env.jinja.get(key) ?? renderTemplate(raw, this.tpl(entityId));
    }
    return renderTemplate(raw, this.tpl(entityId));
  }

  /** The icon of an element: its picture, its `icon`, else the card's `icon` (for the card's own entity), else the entity's own. */
  icon(element: string, entityId?: string, fallback?: string): string {
    const s = this.style(element, entityId);
    const id = entityId ?? this.cfg.entity;
    const classes = ['dc-icon', this.anim(element, entityId)].filter(Boolean).join(' ');
    const style = this.css(element, entityId);
    if (s.visible === false) return '';
    const pic = cssValue(s.picture);
    if (s.picture && pic && /^(https?:)?\/\/|^\/|^data:image\//i.test(s.picture))
      return `<span class="${classes}" part="icon" style="${esc(style)}"><img alt="" src="${esc(s.picture)}"></span>`;
    const own = s.icon || (id === this.cfg.entity ? this.cfg.icon : undefined);
    if (own)
      return `<span class="${classes}" part="icon" style="${esc(style)}"><ha-icon icon="${esc(own)}"></ha-icon></span>`;
    if (id && this.env.stateIcon && this.st(id) && !fallback && !lampIconOf(this.st(id), id))
      return `<span class="${classes}" part="icon" style="${esc(style)}"><ha-state-icon data-sti="${esc(id)}"></ha-state-icon></span>`;
    return `<span class="${classes}" part="icon" style="${esc(style)}"><ha-icon icon="${esc(fallback ?? iconOf(this.st(id), id))}"></ha-icon></span>`;
  }

  /** The attributes that make an element react to tap, hold and double tap: `data-act`, the entity, keyboard access. */
  act(element: string, entityId?: string): string {
    return attrs({
      'data-act': element,
      'data-entity': entityId ?? this.cfg.entity,
      tabindex: 0,
      role: 'button',
    });
  }

  /** The state of an entity in words (Home Assistant's own wording when it offers it). */
  stateText(entityId?: string): string {
    const st = this.st(entityId);
    return st ? (this.env.format?.(st) ?? stateLabel(st, this.env.locale)) : '';
  }

  /** The colour an entity shines in as a CSS value (or the accent). */
  glow(entityId?: string): string {
    return stateColor(this.st(entityId)) ?? 'var(--dc-accent)';
  }

  animationOf(element: string, entityId?: string): Animation | undefined {
    return this.style(element, entityId).animation;
  }
}

const stripEmpty = (s: ElementStyle): ElementStyle =>
  Object.fromEntries(
    Object.entries(s).filter(([, v]) => v !== undefined && v !== ''),
  ) as ElementStyle;
