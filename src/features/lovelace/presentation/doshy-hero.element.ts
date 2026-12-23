import { HERO_CHIPS, HERO_SPEC } from '@/features/lovelace/domain/doshy-hero.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { entityRows } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { Hass, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import {
  clockParts,
  dayPart,
  firstName,
  formatDate,
  greeting,
  type DayPart,
} from '@/features/lovelace/domain/lovelace-misc-clock.utils';
import { fitFontSize } from '@/features/lovelace/domain/lovelace-misc-fit.utils';
import {
  alarmInfo,
  countsSignature,
  firstOf,
  heroCounts,
  type HeroCounts,
} from '@/features/lovelace/domain/lovelace-misc-hero.utils';
import { isImageUrl } from '@/features/lovelace/domain/lovelace-misc-floorplan.utils';
import { renderTemplate } from '@/features/lovelace/domain/lovelace-template.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { shrinkToFit } from '@/features/lovelace/presentation/lovelace-misc-fit.runtime';
import {
  statusChips,
  toggleChips,
  type Toggle,
} from '@/features/lovelace/presentation/lovelace-misc-hero-chips.runtime';
import { AlignedTick } from '@/features/lovelace/presentation/lovelace-misc-tick.runtime';
import {
  AVATAR_PX,
  HERO_CSS,
  SKY,
} from '@/features/lovelace/presentation/lovelace-misc-hero-styles.constants';

type HeroConfig = CardConfig & {
  greeting?: string;
  user_name?: string;
  person?: string;
  subtitle?: string;
  chips?: string[];
  people_entities?: string[];
  light_entities?: string[];
  door_entities?: string[];
  alarm_entity?: string;
  temperature_entity?: string;
  toggles?: Toggle[];
  background?: 'look' | 'time_of_day' | 'image';
  background_image?: string;
};

const MINUTE = 60_000;
const SIDE_PAD = 24;
const NO_LIMIT = 1000;
const MIN_SHRINK = 0.4;
const MIN_TITLE_PX = 18;
const NARROW_AVATAR_PX = 44;
const NARROW_PX = 300;
const DEFAULT_SUBTITLE = '{{ date }}';

class DoshyHero extends DoshyBase<HeroConfig> {
  static override spec = HERO_SPEC;

  private signature = '';
  private shrink = 1;
  private sizedAt = 0;
  private floor = MIN_SHRINK;
  private readonly tick = new AlignedTick();

  protected override extraCss(): string {
    return HERO_CSS;
  }

  protected override entityIds(): string[] {
    const c = this.cfg;
    return [
      ...super.entityIds(),
      c.person,
      c.alarm_entity,
      c.temperature_entity,
      ...(c.people_entities ?? []),
      ...(c.light_entities ?? []),
      ...(c.door_entities ?? []),
      ...entityRows(c.toggles).map((t) => t.entity),
    ].filter((x): x is string => typeof x === 'string');
  }

  /** The hero counts every light, person and door of the house: repaint when a count or the alarm and temperature change, not on every state change of the house. */
  override set hass(h: Hass) {
    super.hass = h;
    const sig = this.signatureOf(h.states);
    if (sig !== this.signature) {
      this.signature = sig;
      this.requestPaint();
    }
  }
  override get hass(): Hass | undefined {
    return super.hass;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.tick.stop();
  }

  private counts(states: HassStates): HeroCounts {
    const c = this.cfg;
    return heroCounts(states, {
      people: c?.people_entities,
      lights: c?.light_entities,
      doors: c?.door_entities,
    });
  }

  private alarmId(states: HassStates): string | undefined {
    return this.cfg?.alarm_entity || firstOf(states, 'alarm_control_panel');
  }

  private tempId(states: HassStates): string | undefined {
    return this.cfg?.temperature_entity || firstOf(states, 'sensor', 'temperature');
  }

  private signatureOf(states: HassStates): string {
    if (!this.cfg) return '';
    const a = this.alarmId(states);
    const t = this.tempId(states);
    return countsSignature(this.counts(states), [
      a && states[a]?.state,
      t && states[t]?.state,
      this.cfg.person && states[this.cfg.person]?.state,
    ]);
  }

  private name(ctx: CardContext): string {
    const c = this.cfg;
    if (c.user_name === '-') return '';
    if (c.user_name?.trim()) return c.user_name.trim();
    const person = c.person ? ctx.st(c.person) : undefined;
    return firstName(person ? ctx.name(c.person) : this.hassObj?.user?.name);
  }

