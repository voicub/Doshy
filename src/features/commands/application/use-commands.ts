'use client';
import { useEffect, useMemo, useState } from 'react';
import { useQuality, type QualityChoice } from '@/core/lib/quality.store';
import type { Cmd, PaletteHandlers, PaletteMode } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { buildCommandRows } from '@/features/commands/domain/command-rank.utils';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useSkySettings } from '@/features/sky/application/sky-settings.store';

/**
 * The palette's command list. The providers (one per feature, listed by the shell) add their rows to the home as it stands; the rows are
 * rebuilt when the plan, the states, the view, the sky or the plans change, or when a provider says its own data changed.
 */
export function useCommands(
  providers: readonly ICommandProvider[],
  handlers: PaletteHandlers,
  mode: PaletteMode,
  narrow: (mode: PaletteMode) => void,
): Cmd[] {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const view = useStore((s) => s.view);
  const focusRoom = useStore((s) => s.focusRoom);
  const time = useStore((s) => s.time);
  const timeMode = useSkySettings((s) => s.timeMode);
  const weatherMode = useSkySettings((s) => s.weatherMode);
  const quality: QualityChoice = useQuality((s) => (s.manual ? s.tier : 'auto'));
  const plans = useActivePlan((s) => s.list);
  const activePlanId = useActivePlan((s) => s.id);
  const [revision, setRevision] = useState(0);
  const {
    onHelp,
    onBrowser,
    onClimate,
    onDevice,
    onStats,
    onPlex,
    onBuilding,
    onSite,
    onDaylight,
    onTrace,
    onData,
    onGraphics,
    onPlans,
    onScenes,
  } = handlers;

  // The palette is mounted only while open: what a provider loads for it is fresh each time.
  useEffect(() => {
    const stops = providers.map((p) => p.watch?.(() => setRevision((n) => n + 1)));
    return () => stops.forEach((stop) => stop?.());
  }, [providers]);

  return useMemo(
    () =>
      buildCommandRows(providers, {
        mode,
        plan,
        states,
        view,
        focusRoom,
        time,
        timeMode,
        weatherMode,
        quality,
        plans,
        activePlanId,
        narrow,
        handlers: {
          onHelp,
          onBrowser,
          onClimate,
          onDevice,
          onStats,
          onPlex,
          onBuilding,
          onSite,
          onDaylight,
          onTrace,
          onData,
          onGraphics,
          onPlans,
          onScenes,
        },
      }),
    // `revision` is not read by the build: a provider's own data changed, so the rows are asked again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      providers,
      plan,
      states,
      view,
      focusRoom,
      time,
      timeMode,
      weatherMode,
      quality,
      plans,
      activePlanId,
      onHelp,
      onBrowser,
      onClimate,
      onDevice,
      onStats,
      onPlex,
      onBuilding,
      onSite,
      onDaylight,
      onTrace,
      onData,
      onGraphics,
      onPlans,
      onScenes,
      mode,
      narrow,
      revision,
    ],
  );
}
