'use client';
import { XIcon } from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { LayerInfo } from '@/features/map/domain/map.repository.interface';
import {
  fitPlaces,
  type Extent,
  type MapPos,
  type Size,
} from '@/features/map/domain/map-view.utils';
import { onHomeChange } from '@/core/services/home-assistant/ha-home.utils';
import {
  STREETS_MAX_ZOOM,
  OSM_CREDIT,
  type TileLayer,
} from '@/features/site/domain/site-tiles.utils';
import { useStore } from '@/features/plans/application/plans.store';
import MapPersons, { usePeople } from './map-persons';
import MapSide from './map-side';
import MapView from './map-view';
import MapZones from './map-zones';
import MonoLabel from '@/core/components/ui/mono-label';
import Segmented from '@/core/components/ui/segmented';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import { isTypingTarget } from '@/core/utils/is-typing-target.utils';
import { useMapUi } from '@/features/map/application/map.store';
import './map.css';
import './map-side.css';

const LAYERS: readonly TileLayer[] = ['streets', 'satellite'];
const LAYER_LABEL: Record<TileLayer, string> = { streets: 'Streets', satellite: 'Satellite' };
const PAD_PX = 70;
const START: MapPos = { lat: 30, lon: 0, zoom: 2 };
const HOME_ZOOM = 15;

/** The Map: Home Assistant's zones as circles of their true size and the people at their latest positions, on streets or satellite pictures, with the editing panel beside it. */
export default function MapScreen() {
  const layer = useMapUi((s) => s.layer);
  const { cancelAddZone, cancelZone, destroy, init, placeZone, probeLayer, select, setLayer } =
    useMapUi((s) => s.actions);
  const adding = useMapUi((s) => s.adding);
  const flyTo = useMapUi((s) => s.flyTo);
  const zones = useMapUi((s) => s.zones);
  const ready = useMapUi((s) => s.ready);
  const home = useStore((s) => s.states['zone.home']);
  const people = usePeople();
  const [pos, setPos] = useState<MapPos>(() =>
    home?.attributes.latitude !== undefined && home.attributes.longitude !== undefined
      ? { lat: home.attributes.latitude, lon: home.attributes.longitude, zoom: HOME_ZOOM }
      : START,
  );
  const [info, setInfo] = useState<LayerInfo | null>(null);
  const [probeTry, setProbeTry] = useState(0);
  const size = useRef<Size>({ w: 0, h: 0 });
  const fitted = useRef(false);
  const root = useRef<HTMLDivElement>(null);

  useRestoreFocus();
  useEffect(() => {
    root.current?.focus();
  }, []);
  useEffect(() => {
    void init();
    const offHome = onHomeChange(() => {
      select(null);
      void init();
    });
    return () => {
      offHome();
      destroy();
    };
  }, [destroy, init, select]);
  useEffect(() => {
    let live = true;
    setInfo(null);
    void probeLayer(layer).then((i) => live && setInfo(i));
    return () => void (live = false);
  }, [layer, probeLayer, probeTry]);

  const maxZoom = info?.maxZoom ?? STREETS_MAX_ZOOM;
  const fit = useCallback(
    (places: Extent[], zoomLimit?: number) => {
      const next = fitPlaces(places, size.current, PAD_PX, maxZoom, zoomLimit);
      if (next) setPos(next);
      return !!next;
    },
    [maxZoom],
  );
  const everything = useCallback(
    (): Extent[] => [
      ...zones.map((z) => ({ lat: z.latitude, lon: z.longitude, radius: z.radius })),
      ...people.flatMap((p) => (p.at ? [{ lat: p.at.latitude, lon: p.at.longitude }] : [])),
    ],
    [zones, people],
  );

  // the first time there is something to show, show all of it
  useEffect(() => {
    if (fitted.current || !ready || !size.current.w) return;
    if (fit(everything())) fitted.current = true;
  }, [ready, everything, fit]);
  useEffect(() => {
    if (flyTo) fit([{ lat: flyTo.latitude, lon: flyTo.longitude, radius: flyTo.radius }]);
  }, [flyTo, fit]);

  const onSize = useCallback(
    (s: Size) => {
      size.current = s;
      if (!fitted.current && s.w && useMapUi.getState().ready) fitted.current = fit(everything());
    },
    [fit, everything],
  );

  // the dashboard's single-letter shortcuts must not fire while the map has the keyboard; Esc steps back one level, then closes
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation();
    if (e.key !== 'Escape') return;
    const s = useMapUi.getState();
    if (isTypingTarget(e.target)) (e.target as HTMLElement).blur();
    else if (s.adding) cancelAddZone();
    else if (s.work) cancelZone();
    else if (s.sel) select(null);
    else s.close();
  };

  return (
    <div
      ref={root}
      className="map-screen"
      role="dialog"
      aria-label="Map"
      tabIndex={-1}
      onKeyDown={key}
    >
      <header className="map-bar hud">
        <MonoLabel className="map-title">Map</MonoLabel>
        <Segmented<TileLayer>
          label="Map pictures"
          value={layer}
          options={LAYERS}
          format={(l) => LAYER_LABEL[l]}
          onChange={setLayer}
        />
        <button
          type="button"
          className="icon-btn map-close"
          aria-label="Close the map"
          onClick={() => useMapUi.getState().close()}
        >
          <XIcon size={18} />
        </button>
      </header>
      <div className="map-body">
        <div className="map-stage">
          <MapView
            pos={pos}
            onPos={setPos}
            layer={layer}
            maxZoom={maxZoom}
            credit={info?.credit ?? (layer === 'streets' ? OSM_CREDIT : '')}
            picking={adding}
            onSize={onSize}
            onFit={() => fit(everything())}
            onTap={(g) =>
              adding ? placeZone(g.lat, g.lon) : useMapUi.getState().sel && select(null)
            }
          >
            {(ctx) => (
              <>
                <MapZones {...ctx} />
                <MapPersons {...ctx} />
              </>
            )}
          </MapView>
          {info && !info.ok && (
            <p className="map-banner hud" role="status">
              {info.message || 'The map pictures could not be loaded.'} Zones and people still work.{' '}
              <button type="button" className="btn" onClick={() => setProbeTry((n) => n + 1)}>
                Try again
              </button>
            </p>
          )}
          {adding && (
            <p className="map-banner pick hud" role="status">
              Tap the map where the zone should be.{' '}
              <button type="button" className="btn" onClick={cancelAddZone}>
                Cancel
              </button>
            </p>
          )}
        </div>
        <MapSide />
      </div>
    </div>
  );
}
