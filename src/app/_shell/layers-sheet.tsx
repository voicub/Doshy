'use client';
import { useCallback, useEffect, useRef } from 'react';
import HudPanel from '@/core/components/ui/hud-panel';
import Tabs, { tabId, tabPanelId } from '@/core/components/ui/tabs';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import { useVp } from '@/core/hooks/use-vp';
import {
  LAYERS_TABS,
  TAB_LABEL,
  useLayersUi,
} from '@/features/time-machine/application/layers-ui.store';
import EventsTab from '@/features/time-machine/presentation/events-tab';
import TimeTab from '@/features/replay/presentation/time-tab';
import OverlayTab from './layers-overlay-tab';
import './layers-sheet.css';

const BASE = 'lay';
const TABS = LAYERS_TABS.map((id) => ({ id, label: TAB_LABEL[id] }));

/**
 * The Layers sheet of the Live view: what the house is painted with (Overlay), how far back to look (Time) and what happened (Events), in one place.
 * A right panel on the regular layout, a bottom or side sheet on compact ones (HudPanel's `sheet` class, which also tells the 3D view how much of the scene it covers).
 * Lazy and mounted only while open: with the sheet closed nothing of it subscribes to anything. Esc closes it through the dashboard's panel stack (panel key `layers`).
 */
export default function LayersSheet() {
  const tab = useLayersUi((s) => s.tab);
  const compact = useVp().vp !== 'regular';
  const close = useCallback(() => useLayersUi.getState().close(), []);
  const root = useRef<HTMLDivElement>(null);
  useRestoreFocus();
  useEffect(() => {
    // a keyboard lands on the tab list; a finger does not need a focus ring on first open
    if (!document.documentElement.matches('[data-coarse="1"]'))
      root.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  }, []);
  return (
    <HudPanel title="Layers" className="lay-panel sheet" onClose={close}>
      <div className="lay-sheet" ref={root}>
        <Tabs
          tabs={TABS}
          value={tab}
          onChange={(t) => useLayersUi.getState().setTab(t)}
          label="Layers sections"
          base={BASE}
        />
        <div
          className="lay-body"
          role="tabpanel"
          id={tabPanelId(BASE, tab)}
          aria-labelledby={tabId(BASE, tab)}
        >
          {tab === 'overlay' && <OverlayTab />}
          {tab === 'time' && <TimeTab onOpened={close} />}
          {tab === 'events' && <EventsTab onJumped={compact ? close : undefined} />}
        </div>
      </div>
    </HudPanel>
  );
}
