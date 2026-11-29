'use client';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import type { MobileTab } from '@/features/mobile/domain/mobile-dashboard.model';
import { tabIcon } from '@/features/mobile/domain/mobile-tab-icons.utils';
import { buzz } from '@/features/mobile/application/use-haptics';
import { useResolvedLook } from './mobile-card.context';
import './mobile-nav.css';

type Props = {
  tabs: MobileTab[];
  active: string;
  /** tabs that are on screen together (the split layout); they look "on" without being the one the keyboard is on */
  shown?: string[];
  onSelect: (id: string) => void;
  /** ids of the tabs and of the panel they control derive from this (`${idBase}-panel`, `${idBase}-${tabId}`) */
  idBase: string;
};

type Edges = { left: boolean; right: boolean };
const EDGE = 3;

/**
 * The tab bar of a dashboard: icon and name per tab, a sliding indicator under the open one, sideways scroll with a fade where more is hidden, and the
 * keyboard pattern of a tablist (arrows, Home, End). Sticky at the top of the page (mobileLayout.css).
 */
export default function MobileTabs({ tabs, active, shown, onSelect, idBase }: Props) {
  const look = useResolvedLook();
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<Edges>({ left: false, right: false });
  const [ind, setInd] = useState({ x: 0, w: 0 });

  const measure = useCallback(() => {
    const sc = scroller.current;
    // the indicator spans the open tab and, in the split layout, the tabs shown next to it
    const on = [
      ...(list.current?.querySelectorAll<HTMLElement>("[aria-selected='true'], [data-shown]") ??
        []),
    ];
    if (on.length) {
      const x = Math.min(...on.map((b) => b.offsetLeft));
      const w = Math.max(...on.map((b) => b.offsetLeft + b.offsetWidth)) - x;
      setInd((v) => (v.x === x && v.w === w ? v : { x, w }));
    }
    if (!sc) return;
    const left = sc.scrollLeft > EDGE;
    const right = sc.scrollLeft + sc.clientWidth < sc.scrollWidth - EDGE;
    setEdges((v) => (v.left === left && v.right === right ? v : { left, right }));
  }, []);

  // the indicator and the fades follow the layout (fonts load, the window turns, a tab is renamed)
  useLayoutEffect(measure, [measure, active, tabs, shown]);
  useEffect(() => {
    const sc = scroller.current;
    if (!sc || !list.current) return;
    const watch = new ResizeObserver(measure);
    watch.observe(sc);
    watch.observe(list.current);
    return () => watch.disconnect();
  }, [measure]);

  // the open tab is brought to the middle of the bar
  useEffect(() => {
    const sc = scroller.current;
    const on = list.current?.querySelector<HTMLElement>("[aria-selected='true']");
    if (!sc || !on) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    sc.scrollTo({
      left: on.offsetLeft - (sc.clientWidth - on.offsetWidth) / 2,
      behavior: calm ? 'auto' : 'smooth',
    });
  }, [active]);

  const onKey = (e: KeyboardEvent) => {
    const at = tabs.findIndex((t) => t.id === active);
    const to =
      e.key === 'ArrowRight'
        ? at + 1
        : e.key === 'ArrowLeft'
          ? at - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? tabs.length - 1
              : -1;
    const next = tabs[to];
    if (!next) return;
    e.preventDefault();
    onSelect(next.id);
    list.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };

  return (
    <div
      className="mv-tabs"
      data-nav={look.nav.kind}
      data-labels={look.nav.labels ? '1' : '0'}
      data-fade-l={edges.left ? '1' : undefined}
      data-fade-r={edges.right ? '1' : undefined}
    >
      <div className="mv-tabs-scroll" ref={scroller} onScroll={measure}>
        <div
          className="mv-tablist"
          role="tablist"
          aria-label="Tabs"
          ref={list}
          onKeyDown={onKey}
          style={
            { '--ix': `${ind.x}px`, '--iw': ind.w / 100, '--iwpx': `${ind.w}px` } as CSSProperties
          }
        >
          {tabs.map((t) => {
            const Glyph = tabIcon(t.icon);
            const on = t.id === active;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`${idBase}-${t.id}`}
                data-tab={t.id}
                aria-selected={on}
                aria-controls={`${idBase}-panel`}
                tabIndex={on ? 0 : -1}
                data-shown={!on && shown?.includes(t.id) ? '1' : undefined}
                onClick={() => {
                  if (!on) buzz();
                  onSelect(t.id);
                }}
              >
                <Glyph size={18} weight={on ? 'fill' : 'regular'} aria-hidden />
                <span>{t.name}</span>
              </button>
            );
          })}
          <i className="mv-ind" aria-hidden />
        </div>
      </div>
    </div>
  );
}
