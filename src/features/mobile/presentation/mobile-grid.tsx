'use client';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { allCards } from '@/features/mobile/domain/mobile-dashboard.model';
import { dashboardEntities } from '@/features/mobile/domain/mobile-table.utils';
import { neighbour, splitColumns, splitWindow } from '@/features/mobile/domain/mobile-layout.utils';
import MobileSplit from './mobile-split';
import MobileScope, { type GridDashboard } from './mobile-scope';
import MobileTable from './mobile-table';
import MobileTabs from './mobile-tabs';
import TabGrid from './tab-grid';
import { useMobile, useResolvedLook } from './mobile-card.context';
import { Empty } from './tile';
import { useActiveTab } from '@/features/mobile/application/use-active-tab';
import { useBoxWidth } from '@/features/mobile/application/use-box-width';
import { useSwipe } from '@/features/mobile/application/use-swipe';

export type { GridDashboard };

type Props = {
  dashboard: GridDashboard;
  /** The configurator's preview: live to look at, but nothing is sent, nothing opens, and a tap on a card calls `onCardTap`. Its width is the width of its container, not of the screen. */
  preview?: boolean;
  onCardTap?: (cardId: string) => void;
  /** the open tab, when the caller decides (the configurator's selection); `onTab` reports a change made by tapping or swiping */
  tab?: string;
  onTab?: (tabId: string) => void;
};

/** The Cards | Table switch of a dashboard whose view is "both". */
function Switch({ table, onChange }: { table: boolean; onChange: (table: boolean) => void }) {
  return (
    <div className="mv-switch" role="group" aria-label="Show as">
      <button type="button" aria-pressed={!table} onClick={() => onChange(false)}>
        Cards
      </button>
      <button type="button" aria-pressed={table} onClick={() => onChange(true)}>
        Table
      </button>
    </div>
  );
}

function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement; p; p = p.parentElement)
    if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  return null;
}

/** The tabs and cards, or the table, of the dashboard in `MobileScope`. */
function Body({
  dashboard,
  preview,
  onCardTap,
  tab,
  onTab,
  width,
}: Props & { preview: boolean; width: number }) {
  const { home } = useMobile();
  const look = useResolvedLook();
  const tabs = dashboard.tabs;
  const view = dashboard.view ?? 'cards';
  const [table, setTable] = useState(view === 'table');
  useEffect(() => setTable(view === 'table'), [view]);
  const showTable = view === 'table' || (view === 'both' && table);

  const { active, dir, select } = useActiveTab(dashboard.id, tabs, {
    persist: !preview,
    tab,
    onTab,
  });
  const columns = splitColumns(dashboard.layout ?? 'tabs', width, tabs.length);
  const idBase = useId();
  const pages = useRef<HTMLDivElement>(null);
  const scrolls = useRef(new Map<string, number>());

  // each tab keeps where it was scrolled to
  const go = useCallback(
    (id: string) => {
      const scroller = scrollParent(pages.current);
      if (scroller) scrolls.current.set(active, scroller.scrollTop);
      select(id);
    },
    [active, select],
  );
  useLayoutEffect(() => {
    const scroller = scrollParent(pages.current);
    if (scroller) scroller.scrollTop = scrolls.current.get(active) ?? 0;
  }, [active]);

  const swipeTo = (step: -1 | 1) => neighbour(tabs, active, step);
  useSwipe(pages, {
    enabled: tabs.length > 1 && columns === 1 && !showTable,
    canStep: (s) => swipeTo(s) !== null,
    onStep: (s) => {
      const id = swipeTo(s);
      if (id) go(id);
    },
  });

  // which devices the table lists changes with the cards, plan and device list, not with each state poll
  const deviceCount = Object.keys(home.states).length;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tableIds = useMemo(
    () => (table ? dashboardEntities(allCards(dashboard), home) : []),
    [table, tabs, home.plan, home.areas, home.entityArea, deviceCount],
  );

  if (showTable) {
    return (
      <>
        {view === 'both' && <Switch table={table} onChange={setTable} />}
        <div className="mv-page-table">
          {tableIds.length ? (
            <MobileTable
              ids={tableIds}
              init={{
                colState: true,
                colRoom: true,
                colChanged: false,
                valueOnly: false,
                sort: 'name',
                compact: dashboard.density === 'compact',
                group: true,
              }}
            />
          ) : (
            <Empty>No devices on this dashboard yet.</Empty>
          )}
        </div>
      </>
    );
  }

  const open = tabs.find((t) => t.id === active) ?? tabs[0];
  // a dock, pill or rail at the bottom comes after the cards, so it can stick to the bottom of the screen (mobile-nav.css)
  const atEnd =
    look.nav.position === 'bottom' && look.nav.kind !== 'bar' && look.nav.kind !== 'top';
  const shown = splitWindow(tabs, active, columns);
  // narrow columns hold narrower grids: about 320 px a column
  const gridColumns =
    columns > 1
      ? Math.max(1, Math.min(dashboard.columns, Math.floor(width / columns / 320)))
      : dashboard.columns;
  const nav =
    tabs.length > columns ? (
      <MobileTabs
        tabs={tabs}
        active={active}
        shown={shown.map((t) => t.id)}
        onSelect={go}
        idBase={idBase}
      />
    ) : null;
  return (
    <>
      {view === 'both' && <Switch table={table} onChange={setTable} />}
      {!atEnd && nav}
      <div
        ref={pages}
        className="mv-pages"
        data-swipe={tabs.length > 1 && columns === 1 ? '1' : undefined}
        data-split={columns > 1 ? '1' : undefined}
      >
        {columns > 1 ? (
          <div id={`${idBase}-panel`}>
            <MobileSplit
              tabs={shown}
              gridColumns={gridColumns}
              preview={preview}
              onCardTap={onCardTap}
              onPick={go}
            />
          </div>
        ) : (
          <div
            key={open.id}
            id={`${idBase}-panel`}
            className="mv-page"
            role={tabs.length > 1 ? 'tabpanel' : undefined}
            aria-labelledby={tabs.length > 1 ? `${idBase}-${open.id}` : undefined}
            data-enter={dir || undefined}
          >
            <TabGrid
              tab={open}
              columns={dashboard.columns}
              preview={preview}
              onCardTap={onCardTap}
            />
          </div>
        )}
      </div>
      {atEnd && nav}
    </>
  );
}

/**
 * A mobile dashboard: its tab bar and the open tab's cards on a CSS grid (up to three tabs side by side on a wide screen with `layout: "split"`), or all its devices
 * as one table (`view`). The viewer page (`/m/<id>`) and the configurator's phone preview draw the same thing. Live states come from the shared store, which the page polls.
 */
export default function MobileGrid({ dashboard, preview = false, onCardTap, tab, onTab }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const width = useBoxWidth(root, '.mv-scroll');
  return (
    <MobileScope dashboard={dashboard} preview={preview} rootRef={root}>
      <Body
        dashboard={dashboard}
        preview={preview}
        onCardTap={onCardTap}
        tab={tab}
        onTab={onTab}
        width={width}
      />
    </MobileScope>
  );
}
