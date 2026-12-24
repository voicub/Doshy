'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  autoLine,
  blackoutDawnOn,
  curtainLayers,
  clothName,
  curtainRigOf,
  LAYER_NAME,
  opennessWords,
  type AutoNote,
  type CurtainLayer,
} from '@/features/appliances/domain/curtain.utils';
import { clothOf } from '@/features/models/domain/cloth.model';
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import { hudScale, hudViewport } from '@/core/lib/display.store';
import HudPanel from '@/core/components/ui/hud-panel';
import PanelState from '@/core/components/ui/panel-state';
import { useHaStatus } from '@/features/devices/application/use-ha-status';
import MonoLabel from '@/core/components/ui/mono-label';
import type { CurtainTarget, ServiceData } from '@/features/devices/domain/service-actions.utils';
import { coverCall } from '@/features/appliances/application/cover-call.service';
import { useCurtainAutomationStatus } from '@/features/appliances/application/use-curtain-automation-status';
import { useDismiss } from '@/core/hooks/use-dismiss';
import './curtain-card.css';
import DeviceGlyph from '@/features/devices/presentation/device-glyph';

const WIDTH = 320;
const SLIDER_PAUSE_MS = 350;

/** Range input that shows the drag locally and sends once the user pauses. */
function Position({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (v: number) => void;
}) {
  const [local, setLocal] = useState<number | null>(null);
  const timer = useRef<number>(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const shown = local ?? value;
  return (
    <label className="dc-row">
      <MonoLabel>Open</MonoLabel>
      <input
        type="range"
        className="rng"
        min={0}
        max={100}
        step={1}
        value={shown}
        aria-label={label}
        aria-valuetext={`${Math.round(shown)}% open`}
        onChange={(e) => {
          const v = Number(e.target.value);
          setLocal(v);
          clearTimeout(timer.current);
          timer.current = window.setTimeout(() => {
            onCommit(v);
            setLocal(null);
          }, SLIDER_PAUSE_MS);
        }}
      />
      <span className="t-val dc-val">{`${Math.round(shown)}%`}</span>
    </label>
  );
}

type LayerProps = {
  layer: CurtainLayer;
  entity: string;
  st: HAState | undefined;
  itemId: string;
  note?: AutoNote;
  error: string | null;
  setError: (e: string | null) => void;
  /** A model curtain's own title (a plain drape is just "Curtain"); default is the layer's name. */
  name?: string;
  children?: ReactNode;
};

function Layer({
  layer,
  entity,
  st,
  itemId,
  note,
  error,
  setError,
  name: own,
  children,
}: LayerProps) {
  const name = own ?? LAYER_NAME[layer];
  const cover = domainOf(entity) === 'cover';
  const bad = !st || st.state === 'unavailable' || st.state === 'unknown';
  const pos = st?.attributes.current_position;
  const send = async (service: string, what: string, data?: ServiceData, position?: number) => {
    setError(await coverCall(entity, service, `${what} the ${name.toLowerCase()}`, data, position));
  };
  const words = bad
    ? 'Not reporting'
    : typeof pos === 'number'
      ? opennessWords(pos / 100)
      : st.state.replace(/_/g, ' ');
  return (
    <section className="cc-layer" aria-label={name} data-layer={layer} data-item={itemId}>
      <div className="dc-state">
        <MonoLabel>
          <DeviceGlyph itemId={itemId} entity={entity} /> {name}
        </MonoLabel>
        <span className={`t-val ${bad ? 'warn' : ''}`}>{words}</span>
      </div>
      <small className="cc-entity">{st?.attributes.friendly_name ?? entity}</small>
      {cover && !bad && (
        <>
          <div className="dc-row dc-transport">
            <button
              className="btn dc-btn"
              onClick={() => void send('open_cover', 'open', undefined, 100)}
            >
              Open
            </button>
            <button className="btn dc-btn" onClick={() => void send('stop_cover', 'stop')}>
              Stop
            </button>
            <button
              className="btn dc-btn"
              onClick={() => void send('close_cover', 'close', undefined, 0)}
            >
              Close
            </button>
          </div>
          {typeof pos === 'number' && (
            <Position
              label={`${name} position`}
              value={pos}
              onCommit={(v) => void send('set_cover_position', 'move', { position: v }, v)}
            />
          )}
        </>
      )}
      {!cover && (
        <small className="field-note">
          It follows {entity} by itself, so there is nothing to press here.
        </small>
      )}
      {children}
      {note && layer === 'blackout' && (
        <small className="cc-auto" role="status">
          {autoLine(note)}
        </small>
      )}
      {error && (
        <p className="field-note warn" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

/** Floating card for a window curtain in Live mode: each layer (sheer, sun-blocking) opens, closes, stops and moves to a position by its own cover. Only user taps send anything. */
export default function CurtainCard({
  target,
  onClose,
}: {
  target: CurtainTarget;
  onClose: () => void;
}) {
  const item = useStore((s) => s.plan.items.find((i) => i.id === target.itemId));
  const states = useStore((s) => s.states);
  const ha = useHaStatus();
  const patch = useStore((s) => s.patch);
  const root = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Partial<Record<CurtainLayer, string | null>>>({});
  const layers = item ? curtainLayers(item) : undefined;
  const def = item && CATALOG[item.kind];
  const rig = item && def ? curtainRigOf(def, item.kind, item.params) : null;
  const model = item && def?.cloth ? clothOf(def.cloth, item.params) : null;
  const note = useCurtainAutomationStatus(!!rig?.blackout && !!layers?.blackout.entity)?.items[
    target.itemId
  ];

  useEffect(() => {
    if (!item) onClose();
  }, [item, onClose]);
  useDismiss(root, onClose);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
  }, [target.itemId]);

  if (!item || !layers || !rig) return null;
  const style =
    target.x != null && target.y != null
      ? {
          left: Math.max(
            12,
            Math.min(hudViewport().width - WIDTH - 12, target.x / hudScale() + 18),
          ),
          top: Math.max(60, Math.min(hudViewport().height - 420, target.y / hudScale() - 40)),
        }
      : undefined;
  const shown = (['sheer', 'blackout'] as const).flatMap((l) => {
    const entity = layers[l].entity;
    return rig[l] && entity ? [{ l, entity }] : [];
  });
  const dawnOn = blackoutDawnOn(item.params, layers.blackout.entity);
  const setDawn = (on: boolean) =>
    patch('item', item.id, { params: { ...item.params, blackoutDawn: on } });
  const label = CATALOG[item.kind]?.label;

  return (
    <div
      ref={root}
      className={`devcard ${style ? '' : 'center'}`}
      style={style}
      role="dialog"
      aria-label={`Curtain ${label ?? item.kind}`}
    >
      <HudPanel title="Curtain" meta={label} onClose={onClose} className="dc cc">
        <PanelState
          loading={ha.loading}
          label="Loading the curtain"
          lines={3}
          errorTitle="Could not load the curtain"
          onRetry={ha.retry}
          still="Your plan and other devices still work."
          empty={shown.length === 0}
          emptyTitle="No curtain device linked"
          emptyText="Link this curtain to a cover in Link mode to control it here."
        >
          {shown.map(({ l, entity }) => {
            return (
              <Layer
                key={l}
                layer={l}
                entity={entity}
                st={states[entity]}
                itemId={item.id}
                note={note}
                error={errors[l] ?? null}
                name={model ? clothName(model.role) : undefined}
                setError={(e) => setErrors((x) => ({ ...x, [l]: e }))}
              >
                {l === 'blackout' && domainOf(entity) === 'cover' && (
                  <div className="cc-dawn">
                    <button
                      role="switch"
                      aria-checked={dawnOn}
                      className="cc-sw"
                      onClick={() => setDawn(!dawnOn)}
                    >
                      <i />
                      <span>Close at dawn</span>
                    </button>
                    <small className="field-note">
                      Closes by itself at first light, once a day.
                    </small>
                  </div>
                )}
              </Layer>
            );
          })}
        </PanelState>
      </HudPanel>
    </div>
  );
}
