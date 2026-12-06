'use client';
import { WrenchIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { hudScale, hudViewport } from '@/core/lib/display.store';
import { useStore } from '@/features/plans/application/plans.store';
import {
  badgeOf,
  KIND_LABEL,
  washColor,
  wordsOf,
} from '@/features/appliances/domain/wash-words.utils';
import { washdataOf } from '@/features/appliances/domain/washdata.utils';
import { washView } from '@/features/appliances/domain/wash-view.utils';
import HudPanel from '@/core/components/ui/hud-panel';
import PanelState from '@/core/components/ui/panel-state';
import { useHaStatus } from '@/features/devices/application/use-ha-status';
import type { DeviceTarget } from '@/features/devices/domain/service-actions.utils';
import { washCall } from '@/features/appliances/application/wash-call.service';
import { useDismiss } from '@/core/hooks/use-dismiss';
import { WASH_ICON } from '@/features/appliances/domain/wash-icons.constants';
import { ProgramSelect, timing, WashControls, WashFacts } from './wash-parts';
import './wash-data.css';
import DeviceGlyph from '@/features/devices/presentation/device-glyph';

const WIDTH = 320;

/**
 * Floating card for a WashData appliance (washing machine, dryer, dishwasher): the state in big words, progress, program, time left and expected finish, power,
 * the last cycle and the totals, plus Pause, Resume, Mark unloaded and End now and the program choice. A control shows only when WashData offers it right now.
 * Only taps send anything (washUi.ts); WashData cannot start a cycle, so there is no Start button.
 */
export default function WashCard({
  target,
  onClose,
}: {
  target: DeviceTarget;
  onClose: () => void;
}) {
  const states = useStore((s) => s.states);
  const ha = useHaStatus();
  const root = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const dev = washdataOf(states, target.entity);
  const v = dev ? washView(states, dev.base) : undefined;

  useDismiss(root, onClose);
  useEffect(() => {
    setError(null);
    setConfirmEnd(false);
    root.current?.querySelector<HTMLElement>('button, select')?.focus({ preventScroll: true });
  }, [target.entity]);

  const style =
    target.x != null && target.y != null
      ? {
          left: Math.max(
            12,
            Math.min(hudViewport().width - WIDTH - 12, target.x / hudScale() + 18),
          ),
          top: Math.max(60, Math.min(hudViewport().height - 460, target.y / hudScale() - 40)),
        }
      : undefined;
  const Icon = v ? WASH_ICON[v.kind] : undefined;

  if (!dev || !v || !Icon) {
    return (
      <div
        ref={root}
        className={`devcard ${style ? '' : 'center'}`}
        style={style}
        role="dialog"
        aria-label="Appliance"
      >
        <HudPanel title="Appliance" meta={target.entity} onClose={onClose} className="dc wc">
          <PanelState
            loading={ha.loading}
            label="Loading the appliance"
            lines={3}
            error={ha.error}
            errorTitle="Could not load the appliance"
            onRetry={ha.retry}
            still="Your plan and other devices still work."
            empty
            emptyTitle="No data for this appliance"
            emptyText="Home Assistant does not report it. It may have been removed there."
          />
        </HudPanel>
      </div>
    );
  }

  const badge = badgeOf(v);
  const color = washColor(v);
  const stateId = `sensor.${v.base}_state`;
  const optimistic = (state: string): Record<string, string> =>
    states[stateId] ? { [stateId]: state } : {};
  const press = async (entity: string | undefined, what: string, next: string) => {
    if (!entity) return;
    setError(
      await washCall(
        { domain: 'button', service: 'press', entity_id: entity },
        what,
        optimistic(next),
      ),
    );
  };
  const choose = async (option: string) => {
    const entity = v.controls.program;
    if (!entity) return;
    setError(
      await washCall(
        { domain: 'select', service: 'select_option', entity_id: entity, data: { option } },
        'change the program',
        { [entity]: option },
      ),
    );
  };
  const when = timing(v);

  return (
    <div
      ref={root}
      className={`devcard ${style ? '' : 'center'}`}
      style={style}
      role="dialog"
      aria-label={`${KIND_LABEL[v.kind]} ${v.name}`}
    >
      <HudPanel
        title={KIND_LABEL[v.kind]}
        meta={v.name.toLowerCase() === KIND_LABEL[v.kind].toLowerCase() ? undefined : v.name}
        onClose={onClose}
        className="dc wc"
      >
        <div className={`wc-state ${badge.tone}`} style={{ ['--sc' as string]: color }}>
          <DeviceGlyph entity={target.entity} size={26} fallback={<Icon size={26} aria-hidden />} />
          <div className="wc-words" role="status" aria-live="polite">
            <b>{wordsOf(v)}</b>
            {when && <small>{when}</small>}
          </div>
        </div>
        {v.progress !== undefined && v.phase !== 'off' && (
          <div
            className="wc-bar"
            role="progressbar"
            aria-label="Cycle progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(v.progress)}
            style={{ ['--sc' as string]: color }}
          >
            <i style={{ width: `${v.progress}%` }} />
            <span>{Math.round(v.progress)}%</span>
          </div>
        )}
        <WashFacts v={v} />
        {v.maintenanceDue && (
          <p className="wc-maint" role="status">
            <WrenchIcon size={14} aria-hidden /> Maintenance is due. WashData suggests a clean or a
            check.
          </p>
        )}
        <WashControls
          v={v}
          confirmEnd={confirmEnd}
          setConfirmEnd={setConfirmEnd}
          onPress={(entity, what, next) => void press(entity, what, next)}
        />
        <ProgramSelect v={v} onChoose={(option) => void choose(option)} />
        {v.suggestions !== undefined && (
          <small className="field-note">
            {v.suggestions} suggested {v.suggestions === 1 ? 'setting' : 'settings'} waiting in
            WashData.
          </small>
        )}
        {error && (
          <p className="field-note warn" role="alert">
            {error}
          </p>
        )}
      </HudPanel>
    </div>
  );
}
