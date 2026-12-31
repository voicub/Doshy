'use client';
import { PauseIcon, PlayIcon, SkipForwardIcon, SpeakerHighIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useState } from 'react';
import {
  byline,
  headline,
  isPlaying,
  leadPlayer,
  listPlayers,
  positionAt,
} from '@/features/devices/domain/media.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { Art, Volume } from './media-bits';
import { mediaCall, useMediaUi } from '@/features/devices/application/media-ui.store';
import { useNow } from '@/core/hooks/use-now';
import './media.css';

/** The thin progress bar glides (CSS transition) to where the track will be at the next tick, so it renders once per tick, not twice a second (it was 2 of the 4 commits a second of an idle page). */
const MINI_TICK_MS = 2000;

/** Slim now-playing bar above the mode bar. Shown only while something is playing or paused and the panel is closed. */
export default function MiniPlayer() {
  const open = useMediaUi((s) => s.open);
  const error = useMediaUi((s) => s.error);
  const states = useStore((s) => s.states);
  const p = useMemo(() => leadPlayer(listPlayers(states)), [states]);
  const now = useNow(MINI_TICK_MS, !!p && isPlaying(p));
  const [vol, setVol] = useState(false);
  useEffect(() => setVol(false), [p?.id, open]);
  if (!p || open) return null;
  const playing = isPlaying(p);
  const f = p.features;
  const canToggle = playing ? f.pause : f.play;
  const frac = p.duration > 0 ? Math.min(1, positionAt(p, now + MINI_TICK_MS) / p.duration) : 0;
  return (
    <div className="mini hud" role="region" aria-label="Now playing">
      <button
        className="mini-main"
        onClick={() => useMediaUi.getState().show(p.id)}
        aria-label={`Open media panel for ${p.name}`}
      >
        <Art p={p} size={36} />
        <span className="mini-text">
          <span className="mini-title">{headline(p) ?? p.name}</span>
          <span className="mini-by">{[byline(p), p.name].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
      {canToggle && (
        <button
          className="mp-btn small"
          aria-label={playing ? 'Pause' : 'Play'}
          title={playing ? 'Pause' : 'Play'}
          onClick={() =>
            void mediaCall(p.id, playing ? 'media_pause' : 'media_play', undefined, {
              state: playing ? 'paused' : 'playing',
              attrs: {
                media_position: positionAt(p, Date.now()),
                media_position_updated_at: new Date().toISOString(),
              },
            })
          }
        >
          {playing ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
        </button>
      )}
      {f.next && (
        <button
          className="mp-btn small"
          aria-label="Next"
          title="Next"
          onClick={() => void mediaCall(p.id, 'media_next_track')}
        >
          <SkipForwardIcon size={18} />
        </button>
      )}
      {(f.volumeSet || f.volumeStep || f.mute) && (
        <button
          className="mp-btn small"
          aria-label="Volume"
          title="Volume"
          aria-expanded={vol}
          onClick={() => setVol((v) => !v)}
        >
          <SpeakerHighIcon size={18} />
        </button>
      )}
      {vol && (
        <div className="mini-pop hud">
          <Volume p={p} />
        </div>
      )}
      {error && (
        <span className="mini-err" role="alert">
          {error}
        </span>
      )}
      {p.duration > 0 && <i className="mini-prog" style={{ width: `${frac * 100}%` }} />}
    </div>
  );
}
