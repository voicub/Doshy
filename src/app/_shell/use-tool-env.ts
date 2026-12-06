'use client';
import { useMemo } from 'react';
import { useVp } from '@/core/hooks/use-vp';
import { useStore } from '@/features/plans/application/plans.store';
import type { ToolEnv } from '@/features/tools/application/tool.model';
import { useToolHost } from './tool-shell.context';

/** What decides which tools show now: the mode, the layout, the kiosk and whether the plan has a TV. */
export function useToolEnv(): ToolEnv {
  const view = useStore((s) => s.view);
  const { vp, kiosk } = useVp();
  const { hasTv } = useToolHost();
  const compact = vp !== 'regular';
  return useMemo(() => ({ view, compact, kiosk, hasTv }), [view, compact, kiosk, hasTv]);
}
