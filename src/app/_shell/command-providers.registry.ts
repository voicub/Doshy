import { advisorCommandProvider } from '@/features/advisor/application/advisor-commands.utils';
import { alertsCommandProvider } from '@/features/alerts/application/alerts-commands.utils';
import { anomalyCommandProvider } from '@/features/anomaly/application/anomaly-commands.utils';
import { arrivalCommandProvider } from '@/features/arrival/application/arrival-commands.utils';
import { twinCommandProvider } from '@/features/twin-sync/application/twin-commands.utils';
import { appCommandProvider } from '@/features/commands/application/app-commands.utils';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { daylightCommandProvider } from '@/features/daylight/application/daylight-commands.utils';
import { devicesCommandProvider } from '@/features/devices/application/devices-commands.utils';
import { automationsCommandProvider } from '@/features/automations/application/automations-commands.utils';
import { energyCommandProvider } from '@/features/energy/application/energy-commands.utils';
import { gardenCommandProvider } from '@/features/garden/application/garden-commands.utils';
import { liveCommandProvider } from '@/features/live/application/live-commands.utils';
import { maintenanceCommandProvider } from '@/features/maintenance/application/maintenance-commands.utils';
import { mapCommandProvider } from '@/features/map/application/map-commands.utils';
import { measureCommandProvider } from '@/features/measure/application/measure-commands.utils';
import { mobileCommandProvider } from '@/features/mobile/application/mobile-commands.utils';
import { notesCommandProvider } from '@/features/plan-editor/application/notes-commands.utils';
import { plansCommandProvider } from '@/features/plans/application/plan-commands.utils';
import { occupancyCommandProvider } from '@/features/occupancy/application/occupancy-commands.utils';
import { presenceCommandProvider } from '@/features/presence/application/presence-commands.utils';
import { replayCommandProvider } from '@/features/replay/application/replay-commands.utils';
import { routinesCommandProvider } from '@/features/routines/application/routines-commands.utils';
import { scenesCommandProvider } from '@/features/scenes/application/scene-commands.utils';
import { sharingCommandProvider } from '@/features/sharing/application/share-commands.utils';
import { siteCommandProvider } from '@/features/site/application/site-commands.utils';
import { skyCommandProvider } from '@/features/sky/application/sky-commands.utils';
import { thermalCommandProvider } from '@/features/thermal/application/thermal-commands.utils';
import { traceCommandProvider } from '@/features/trace/application/trace-commands.utils';
import { utilitiesCommandProvider } from '@/features/utilities/application/utilities-commands.utils';
import { walkCommandProvider } from '@/features/walkthrough/application/walk-commands.utils';

/**
 * Who adds rows to the command palette. Each feature owns its rows (`<feature>/application/*-commands.utils.ts`); the palette orders the
 * blocks by `COMMAND_SLOT`, so the order of this list does not matter. Adding a feature's rows is one line here.
 */
export const COMMAND_PROVIDERS: readonly ICommandProvider[] = [
  appCommandProvider,
  plansCommandProvider,
  devicesCommandProvider,
  skyCommandProvider,
  liveCommandProvider,
  thermalCommandProvider,
  replayCommandProvider,
  energyCommandProvider,
  alertsCommandProvider,
  gardenCommandProvider,
  siteCommandProvider,
  daylightCommandProvider,
  mapCommandProvider,
  traceCommandProvider,
  measureCommandProvider,
  notesCommandProvider,
  utilitiesCommandProvider,
  presenceCommandProvider,
  occupancyCommandProvider,
  maintenanceCommandProvider,
  anomalyCommandProvider,
  twinCommandProvider,
  advisorCommandProvider,
  walkCommandProvider,
  mobileCommandProvider,
  scenesCommandProvider,
  automationsCommandProvider,
  arrivalCommandProvider,
  routinesCommandProvider,
  sharingCommandProvider,
];
