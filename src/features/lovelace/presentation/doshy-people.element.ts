import { PEOPLE_SPEC } from '@/features/lovelace/domain/doshy-people.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  homeOf,
  lengthUnitOf,
  personRows,
  readPerson,
  sortPeople,
} from '@/features/lovelace/domain/lovelace-media-people.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import { DoshyBase, type CardConfig } from '@/features/lovelace/presentation/doshy-base.element';
import { SLIDER_CSS } from '@/features/lovelace/presentation/media-slider-styles.constants';
import { PEOPLE_CSS } from '@/features/lovelace/presentation/people-styles.constants';
import { peopleHtml, type PeopleModel } from '@/features/lovelace/presentation/people-view.utils';

type PeopleConfig = CardConfig & {
  layout?: PeopleModel['layout'];
  sort?: string;
  distance_unit?: string;
  home_zone?: string;
};

const DEFAULT_ZONE = 'zone.home';
/** "For 3 h" and the distance are minutes old at best: repaint once a minute while on screen */
const CLOCK_MS = 60_000;

class DoshyPeople extends DoshyBase<PeopleConfig> {
  static override spec = PEOPLE_SPEC;

  private readonly failedPictures = new Set<string>();

  constructor() {
    super();
    this.shell.addEventListener(
      'error',
      (e) => {
        const img = e.target;
        const src = img instanceof HTMLImageElement ? img.getAttribute('src') : null;
        if (src) {
          this.failedPictures.add(src);
          this.requestPaint();
        }
      },
      true,
    );
  }

  protected override extraCss(): string {
    return SLIDER_CSS + PEOPLE_CSS;
  }

  /** every person, the person's tracker and battery sensor, and the home zone: a change in any repaints */
  protected override entityIds(): string[] {
    const rows = personRows(this.cfg.entities, this.cfg.people);
    const extra = rows.flatMap((r) => [
      r.tracker_entity,
      r.battery_entity,
      this.trackerOf(r.entity),
    ]);
    return [
      ...super.entityIds(),
      ...rows.map((r) => r.entity),
      ...extra,
      this.cfg.home_zone ?? DEFAULT_ZONE,
    ].filter((x): x is string => typeof x === 'string' && x !== '');
  }

  private trackerOf(personId: string): string | undefined {
    const source = this.hass?.states[personId]?.attributes.source;
    return typeof source === 'string' ? source : undefined;
  }

  /** the trackers behind the people are only known once `hass` is: when it first arrives, watch them too */
  private watchingTrackers = false;

  override set hass(h: Hass) {
    super.hass = h;
    if (this.watchingTrackers || !this.cfg) return;
    this.watchingTrackers = true;
    this.setConfig(this.cfg);
  }

  override get hass(): Hass | undefined {
    return super.hass;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.every(CLOCK_MS);
  }

  protected override content(ctx: CardContext): string {
    const hass = this.hass;
    const rows = personRows(this.cfg.entities, this.cfg.people);
    if (!hass || !rows.length) return '<div class="dc-empty">Choose the people to show.</div>';
    const zone = this.cfg.home_zone ?? DEFAULT_ZONE;
    const home = homeOf(hass.states, zone, hass.config);
    const now = Date.now();
    const people = sortPeople(
      rows.map((r) => readPerson(hass.states, r, home, now, zone)),
      this.cfg.sort,
    );
    const unitCfg = this.cfg.distance_unit;
    const model: PeopleModel = {
      people,
      layout:
        this.cfg.layout === 'grid' || this.cfg.layout === 'list' || this.cfg.layout === 'stack'
          ? this.cfg.layout
          : 'row',
      unit:
        unitCfg === 'km' || unitCfg === 'mi'
          ? unitCfg
          : lengthUnitOf(hass.config?.unit_system?.length),
      locale: hass.locale?.language ?? hass.language,
      failed: this.failedPictures,
    };
    return peopleHtml(ctx, this.cfg, model);
  }
}

defineCard(DoshyPeople);
