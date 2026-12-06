'use client';
import { ArrowsInSimpleIcon, ArrowsOutSimpleIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { lastMotion } from '@/features/devices/domain/security-look.utils';
import { getInjection } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import type { ICameraSnapshotsService } from '@/features/devices/domain/camera-snapshots.service.interface';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import { useStore } from '@/features/plans/application/plans.store';
import { hudScale, hudViewport } from '@/core/lib/display.store';
import HudPanel from '@/core/components/ui/hud-panel';
import PanelState from '@/core/components/ui/panel-state';
import { useNow } from '@/core/hooks/use-now';
import MonoLabel from '@/core/components/ui/mono-label';
import type { DeviceTarget } from '@/features/devices/domain/service-actions.utils';
import './camera-card.css';
import DeviceGlyph from './device-glyph';

const REFRESH_MS = 3000; // a new snapshot this often while the card is open and the tab visible
const REFRESH_BIG_MS = 2000;
const WIDTH = 340;

const cameras = () => getInjection<ICameraSnapshotsService>(DEVICES_TYPES.CameraSnapshotsService);

function since(iso?: string): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return 'unknown';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

/** Floating card with a camera's picture: enlarge it, see its state and the last motion in its room. Closes with the X or Escape. */
export default function CameraCard({
  target,
  onClose,
}: {
  target: DeviceTarget;
  onClose: () => void;
}) {
  const st = useStore((s) => s.states[target.entity]);
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const [big, setBig] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { src, status, at } = cameras().useSnapshot(
    target.entity,
    big ? REFRESH_BIG_MS : REFRESH_MS,
    attempt,
  );
  useNow(1000); // re-renders so "x s ago" stays honest between snapshots
  const root = useRef<HTMLDivElement>(null);
  const name = st?.attributes.friendly_name ?? target.entity;
  const item = plan.items.find((i) => i.entity === target.entity);
  const motion = item ? lastMotion(plan, states, item) : undefined;

  useEffect(() => {
    root.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, []);

  const style =
    !big && target.x != null && target.y != null
      ? {
          left: Math.max(
            12,
            Math.min(hudViewport().width - WIDTH - 12, target.x / hudScale() + 18),
          ),
          top: Math.max(60, Math.min(hudViewport().height - 380, target.y / hudScale() - 40)),
        }
      : undefined;

  return (
    <div
      ref={root}
      className={`camcard${big ? ' big' : ''}${!big && !style ? ' center' : ''}`}
      style={style}
      role="dialog"
      aria-label={`Camera ${name}`}
    >
      <HudPanel title="camera" meta={target.entity} onClose={onClose} className="cc">
        <h2 className="hud-name">
          <DeviceGlyph entity={target.entity} size={20} /> {name}
        </h2>
        <div className={`cc-frame${src ? '' : ' nopic'}`}>
          {src && (
            <img
              src={src}
              alt={`Live snapshot of ${name}`}
              className={status === 'error' ? 'stale' : ''}
            />
          )}
          {!src && (
            <PanelState
              loading={status !== 'error'}
              label="Loading the camera picture"
              lines={3}
              error={status === 'error'}
              errorTitle="No picture"
              errorText="Home Assistant did not send a picture. The camera may be offline."
              still="The state and last motion below still work."
              onRetry={() => setAttempt((n) => n + 1)}
            />
          )}
          {src && status === 'error' && (
            <p className="cc-stale field-note warn" role="status">
              Lost the connection. Showing the last picture.
            </p>
          )}
        </div>
        <div className="cc-meta">
          <div className="cc-row">
            <MonoLabel>State</MonoLabel>
            <span className="t-val">{st ? st.state.replace(/_/g, ' ') : 'not reported'}</span>
            <small>{st?.last_changed ? `changed ${since(st.last_changed)}` : ''}</small>
          </div>
          {motion && (
            <div className="cc-row">
              <MonoLabel>Motion</MonoLabel>
              <span className={`t-val ${motion.now ? 'warn' : ''}`}>
                {motion.now ? 'now' : motion.at ? since(motion.at) : 'none seen'}
              </span>
              <small>sensors in this room</small>
            </div>
          )}
        </div>
        <div className="cc-foot">
          <small className="field-note" aria-live="polite">
            {at ? `Updated ${since(new Date(at).toISOString())}. ` : ''}Refreshes every{' '}
            {(big ? REFRESH_BIG_MS : REFRESH_MS) / 1000} s while open.
          </small>
          <button
            className="btn cc-size"
            onClick={() => setBig((b) => !b)}
            aria-pressed={big}
            aria-label={big ? 'Shrink picture' : 'Enlarge picture'}
          >
            {big ? <ArrowsInSimpleIcon size={14} /> : <ArrowsOutSimpleIcon size={14} />}
            {big ? 'Shrink' : 'Enlarge'}
          </button>
        </div>
      </HudPanel>
    </div>
  );
}
