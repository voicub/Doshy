import { ROOM_SPEC } from '@/features/lovelace/domain/doshy-room.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { isToggleable } from '@/features/lovelace/domain/lovelace-actions.utils';
import { domainOf, isOn } from '@/features/lovelace/domain/lovelace-entity.utils';
import { withUnit } from '@/features/lovelace/domain/lovelace-format.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import { cx, esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { presenceOf, type Presence } from '@/features/lovelace/domain/lovelace-home-area.utils';
import { countOn } from '@/features/lovelace/domain/lovelace-home-light.utils';
import {
  moodOf,
  planRoom,
  roomReading,
  type Reading,
  type RoomPlan,
} from '@/features/lovelace/domain/lovelace-home-room.utils';
import type { RowConfig } from '@/features/lovelace/domain/lovelace-home-rows.utils';
import {
  ACTIVE_MINUTES_DEFAULT,
  isActive,
  posterIcon,
} from '@/features/lovelace/domain/lovelace-home-scenes.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import { DoshyBase, type CardConfig } from '@/features/lovelace/presentation/doshy-base.element';
import { AreaWatch } from '@/features/lovelace/presentation/lovelace-home-area.runtime';
import { ORB_CSS } from '@/features/lovelace/presentation/lovelace-home-orb.constants';
import {
  orbAria,
  orbModel,
  orbParts,
  orbVars,
} from '@/features/lovelace/presentation/lovelace-home-orb.runtime';
import { ROOM_CSS } from '@/features/lovelace/presentation/lovelace-home-room.constants';
import { runRowAction } from '@/features/lovelace/presentation/lovelace-home-row.runtime';

type RoomConfig = CardConfig & {
  area?: string;
  temperature?: string;
  humidity?: string;
  presence?: string;
  lights?: unknown;
  scenes?: unknown;
  entities?: unknown;
  orb_size?: number;
  show_orb_names?: boolean;
  show_chips?: boolean;
  show_presence?: boolean;
  show_lights?: boolean;
  show_scenes?: boolean;
  show_entities?: boolean;
  tint?: boolean;
};
type Gesture = 'tap_action' | 'hold_action' | 'double_tap_action';

const PRESENCE_WORDS: Record<Presence, string> = {
  occupied: 'Occupied',
  clear: 'Clear',
  unknown: 'No signal',
};

class DoshyRoom extends DoshyBase<RoomConfig> {
  static override spec = ROOM_SPEC;

  private readonly area = new AreaWatch();

  protected override extraCss(): string {
    return `${ORB_CSS}${ROOM_CSS}`;
  }

  override set hass(h: Hass) {
    if (this.cfg && this.area.update(h, this.cfg.area)) this.setConfig(this.cfg);
    super.hass = h;
  }
  override get hass(): Hass | undefined {
    return super.hass;
  }

  private plan(): RoomPlan {
    return planRoom(this.cfg, this.area.groups);
  }

  protected override entityIds(): string[] {
    const p = this.plan();
    const rows = [...p.lights, ...p.scenes, ...p.entities].map((r) => r.entity);
    return [
      ...super.entityIds(),
      ...rows,
      ...p.temperature,
      ...p.humidity,
      ...p.presence,
      ...p.climates,
    ];
  }

  /** A row of the config carries its own tap and hold action: it beats the element and card level ones. */
  protected override fire(id: string, entity: string | undefined, kind: Gesture): void {
    const p = this.plan();
    const list =
      id === 'orb' ? p.lights : id === 'scene' ? p.scenes : id === 'tile' ? p.entities : [];
    const own =
      entity && kind !== 'double_tap_action'
        ? list.find((r) => r.entity === entity)?.[kind]
        : undefined;
    if (own && entity) runRowAction(this, this.hass, own, entity, kind === 'hold_action');
    else super.fire(id, entity, kind);
  }

  private chip(
    ctx: CardContext,
    element: 'temperature' | 'humidity',
    r: Reading | null,
    fallbackIcon: string,
  ): string {
    if (!r || !ctx.visible(element, r.id)) return '';
    return `<span ${ctx.at(element, 'dc-chip', r.id)} ${ctx.act(element, r.id)} aria-label="${element} ${esc(withUnit(r.value, r.unit, 1))}">${ctx.icon(element, r.id, fallbackIcon)}<span class="dc-value">${ctx.text(element, withUnit(r.value, r.unit, 1), r.id)}</span></span>`;
  }

  private orbs(ctx: CardContext, rows: RowConfig[]): string {
    const names = this.cfg.show_orb_names === true;
    const items = rows.map((row) => {
      const m = orbModel(ctx, row);
      const name =
        names && ctx.visible('name', m.id)
          ? `<span ${ctx.at('name', 'li-name', m.id)}>${ctx.text('name', m.name, m.id)}</span>`
          : '';
      return `<div class="${cx('li', m.on && 'on', m.gone && 'gone')}" style="${esc(orbVars(m))}" data-key="${esc(m.id)}"><div class="act" ${ctx.act('orb', m.id)} aria-label="${esc(orbAria(m))}" aria-pressed="${m.on}">${orbParts(ctx, m, false)}${name}</div></div>`;
    });
    return `<div class="rorbs pulse">${items.join('')}</div>`;
  }

