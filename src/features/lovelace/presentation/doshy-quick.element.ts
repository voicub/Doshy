import { QUICK_SPEC } from '@/features/lovelace/domain/doshy-quick.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { entityRefs } from '@/features/lovelace/domain/lovelace-entity.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import {
  isActive,
  quickElements,
  quickItems,
  rowElementId,
  type QuickItem,
} from '@/features/lovelace/domain/lovelace-misc-quick.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import { haptic } from '@/features/lovelace/presentation/actions.runtime';
import { DoshyBase, type CardConfig } from '@/features/lovelace/presentation/doshy-base.element';

type QuickConfig = CardConfig & {
  items?: QuickItem[];
  layout?: 'grid' | 'rail' | 'pills';
  columns?: number;
  show_name?: boolean;
  show_state?: boolean;
  active_color?: string;
  haptic?: boolean;
  confirm?: boolean;
};

const CSS = `
.q-wrap { display: grid; grid-template-columns: repeat(auto-fill, minmax(max(84px, calc((100% - (var(--q-cols, 3) - 1) * 10px) / var(--q-cols, 3) - 1px)), 1fr)); gap: 10px; }
.q-wrap.rail { display: flex; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x proximity; padding: 4px 2px 8px; margin: -4px -2px -8px; scrollbar-width: none; }
.q-wrap.rail::-webkit-scrollbar { display: none; }
.q-wrap.pills { display: flex; flex-wrap: wrap; gap: 8px; }
.q-tile { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-height: 92px; padding: 12px 8px; min-width: 0; text-align: center; border-radius: calc(var(--dc-radius) * .75); background: rgb(var(--ml-text-rgb) / .06); border: 1px solid rgb(var(--ml-text-rgb) / .12); overflow: hidden; }
.rail .q-tile { flex: none; width: 104px; scroll-snap-align: start; }
.pills .q-tile { flex-direction: row; min-height: 0; padding: 6px 14px 6px 6px; gap: 8px; border-radius: 999px; }
.q-tile::before { content: ''; position: absolute; inset: 0; border-radius: inherit; background: radial-gradient(90% 80% at 50% 0%, color-mix(in srgb, var(--q-c) 38%, transparent), transparent 75%); opacity: 0; pointer-events: none; }
.q-tile.on { border-color: color-mix(in srgb, var(--q-c) 55%, transparent); background: color-mix(in srgb, var(--q-c) 12%, rgb(var(--ml-text-rgb) / .04)); box-shadow: 0 10px calc(var(--ml-glow, .4) * 34px) -14px color-mix(in srgb, var(--q-c) 80%, transparent); }
.q-tile.on::before { opacity: 1; }
[data-dc-anim='1'] .q-tile { transition: background .35s, border-color .35s, box-shadow .35s, transform .15s; }
[data-dc-anim='1'] .q-tile::before { transition: opacity .4s; }
.q-tile:active { transform: scale(.96); }
.q-ic { position: relative; display: flex; align-items: center; justify-content: center; width: calc(var(--dc-size, 24px) * 1.9); height: calc(var(--dc-size, 24px) * 1.9); border-radius: 50%; background: rgb(var(--ml-text-rgb) / .09); flex: none; }
.pills .q-ic { width: calc(var(--dc-size, 24px) * 1.5); height: calc(var(--dc-size, 24px) * 1.5); }
.q-ic .dc-icon { color: rgb(var(--ml-text-rgb) / .72); }
.q-tile.on .q-ic { background: color-mix(in srgb, var(--q-c) 24%, transparent); box-shadow: 0 0 calc(var(--ml-glow, .4) * 26px) -2px color-mix(in srgb, var(--q-c) 75%, transparent); }
.q-tile.on .q-ic .dc-icon { color: var(--q-c); }
[data-dc-anim='1'] .q-ic { transition: background .35s, box-shadow .35s; }
[data-dc-anim='1'] .q-tile.on .q-ic { animation: q-glow 3.8s ease-in-out infinite alternate; }
@keyframes q-glow { from { box-shadow: 0 0 calc(var(--ml-glow, .4) * 16px) -2px color-mix(in srgb, var(--q-c) 55%, transparent); } to { box-shadow: 0 0 calc(var(--ml-glow, .4) * 34px) 0 color-mix(in srgb, var(--q-c) 85%, transparent); } }
.q-text { display: flex; flex-direction: column; min-width: 0; max-width: 100%; gap: 1px; }
.pills .q-text { align-items: flex-start; text-align: left; }
.q-name { font-weight: 650; font-size: .88em; max-width: 100%; }
.q-wrap:not(.rail) .q-name.dc-ellipsis, .q-wrap:not(.rail) .q-state.dc-ellipsis { white-space: normal; overflow: visible; text-overflow: clip; overflow-wrap: anywhere; }
.q-state { font-size: .8em; opacity: .75; max-width: 100%; }
.q-title { font-weight: 650; padding: 0 2px; }
`;

