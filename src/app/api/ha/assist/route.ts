import { haFetchFor, haFailure } from "@/core/services/home-assistant/ha-server.utils";
import { assistHandler } from "@/lib/server/haAssist";
import { getInjection } from "@/core/di/container.server";
import { DEVICES_TYPES } from "@/features/devices/domain/devices.types";
import type { IHaStatesGateway } from "@/features/devices/domain/ha-states.gateway.interface";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handle = assistHandler(() => Promise.reject(new Error("No Home Assistant")));
export async function POST(req: Request) {
  try {
    const result = await handle(req, haFetchFor(req));
    if (result.ok) getInjection<IHaStatesGateway>(DEVICES_TYPES.StatesGateway).forget();
    return result;
  } catch (e) { return haFailure(e); }
}
