'use client';
import { useState } from 'react';
import {
  automationId,
  buildAutomation,
  describeRecipe,
  toYaml,
  validateRecipe,
} from '@/features/automations/domain/automations.utils';
import { errorMessage } from '@/core/utils/guards.utils';
import { plainError } from '@/core/utils/plain-error.utils';
import { getInjection } from '@/core/di/container';
import '@/features/automations/domain/automations.module';
import type { IAutomationsClient } from '@/features/automations/domain/automations.http.repository.interface';
import { AUTOMATIONS_TYPES } from '@/features/automations/domain/automations.types';
import { useStore } from '@/features/plans/application/plans.store';
import type { RoutineSeed } from '@/features/advisor/domain/advisor.utils';
import { WEEKDAY_IDS } from '@/core/utils/weekdays.utils';

const client = getInjection<IAutomationsClient>(AUTOMATIONS_TYPES.Client);

/** Forecast advice is a proposed device schedule, edited and confirmed here just like the other builder recipes. It never runs on opening. */
export function SeededAutomationBuilder({
  seed,
  onCreated,
}: {
  seed: RoutineSeed;
  onCreated: () => void;
}) {
  const states = useStore((s) => s.states);
  const [time, setTime] = useState(seed.time);
  const [onlyHome, setOnlyHome] = useState(!!states['zone.home']);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checked = validateRecipe(
    {
      type: 'device-at',
      entity: seed.entity,
      action: seed.action,
      time,
      days: WEEKDAY_IDS,
      onlyHome,
    },
    { states, notify: [] },
  );
  const label = (entity: string) => states[entity]?.attributes.friendly_name ?? entity;
  const preview = checked.ok
    ? {
        words: describeRecipe(checked.recipe, label),
        yaml: toYaml(
          buildAutomation(checked.recipe, automationId('device-at', 'preview'), label).config,
        ),
      }
    : null;
  const create = async () => {
    if (!checked.ok) return;
    setBusy(true);
    setError(null);
    try {
      await client.createAutomation(checked.recipe);
      onCreated();
    } catch (e) {
      setError(
        plainError(errorMessage(e), 'Home Assistant could not save the automation. Try again.'),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="am-new">
      <p className="field-note">
        This makes a repeating daily routine, not a one-off forecast reminder. Prices and weather
        change: review it before keeping it enabled. A smart plug may only power an appliance, not
        start its cycle; check the appliance supports unattended starts.
      </p>
      <label className="am-field">
        <span className="label">At what time</span>
        <input
          type="time"
          value={time}
          onChange={(e) => {
            setTime(e.target.value);
            setConfirming(false);
          }}
        />
      </label>
      {states['zone.home'] && (
        <label>
          <input
            type="checkbox"
            checked={onlyHome}
            onChange={(e) => {
              setOnlyHome(e.target.checked);
              setConfirming(false);
            }}
          />{' '}
          Only when someone is home
        </label>
      )}
      <section className="am-preview" aria-label="What this will do" aria-live="polite">
        <span className="label">What this will do</span>
        {preview ? (
          <>
            <p className="am-words">{preview.words}.</p>
            <details className="am-yaml">
              <summary>The Home Assistant automation</summary>
              <pre tabIndex={0}>{preview.yaml}</pre>
            </details>
          </>
        ) : (
          <p className="field-note warn">{checked.ok ? '' : checked.error}</p>
        )}
      </section>
      {error && (
        <p role="alert" className="field-note warn">
          {error}
        </p>
      )}
      {confirming && checked.ok ? (
        <div className="am-confirm" role="alert">
          <span>This adds an automation to Home Assistant. It starts working straight away.</span>
          <div className="am-actions">
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={() => void create()}
            >
              {busy ? 'Adding...' : 'Yes, add it'}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Not yet
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="btn primary"
          disabled={!checked.ok}
          onClick={() => setConfirming(true)}
        >
          Add to Home Assistant
        </button>
      )}
    </div>
  );
}
