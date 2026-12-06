'use client';
import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useState } from 'react';
import { planBounds } from '@/features/plans/domain/geometry.utils';
import { useSiteState } from '@/features/site/application/site.store';
import { siteOf, type SiteLayers } from '@/features/site/domain/site.model';
import { creditsOf, enablePatch, siteSummary } from '@/features/site/domain/site-ui.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useVp } from '@/core/hooks/use-vp';
import HudPanel from '@/core/components/ui/hud-panel';
import PanelState from '@/core/components/ui/panel-state';
import SiteAlignControls from './site-align-controls';
import CityBlock from './site-city-block';
import { LayersBlock, RadiusBlock } from './site-blocks';
import { BuildingsBlock, GroundBlock } from './site-data-blocks';
import { Block, Switch } from './site-bits';
import SitePlace from './site-place';
import { useSiteAlign } from '@/features/site/application/site-align.store';
import './site-panel.css';
import '@/core/components/ui/compact-panels.css';

/** What is happening with the data, in plain words. */
function Status({ layers, fromCity }: { layers: SiteLayers; fromCity: boolean }) {
  const status = useSiteState((s) => s.status);
  const data = useSiteState((s) => s.data);
  const error = useSiteState((s) => s.error);
  const refresh = useSiteState((s) => s.refresh);
  return (
    <Block title="Status" name="status">
      <PanelState
        loading={status !== 'error' && !(status === 'ready' && data)}
        error={status === 'error'}
        errorTitle="The surroundings did not load"
        errorText={error || 'The surroundings could not be loaded.'}
        still="Your plan keeps working without them."
        onRetry={() => void refresh(true)}
        label="Loading the surroundings"
        lines={2}
      >
        {data && (
          <p className="sp-status" role="status">
            {siteSummary(data, layers, fromCity)}.
            <small>Loaded {new Date(data.fetchedAt).toLocaleString()}.</small>
          </p>
        )}
      </PanelState>
      {status === 'ready' &&
        data?.notes.map((n) => (
          <p key={n} className="field-note">
            {n}
          </p>
        ))}
      <button
        type="button"
        className="btn sp-wide"
        disabled={status === 'loading'}
        onClick={() => void refresh(true)}
      >
        <ArrowsClockwiseIcon size={16} aria-hidden /> Refresh data
      </button>
    </Block>
  );
}

/** "Surroundings": show the real neighbourhood (buildings, trees, roads, water, ground height, satellite photo) around the home, and line it up with the plan. */
export default function SitePanel({ onClose }: { onClose: () => void }) {
  const raw = useStore((s) => s.plan.site);
  const site = useMemo(() => siteOf(raw), [raw]);
  const bearing = useStore((s) => s.plan.bearing ?? 0);
  const setSite = useStore((s) => s.setSite);
  const data = useSiteState((s) => s.data);
  const [placed, setPlaced] = useState(false); // the first switch-on moved the plan's middle onto the home location
  useEffect(() => () => useSiteAlign.getState().setAlign(false), []); // closing the panel ends "drag the map"
  const credits = creditsOf(
    data?.attribution,
    site.layers.satellite,
    site.buildingsFrom === 'city',
  );
  // compact screens: "Line it up on the plan" hides the panel (the map must stay visible); the on-canvas bar brings it back or closes it for good
  const aligning = useSiteAlign((s) => s.align);
  const hidden = useVp().vp !== 'regular' && aligning;
  useEffect(() => {
    if (!hidden) return;
    useSiteAlign.setState({ leave: onClose });
    return () => useSiteAlign.setState({ leave: null });
  }, [hidden, onClose]);
  if (hidden) return null;

  return (
    <HudPanel title="Surroundings" onClose={onClose} className="drawer sp">
      <div className="sp-body">
        {site.enabled ? (
          <details className="sp-what">
            <summary>What this does</summary>
            <p className="hint">
              Draws the real neighbourhood around your home from public map data: nearby buildings,
              trees, roads, water and the shape of the ground.
            </p>
          </details>
        ) : (
          <p className="hint">
            Draws the real neighbourhood around your home from public map data: nearby buildings,
            trees, roads, water and the shape of the ground. You see it behind your plan and in Live
            mode.
          </p>
        )}
        <Switch
          big
          on={site.enabled}
          label="Show the real surroundings of my home"
          onChange={(enabled) => {
            if (!enabled) return setSite({ enabled });
            const { patch, centred } = enablePatch(
              site,
              bearing,
              planBounds(useStore.getState().plan),
            );
            setSite(patch);
            setPlaced(centred);
          }}
        />
        {!site.enabled && (
          <p className="field-note">
            Only the coordinates of your home, rounded, are sent (through this app's server) to
            OpenStreetMap, Open-Meteo, AWS Terrain Tiles and Overture Maps (the last two can be
            switched off for the whole server with DOSHY_EXTERNAL_DATA=0). Every change here can be
            undone.
          </p>
        )}

        {site.enabled && (
          <>
            <Status layers={site.layers} fromCity={site.buildingsFrom === 'city'} />
            {placed && (
              <p className="field-note">
                The middle of your plan was placed on your home location. Use the arrows or Drag the
                map to line it up with the real building.
              </p>
            )}
            <SitePlace site={site} />

            <RadiusBlock site={site} />
            <LayersBlock site={site} />
            <CityBlock site={site} />
            <BuildingsBlock site={site} />
            <GroundBlock site={site} />

            <SiteAlignControls site={site} bearing={bearing} />

            <ul className="sp-credits" aria-label="Data credits">
              {credits.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </HudPanel>
  );
}
