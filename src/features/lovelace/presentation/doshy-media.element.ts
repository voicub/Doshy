import { MEDIA_SPEC } from '@/features/lovelace/domain/doshy-media.spec';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  choiceList,
  artUrlOf,
  clockText,
  livePosition,
  mediaCaps,
  nextRepeat,
  phaseOf,
  progressFraction,
  repeatOf,
  seekTarget,
  groupSize,
  trackOf,
  volumeOf,
} from '@/features/lovelace/domain/lovelace-media-player.utils';
import { shownValue, type Pending } from '@/features/lovelace/domain/lovelace-media-slider.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import { defineCard } from '@/features/lovelace/presentation/card-define.runtime';
import {
  DoshyBase,
  type CardConfig,
  type View,
} from '@/features/lovelace/presentation/doshy-base.element';
import { MEDIA_CSS } from '@/features/lovelace/presentation/media-player-styles.constants';
import {
  mediaHtml,
  type MediaModel,
} from '@/features/lovelace/presentation/media-player-view.utils';
import { SLIDER_CSS } from '@/features/lovelace/presentation/media-slider-styles.constants';
import {
  bindSliders,
  setSliderFraction,
  Throttle,
  type SliderPhase,
} from '@/features/lovelace/presentation/media-slider.runtime';

type MediaConfig = CardConfig & {
  layout?: 'full' | 'compact' | 'mini';
  max_chips?: number;
  volume_throttle?: number;
};

const WIDE_FROM = 520;
const SLOW_BEAT = 5;
const DEFAULT_THROTTLE = 150;
const DEFAULT_CHIPS = 6;

class DoshyMedia extends DoshyBase<MediaConfig> {
  static override spec = MEDIA_SPEC;

  private readonly throttle = new Throttle(DEFAULT_THROTTLE);
  private readonly held = new Map<string, Pending>();
  private readonly failedArt = new Set<string>();
  private ticking = false;
  private fast = true;
  private beat = 0;

  constructor() {
    super();
    bindSliders(this.shell, {
      busy: (on) => (this.busy = on),
      change: (el, f, phase) => this.slide(el, f, phase),
    });
    this.shell.addEventListener('click', (e) => this.onCmd(e));
    this.shell.addEventListener(
      'error',
      (e) => {
        const img = e.target;
        if (img instanceof HTMLImageElement && img.getAttribute('src')) {
          this.failedArt.add(img.getAttribute('src') ?? '');
          this.requestPaint();
        }
      },
      true,
    );
  }

  protected override extraCss(): string {
    return SLIDER_CSS + MEDIA_CSS;
  }

  protected override onConfig(cfg: MediaConfig): void {
    this.throttle.setInterval(
      typeof cfg.volume_throttle === 'number' ? cfg.volume_throttle : DEFAULT_THROTTLE,
    );
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // the progress clock: once a second while playing (every fifth second without animation), and only while the card is on screen
    this.every(1000, () => this.ticking && (this.fast || ++this.beat % SLOW_BEAT === 0));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.throttle.dispose();
  }

  private get entityId(): string {
    return this.cfg.entity ?? '';
  }

