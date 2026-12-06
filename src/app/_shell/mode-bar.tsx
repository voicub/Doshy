'use client';
import { ArrowUUpLeftIcon, ArrowUUpRightIcon, SquaresFourIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { useChromeUi } from '@/core/components/ui/chrome-ui.store';
import { useVp } from '@/core/hooks/use-vp';
import { useStore } from '@/features/plans/application/plans.store';
import { VIEWS } from '@/features/plans/domain/plan-view-state.model';
import { runTool } from '@/features/tools/application/run-tool.utils';
import { usePinIds } from '@/features/tools/application/tool-pins.store';
import { useToolRegistry } from '@/features/tools/application/tool-registry.store';
import { barFitOf, barPinCount } from '@/features/tools/application/tool-pins.utils';
import { visible } from '@/features/tools/application/tool-select.utils';
import type { ToolDef } from '@/features/tools/application/tool.model';
import { MODES } from './modes.constants';
import { useToolHost } from './tool-shell.context';
import { useToolActive } from './tool-tile';
import { useToolEnv } from './use-tool-env';
import './mode-bar.css';

/** The platform's modifier key name, for shortcut hints ("CMD" until mounted, so the server markup is stable). */
function useModKey() {
  const [mod, setMod] = useState('CMD');
  useEffect(() => {
    setMod(/Mac|iPhone|iPad/.test(navigator.platform) ? 'CMD' : 'CTRL');
  }, []);
  return mod;
}

/** A pinned tool in the bar: icon over label, lit while its panel is open. */
function PinButton({ tool }: { tool: ToolDef }) {
  const { shell } = useToolHost();
  const active = useToolActive(tool);
  const badge = tool.useBadge?.() ?? 0;
  const Icon = tool.icon;
  return (
    <button
      type="button"
      className="mb-btn tip"
      data-tip={tool.hotkey ? `${tool.label}  ${tool.hotkey}` : tool.label}
      aria-pressed={tool.panel || tool.useActive ? active : undefined}
      onClick={() => runTool(tool, shell, 'toggle')}
    >
      <Icon size={20} />
      <span>{tool.label}</span>
      {badge > 0 && <b className="mb-badge">{badge}</b>}
    </button>
  );
}

/** Undo and redo of Plan and Furniture mode on the regular layout (the compact layouts have them in the edit strip). Icon only: they sit next to the labelled modes. */
function HistoryButtons({ mod }: { mod: string }) {
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  return (
    <div className="mb-group" role="group" aria-label="History">
      <button
        type="button"
        className="mb-btn mb-icon tip"
        data-tip={`Undo  ${mod} Z`}
        aria-label="Undo"
        disabled={!canUndo}
        onClick={() => useStore.getState().undo()}
      >
        <ArrowUUpLeftIcon size={20} />
      </button>
      <button
        type="button"
        className="mb-btn mb-icon tip"
        data-tip={`Redo  ${mod} SHIFT Z`}
        aria-label="Redo"
        disabled={!canRedo}
        onClick={() => useStore.getState().redo()}
      >
        <ArrowUUpRightIcon size={20} />
      </button>
    </div>
  );
}

/**
 * The one bar of every layout: the four modes with their names, the pinned tools, Tools (the sheet with everything else) and, with a pointer, the command palette.
 * A floating capsule above the scene on the regular layout, the full-width bottom bar on the compact ones. Pins show up to the number the screen fits
 * (6 desktop, 5 at 1024x600, 4 on a 7 inch landscape panel, none on a phone: its pins are the first row of the Tools sheet).
 */
export default function ModeBar({ onPalette }: { onPalette: () => void }) {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const tools = useChromeUi((s) => s.tools);
  const env = useToolEnv();
  const { vp, orient } = useVp();
  const all = useToolRegistry((s) => s.tools);
  const pinIds = usePinIds(env.compact);
  const mod = useModKey();
  const pins = pinIds
    .flatMap((id) => all.find((t) => t.id === id && visible(t, env)) ?? [])
    .slice(0, barPinCount(barFitOf(vp, orient === 'portrait')));
  const history = !env.compact && (view === 'plan' || view === 'furniture');

  return (
    <nav
      id="doshy-modes"
      tabIndex={-1}
      className={`mode-bar hud${env.compact ? '' : ' brackets'}`}
      aria-label="Modes and tools"
    >
      <div className="mb-group" role="group" aria-label="Mode">
        {VIEWS.map((v, i) => {
          const Icon = MODES[v].icon;
          return (
            <button
              key={v}
              type="button"
              className="mb-btn tip"
              data-tip={`${MODES[v].label}  ALT ${i + 1}`}
              aria-pressed={v === view}
              onClick={() => setView(v)}
            >
              <Icon size={20} weight={v === view ? 'fill' : 'regular'} />
              <span>{MODES[v].label}</span>
            </button>
          );
        })}
      </div>
      {history && (
        <>
          <i className="mb-sep" />
          <HistoryButtons mod={mod} />
        </>
      )}
      {pins.length > 0 && (
        <>
          <i className="mb-sep" />
          <div className="mb-group" role="group" aria-label="Pinned tools">
            {pins.map((t) => (
              <PinButton key={t.id} tool={t} />
            ))}
          </div>
        </>
      )}
      <i className="mb-sep" />
      <button
        type="button"
        className="mb-btn mb-tools"
        aria-expanded={tools}
        aria-haspopup="dialog"
        onClick={() => useChromeUi.getState().setTools(!tools)}
      >
        <SquaresFourIcon size={20} weight={tools ? 'fill' : 'regular'} />
        <span>Tools</span>
      </button>
      {!env.compact && (
        <button
          type="button"
          className="kbd mb-kbd"
          onClick={onPalette}
          aria-label="Open command palette"
        >
          {`${mod} K`}
        </button>
      )}
    </nav>
  );
}
