'use client';
import { useEffect, useState } from 'react';
import { useVp } from '@/core/hooks/use-vp';
import { PLAN_TOOLS } from '@/features/plan-editor/application/plan-tools.constants';
import { useStore } from '@/features/plans/application/plans.store';
import { useToolMessage } from '@/features/tools/application/tool-message.store';
import { MODES } from './modes.constants';

const MESSAGE_MS = 6000;

/**
 * The line above the mode bar on the regular layout: an error a tool reported (it clears itself), or in Plan mode the hint of the tool in use, or the mode's intro for a few seconds after
 * a change of mode. The 3D edit layer draws its own hint in Furniture and Link mode, and the compact layouts draw theirs in the edit strip.
 */
export default function ModeHint() {
  const view = useStore((s) => s.view);
  const tool = useStore((s) => s.tool);
  const compact = useVp().vp !== 'regular';
  const error = useToolMessage((s) => s.text);
  const [intro, setIntro] = useState<string | null>(null);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => useToolMessage.getState().say(null), MESSAGE_MS);
    return () => clearTimeout(t);
  }, [error]);
  useEffect(() => {
    setIntro(MODES[view].hint || null);
    const t = setTimeout(() => setIntro(null), MESSAGE_MS);
    return () => clearTimeout(t);
  }, [view]);

  const toolHint =
    view === 'plan' && tool !== 'select'
      ? PLAN_TOOLS.find((t) => t.tool === tool)?.hint
      : undefined;
  const text = error ?? (view === 'plan' ? (toolHint ?? intro) : undefined);
  if (!text || compact || (view === 'live' && !error)) return null;
  return (
    <div className={`mode-hint hud${error ? ' err' : ''}`} role={error ? 'alert' : 'status'}>
      {text}
    </div>
  );
}
