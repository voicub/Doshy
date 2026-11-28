"use client";
import CamerasCard from "./cards/CamerasCard";
import ClimateCard from "./cards/ClimateCard";
import ClockCard from "./cards/ClockCard";
import CoversCard from "./cards/CoversCard";
import EmbedCard from "./cards/EmbedCard";
import EnergyCard from "./cards/EnergyCard";
import EnergyFlowCard from "./cards/EnergyFlowCard";
import EntitiesCard from "./cards/EntitiesCard";
import GaugeCard from "./cards/GaugeCard";
import GraphCard from "./cards/GraphCard";
import LightsCard from "./cards/LightsCard";
import MediaCard from "./cards/MediaCard";
import NoteCard from "./cards/NoteCard";
import PeopleCard from "./cards/PeopleCard";
import PresenceCard from "./cards/PresenceCard";
import RoomsCard from "./cards/RoomsCard";
import ScenesCard from "./cards/ScenesCard";
import SensorsCard from "./cards/SensorsCard";
import ShortcutsCard from "./cards/ShortcutsCard";
import TableCard from "./cards/TableCard";
import StatCard from "./cards/StatCard";
import WeatherCard from "./cards/WeatherCard";
import type { CardProps } from "./mobileCtx";

/** What is inside a card, by its kind (src/lib/mobileCards.ts lists the kinds). */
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
    case "energyflow": return <EnergyFlowCard {...p} />;
    case "weather": return <WeatherCard {...p} />;
    case "entities": return <EntitiesCard {...p} />;
    case "graph": return <GraphCard {...p} />;
    case "gauge": return <GaugeCard {...p} />;
    case "stat": return <StatCard {...p} />;
    case "table": return <TableCard {...p} />;
    case "shortcuts": return <ShortcutsCard {...p} />;
    case "note": return <NoteCard {...p} />;
    case "embed": return <EmbedCard {...p} />;
    case "presence": return <PresenceCard {...p} />;
    case "clock": return <ClockCard {...p} />;
  }
}