  private model(ctx: CardContext, view: View): MediaModel | null {
    const st = ctx.st();
    if (!st) return null;
    const a = st.attributes;
    const phase = phaseOf(st);
    const track = trackOf(st);
    const now = Date.now();
    const position = livePosition(track, phase, now);
    const live = progressFraction(position, track.duration);
    const fraction = shownValue(live, this.held.get('seek'), now) ?? 0;
    const max = typeof this.cfg.max_chips === 'number' ? this.cfg.max_chips : DEFAULT_CHIPS;
    const art = artUrlOf(st);
    const sources = choiceList(a.source_list, a.source, max);
    const modes = choiceList(a.sound_mode_list, a.sound_mode, max);
    this.fast = view.animated;
    this.ticking = phase === 'playing' && track.duration !== null;
    return {
      id: this.entityId,
      layout:
        this.cfg.layout === 'compact' || this.cfg.layout === 'mini' ? this.cfg.layout : 'full',
      wide: (view.width || this.clientWidth) >= WIDE_FROM,
      animated: view.animated,
      phase,
      track,
      caps: mediaCaps(a.supported_features),
      art: art && !this.failedArt.has(art) ? art : null,
      position: fraction !== live && track.duration !== null ? fraction * track.duration : position,
      fraction,
      volume: shownValue(volumeOf(st), this.held.get('volume'), now),
      muted: a.is_volume_muted === true,
      shuffle: a.shuffle === true,
      repeat: repeatOf(a.repeat),
      sources: sources.list,
      source: sources.current,
      modes: modes.list,
      mode: modes.current,
      group: groupSize(st),
      stateText: ctx.stateText(),
    };
  }

  protected override content(ctx: CardContext, view: View): string {
    const m = this.model(ctx, view);
    if (!m)
      return `<div class="dc-empty">${esc(this.entityId ? `${this.entityId} was not found in Home Assistant.` : 'Choose a media player.')}</div>`;
    return mediaHtml(ctx, this.cfg, m);
  }

  private service(service: string, data: Record<string, unknown> = {}): void {
    this.call('media_player', service, data, { entity_id: this.entityId });
  }

  private onCmd(e: Event): void {
    const btn = (e.target as Element | null)?.closest<HTMLElement>('[data-cmd]');
    if (!btn || btn.hasAttribute('disabled')) return;
    const el = btn.dataset.el ?? '';
    if (el && this.cfg.elements?.[el]?.tap_action)
      return this.fire(el, this.entityId, 'tap_action');
    const a = this.hass?.states[this.entityId]?.attributes ?? {};
    const value = btn.dataset.value ?? '';
    switch (btn.dataset.cmd) {
      case 'play':
        return this.service('media_play_pause');
      case 'previous':
        return this.service('media_previous_track');
      case 'next':
        return this.service('media_next_track');
      case 'shuffle':
        return this.service('shuffle_set', { shuffle: a.shuffle !== true });
      case 'repeat':
        return this.service('repeat_set', { repeat: nextRepeat(a.repeat) });
      case 'mute':
        return this.service('volume_mute', { is_volume_muted: a.is_volume_muted !== true });
      case 'power':
        return this.service(
          this.hass?.states[this.entityId]?.state === 'off' ? 'turn_on' : 'turn_off',
        );
      case 'source':
        return this.service('select_source', { source: value });
      case 'sound':
        return this.service('select_sound_mode', { sound_mode: value });
    }
  }

  private slide(el: HTMLElement, fraction: number, phase: SliderPhase): void {
    if (phase === 'cancel') {
      el.classList.remove('drag');
      this.requestPaint();
      return;
    }
    const kind = el.dataset.slider;
    el.classList.toggle('drag', phase !== 'end');
    setSliderFraction(el, fraction);
    if (kind === 'seek') {
      const dur = Number(el.dataset.dur) || 0;
      const target = seekTarget(fraction, dur);
      const now = el.parentElement?.querySelector('.mp-now');
      if (now) now.textContent = clockText(target) || '0:00';
      if (phase !== 'end') return;
      this.service('media_seek', { seek_position: target });
      this.held.set('seek', { value: fraction, at: Date.now() });
    } else if (kind === 'volume') {
      const level = Math.round(fraction * 100) / 100;
      const pct = el.parentElement?.querySelector('.mp-pct');
      if (pct) pct.textContent = String(Math.round(level * 100));
      if (phase !== 'start')
        this.throttle.run('volume', level, () =>
          this.service('volume_set', { volume_level: level }),
        );
      if (phase !== 'end') return;
      this.throttle.finish('volume');
      this.held.set('volume', { value: level, at: Date.now() });
    }
    this.requestPaint();
  }
}

defineCard(DoshyMedia);
