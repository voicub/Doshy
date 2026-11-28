"use client";
import dynamic from "next/dynamic";
import { useMapUi } from "./mapUi";
const MapScreen = dynamic(() => import("./MapScreen"), { ssr: false });
/** The Map loads the first time it is opened (the kiosk never downloads it). */
export default function MapHost() {
  return useMapUi((s) => s.open) ? <MapScreen /> : null;
}
