'use client';
import { XIcon } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import { useChromeUi } from '@/core/components/ui/chrome-ui.store';
import Eyebrow from '@/core/components/ui/eyebrow';
import { useVp } from '@/core/hooks/use-vp';
import useReportInset from '@/core/hooks/use-report-inset';
import useFocusTrap from '@/core/hooks/use-focus-trap';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import useSwipeClose from '@/core/hooks/use-swipe-close';
import { ToolsGrid } from './tools-grid';
import '@/core/components/ui/compact-chrome.css';
import './tools-sheet.css';

/**
 * The Tools sheet: every tool, setting and panel of the home in labelled groups with a search box. A bottom sheet in portrait, a side sheet in landscape (the compact layouts),
 * a popover above the mode bar on the regular layout. Esc (the dashboard's panel stack), the Close button, a tap outside (the dashboard's scrim) or a swipe closes it.
 * The sky, time, weather and cut-away controls are in the Scene popover (scene-popover.tsx), one of the Explore tools.
 */
export default function ToolsSheet() {
  const compact = useVp().vp !== 'regular';
  const close = () => useChromeUi.getState().setTools(false);
  const root = useRef<HTMLElement>(null);
  const swipe = useSwipeClose(close);
  useReportInset(root, compact);

  useRestoreFocus();
  useFocusTrap(root); // a scrim covers the screen behind the sheet: Tab stays inside it
  useEffect(() => {
    // a keyboard has the search box; a finger does not need the on-screen keyboard to pop up over the grid
    const fine = !document.documentElement.matches('[data-coarse="1"]');
    if (fine) root.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    else root.current?.focus();
  }, []);

  return (
    <aside
      ref={root}
      className={`${compact ? 'csheet' : 'tools-pop'} tools-sheet hud`}
      role="dialog"
      aria-label="Tools"
      tabIndex={-1}
    >
      <header className="csheet-head" {...swipe}>
        <div className="csheet-title">
          <Eyebrow>Library</Eyebrow>
          <span className="csheet-name">Tools</span>
        </div>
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
        <ToolsGrid onDone={close} />
      </div>
    </aside>
  );
}