  private scenes(ctx: CardContext, rows: RowConfig[]): string {
    const now = Date.now();
    const buttons = rows.map((row) => {
      const id = row.entity;
      const active = isActive(ctx.st(id), now, ACTIVE_MINUTES_DEFAULT);
      const style = row.color ? `--dc-accent:${colorValue(row.color)}` : '';
      return `<div ${ctx.at('scene', cx('rscene', active && 'on'), id, style)} ${ctx.act('scene', id)} aria-pressed="${active}">${ctx.icon('scene', id, row.icon ?? posterIcon(id))}<span>${ctx.text('scene', row.name ?? ctx.name(id), id)}</span></div>`;
    });
    return `<div class="rscenes">${buttons.join('')}</div>`;
  }

  private tiles(ctx: CardContext, rows: RowConfig[]): string {
    const tiles = rows.map((row) => {
      const id = row.entity;
      const on = (isToggleable(id) || domainOf(id) === 'binary_sensor') && isOn(ctx.st(id));
      const color = row.color ? colorValue(row.color, ctx.glow(id)) : '';
      return `<div ${ctx.at('tile', cx('rtile', on && 'on'), id, color ? `--tile-c:${color}` : '')} ${ctx.act('tile', id)}>${ctx.icon('tile_icon', id, row.icon)}<div class="rtile-value" ${ctx.at('tile_value', '', id)}>${ctx.text('tile_value', ctx.stateText(id), id)}</div><div ${ctx.at('tile_name', 'rtile-name', id)}>${ctx.text('tile_name', row.name ?? ctx.name(id), id)}</div></div>`;
    });
    return `<div class="rtiles">${tiles.join('')}</div>`;
  }

  protected override content(ctx: CardContext): string {
    const c = this.cfg;
    const p = this.plan();
    const temp = roomReading(p.temperature, p.climates, ctx.states, 'temperature');
    const hum = roomReading(p.humidity, p.climates, ctx.states, 'humidity');
    const pres = presenceOf(p.presence, ctx.states);
    const lightIds = p.lights.map((r) => r.entity);
    const lit = countOn(ctx.states, lightIds);
    const name = c.name || this.area.name;
    const showLights = c.show_lights !== false && p.lights.length > 0;
    const showScenes = c.show_scenes !== false && p.scenes.length > 0;
    const showTiles = c.show_entities !== false && p.entities.length > 0;
    const showChips = c.show_chips !== false && (temp || hum);
    const showPresence =
      c.show_presence !== false && p.presence.length > 0 && ctx.visible('presence');
    if (!name && !showLights && !showScenes && !showTiles && !showChips && !showPresence)
      return '<div class="dc-empty">Nothing to show yet. Give an area, or add lights, scenes or tiles in the editor.</div>';
    const mood = moodOf(lightIds, ctx.states, temp);
    const ms = ctx.style('mood');
    const moodColor = ms.color ? colorValue(ms.color) : `rgb(${mood.rgb.join(' ')})`;
    const tint =
      c.tint !== false && ctx.visible('mood') && (mood.alpha > 0 || ms.color)
        ? `<div ${ctx.at('mood', 'mood', undefined, `--mood-c:${moodColor};--mood-a:${typeof ms.fill === 'number' ? ms.fill : mood.alpha}`)}></div>`
        : '';
    const sub = lit.total ? `${lit.on} of ${lit.total} light${lit.total === 1 ? '' : 's'} on` : '';
    const title = `<div class="r-title">${name ? `<div ${ctx.at('title', 'dc-title')}>${ctx.text('title', name)}</div>` : ''}${sub && ctx.visible('subtitle') ? `<div ${ctx.at('subtitle', 'r-sub')}>${ctx.text('subtitle', sub)}</div>` : ''}</div>`;
    const presence = showPresence
      ? `<div ${ctx.at('presence', cx('pres', pres), p.presence[0])} ${ctx.act('presence', p.presence[0])}><span class="dot"></span><span>${ctx.text('presence', PRESENCE_WORDS[pres], p.presence[0])}</span></div>`
      : '';
    const chips = showChips
      ? `<div class="r-chips">${this.chip(ctx, 'temperature', temp, 'mdi:thermometer')}${this.chip(ctx, 'humidity', hum, 'mdi:water-percent')}</div>`
      : '';
    const size = Math.max(28, Math.min(72, Number(c.orb_size) || 44));
    return `<div class="room" style="--room-orb:${size}px">${tint}<div class="r-head">${title}${presence}</div>${chips}${showLights ? this.orbs(ctx, p.lights) : ''}${showScenes ? this.scenes(ctx, p.scenes) : ''}${showTiles ? this.tiles(ctx, p.entities) : ''}</div>`;
  }
}

defineCard(DoshyRoom);
