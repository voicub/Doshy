'use client';
import { ArrowLeftIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import { useChromeUi } from '@/core/components/ui/chrome-ui.store';
import MonoLabel from '@/core/components/ui/mono-label';
import { useVp } from '@/core/hooks/use-vp';
import useReportInset from '@/core/hooks/use-report-inset';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import useSwipeClose from '@/core/hooks/use-swipe-close';
import { useStore } from '@/features/plans/application/plans.store';
import SeasonPreview from '@/features/vegetation/presentation/season-preview';
import { SkyControls } from '@/features/sky/presentation/compact-sky';
import { SceneControls } from './scene-controls';
import { ToolsGrid } from './tools-grid';
import '@/core/components/ui/compact-chrome.css';
import './tools-sheet.css';

/**
 * The Tools sheet: every tool, setting and panel of the home in labelled groups with a search box. A bottom sheet in portrait, a side sheet in landscape (the compact layouts),
 * a popover above the mode bar on the regular layout. Esc (the dashboard's panel stack), the Close button, a tap outside (the dashboard's scrim) or a swipe closes it.
 * On the compact layouts its Scene and sky view holds the layer, level, sky and cinema controls the desktop keeps in its top bar.
 */
export default function ToolsSheet() {
  const view = useChromeUi((s) => s.toolsView);
  const compact = useVp().vp !== 'regular';
  const close = () => useChromeUi.getState().setTools(false);
  const root = useRef<HTMLElement>(null);
  const swipe = useSwipeClose(close);
  useReportInset(root, compact);

  useRestoreFocus();
  useEffect(() => {
    // a keyboard has the search box; a finger does not need the on-screen keyboard to pop up over the grid
    const fine = !document.documentElement.matches('[data-coarse="1"]');
    if (view === 'grid' && fine)
      root.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    else root.current?.focus();
  }, [view]);

  return (
    <aside
      ref={root}
      className={`${compact ? 'csheet' : 'tools-pop'} tools-sheet hud brackets`}
      role="dialog"
      aria-label="Tools"
      tabIndex={-1}
    >
      <header className="csheet-head" {...swipe}>
        {view === 'scene' ? (
          <button
            type="button"
            className="ts-back"
            onClick={() => useChromeUi.getState().setTools(true, 'grid')}
          >
            <ArrowLeftIcon size={18} aria-hidden />
            <MonoLabel>Scene and sky</MonoLabel>
          </button>
        ) : (
          <MonoLabel>Tools</MonoLabel>
        )}
        <button
          type="button"
          className="icon-btn csheet-close"
          aria-label="Close Tools"
          onClick={close}
        >
          <XIcon size={18} />
        </button>
      </header>
      <div className="csheet-body">
        {view === 'scene' ? <SceneView onDone={close} /> : <ToolsGrid onDone={close} />}
      </div>
    </aside>
  );
}

/** The Scene and sky controls of the Live view: layers, levels, surroundings, cut-away, tidy labels, cinema, then the sky. */
function SceneView({ onDone }: { onDone: () => void }) {
  return (
    <div className="ts-scene">
      <SceneControls
        onCinema={() => {
          useStore.getState().setCinema(true);
          onDone();
        }}
      />
      <SkyControls seasonPreview={<SeasonPreview />} />
    </div>
  );
}
