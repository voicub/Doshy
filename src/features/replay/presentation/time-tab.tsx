'use client';
import { useState } from 'react';
import { useReplay } from '@/features/replay/application/replay.store';
import { fmtIsoMinute, SPAN_NOTE, type ReplayHours } from '@/features/replay/domain/timeline.utils';
import Segmented from '@/core/components/ui/segmented';
import './time-tab.css';

const DAY = 86_400_000;
type Pick = 'now' | '24' | '168' | '720';
const PICKS: readonly Pick[] = ['now', '24', '168', '720'];
const PICK_LABEL: Record<Pick, string> = {
  now: 'Now',
  '24': '24 hours',
  '168': '7 days',
  '720': '30 days',
};

/**
 * The Time tab of the Layers sheet: how far back to look. Now is the live house; 24 hours, 7 days and 30 days open the history bar (the scrubber over the scene) and `onOpened` lets the sheet step aside.
 * Nothing is loaded until a span is picked, and the bar itself is the same lazy component as before.
 */
export default function TimeTab({ onOpened }: { onOpened: () => void }) {
  const open = useReplay((s) => s.open);
  const hours = useReplay((s) => s.hours);
  const replaying = useReplay((s) => s.replaying);
  const at = useReplay((s) => s.at);
  const [msg, setMsg] = useState('');
  const value: Pick = open ? (String(hours) as Pick) : 'now';
  const pick = (p: Pick) => {
    setMsg('');
    if (p === 'now') return useReplay.getState().close();
    useReplay.getState().show(Number(p) as ReplayHours);
    onOpened();
  };
  const yesterday = () =>
    void useReplay
      .getState()
      .shift(-DAY)
      .then((ok) => {
        if (ok) onOpened();
        else setMsg('That moment is not available: replay reaches back 30 days.');
      });
  return (
    <div className="tt">
      <p className="tt-now" role="status">
        {replaying
          ? `Showing ${fmtIsoMinute(at)}`
          : open
            ? 'The history bar is open'
            : 'Showing now'}
      </p>
      <Segmented
        className="tt-seg"
        label="How far back"
        value={value}
        options={PICKS}
        onChange={pick}
        format={(p) => PICK_LABEL[p]}
      />
      <p className="tt-note">
        {open
          ? SPAN_NOTE[hours]
          : 'Replay the house at any moment of the last 30 days: the lights, doors and sensors as they were.'}
      </p>
      <div className="tt-actions">
        <button type="button" className="btn" onClick={yesterday}>
          Same time yesterday
        </button>
        {replaying && (
          <button
            type="button"
            className="btn primary"
            onClick={() => useReplay.getState().goLive()}
          >
            Back to live
          </button>
        )}
      </div>
      {msg && (
        <p className="tt-note" role="status">
          {msg}
        </p>
      )}
      <p className="tt-note">
        The house is read only while you look at the past. The sky and the weather stay live. Press
        Y to open or close the bar.
      </p>
    </div>
  );
}
