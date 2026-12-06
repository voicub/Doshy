'use client';
import { XIcon } from '@phosphor-icons/react';
import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '@/core/utils/guards.utils';
import { plainError } from '@/core/utils/plain-error.utils';
import PanelState from '@/core/components/ui/panel-state';
import { getInjection } from '@/core/di/container';
import '@/features/automations/domain/automations.module';
import type {
  AutomationList,
  DoshyAutomation,
} from '@/features/automations/domain/automation.model';
import type { IAutomationsClient } from '@/features/automations/domain/automations.http.repository.interface';
import { AUTOMATIONS_TYPES } from '@/features/automations/domain/automations.types';
import { AutomationBuilder } from './automation-builder';
import { useAutomationUi } from '@/features/automations/application/automation-ui.store';
import MonoLabel from '@/core/components/ui/mono-label';
import { RoutinesChip } from '@/features/routines/presentation/routines-chip';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import './automation.css';

const client = getInjection<IAutomationsClient>(AUTOMATIONS_TYPES.Client);

/** "3 h ago" for a timestamp, or "never". */
function ago(iso: string | null): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return 'never';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  return s < 60
    ? 'just now'
    : s < 3600
      ? `${Math.floor(s / 60)} min ago`
      : s < 86400
        ? `${Math.floor(s / 3600)} h ago`
        : `${Math.floor(s / 86400)} d ago`;
}

function Row({
  a,
  busy,
  onToggle,
  onDelete,
}: {
  a: DoshyAutomation;
  busy: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const [sure, setSure] = useState(false);
  return (
    <li className="am-row" data-off={a.enabled ? undefined : ''}>
      <div className="am-row-text">
        <b>{a.summary}</b>
        <small>{`${a.enabled ? 'On' : 'Off'} · last ran ${ago(a.lastTriggered)}`}</small>
      </div>
      {sure ? (
        <div className="am-actions">
          <button type="button" className="btn danger" disabled={busy} onClick={onDelete}>
            Remove it
          </button>
          <button type="button" className="btn" onClick={() => setSure(false)}>
            Keep it
          </button>
        </div>
      ) : (
        <div className="am-actions">
          <button
            type="button"
            className="btn"
            disabled={busy}
            aria-pressed={a.enabled}
            onClick={onToggle}
          >
            {a.enabled ? 'Switch off' : 'Switch on'}
          </button>
          <button
            type="button"
            className="btn danger"
            disabled={busy}
            onClick={() => setSure(true)}
          >
            Remove
          </button>
        </div>
      )}
    </li>
  );
}

/** Doshy's automations in Home Assistant: switch one on or off, or remove it. Only ids Doshy made (starting doshy_) are ever listed or touched. */
function List({
  data,
  error,
  onChanged,
  onNew,
}: {
  data: AutomationList;
  error: string | null;
  onChanged: () => void;
  onNew: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const act = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    setProblem(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setProblem(plainError(errorMessage(e), 'Home Assistant could not do that. Try again.'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      {error && (
        <p className="field-note warn" role="alert">
          {plainError(error, 'Could not refresh the list.')} Showing the last list.
        </p>
      )}
      <PanelState
        empty={data.automations.length === 0}
        emptyTitle="No automations yet"
        emptyText="Doshy has not made any automations yet. Make the first one from a device card."
        emptyAction={
          <button type="button" className="btn primary" onClick={onNew}>
            Make a new one
          </button>
        }
      />
      <ul className="am-list">
        {data.automations.map((a) => (
          <Row
            key={a.id}
            a={a}
            busy={busy === a.id}
            onToggle={() => void act(a.id, () => client.setAutomationEnabled(a.id, !a.enabled))}
            onDelete={() => void act(a.id, () => client.deleteAutomation(a.id))}
          />
        ))}
      </ul>
      {problem && (
        <p className="field-note warn" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}

/**
 * The automation sheet: build a safe automation from a device ("Make it do something..."), and list, switch and delete the ones Doshy made.
 * Creating needs a Home Assistant token that belongs to an administrator; when Home Assistant refuses, the reason is shown in plain words.
 */
export function AutomationSheet() {
  const { entity, tab, setTab, close } = useAutomationUi();
  const [data, setData] = useState<AutomationList | null>(null);
  const [error, setError] = useState<string | null>(null);
  useRestoreFocus();

  const load = useCallback(async () => {
    try {
      setData(await client.loadAutomations());
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && close();
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [close]);

  return (
    <div className="am-scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="am hud brackets" role="dialog" aria-modal="true" aria-label="Automations">
        <header className="hud-head">
          <MonoLabel>Automations</MonoLabel>
          <span className="hud-meta">Made by Doshy</span>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close automations">
            <XIcon size={14} />
          </button>
        </header>
        <div className="seg am-tabs" role="tablist" aria-label="Automations">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'new'}
            aria-pressed={tab === 'new'}
            onClick={() => setTab('new')}
          >
            Make a new one
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'list'}
            aria-pressed={tab === 'list'}
            onClick={() => {
              setTab('list');
              void load();
            }}
          >{`Doshy automations${data ? ` (${data.automations.length})` : ''}`}</button>
        </div>
        <RoutinesChip onOpen={close} />
        <div className="am-body">
          <PanelState
            loading={!data && !error}
            label="Asking Home Assistant"
            error={!data ? error || true : null}
            errorTitle="Could not reach Home Assistant"
            errorText={plainError(error, 'Home Assistant did not answer.')}
            still="Scenes and device controls still work."
            onRetry={() => void load()}
          >
            {data &&
              (tab === 'new' ? (
                <AutomationBuilder
                  key={entity ?? 'none'}
                  target={entity}
                  notify={data.notify}
                  onCreated={() => {
                    setTab('list');
                    void load();
                  }}
                />
              ) : (
                <List
                  data={data}
                  error={error}
                  onChanged={() => void load()}
                  onNew={() => setTab('new')}
                />
              ))}
          </PanelState>
        </div>
      </div>
    </div>
  );
}
