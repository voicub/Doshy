'use client';
import { PauseIcon, PlayIcon, XIcon } from '@phosphor-icons/react';
import { useRef, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useShallow } from 'zustand/react/shallow';
import { SPEEDS, useReplay } from '@/features/replay/application/replay.store';
import { useStore } from '@/features/plans/application/plans.store';
import { fmtIsoMinute, SPAN_NOTE } from '@/features/replay/domain/timeline.utils';
import { useVp } from '@/core/hooks/use-vp';
import PanelState from '@/core/components/ui/panel-state';
import MonoLabel from '@/core/components/ui/mono-label';
import Segmented from '@/core/components/ui/segmented';
import TimelineTrack from './timeline-track';
import { JumpRow, StepButtons } from './timeline-jump';
import useReportInset from '@/core/hooks/use-report-inset';
import './timeline.css';

const SPAN_LABEL = { '24': '24 hours', '168': '7 days', '720': '30 days' } as const;
const SPANS = ['24', '168', '720'] as const;
const SPEED_OPTIONS = SPEEDS.map(String);

/** Top of the scene: says controls are off while a past moment is shown, and the one button that goes back. */
function ReplayStrip() {
  const at = useReplay((s) => s.at);
  const playing = useReplay((s) => s.playing);
  const goLive = useReplay((s) => s.goLive);
  // a portal into the top HUD slot (the chrome layer on a compact screen, where the slot has no box): the bar itself sits in the bottom slot, and the strip belongs to the messages under the top row
  return createPortal(
    // not announced on every tick while playing: a screen reader hears it when it appears and whenever the replay is paused or moved by hand
    <div className="rp-strip hud" role="status" aria-live={playing ? 'off' : 'polite'}>
      <span className="rp-dot" aria-hidden />
      <span className="rp-text">
        <b className="rp-tag">Replay {fmtIsoMinute(at)}</b> Controls are off.
      </span>
      <button type="button" className="btn primary rp-live" onClick={goLive}>
        Live
      </button>
    </div>,
    document.querySelector('.hud-top') ?? document.querySelector('.chrome') ?? document.body,
  );
}

/** The history time bar: pick 24 hours or 7 days, drag the scrubber (or play it) and the whole house shows how it was; Live goes back. Mounted only while open. */
export default function Timeline() {
  const root = useRef<HTMLElement>(null);
  const compact = useVp().vp !== 'regular';
  useReportInset(root, compact);
  const { status, error, errorDetail, timeline, hours, replaying, playing, speed, at } = useReplay(
    useShallow((s) => ({
      status: s.status,
      error: s.error,
      errorDetail: s.errorDetail,
      timeline: s.timeline,
      hours: s.hours,
      replaying: s.replaying,
      playing: s.playing,
      speed: s.speed,
      at: s.at,
    })),
  );
  const { setHours, seek, goLive, play, pause, setSpeed, retry, close } = useReplay.getState();
  // the doors and windows the plan links: their openings are the ticks above the scrubber
  const contacts = useStore(
    useShallow((s) => [...new Set(s.plan.openings.flatMap((o) => (o.entity ? [o.entity] : [])))]),
  );
  const togglePlay = () => (playing ? pause() : play());
  // Escape: back to live first, then closes the bar. Only while focus is inside it (the palette and other panels own their own Escape).
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (replaying) goLive();
    else close();
  };

  return (
    <>
      {replaying && <ReplayStrip />}
      <section
        ref={root}
        className="tl-bar hud brackets"
        aria-label="History replay"
        onKeyDown={onKeyDown}
      >
        <div className="tl-row tl-head">
          <MonoLabel className="tl-title">History</MonoLabel>
          <Segmented
            className="tl-span"
            label="How far back"
            value={String(hours) as '24' | '168' | '720'}
            options={SPANS}
            onChange={(h) => setHours(h === '24' ? 24 : h === '168' ? 168 : 720)}
            format={(h) => SPAN_LABEL[h]}
          />
          <div className="tl-now">
            <output className="tl-when" aria-label="Showing">
              {replaying ? fmtIsoMinute(at) : 'Now'}
            </output>
            <button
              type="button"
              className={`btn tl-live${replaying ? ' primary' : ''}`}
              aria-pressed={!replaying}
              onClick={goLive}
            >
              Live
            </button>
            <button
              type="button"
              className="icon-btn tl-close"
              aria-label="Close history"
              onClick={close}
            >
              <XIcon size={14} />
            </button>
          </div>
        </div>
        {status === 'ready' && timeline ? (
          <div className="tl-row tl-play">
            <button
              type="button"
              className="btn tl-playbtn"
              aria-label={playing ? 'Pause' : 'Play'}
              onClick={togglePlay}
            >
              {playing ? (
                <PauseIcon size={16} weight="fill" />
              ) : (
                <PlayIcon size={16} weight="fill" />
              )}
            </button>
            <StepButtons>
              <TimelineTrack
                tl={timeline}
                at={at}
                replaying={replaying}
                contacts={contacts}
                onSeek={seek}
                onPlayPause={togglePlay}
              />
            </StepButtons>
            <Segmented
              className="tl-speed"
              label="Playback speed"
              value={String(speed)}
              options={SPEED_OPTIONS}
              onChange={(s) => setSpeed(SPEEDS.find((v) => String(v) === s) ?? 60)}
              format={(s) => `${s}x`}
            />
          </div>
        ) : (
          <PanelState
            loading={status !== 'error'}
            label={`Loading the last ${SPAN_LABEL[String(hours) as '24' | '168' | '720']}`}
            lines={2}
            error={status === 'error' ? (errorDetail ?? true) : null}
            errorTitle="Could not load the history"
            errorText={error ?? undefined}
            still="The house keeps showing live values."
            onRetry={retry}
          />
        )}
        {status === 'ready' && timeline && (
          <details className="tl-more">
            <summary>Jump to a moment and notes</summary>
            <JumpRow from={timeline.from} to={timeline.to} at={at} />
            <p className="tl-legend">
              <span>
                <i className="tl-key event" /> a door or window opened
              </span>
              <span>
                <i className="tl-key sun" /> sunrise and sunset
              </span>
              <span>{SPAN_NOTE[hours]}</span>
              <span>60x is an hour a minute. The sky and the weather stay live.</span>
            </p>
          </details>
        )}
      </section>
    </>
  );
}
