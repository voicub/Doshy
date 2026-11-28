"use client";
import { useMapUi } from "@/components/ui/mapUi";
import { DEVICE_EVENT } from "@/components/ui/serviceActions";
import { homeHref } from "@/lib/homeLink";
import { parseEmbed } from "@/lib/embed";
import { parseShortcut } from "@/lib/mobileCards";
import type { Home } from "@/lib/mobileView";

/** Open the device card of an entity: the shell listens (the same event a tap on a device in the 3D scene sends). */
export function openDeviceCard(entity: string): void {
  window.dispatchEvent(new CustomEvent(DEVICE_EVENT, { detail: { entity } }));
}

/**
 * Where a shortcut leads. The map opens here (the Map screen is part of this page); the 3D home, a room of it and other dashboards are other pages, so
 * the address changes. Inside Home Assistant's sidebar (`embed=1`) they stay embedded.
 */
export function goTo(token: string, planId: number | null, plan: Home["plan"]): void {
  const s = parseShortcut(token);
  if (!s) return;
  const embed = parseEmbed(location.search).embed;
  if (s.to === "map") return useMapUi.getState().show();
  if (s.to === "mobile") return void location.assign(`/m/${s.id}${embed ? "?embed=1" : ""}`);
  const roomName = s.to === "room" ? plan?.rooms.find((r) => r.id === s.id)?.name : undefined;
  location.assign(homeHref(planId, s.to === "room" ? s.id : undefined, { embed, roomName }));
}
