"use client";
import CamerasCard from "./cards/CamerasCard";
import ClimateCard from "./cards/ClimateCard";
import CoversCard from "./cards/CoversCard";
import EnergyCard from "./cards/EnergyCard";
import EntitiesCard from "./cards/EntitiesCard";
import LightsCard from "./cards/LightsCard";
import MediaCard from "./cards/MediaCard";
import NoteCard from "./cards/NoteCard";
import PeopleCard from "./cards/PeopleCard";
import RoomsCard from "./cards/RoomsCard";
import ScenesCard from "./cards/ScenesCard";
import SensorsCard from "./cards/SensorsCard";
import ShortcutsCard from "./cards/ShortcutsCard";
import TableCard from "./cards/TableCard";
import WeatherCard from "./cards/WeatherCard";
import type { CardProps } from "./mobileCtx";

/** What is inside a card, by its kind (lib/mobileCards.ts lists the kinds). */
export default function CardBody(p: CardProps) {
  switch (p.card.kind) {
    case "rooms": return <RoomsCard {...p} />;
    case "lights": return <LightsCard {...p} />;
    case "climate": return <ClimateCard {...p} />;
    case "covers": return <CoversCard {...p} />;
    case "scenes": return <ScenesCard {...p} />;
    case "people": return <PeopleCard {...p} />;
    case "cameras": return <CamerasCard {...p} />;
    case "media": return <MediaCard {...p} />;
    case "sensors": return <SensorsCard {...p} />;
    case "energy": return <EnergyCard {...p} />;
    case "weather": return <WeatherCard {...p} />;
    case "entities": return <EntitiesCard {...p} />;
    case "table": return <TableCard {...p} />;
    case "shortcuts": return <ShortcutsCard {...p} />;
    case "note": return <NoteCard {...p} />;
  }
}
