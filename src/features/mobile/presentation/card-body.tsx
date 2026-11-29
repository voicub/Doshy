'use client';
import CamerasCard from './cards/cameras-card';
import ClimateCard from './cards/climate-card';
import ClockCard from './cards/clock-card';
import CoversCard from './cards/covers-card';
import EmbedCard from './cards/embed-card';
import EnergyCard from './cards/energy-card';
import EnergyFlowCard from './cards/energy-flow-card';
import FloorplanCard from './cards/floorplan-card';
import EntitiesCard from './cards/entities-card';
import GaugeCard from './cards/gauge-card';
import GraphCard from './cards/graph-card';
import LightsCard from './cards/lights-card';
import MediaCard from './cards/media-card';
import NoteCard from './cards/note-card';
import PeopleCard from './cards/people-card';
import PresenceCard from './cards/presence-card';
import QuickCard from './cards/quick-card';
import RoomsCard from './cards/rooms-card';
import ScenesCard from './cards/scenes-card';
import SensorsCard from './cards/sensors-card';
import ShortcutsCard from './cards/shortcuts-card';
import TickerCard from './cards/ticker-card';
import TableCard from './cards/table-card';
import StatCard from './cards/stat-card';
import WeatherCard from './cards/weather-card';
import type { CardProps } from './mobile-card.context';

/** What is inside a card, by its kind (src/features/mobile/domain/mobile-cards.utils.ts lists the kinds). */
export default function CardBody(p: CardProps) {
  switch (p.card.kind) {
    case 'rooms':
      return <RoomsCard {...p} />;
    case 'lights':
      return <LightsCard {...p} />;
    case 'climate':
      return <ClimateCard {...p} />;
    case 'covers':
      return <CoversCard {...p} />;
    case 'scenes':
      return <ScenesCard {...p} />;
    case 'people':
      return <PeopleCard {...p} />;
    case 'cameras':
      return <CamerasCard {...p} />;
    case 'media':
      return <MediaCard {...p} />;
    case 'sensors':
      return <SensorsCard {...p} />;
    case 'energy':
      return <EnergyCard {...p} />;
    case 'energyflow':
      return <EnergyFlowCard {...p} />;
    case 'weather':
      return <WeatherCard {...p} />;
    case 'entities':
      return <EntitiesCard {...p} />;
    case 'graph':
      return <GraphCard {...p} />;
    case 'gauge':
      return <GaugeCard {...p} />;
    case 'stat':
      return <StatCard {...p} />;
    case 'table':
      return <TableCard {...p} />;
    case 'shortcuts':
      return <ShortcutsCard {...p} />;
    case 'note':
      return <NoteCard {...p} />;
    case 'embed':
      return <EmbedCard {...p} />;
    case 'presence':
      return <PresenceCard {...p} />;
    case 'clock':
      return <ClockCard {...p} />;
    case 'quick':
      return <QuickCard {...p} />;
    case 'ticker':
      return <TickerCard {...p} />;
    case 'floorplan':
      return <FloorplanCard {...p} />;
  }
}
