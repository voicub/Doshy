import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { entityRows, numberOf, unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { alarmInfo, type HeroCounts } from '@/features/lovelace/domain/lovelace-misc-hero.utils';
import { isActive } from '@/features/lovelace/domain/lovelace-misc-quick.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { renderTemplate } from '@/features/lovelace/domain/lovelace-template.utils';
import { TONE_COLOR } from '@/features/lovelace/presentation/lovelace-misc-hero-styles.constants';

// The chips of doshy-hero as markup: the status chips (people, lights, doors, alarm, temperature) and the quick toggle chips. Each chip is styled by the shared `chip` element and
// then by its own element (`people`, `alarm`, `toggle`...).

export type Toggle = { entity: string; name?: string; icon?: string; color?: string };
type ChipOptions = {
  icon: string;
  label: string;
  color?: string;
  lit?: boolean;
  entity?: string;
  tone?: string;
  act?: boolean;
};
export type ChipSources = {
  counts: HeroCounts;
  extras: Record<string, unknown>;
  alarm?: string;
  temperature?: string;
};

function chipAttrs(
  ctx: CardContext,
  id: string,
  classes: string,
  entity?: string,
  extra = '',
): string {
  const anim = [ctx.anim('chip', entity), ctx.anim(id, entity)].filter(Boolean).join(' ');
  const style = [ctx.css('chip', entity), ctx.css(id, entity), extra].filter(Boolean).join(';');
  return `class="${[classes, anim].filter(Boolean).join(' ')}" style="${esc(style)}"`;
}

function chip(
  ctx: CardContext,
  id: string,
  o: ChipOptions,
  extras: Record<string, unknown>,
): string {
  if (!ctx.visible(id) || !ctx.visible('chip')) return '';
  const own = ctx.style(id).text ?? ctx.style('chip').text;
  const label = own ? renderTemplate(own, { states: ctx.states, extra: extras }) : o.label;
  const iconName = ctx.style(id).icon || ctx.style('chip').icon || o.icon;
  const act = o.act && o.entity ? ctx.act(id, o.entity) : '';
  const attrs = chipAttrs(
    ctx,
    id,
    `dc-chip h-chip${o.lit ? ' lit' : ''}${o.tone ? ` ${o.tone}` : ''}`,
    o.entity,
    o.color ? `--h-c:${o.color}` : '',
  );
  return `<span ${attrs} ${act}><span class="dc-icon"><ha-icon icon="${esc(iconName)}"></ha-icon></span><span>${esc(label)}</span></span>`;
}

function chipOptions(ctx: CardContext, id: string, s: ChipSources): ChipOptions | null {
  const { counts } = s;
  switch (id) {
    case 'people':
      return counts.peopleTotal
        ? { icon: 'mdi:account-multiple', label: `${counts.people} home`, lit: counts.people > 0 }
        : null;
    case 'lights':
      return counts.lightsTotal
        ? {
            icon: counts.lights ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline',
            label: counts.lights ? `${counts.lights} on` : 'All off',
            color: '#ffc857',
            lit: counts.lights > 0,
          }
        : null;
    case 'doors':
      return counts.doorsTotal
        ? {
            icon: counts.doors ? 'mdi:door-open' : 'mdi:door-closed-lock',
            label: counts.doors ? `${counts.doors} open` : 'All closed',
            color: counts.doors ? '#ffb020' : '#3ecf8e',
            lit: true,
          }
        : null;
    case 'alarm': {
      const st = s.alarm ? ctx.st(s.alarm) : undefined;
      if (!s.alarm || !st) return null;
      const info = alarmInfo(st);
      return {
        icon: info.icon,
        label: info.label,
        color: TONE_COLOR[info.tone] || undefined,
        lit: info.tone !== 'idle',
        tone: info.tone === 'alert' ? 'alert' : '',
        entity: s.alarm,
        act: true,
      };
    }
    case 'temperature': {
      const st = s.temperature ? ctx.st(s.temperature) : undefined;
      const n = numberOf(st);
      return s.temperature && n !== null
        ? {
            icon: 'mdi:thermometer',
            label: `${formatNumber(n, 1)}${unitOf(st)}`,
            entity: s.temperature,
            act: true,
          }
        : null;
    }
    default:
      return null;
  }
}

/** The status chips named in `wanted`, in that order; a chip with nothing to show is left out. */
export function statusChips(ctx: CardContext, wanted: readonly string[], s: ChipSources): string {
  return wanted
    .map((id) => {
      const o = chipOptions(ctx, id, s);
      return o ? chip(ctx, id, o, s.extras) : '';
    })
    .join('');
}

/** The quick toggle chips: tap toggles, hold opens the details (the `toggle` element's defaults). */
export function toggleChips(ctx: CardContext, list: unknown): string {
  return entityRows<Toggle>(list)
    .map((t) => {
      const on = isActive(ctx.st(t.entity));
      const color = t.color ? colorValue(t.color) : ctx.glow(t.entity);
      const icon = ctx.style('toggle', t.entity).icon || t.icon || 'mdi:toggle-switch';
      const name = esc(t.name || ctx.name(t.entity));
      const attrs = chipAttrs(
        ctx,
        'toggle',
        `dc-chip h-chip${on ? ' lit' : ''}`,
        t.entity,
        `--h-c:${on ? color : 'var(--dc-text)'}`,
      );
      return `<span data-key="t-${esc(t.entity)}" ${ctx.act('toggle', t.entity)} aria-pressed="${on}" aria-label="${name}" ${attrs}><span class="dc-icon"><ha-icon icon="${esc(icon)}"></ha-icon></span><span>${name}</span></span>`;
    })
    .join('');
}
