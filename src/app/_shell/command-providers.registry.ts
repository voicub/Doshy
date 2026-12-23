import { alertsCommandProvider } from '@/features/alerts/application/alerts-commands.utils';
import { arrivalCommandProvider } from '@/features/arrival/application/arrival-commands.utils';
import { twinCommandProvider } from '@/features/twin-sync/application/twin-commands.utils';
import { appCommandProvider } from '@/features/commands/application/app-commands.utils';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { devicesCommandProvider } from '@/features/devices/application/devices-commands.utils';
import { automationsCommandProvider } from '@/features/automations/application/automations-commands.utils';
import { energyCommandProvider } from '@/features/energy/application/energy-commands.utils';
import { gardenCommandProvider } from '@/features/garden/application/garden-commands.utils';
import { liveCommandProvider } from '@/features/live/application/live-commands.utils';
import { measureCommandProvider } from '@/features/measure/application/measure-commands.utils';
import { mobileCommandProvider } from '@/features/mobile/application/mobile-commands.utils';
import { notesCommandProvider } from '@/features/plan-editor/application/notes-commands.utils';
import { plansCommandProvider } from '@/features/plans/application/plan-commands.utils';
import { roomFanCommandProvider } from '@/features/plans/application/room-fan-commands.utils';
import { rackCommandProvider } from '@/features/racks/application/rack-command-provider.utils';
import { occupancyCommandProvider } from '@/features/occupancy/application/occupancy-commands.utils';
import { presenceCommandProvider } from '@/features/presence/application/presence-commands.utils';
import { scenesCommandProvider } from '@/features/scenes/application/scene-commands.utils';
import { sharingCommandProvider } from '@/features/sharing/application/share-commands.utils';
import { siteCommandProvider } from '@/features/site/application/site-commands.utils';
import { skyCommandProvider } from '@/features/sky/application/sky-commands.utils';
import { thermalCommandProvider } from '@/features/thermal/application/thermal-commands.utils';
import { traceCommandProvider } from '@/features/trace/application/trace-commands.utils';
import { utilitiesCommandProvider } from '@/features/utilities/application/utilities-commands.utils';
import { walkCommandProvider } from '@/features/walkthrough/application/walk-commands.utils';
import { toolsCommandProvider } from '@/features/tools/application/tools-commands.utils';
// The palette lists every registered tool, so every tool must be registered before it builds its rows.
import './tools.registry';

/**
 * Who adds rows to the command palette. Each feature owns its rows (`<feature>/application/*-commands.utils.ts`); the palette orders the
 * blocks by `COMMAND_SLOT`, so the order of this list does not matter. Adding a feature's rows is one line here.
 */
export const COMMAND_PROVIDERS: readonly ICommandProvider[] = [
  appCommandProvider,
  plansCommandProvider,
  devicesCommandProvider,
  rackCommandProvider,
  roomFanCommandProvider,
  skyCommandProvider,
  liveCommandProvider,
  thermalCommandProvider,
  energyCommandProvider,
  alertsCommandProvider,
  gardenCommandProvider,
  siteCommandProvider,
  traceCommandProvider,
  measureCommandProvider,
  notesCommandProvider,
  utilitiesCommandProvider,
  presenceCommandProvider,
  occupancyCommandProvider,
  twinCommandProvider,
  walkCommandProvider,
  mobileCommandProvider,
  scenesCommandProvider,
  automationsCommandProvider,
  arrivalCommandProvider,
  sharingCommandProvider,
  toolsCommandProvider,
];
