"use client";
import { XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { probeLayer, type LayerInfo } from "@/lib/mapClient";
import { fitPlaces, type Extent, type MapPos, type Size } from "@/lib/mapView";
import { onHomeChange } from "@/lib/haHome";
import { OSM_CREDIT, STREETS_MAX_ZOOM, type TileLayer } from "@/lib/siteTiles";
import { useStore } from "@/lib/store";
import MapPersons, { usePeople } from "./MapPersons";
import MapSide from "./MapSide";
import MapView from "./MapView";
import MapZones from "./MapZones";
import MonoLabel from "@/core/components/ui/mono-label";
import Segmented from "@/core/components/ui/segmented";
import useRestoreFocus from "@/core/hooks/use-restore-focus";
import { isTypingTarget } from "@/core/components/ui/is-typing-target.utils";
import { cancelAddZone, cancelZone, loadMap, placeZone } from "./mapActions";
import { select, useMapUi } from "./mapUi";
import "./map.css";
import "./mapSide.css";

const LAYERS: readonly TileLayer[] = ["streets", "satellite"];
const LAYER_LABEL: Record<TileLayer, string> = { streets: "Streets", satellite: "Satellite" };
const PAD_PX = 70;
const START: MapPos = { lat: 30, lon: 0, zoom: 2 };
const HOME_ZOOM = 15;

/** What is known about each layer (deepest zoom, credit, whether it works), asked once per layer. */
const layerInfo = new Map<TileLayer, Promise<LayerInfo>>();
const infoFor = (layer: TileLayer) => {
  let p = layerInfo.get(layer);
  if (!p) {
    p = probeLayer(layer, OSM_CREDIT, STREETS_MAX_ZOOM);
    layerInfo.set(layer, p);
    void p.then((i) => i.ok || layerInfo.delete(layer)); // a failed answer is asked again next time
  }
  return p;
};

/** The Map: Home Assistant's zones as circles of their true size and the people at their latest positions, on streets or satellite pictures, with the editing panel beside it. */
export default function MapScreen() {
  const layer = useMapUi((s) => s.layer);
  const adding = useMapUi((s) => s.adding);
  const flyTo = useMapUi((s) => s.flyTo);
  const zones = useMapUi((s) => s.zones);
  const ready = useMapUi((s) => s.ready);
  const home = useStore((s) => s.states["zone.home"]);
  const people = usePeople();
  const [pos, setPos] = useState<MapPos>(() => (home?.attributes.latitude !== undefined && home.attributes.longitude !== undefined ? { lat: home.attributes.latitude, lon: home.attributes.longitude, zoom: HOME_ZOOM } : START));
  const [info, setInfo] = useState<LayerInfo | null>(null);
  const size = useRef<Size>({ w: 0, h: 0 });
  const fitted = useRef(false);
  const root = useRef<HTMLDivElement>(null);

  useRestoreFocus();
  useEffect(() => { root.current?.focus(); }, []);
  useEffect(() => {
    void loadMap();
    return onHomeChange(() => { select(null); void loadMap(); });
  }, []);
  useEffect(() => {
    let live = true;
    setInfo(null);
    void infoFor(layer).then((i) => live && setInfo(i));
    return () => void (live = false);
  }, [layer]);

  const maxZoom = info?.maxZoom ?? STREETS_MAX_ZOOM;
  const fit = useCallback((places: Extent[], zoomLimit?: number) => {
    const next = fitPlaces(places, size.current, PAD_PX, maxZoom, zoomLimit);
    if (next) setPos(next);
    return !!next;
  }, [maxZoom]);
  const everything = useCallback((): Extent[] => [...zones.map((z) => ({ lat: z.latitude, lon: z.longitude, radius: z.radius })), ...people.flatMap((p) => (p.at ? [{ lat: p.at.latitude, lon: p.at.longitude }] : []))], [zones, people]);

  // the first time there is something to show, show all of it
  useEffect(() => {
    if (fitted.current || !ready || !size.current.w) return;
    if (fit(everything())) fitted.current = true;
  }, [ready, everything, fit]);
  useEffect(() => {
    if (flyTo) fit([{ lat: flyTo.latitude, lon: flyTo.longitude, radius: flyTo.radius }]);
  }, [flyTo, fit]);

  const onSize = useCallback((s: Size) => {
    size.current = s;
    if (!fitted.current && s.w && useMapUi.getState().ready) fitted.current = fit(everything());
  }, [fit, everything]);

  // the dashboard's single-letter shortcuts must not fire while the map has the keyboard; Esc steps back one level, then closes
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation();
    if (e.key !== "Escape") return;
    const s = useMapUi.getState();
    if (isTypingTarget(e.target)) (e.target as HTMLElement).blur();
    else if (s.adding) cancelAddZone();
    else if (s.work) cancelZone();
    else if (s.sel) select(null);
    else s.close();
  };

  return (
    <div ref={root} className="map-screen" role="dialog" aria-label="Map" tabIndex={-1} onKeyDown={key}>
      <header className="map-bar hud">
        <MonoLabel className="map-title">Map</MonoLabel>
        <Segmented<TileLayer> label="Map pictures" value={layer} options={LAYERS} format={(l) => LAYER_LABEL[l]} onChange={(l) => useMapUi.getState().setLayer(l)} />
        <button type="button" className="icon-btn map-close" aria-label="Close the map" onClick={() => useMapUi.getState().close()}><XIcon size={18} /></button>
      </header>
      <div className="map-body">
        <div className="map-stage">
        <MapView pos={pos} onPos={setPos} layer={layer} maxZoom={maxZoom} credit={info?.credit ?? (layer === "streets" ? OSM_CREDIT : "")} picking={adding} onSize={onSize}
          onFit={() => fit(everything())} onTap={(g) => (adding ? placeZone(g.lat, g.lon) : useMapUi.getState().sel && select(null))}>
          {(ctx) => (
            <>
              <MapZones {...ctx} />
              <MapPersons {...ctx} />
            </>
          )}
        </MapView>
        {info && !info.ok && <p className="map-banner hud" role="status">{info.message || "The map pictures could not be loaded."} Zones and people still work.</p>}
        {adding && <p className="map-banner pick hud" role="status">Tap the map where the zone should be. <button type="button" className="btn" onClick={cancelAddZone}>Cancel</button></p>}
        </div>
        <MapSide />
      </div>
    </div>
  );
}
