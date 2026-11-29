'use client';
import { useLayoutEffect, useMemo, useState, type RefObject } from 'react';
import { useQuality } from '@/core/lib/quality.store';
import type { MobileDashboard } from '@/features/mobile/domain/mobile-dashboard.model';
import { lookAttrs, lookCssVars } from '@/features/mobile/domain/mobile-look-css.utils';
import { resolveLook, type ResolvedLook } from '@/features/mobile/domain/mobile-look-resolve.utils';

/** What the look needs from the dashboard: its look and the older style settings the Classic preset still honours. */
export type LookSource = Pick<MobileDashboard, 'style'> & Partial<Pick<MobileDashboard, 'look'>>;

export type MobileLookState = {
  look: ResolvedLook;
  /** `--ml-*` custom properties for the dashboard root */
  vars: Record<string, string>;
  /** `data-ml-*` attributes for the dashboard root */
  attrs: Record<string, string>;
};

type Ambient = { light: boolean; eco: boolean };
const WATCHED = ['data-scheme', 'data-tier'];

/**
 * The scheme and tier the dashboard is drawn in: the NEAREST ancestor that carries `data-scheme` (the page, or the configurator's preview frame that pretends the
 * other theme) and an ancestor `data-tier="eco"` (the preview's Eco switch), so a frame can show light or Eco without changing the whole app.
 */
function readAmbient(el: Element | null): Ambient {
  const host = el?.closest('[data-scheme]') ?? document.documentElement;
  return {
    light: host.getAttribute('data-scheme') === 'light',
    eco: Boolean(el?.closest("[data-tier='eco']")),
  };
}

/**
 * The resolved look of a dashboard for the root element `ref` points at: preset and overrides, the scheme and quality tier it is drawn in. A dashboard with no look
 * gets the default preset (Aurora). The result changes only when one of those changes, so the root's style object stays the same between renders.
 */
export function useMobileLook(source: LookSource, ref: RefObject<Element | null>): MobileLookState {
  const tier = useQuality((s) => s.tier);
  const [ambient, setAmbient] = useState<Ambient>(() => readAmbient(ref.current));
  useLayoutEffect(() => {
    const read = () =>
      setAmbient((was) => {
        const now = readAmbient(ref.current);
        return was.light === now.light && was.eco === now.eco ? was : now;
      });
    read();
    const watch = new MutationObserver(read);
    watch.observe(document.documentElement, {
      attributes: true,
      attributeFilter: WATCHED,
      subtree: true,
    });
    return () => watch.disconnect();
  }, [ref]);

  const { look, style } = source;
  return useMemo(() => {
    const resolved = resolveLook(look, ambient.light, ambient.eco ? 'eco' : tier, style);
    return { look: resolved, vars: lookCssVars(resolved), attrs: lookAttrs(resolved) };
  }, [look, style, ambient, tier]);
}
