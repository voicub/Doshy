'use client';
import {
  PauseIcon,
  PlayIcon,
  PowerIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from '@phosphor-icons/react';
import DeviceGlyph from '@/features/devices/presentation/device-glyph';
import { mediaImageUrl } from '@/features/devices/domain/media-image-url.utils';
import { normalise } from '@/features/devices/domain/media.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { TICK_MS, mediaClock, mmss } from '@/features/mobile/domain/mobile-media.utils';
import { mediaLine, nameOf, type Home } from '@/features/mobile/domain/mobile-view.utils';
import { mediaDo, setVolume } from '@/features/mobile/application/mobile-actions.store';
import { useNow } from '@/core/hooks/use-now';
import { useMobile } from '@/features/mobile/presentation/mobile-card.context';
import { useMotionLevel } from '@/features/mobile/presentation/motion.context';
import { Slider } from '@/features/mobile/presentation/tile';
import './mobile-media.css';

type Props = { id: string; st: HAState; states: Home['states']; big: boolean; volume: boolean };

/** A player as a "now playing" panel: the cover blurred behind, a big cover, title and artist on a scrim, a live progress bar, transport and volume. `big` is the tall, one-handed layout. */
export default function MediaNow({ id, st, states, big, volume }: Props) {
  const { preview, openDevice } = useMobile();
  const animated = useMotionLevel() !== 'off';
  const p = normalise(st);
  const playing = p.state === 'playing';
  const off = p.state === 'off' || p.state === 'standby';
  const live = playing || p.state === 'paused';
  const now = useNow(animated ? TICK_MS.animated : TICK_MS.still, playing);
  const clock = mediaClock(st, now);
  const name = nameOf(id, states);
  const art = !preview && live && p.picture ? mediaImageUrl(id, p.picture) : null;
  const title = live && p.title ? p.title : mediaLine(st);
  const sub = live ? (p.artist ?? p.app ?? name) : name;
  return (
    <div className="mvm" data-big={big ? '1' : undefined} data-art={art ? '1' : undefined}>
      <div className="mvm-bg" aria-hidden>
        {art && <img src={art} alt="" draggable={false} />}
        <i />
      </div>
      <div className="mvm-top">
        <button
          type="button"
          className="mvm-cover"
          disabled={preview}
          aria-label={`${name}: open the player`}
          onClick={() => openDevice(id)}
        >
          {art ? <img src={art} alt="" draggable={false} /> : <DeviceGlyph entity={id} size={40} />}
        </button>
        <div className="mvm-txt">
          <b>{title}</b>
          <span>{sub}</span>
          {live && p.artist && <small>{name}</small>}
        </div>
      </div>
      {clock && live && (
        <div
          className="mvm-prog"
          role="progressbar"
          aria-label={`Progress of ${name}`}
          aria-valuemin={0}
          aria-valuemax={Math.round(clock.duration)}
          aria-valuenow={Math.round(clock.position)}
          aria-valuetext={`${mmss(clock.position)} of ${mmss(clock.duration)}`}
        >
          <span className="mvm-bar">
            <i style={{ transform: `scaleX(${clock.fraction})` }} />
          </span>
          <span className="mvm-time" aria-hidden>
            <small>{mmss(clock.position)}</small>
            <small>{mmss(clock.duration)}</small>
          </span>
        </div>
      )}
      <div className="mvm-btns" role="group" aria-label={`Controls of ${name}`}>
        {off ? (
          <button
            type="button"
            className="mvm-btn"
            aria-label={`Turn ${name} on`}
            disabled={preview}
            onClick={() => mediaDo(id, 'turn_on')}
          >
            <PowerIcon size={26} weight="bold" />
          </button>
        ) : (
          <>
            {p.features.previous && (
              <button
                type="button"
                className="mvm-btn"
                aria-label="Previous"
                disabled={preview}
                onClick={() => mediaDo(id, 'media_previous_track')}
              >
                <SkipBackIcon size={26} weight="fill" />
              </button>
            )}
            <button
              type="button"
              className="mvm-btn mvm-play"
              aria-label={playing ? `Pause ${name}` : `Play ${name}`}
              disabled={preview}
              onClick={() => mediaDo(id, playing ? 'media_pause' : 'media_play')}
            >
              {playing ? (
                <PauseIcon size={30} weight="fill" />
              ) : (
                <PlayIcon size={30} weight="fill" />
              )}
            </button>
            {p.features.next && (
              <button
                type="button"
                className="mvm-btn"
                aria-label="Next"
                disabled={preview}
                onClick={() => mediaDo(id, 'media_next_track')}
              >
                <SkipForwardIcon size={26} weight="fill" />
              </button>
            )}
          </>
        )}
      </div>
      {volume && !off && p.features.volumeSet && (
        <Slider
          min={0}
          value={Math.round((p.volume ?? 0) * 100)}
          label={`Volume of ${name}`}
          onCommit={(v) => setVolume(id, v)}
        />
      )}
    </div>
  );
}