class DoshyQuick extends DoshyBase<QuickConfig> {
  static override spec = QUICK_SPEC;

  protected override extraCss(): string {
    return CSS;
  }

  protected override entityIds(): string[] {
    return [...super.entityIds(), ...entityRefs(this.cfg.items)];
  }

  /** Each row carries its own actions as hidden element settings `row-N` (the base reads actions by element id). */
  protected override onConfig(cfg: QuickConfig): void {
    this.cfg = {
      ...cfg,
      elements: { ...cfg.elements, ...quickElements(quickItems(cfg.items), cfg.confirm === true) },
    };
  }

  protected override fire(
    id: string,
    entity: string | undefined,
    kind: 'tap_action' | 'hold_action' | 'double_tap_action',
  ): void {
    if (kind === 'tap_action' && this.cfg.haptic !== false) haptic();
    super.fire(id, entity, kind);
  }

  private icon(ctx: CardContext, item: QuickItem): string {
    if (item.entity) return ctx.icon('icon', item.entity, item.icon);
    return `<span ${ctx.at('icon', 'dc-icon')} part="icon"><ha-icon icon="${esc(item.icon ?? 'mdi:gesture-tap')}"></ha-icon></span>`;
  }

  private tile(ctx: CardContext, item: QuickItem, i: number): string {
    const c = this.cfg;
    const id = item.entity;
    const st = ctx.st(id);
    const on = isActive(st);
    const own = item.color ?? c.active_color;
    const color = own && own !== 'state' ? colorValue(own) : ctx.glow(id);
    const name = ctx.text('name', item.name || (id ? ctx.name(id) : 'Action'), id);
    const raw = item.state
      ? ctx.text('state', item.state, id)
      : st && !/^scene|^button|^input_button/.test(id ?? '')
        ? ctx.text('state', ctx.stateText(id), id)
        : '';
    const showName = c.show_name !== false && ctx.visible('name', id);
    const showState = c.show_state !== false && !!raw && ctx.visible('state', id);
    const text =
      showName || showState
        ? `<div class="q-text">${showName ? `<div ${ctx.at('name', 'q-name dc-ellipsis', id)}>${name}</div>` : ''}${showState ? `<div ${ctx.at('state', 'q-state dc-ellipsis', id)}>${raw}</div>` : ''}</div>`
        : '';
    const label = esc(String(item.name || (id ? ctx.name(id) : 'Action')));
    const press = id && st ? ` aria-pressed="${on}"` : '';
    return `<div data-key="q${i}" ${ctx.act(rowElementId(i), id)}${press} aria-label="${label}" ${ctx.at('tile', `q-tile${on ? ' on' : ''}`, id, `--q-c:${color}`)}><span ${ctx.at('icon_bg', 'q-ic', id)}>${this.icon(ctx, item)}</span>${text}</div>`;
  }

  protected override content(ctx: CardContext): string {
    const c = this.cfg;
    const items = quickItems(c.items);
    if (!items.length)
      return '<div class="dc-empty">Add buttons under "items": each one is an entity or an action.</div>';
    const layout = c.layout ?? 'grid';
    const title =
      c.name && ctx.visible('title')
        ? `<div ${ctx.at('title', 'q-title dc-ellipsis')}>${ctx.text('title', c.name)}</div>`
        : '';
    const cols = clamp(Math.round(c.columns ?? 3), 1, 6);
    return `${title}<div class="q-wrap ${layout}" style="--q-cols:${cols}">${items.map((it, i) => this.tile(ctx, it, i)).join('')}</div>`;
  }
}

defineCard(DoshyQuick);
