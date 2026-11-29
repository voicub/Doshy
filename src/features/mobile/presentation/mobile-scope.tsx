'use client';
import {
  createContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type ReactNode,
  type Ref,
} from 'react';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import {
  DEFAULT_STYLE,
  type MobileAccent,
  type MobileDashboard,
  type MobileDensity,
  type MobileLayout,
  type MobileMotion,
  type MobileStyle,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { styleVars } from '@/features/mobile/domain/mobile-layout.utils';
import type { Home } from '@/features/mobile/domain/mobile-view.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { MobileContext, MobileLookContext, type MobileCtx } from './mobile-card.context';
import { goTo, openDeviceCard } from '@/features/mobile/application/mobile-nav.utils';
import { MotionProvider, useMotionLevel } from './motion.context';
import { useLinkedPlan } from '@/features/mobile/application/use-linked-plan';
import { useMobileLook } from '@/features/mobile/application/use-mobile-look';
import { useCardLight } from '@/features/mobile/application/use-card-light';
import { usePressHalo } from '@/features/mobile/application/use-press-halo';
import MobileBackdrop from './mobile-backdrop';
import './mobile.css';
import './mobile-look.css';
import './mobile-layout.css';
import './mobile-skin.css';
import './mobile-press.css';

export type GridDashboard = Pick<
  MobileDashboard,
  'columns' | 'planId' | 'haConnection' | 'tabs'
> & {
  /** the dashboard's id: an embedded dashboard may not contain itself, and the viewer remembers the open tab per id */
  id?: number;
  layout?: MobileLayout;
  style?: MobileStyle;
  motion?: MobileMotion;
  accent?: MobileAccent;
  density?: MobileDensity;
  view?: MobileDashboard['view'];
  look?: MobileDashboard['look'];
};

/** The dashboards the one being drawn sits inside (outermost first), so an Embed card can refuse a loop and too deep a stack (`embedAllowed`). */
export const EmbedChain = createContext<readonly number[]>([]);

const noop = () => undefined;

type Props = {
  dashboard: GridDashboard;
  preview?: boolean;
  /** drawn inside another dashboard's Embed card: same live home, its own look */
  embedChain?: readonly number[];
  rootRef?: Ref<HTMLDivElement>;
  children: ReactNode;
};

/**
 * Everything a dashboard's cards share: the live home (states, areas, linked plan), the motion ceiling, the style as CSS variables and the `.mv` root the
 * stylesheets key off. The viewer page, the configurator's preview and an Embed card each wrap their cards in one.
 */
export default function MobileScope({
  dashboard,
  preview = false,
  embedChain = [],
  rootRef,
  children,
}: Props) {
  const states = useStore((s) => s.states);
  const areas = useAreas((s) => s.areas);
  const entityArea = useAreas((s) => s.entityArea);
  const plan = useLinkedPlan(dashboard.planId);
  useEffect(() => void useAreas.getState().load(), []);
  const ceiling = dashboard.motion ?? 'full';
  const level = useMotionLevel(ceiling);
  const style = dashboard.style ?? DEFAULT_STYLE;
  const density = dashboard.density ?? 'comfortable';

  const home = useMemo<Home>(
    () => ({ states, plan, areas, entityArea }),
    [states, plan, areas, entityArea],
  );
  const { planId } = dashboard;
  const ctx = useMemo<MobileCtx>(
    () => ({
      preview,
      home,
      planId,
      openDevice: preview ? noop : openDeviceCard,
      go: preview ? noop : (token) => goTo(token, planId, plan),
    }),
    [preview, home, planId, plan],
  );
  const chain = useMemo(
    () => (dashboard.id ? [...embedChain, dashboard.id] : embedChain),
    [embedChain, dashboard.id],
  );
  const vars = useMemo(() => styleVars(style, density), [style, density]);
  const own = useRef<HTMLDivElement>(null);
  useImperativeHandle(rootRef, () => own.current as HTMLDivElement, []);
  const {
    look,
    vars: lookVars,
    attrs: lookAttrs,
  } = useMobileLook({ look: dashboard.look, style }, own);
  const rootVars = useMemo(() => ({ ...vars, ...lookVars }), [vars, lookVars]);
  useCardLight(own, look.fx.cursorLight);
  usePressHalo(own, level === 'full');

  return (
    <MotionProvider ceiling={ceiling}>
      <EmbedChain value={chain}>
        <MobileContext value={ctx}>
          <MobileLookContext value={look}>
            <div
              ref={own}
              className="mv"
              style={rootVars}
              {...lookAttrs}
              data-accent={dashboard.accent || undefined}
              data-density={density}
              data-preview={preview ? '1' : undefined}
              data-motion={level !== 'off' ? '1' : undefined}
              data-mlevel={level}
              data-glass={style.glass ? '1' : '0'}
              data-glow={style.glow}
            >
              {preview && <MobileBackdrop look={look} />}
              {children}
            </div>
          </MobileLookContext>
        </MobileContext>
      </EmbedChain>
    </MotionProvider>
  );
}
