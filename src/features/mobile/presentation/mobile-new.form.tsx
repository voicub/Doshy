'use client';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { useHomes } from '@/features/homes/application/homes.store';
import { MAX_NAME } from '@/features/mobile/domain/mobile-dashboard.model';
import { useStore } from '@/features/plans/application/plans.store';
import { useEnergy } from '@/features/energy/application/energy-sources.store';
import {
  MOBILE_TEMPLATES,
  type MobileTemplateId,
} from '@/features/mobile/domain/mobile-templates.utils';
import { useMobile } from '@/features/mobile/application/mobile-dashboards.store';
import { useHomeId } from '@/features/homes/application/use-home-id';
import MobileTemplateSketch from './mobile-template-sketch';
import MonoLabel from '@/core/components/ui/mono-label';

/** Start a new mobile dashboard: pick a template (a blank one is the first), name it, say which plan's rooms it may use. Creating opens it in the editor. */
export default function MobileNewForm({
  onCreated,
  onCancel,
}: {
  onCreated: (id: number) => void;
  onCancel: () => void;
}) {
  const nameId = useId();
  const planId = useId();
  const plans = useActivePlan((s) => s.list) ?? [];
  const activePlan = useActivePlan((s) => s.id);
  const screenHome = useHomeId();
  const homes = useHomes((s) => s.homes);
  const [template, setTemplate] = useState<MobileTemplateId>('command-center');
  const [name, setName] = useState('');
  const [plan, setPlan] = useState<number | null>(activePlan);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const chosen = MOBILE_TEMPLATES.find((t) => t.id === template) ?? MOBILE_TEMPLATES[0];

  const make = async () => {
    setBusy(true);
    setProblem(null);
    // with only the main home nothing is sent about homes (there is no choice to make); otherwise the new dashboard belongs to the home on screen
    // the live states and energy sources let a template come filled with this home's own sensors
    const smart = {
      states: useStore.getState().states,
      energy: useEnergy.getState().sources,
      dashboards: useMobile.getState().list ?? [],
    };
    const made = await useMobile.getState().actions.create(
      {
        template,
        name: name.trim() || undefined,
        planId: plan,
        ...(homes.length > 0 ? { haConnection: screenHome } : {}),
      },
      smart,
    );
    setBusy(false);
    if (made) onCreated(made.id);
    else setProblem(useMobile.getState().error ?? 'The dashboard could not be created.');
  };

  return (
    <div className="mc-pane mc-new">
      <button type="button" className="btn mc-back" onClick={onCancel}>
        <ArrowLeftIcon size={14} aria-hidden />
        Back
      </button>
      <MonoLabel>Start from</MonoLabel>
      <div className="mc-tiles" role="radiogroup" aria-label="Start from">
        {MOBILE_TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={template === t.id}
            className="mc-tile"
            onClick={() => setTemplate(t.id)}
          >
            <MobileTemplateSketch id={t.id} />
            <b>{t.label}</b>
            <small>{t.hint}</small>
          </button>
        ))}
      </div>
      <div className="field">
        <label htmlFor={nameId}>
          <MonoLabel>Name</MonoLabel>
        </label>
        <input
          id={nameId}
          value={name}
          maxLength={MAX_NAME}
          placeholder={chosen.name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={planId}>
          <MonoLabel>Rooms come from</MonoLabel>
        </label>
        <select
          id={planId}
          value={plan ?? ''}
          onChange={(e) => setPlan(e.target.value === '' ? null : Number(e.target.value))}
        >
          <option value="">Home Assistant areas</option>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>{`Plan: ${p.name}`}</option>
          ))}
        </select>
      </div>
      {problem && (
        <p className="field-note warn" role="alert">
          {problem}
        </p>
      )}
      <div className="mc-actions">
        <button type="button" className="btn primary" disabled={busy} onClick={() => void make()}>
          {busy ? 'Creating...' : 'Create and edit'}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