  private background(ctx: CardContext, part: DayPart): string {
    const c = this.cfg;
    if (!ctx.visible('bg')) return '';
    const mode = c.background ?? 'time_of_day';
    if (mode === 'look') return '';
    if (mode === 'image')
      return isImageUrl(c.background_image)
        ? `<div ${ctx.at('bg', 'h-bg')}><img alt="" src="${esc(c.background_image)}"></div>`
        : '';
    return `<div ${ctx.at('bg', `h-bg${part === 'night' ? ' stars' : ''}`, undefined, `background:${SKY[part]}`)}></div>`;
  }

  protected override content(ctx: CardContext, view: View): string {
    const c = this.cfg;
    const now = Date.now();
    const parts = clockParts(now);
    const part = dayPart(parts.hour);
    const locale = this.hassObj?.locale?.language ?? this.hassObj?.language;
    const counts = this.counts(ctx.states);
    const name = this.name(ctx);
    const alarm = this.alarmId(ctx.states);
    const temp = this.tempId(ctx.states);
    const greetBase = c.greeting?.trim() ? ctx.render(c.greeting) : greeting(parts.hour);
    const greetText = ctx.style('greeting').text
      ? ctx.render(String(ctx.style('greeting').text))
      : greetBase;
    const date = formatDate(now, undefined, locale);
    const extras = {
      date,
      time: `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`,
      greeting: greetText,
      name,
      people_home: counts.people,
      people_total: counts.peopleTotal,
      lights_on: counts.lights,
      lights_total: counts.lightsTotal,
      doors_open: counts.doors,
      alarm: alarmInfo(alarm ? ctx.st(alarm) : undefined).label,
      temperature: temp ? ctx.stateText(temp) : '',
    };
    const subtitleRaw = ctx.style('subtitle').text ?? c.subtitle ?? DEFAULT_SUBTITLE;
    const subtitle =
      c.templating === 'jinja'
        ? ctx.render(subtitleRaw)
        : renderTemplate(subtitleRaw, { states: ctx.states, extra: extras });
    const w = view.width || 360;
    if (Math.abs(w - this.sizedAt) > 1) {
      this.sizedAt = w;
      this.shrink = 1;
    }
    const person = c.person ? ctx.st(c.person) : undefined;
    const pic =
      typeof person?.attributes.entity_picture === 'string' ? person.attributes.entity_picture : '';
    const hasAvatar = !!person && ctx.visible('avatar');
    const avatarPx = w < NARROW_PX ? NARROW_AVATAR_PX : AVATAR_PX;
    const textW = w - SIDE_PAD * 2 - (hasAvatar ? avatarPx + 16 : 0);
    const longest = [greetText, name].reduce((a, b) => (b.length > a.length ? b : a), '');
    const fitted =
      ctx.style('greeting').font_size ??
      fitFontSize(longest, textW, NO_LIMIT, { min: 22, max: 46, ratio: 0.52 });
    this.floor = Math.max(MIN_SHRINK, Math.min(1, MIN_TITLE_PX / fitted));
    const size = fitted * Math.max(this.shrink, this.floor);
    const avatar = hasAvatar
      ? `<div ${ctx.at('avatar', 'h-avatar', c.person)}>${/^(https?:\/\/|\/)/.test(pic) ? `<img alt="" src="${esc(pic)}">` : esc((name || '?').charAt(0).toUpperCase())}</div>`
      : '';
    const greetEl = ctx.visible('greeting')
      ? `<div ${ctx.at('greeting', 'h-greet')}>${esc(greetText)}${name ? ',' : ''}</div>`
      : '';
    const nameEl =
      name && ctx.visible('name') ? `<div ${ctx.at('name', 'h-name')}>${esc(name)}</div>` : '';
    const sub =
      subtitle.trim() && ctx.visible('subtitle')
        ? `<div ${ctx.at('subtitle', 'h-sub')}>${esc(subtitle)}</div>`
        : '';
    const chips =
      statusChips(ctx, c.chips ?? [...HERO_CHIPS], { counts, extras, alarm, temperature: temp }) +
      toggleChips(ctx, c.toggles);
    return `${this.background(ctx, part)}<div class="h-top" style="--h-av:${avatarPx}px">${avatar}<div data-fit class="h-title" style="font-size:${size}px">${greetEl}${nameEl}</div></div>${sub}${chips ? `<div class="h-chips">${chips}</div>` : ''}`;
  }

  protected override afterPaint(): void {
    this.tick.arm(MINUTE, () => this.requestPaint());
    const next = shrinkToFit(this.body, this.shrink, this.floor);
    if (next !== null) {
      this.shrink = next;
      this.requestPaint();
    }
  }
}

defineCard(DoshyHero);
