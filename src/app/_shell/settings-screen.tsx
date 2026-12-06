'use client';
import { useEffect, useState } from 'react';
import { useDisplay } from '@/core/lib/display.store';
import {
  saverMinutes,
  SAVER_CHOICES,
  SAVER_STYLES,
  SLEEP_EVENT,
  wakeWanted,
  type SaverStyle,
} from '@/core/lib/display.utils';
import { TIER_LABEL, useQuality } from '@/core/lib/quality.store';
import type { WakeStatus } from '@/core/lib/wake-lock.utils';
import { useVp } from '@/core/hooks/use-vp';
import Segmented from '@/core/components/ui/segmented';
import ClearOfflineCache from '@/features/offline/presentation/clear-offline-cache';
import { useWall } from '@/features/wall-display/application/wall.store';
import WallSettings from '@/features/wall-display/presentation/wall-settings';
import SettingsBlock from './settings-block';
import { screenSummary } from './settings-summary.utils';

const STYLE_LABEL: Record<SaverStyle, string> = { clock: 'Clock', dim: 'Dark only' };
const WAKE_NOTE: Record<WakeStatus, string> = {
  on: 'The screen will not switch itself off.',
  off: '',
  unsupported:
    'Not available here: the browser needs https or localhost. See the Raspberry Pi guide for the system setting.',
  blocked: 'The browser said no. Battery saver or a hidden tab can cause this.',
};

/** Full screen toggle. Not offered where the browser cannot do it, nor on a kiosk (unless it is already full screen). */
function FullScreenBlock({ kiosk }: { kiosk: boolean }) {
  const [full, setFull] = useState(false);
  const [note, setNote] = useState('');
  const canFull = typeof document !== 'undefined' && document.fullscreenEnabled;
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    on();
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggle = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      setNote('');
    } catch {
      setNote(
        "The browser did not allow full screen. Tap the button again, or use the browser's own full screen option.",
      );
    }
  };
  if (!canFull || (kiosk && !full)) return null;
  return (
    <SettingsBlock title="Full screen">
      <button type="button" className="btn" onClick={() => void toggle()}>
        {full ? 'Leave full screen' : 'Go full screen'}
      </button>
      <p className="hint">{note || "Hides the browser's own bars."}</p>
    </SettingsBlock>
  );
}

/**
 * Wall display and Pi: what matters on a screen that stays on all day. A "right now" list (quality, kiosk, keep screen on, screensaver) with a way to change the quality,
 * then keep screen on, full screen, the wall display slideshow, the screensaver and the offline copy. Everything is saved on this device and applies at once.
 */
export function ScreenSettings({
  onClose,
  onGraphics,
}: {
  onClose: () => void;
  onGraphics: () => void;
}) {
  const s = useDisplay();
  const { kiosk } = useVp();
  const wall = useWall((w) => w.on); // the wall display replaces the dark screensaver
  const tier = useQuality((q) => q.tier);
  const manual = useQuality((q) => q.manual);
  const minutes = saverMinutes(s, kiosk);
  const keepOn = wakeWanted(s, kiosk);
  const rows = screenSummary({
    tier: TIER_LABEL[tier],
    manualTier: manual,
    kiosk,
    keepOn,
    saverMinutes: minutes,
    wall,
  });
  return (
    <>
      <SettingsBlock title="Right now">
        <p className="hint">
          A screen on the wall or a Raspberry Pi runs all day. These four settings decide how it
          behaves.
        </p>
        <dl className="set-sum">
          {rows.map((r) => (
            <div key={r.id} className="set-sum-row">
              <dt className="label">{r.label}</dt>
              <dd>
                <strong>{r.value}</strong>
                <span className="hint">{r.note}</span>
              </dd>
            </div>
          ))}
        </dl>
        <button type="button" className="btn" onClick={onGraphics}>
          Change quality
        </button>
      </SettingsBlock>

      <SettingsBlock title="Keep screen on">
        <Segmented
          label="Keep screen on"
          value={keepOn ? 'on' : 'off'}
          options={['off', 'on'] as const}
          format={(o) => (o === 'on' ? 'On' : 'Off')}
          onChange={(o) => s.setWake(o === 'on')}
        />
        <p className="hint">
          {(keepOn && WAKE_NOTE[s.wakeStatus]) ||
            'Stops the screen switching itself off. On by default on a wall display.'}
        </p>
      </SettingsBlock>

      <FullScreenBlock kiosk={kiosk} />
      <WallSettings onClose={onClose} />

      {!wall && (
        <SettingsBlock title="Screensaver">
          <Segmented
            label="Screensaver after"
            value={String(minutes)}
            options={SAVER_CHOICES.map(String)}
            format={(o) => (o === '0' ? 'Off' : `${o} min`)}
            onChange={(o) => s.setSaver(Number(o))}
          />
          {minutes > 0 && (
            <Segmented<SaverStyle>
              label="Screensaver look"
              value={s.style}
              options={SAVER_STYLES}
              format={(o) => STYLE_LABEL[o]}
              onChange={s.setStyle}
            />
          )}
          <p className="hint">
            After a while with no touch the screen goes dark and shows the time. Touch it to wake
            up.
          </p>
          {minutes > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                onClose();
                window.dispatchEvent(new Event(SLEEP_EVENT));
              }}
            >
              Try it now
            </button>
          )}
        </SettingsBlock>
      )}

      <ClearOfflineCache />
    </>
  );
}
