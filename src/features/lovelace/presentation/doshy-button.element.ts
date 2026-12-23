import { BUTTON_SPEC } from '@/features/lovelace/domain/doshy-button.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { isOn } from '@/features/lovelace/domain/lovelace-entity.utils';
import { cx } from '@/features/lovelace/domain/lovelace-html.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import { DoshyBase, type CardConfig } from '@/features/lovelace/presentation/doshy-base.element';

type ButtonConfig = CardConfig & {
  layout?: 'vertical' | 'horizontal' | 'compact' | 'icon';
  show_icon?: boolean;
  show_name?: boolean;
  show_state?: boolean;
  secondary?: string;
  badge?: string;
  active_color?: string;
  fill_when_on?: boolean;
};

const CSS = `
.btn { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; height: 100%; min-height: 56px; padding: 6px; border-radius: calc(var(--dc-radius) * .7); transition: background .3s; }
.btn.horizontal, .btn.compact { flex-direction: row; text-align: left; justify-content: flex-start; gap: 12px; }
.btn.fill.on { background: color-mix(in srgb, var(--btn-c) 26%, transparent); }
.btn-ic { position: relative; display: flex; align-items: center; justify-content: center; width: calc(var(--dc-size, 24px) * 2); height: calc(var(--dc-size, 24px) * 2); border-radius: 50%; background: rgb(var(--ml-text-rgb) / .08); transition: background .3s, box-shadow .3s; flex: none; }
.btn.on .btn-ic { background: color-mix(in srgb, var(--btn-c) 22%, transparent); box-shadow: 0 0 calc(var(--ml-glow, .4) * 34px) -2px color-mix(in srgb, var(--btn-c) 70%, transparent); }
.btn .dc-icon { color: rgb(var(--ml-text-rgb) / .7); }
.btn.on .dc-icon { color: var(--btn-c); }
.btn.icon .btn-ic { width: calc(var(--dc-size, 24px) * 2.4); height: calc(var(--dc-size, 24px) * 2.4); }
.btn-name { font-weight: 650; max-width: 100%; }
.btn-name.dc-ellipsis { white-space: normal; overflow: visible; text-overflow: clip; overflow-wrap: anywhere; }
.btn-state { opacity: .8; font-size: .9em; }
.btn-secondary { opacity: .7; font-size: .8em; }
.btn-badge { position: absolute; top: -4px; right: -6px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--dc-accent2); color: var(--ml-ink); font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.btn-text { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
`;

class DoshyButton extends DoshyBase<ButtonConfig> {
  static override spec = BUTTON_SPEC;

  protected override extraCss(): string {
    return CSS;
  }

  protected override content(ctx: CardContext): string {
    const c = this.cfg;
    const st = ctx.st();
    const on = isOn(st);
    const layout = c.layout ?? 'vertical';
    const active =
      c.active_color && c.active_color !== 'state' ? colorValue(c.active_color) : ctx.glow();
    const name = ctx.text('name', ctx.name());
    const state = ctx.text('state', st ? ctx.stateText() : '');
    const secondary = c.secondary ? ctx.text('secondary', c.secondary) : '';
    const badge = c.badge ? ctx.text('badge', c.badge) : '';
    const showName = c.show_name !== false && ctx.visible('name') && layout !== 'icon';
    const showState =
      c.show_state !== false &&
      st &&
      ctx.visible('state') &&
      layout !== 'icon' &&
      layout !== 'compact';
    const icon =
      c.show_icon !== false
        ? `<div ${ctx.at('icon_bg', 'btn-ic')}>${ctx.icon('icon')}${badge && ctx.visible('badge') ? `<span ${ctx.at('badge', 'btn-badge')}>${badge}</span>` : ''}</div>`
        : '';
    const text =
      showName || showState || secondary
        ? `<div class="btn-text">${showName ? `<div ${ctx.at('name', 'btn-name dc-ellipsis')}>${name}</div>` : ''}${showState ? `<div ${ctx.at('state', 'btn-state')}>${state}</div>` : ''}${secondary && ctx.visible('secondary') ? `<div ${ctx.at('secondary', 'btn-secondary')}>${secondary}</div>` : ''}</div>`
        : '';
    return `<div class="${cx('btn', layout, on && 'on', c.fill_when_on && 'fill')}" style="--btn-c:${active}" ${ctx.act('card')}>${icon}${text}</div>`;
  }
}

defineCard(DoshyButton);
