'use client';
import { CheckCircleIcon, CircleIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { useTheme } from '@/core/lib/theme.store';
import { THEME_DEFAULTS } from '@/core/lib/theme.utils';
import { plainError } from '@/core/utils/plain-error.utils';
import { anyState } from '@/features/devices/domain/states-merge.utils';
import { usePoll, useStore } from '@/features/plans/application/plans.store';
import { useFirstRun } from './first-run.store';
import { firstRun, type FirstRunStepId } from './first-run.utils';

/** The tool each step opens (ids of the tool registry): the right panel, never a tour. */
const TOOL_OF: Record<Exclude<FirstRunStepId, 'theme'>, string> = {
  connect: 'plans',
  devices: 'entities',
  room: 'areas',
};

/**
 * The first run checklist as one notice with the steps in its body: connect Home Assistant, link devices, link a room, pick a theme. It stays until the twin has a connection,
 * a linked device and a mapped room, or until the person closes it (remembered on this screen). `openTool` opens a tool by id, `openDisplay` Settings, on Appearance.
 */
export function useFirstRunNotice(
  openTool: (id: string) => void,
  openDisplay: () => void,
): TrayNotice | null {
  const hasStates = useStore(anyState);
  const haError = useStore((s) => s.haError);
  const polled = usePoll((s) => s.at > 0);
  const devices = useStore((s) => s.plan.items.some((i) => i.entity));
  const rooms = useStore((s) => s.plan.rooms.some((r) => (r.areas?.length ?? 0) > 0));
  const settings = useTheme((s) => s.settings);
  const dismissed = useFirstRun((s) => s.dismissed);
  const themeSeen = useFirstRun((s) => s.themeSeen);
  const themeChosen =
    themeSeen ||
    settings.chosen ||
    settings.theme !== THEME_DEFAULTS.theme ||
    settings.status !== THEME_DEFAULTS.status ||
    settings.accent !== null;
  // a short screen (the 7 inch panel on its side) starts with the one row and its Next step: the four steps would take a third of the height until they are asked for
  const [stepsOpen, setStepsOpen] = useState(() => !matchMedia('(max-height: 560px)').matches);

  return useMemo<TrayNotice | null>(() => {
    const run = firstRun(
      {
        loaded: polled || haError !== null,
        connected: hasStates && haError === null,
        devicesLinked: devices,
        roomsMapped: rooms,
        themeChosen,
        dismissed,
      },
      haError ? plainError(haError) : undefined,
    );
    if (!run.show) return null;
    const go = (id: FirstRunStepId) => {
      if (id !== 'theme') return openTool(TOOL_OF[id]);
      useFirstRun.getState().markTheme();
      openDisplay();
    };
    return {
      id: 'first-run',
      severity: 'info',
      title: `Get started with Doshy: ${run.done} of ${run.steps.length} done`,
      actions: run.next
        ? [
            {
              label: stepsOpen ? 'Hide steps' : 'Show steps',
              onClick: () => setStepsOpen((o) => !o),
            },
            { label: 'Next step', onClick: () => go(run.next!.id) },
          ]
        : undefined,
      onDismiss: () => useFirstRun.getState().dismiss(),
      dismissLabel: 'Hide the checklist',
      weight: 80,
      body: stepsOpen ? (
        <ol className="ntr-steps" aria-label="First steps">
          {run.steps.map((s) => (
            <li key={s.id}>
              <button type="button" className="ntr-step" disabled={s.done} onClick={() => go(s.id)}>
                {s.done ? (
                  <CheckCircleIcon size={20} weight="fill" aria-hidden />
                ) : (
                  <CircleIcon size={20} aria-hidden />
                )}
                <span className="ntr-step-text">
                  <b>{s.title}</b>
                  <small>{s.done ? 'Done' : s.hint}</small>
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : undefined,
    };
  }, [
    polled,
    haError,
    hasStates,
    devices,
    rooms,
    themeChosen,
    dismissed,
    stepsOpen,
    openTool,
    openDisplay,
  ]);
}
