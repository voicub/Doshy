'use client';
import { ArrowLeftIcon, PlusIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import {
  clearError,
  createPlan,
  deletePlan,
  reloadPlans,
  reorderPlans,
  setDefaultPlan,
  useActivePlan,
} from '@/features/plans/application/active-plan.store';
import type { Dashboard } from '@/features/plans/domain/dashboard.model';
import { fetchPlanDrawing } from '@/features/plans/application/plan-drawing.service';
import { identityOf } from '@/features/plans/domain/plan-file.utils';
import { homeName, loadHomes, useHomes } from '@/features/homes/application/homes.store';
import { MAX_PLANS } from '@/features/plans/domain/plan-identity.utils';
import { useStore } from '@/features/plans/application/plans.store';
import HudPanel from '@/core/components/ui/hud-panel';
import PanelState from '@/core/components/ui/panel-state';
import HomesManager from '@/features/homes/presentation/homes-manager';
import MonoLabel from '@/core/components/ui/mono-label';
import PlanCard, { type CardActions } from './plan-card';
import { EditPlanForm, NewPlanForm } from './plan-form.form';
import { PlanMessage, planErrorText } from '@/features/plans/application/plan-error.utils';
import { exportPlan } from '@/features/plans/application/plan-file.service';
import {
  copyPlanLink,
  goToPlan,
  problemText,
  say,
  useShowsErrors,
} from '@/features/plans/application/plan-ui.store';
import type { PlansIntent } from '@/features/plans/domain/plans-intent.model';
import { getInjection } from '@/core/di/container';
import '@/features/mobile/domain/mobile.module';
import type { IMobileConfigurator } from '@/features/mobile/domain/mobile-configurator.service.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';
import '@/core/components/ui/data-bits.css';
import '@/core/components/ui/plan-cards.css';
import './plans.css';

type View =
  | { v: 'list' }
  | { v: 'new'; source: Dashboard | null }
  | { v: 'edit'; id: number }
  | { v: 'homes' };

/** The plan to export: the one on screen as it is now (it may have edits the server has not got yet), another one as the server has it. */
async function exportOf(d: Dashboard, onScreen: boolean): Promise<void> {
  if (onScreen)
    return exportPlan(
      useStore.getState().plan,
      identityOf(d, d.haConnection ? homeName(d.haConnection) : undefined),
    );
  const plan = await fetchPlanDrawing(d.id);
  if (!plan) throw new PlanMessage('This plan has no drawing yet.');
  await exportPlan(plan, identityOf(d, d.haConnection ? homeName(d.haConnection) : undefined));
}

/** Why a plan cannot be deleted, in words (null = it can): the home plan and the last plan stay. */
const keepReason = (d: Dashboard, defaultId: number | null, count: number): string | null =>
  d.id === defaultId
    ? 'This is the default plan, so it stays. Make another plan the default first.'
    : count <= 1
      ? 'You need at least one plan.'
      : null;

function initialView(intent: PlansIntent | undefined, list: Dashboard[] | null): View {
  if (intent?.do === 'new') return { v: 'new', source: null };
  if (intent?.do === 'homes') return { v: 'homes' };
  if (intent?.do === 'edit' && list?.some((d) => d.id === intent.id))
    return { v: 'edit', id: intent.id };
  return { v: 'list' };
}

/**
 * The plan manager (left panel): a card for every plan with its picture and numbers, "Show this plan", and under More: rename or edit, duplicate, make default,
 * copy a link, export, move, delete. New plans start from a form with big choices. Delete asks first and then the Undo message stays for 10 s (a notice of the tray: use-plan-notices.ts).
 */
export default function PlanManager({
  onClose,
  intent,
}: {
  onClose: () => void;
  intent?: PlansIntent;
}) {
  const list = useActivePlan((s) => s.list);
  const here = useActivePlan((s) => s.id);
  const defaultId = useActivePlan((s) => s.defaultId);
  const switching = useActivePlan((s) => s.status === 'switching');
  const error = useActivePlan((s) => s.error);
  const [view, setView] = useState<View>(() => initialView(intent, list));
  const [openId, setOpenId] = useState<number | null>(
    intent?.do === 'edit' || intent?.do === 'delete' ? intent.id : null,
  );
  const [asking, setAsking] = useState<number | null>(intent?.do === 'delete' ? intent.id : null);
  const [target, setTarget] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const plans = list ?? [];
  const full = plans.length >= MAX_PLANS;
  const editing = view.v === 'edit' ? plans.find((d) => d.id === view.id) : undefined;
  const mode = view.v === 'new' ? 'new' : editing ? 'edit' : view.v === 'homes' ? 'homes' : 'list';
  const extraHomes = useHomes((s) => s.homes.length);
  useEffect(() => void loadHomes(), []); // the forms and the Homes line need the names
  useShowsErrors();

  /** Run one card action; a failure is already in the plan store's `error`, which the panel shows at its top. */
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      if (done) say(done);
    } catch (e) {
      if (!useActivePlan.getState().error) say(planErrorText(e));
    }
    setBusy(false);
  };

  const actionsFor = (d: Dashboard, i: number): CardActions => ({
    show: () => {
      setTarget(d.id);
      void goToPlan(d.id);
    },
    edit: () => setView({ v: 'edit', id: d.id }),
    duplicate: () =>
      void run(async () => {
        const copy = await createPlan({ from: 'duplicate', sourceId: d.id, switchTo: false });
        setOpenId(copy.id);
      }, `Copied "${d.name}".`),
    makeDefault: () => void run(() => setDefaultPlan(d.id), `"${d.name}" is the default plan now.`),
    copyLink: () => void copyPlanLink(d.id),
    exportFile: () => void run(() => exportOf(d, d.id === here)),
    move: (by) => {
      const ids = plans.map((p) => p.id);
      [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
      void run(() => reorderPlans(ids));
    },
    ask: () => setAsking(d.id),
    remove: () => {
      setAsking(null);
      void run(() => deletePlan(d.id));
    },
    stopAsking: () => setAsking(null),
  });

  const body =
    view.v === 'new' ? (
      <NewPlanForm source={view.source} onDone={onClose} onCancel={() => setView({ v: 'list' })} />
    ) : view.v === 'homes' ? (
      <>
        <div className="pm-top">
          <button type="button" className="btn" onClick={() => setView({ v: 'list' })}>
            <ArrowLeftIcon size={14} aria-hidden />
            Back to plans
          </button>
        </div>
        <HomesManager />
      </>
    ) : editing ? (
      <EditPlanForm
        d={editing}
        onDone={() => setView({ v: 'list' })}
        onCancel={() => setView({ v: 'list' })}
      />
    ) : (
      <>
        <div className="pm-top">
          <button
            type="button"
            className="btn primary"
            disabled={full}
            onClick={() => setView({ v: 'new', source: plans.find((d) => d.id === here) ?? null })}
          >
            <PlusIcon size={14} aria-hidden />
            New plan
          </button>
          {full && (
            <p className="hint">{`You have ${MAX_PLANS} plans, the most Doshy keeps. Remove one to make room.`}</p>
          )}
        </div>
        {plans.length === 1 && !full && (
          <section className="pm-invite" aria-label="Create a second plan">
            <b>Create a second plan</b>
            <p>
              Keep a different layout, a garden, a holiday house or an idea you want to try. Switch
              between plans with one tap from the corner of the screen.
            </p>
          </section>
        )}
        <PanelState
          loading={list === null && !error}
          error={list === null && error ? true : undefined}
          errorTitle="Your plans did not load"
          errorText={error ? problemText(error) : undefined}
          still="The plan on screen keeps working."
          onRetry={() => void reloadPlans().catch(() => undefined)}
          label="Loading your plans"
          lines={3}
        >
          <ul className="pm-grid" aria-label="Plans">
            {plans.map((d, i) => (
              <PlanCard
                key={d.id}
                d={d}
                a={actionsFor(d, i)}
                s={{
                  isHere: d.id === here,
                  isDefault: d.id === defaultId,
                  loading: switching && target === d.id,
                  switching,
                  open: openId === d.id,
                  asking: asking === d.id,
                  first: i === 0,
                  last: i === plans.length - 1,
                  keepReason: keepReason(d, defaultId, plans.length),
                  busy,
                  onToggle: () => setOpenId(openId === d.id ? null : d.id),
                }}
              />
            ))}
          </ul>
        </PanelState>
        <section className="hm-link" aria-label="Homes">
          <p>
            <b>Homes:</b> {extraHomes === 0 ? 'Main home' : `Main home + ${extraHomes} more`}
          </p>
          <button type="button" className="btn" onClick={() => setView({ v: 'homes' })}>
            Manage homes
          </button>
        </section>
        <section className="hm-link" aria-label="Mobile dashboards">
          <p>
            <b>Mobile dashboards:</b> card dashboards for phones, no 3D
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              getInjection<IMobileConfigurator>(MOBILE_TYPES.Configurator).open();
              onClose();
            }}
          >
            Mobile dashboards
          </button>
        </section>
        <section className="pm-notes" aria-label="How plans work">
          <p>
            <b>Default for new devices.</b> A phone or tablet that has never picked a plan shows the
            default plan. The curtain automation reads only the default plan.
          </p>
          <p>
            <b>Each device remembers its plan.</b> A wall display can be pinned to one plan with its
            link: use Copy a link under More.
          </p>
          <p>
            <b>Deleting.</b> The default plan and your last plan cannot be deleted. A deleted plan
            can be brought back with Undo straight away.
          </p>
        </section>
      </>
    );

  return (
    <HudPanel
      title={view.v === 'homes' ? 'Homes' : 'Plans'}
      meta={
        view.v === 'homes'
          ? `${extraHomes + 1} ${extraHomes === 0 ? 'home' : 'homes'}`
          : `${plans.length} of ${MAX_PLANS}`
      }
      onClose={onClose}
      className="drawer pm"
    >
      <div className="pm-body">
        {error && mode === 'list' && list !== null && (
          <div className="pm-error" role="alert">
            <p>{problemText(error)}</p>
            <button type="button" className="btn" onClick={clearError}>
              Close
            </button>
          </div>
        )}
        {mode === 'list' && <MonoLabel>Your plans</MonoLabel>}
        {body}
      </div>
    </HudPanel>
  );
}
