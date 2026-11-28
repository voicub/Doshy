// What the zone and person modules share: the command gate, plain-sentence errors, and the one WebSocket command runner shape.
// Pure of Next: tests pass a `run` backed by a fake socket (src/lib/haNotify.ts SocketFactory), so they can never reach a real Home Assistant.
import { MAP_COMMANDS, type HaState } from "@/lib/mapZones";

/** Sends one command, resolves with HA's result. Production: `wsCommand(...)` bound to a home; tests: a fake. */
export type Run = (command: Record<string, unknown>) => Promise<unknown>;
export type MapDeps = { run: Run; states: () => Promise<HaState[]> };

/** A refusal or failure with the status the route answers and a plain sentence (never HA's own text, never the token). */
export class MapError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const NOT_ADMIN = "Home Assistant says this access token does not belong to an administrator, so it cannot list or change this.";
export const UNREACHABLE = "Home Assistant unreachable.";

/** `run` that refuses any command that is not one of the 8 whitelisted ones, so a bug in a builder can never send something else. */
export function gated(run: Run): Run {
  return (command) => {
    if (typeof command.type !== "string" || !MAP_COMMANDS.includes(command.type)) throw new MapError(500, "That command is not allowed.");
    return run(command);
  };
}

/** A caught value as the plain sentence for the user. `notEditable` is what a HA `not_found` means for this kind of item. */
export function plainError(e: unknown, notEditable: string): MapError {
  if (e instanceof MapError) return e;
  const code = e instanceof Error && "haCode" in e && typeof e.haCode === "string" ? e.haCode : undefined;
  if (code === "unauthorized") return new MapError(403, NOT_ADMIN);
  if (code === "not_found") return new MapError(404, notEditable);
  if (code) return new MapError(400, "Home Assistant did not accept that change.");
  if (e instanceof Error && e.message === "Home Assistant refused the token") return new MapError(502, "Home Assistant refused the access token.");
  return new MapError(502, UNREACHABLE);
}

/** A `zone/list` / `person/list` that answered is the storage part of its reply; a failure becomes `editError` and the rows still come from the states. */
export async function readStorage(deps: MapDeps, command: Record<string, unknown>, pick: (r: unknown) => unknown[], notEditable: string): Promise<{ storage: unknown[] | null; editError?: string }> {
  try {
    return { storage: pick(await deps.run(command)) };
  } catch (e) {
    return { storage: null, editError: plainError(e, notEditable).message };
  }
}
