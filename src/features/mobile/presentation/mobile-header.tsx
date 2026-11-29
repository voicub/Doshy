'use client';
import {
  ArrowsClockwiseIcon,
  CheckIcon,
  DeviceMobileIcon,
  HouseIcon,
  MapPinAreaIcon,
  PencilSimpleIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';
import { useRef, useState } from 'react';
import { PlanGlyph } from '@/features/plans/presentation/plan-glyph';
import { useClickAway } from '@/core/hooks/use-dismiss';
import { homeHref } from '@/features/homes/domain/home-link.utils';
import type { MobileDashboard } from '@/features/mobile/domain/mobile-dashboard.model';
import { useMobileList } from '@/features/mobile/application/use-mobile-list';
import { setHaptics, useHaptics } from '@/features/mobile/application/use-haptics';

type Props = {
  dashboard: MobileDashboard;
  onEdit: () => void;
  onMap: () => void;
  onRefresh: () => void;
};

/** The top bar: the dashboard's name (a tap opens the menu with the other dashboards, the 3D home and the map) and the pencil. */
export default function MobileHeader({ dashboard, onEdit, onMap, onRefresh }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useMobileList();
  useClickAway(root, () => setOpen(false), open);
  const others = list.filter((d) => d.id !== dashboard.id);
  const haptics = useHaptics();
  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <header className="mv-head" ref={root} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button
        type="button"
        className="mv-title"
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls="mv-menu"
        onClick={() => setOpen(!open)}
      >
        <span className="mv-title-ico">
          <PlanGlyph icon={dashboard.icon} color="" size={20} />
        </span>
        <h1>{dashboard.name}</h1>
        <span className="mv-caret" aria-hidden />
      </button>
      <button type="button" className="mv-icon" aria-label="Edit this dashboard" onClick={onEdit}>
        <PencilSimpleIcon size={20} />
      </button>
      {open && (
        <nav id="mv-menu" className="mv-menu" aria-label="Dashboards and places">
          <p className="mv-menu-h">Dashboards</p>
          <ul>
            <li>
              <span className="mv-menu-row" aria-current="page">
                <SquaresFourIcon size={18} aria-hidden />
                {dashboard.name}
                <CheckIcon size={16} aria-hidden />
              </span>
            </li>
            {others.map((d) => (
              <li key={d.id}>
                <a className="mv-menu-row" href={`/m/${d.id}`}>
                  <PlanGlyph icon={d.icon} color="" size={18} />
                  {d.name}
                </a>
              </li>
            ))}
          </ul>
          <p className="mv-menu-h">Go to</p>
          <ul>
            <li>
              <a className="mv-menu-row" href={homeHref(dashboard.planId)}>
                <HouseIcon size={18} aria-hidden />
                3D home
              </a>
            </li>
            <li>
              <button type="button" className="mv-menu-row" onClick={run(onMap)}>
                <MapPinAreaIcon size={18} aria-hidden />
                Map
              </button>
            </li>
            <li>
              <button type="button" className="mv-menu-row" onClick={run(onRefresh)}>
                <ArrowsClockwiseIcon size={18} aria-hidden />
                Refresh
              </button>
            </li>
            {haptics.supported && (
              <li>
                <button
                  type="button"
                  className="mv-menu-row"
                  aria-pressed={haptics.on}
                  onClick={() => setHaptics(!haptics.on)}
                >
                  <DeviceMobileIcon size={18} aria-hidden />
                  Buzz on tap
                  <b className="mv-menu-v">{haptics.on ? 'On' : 'Off'}</b>
                </button>
              </li>
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}
