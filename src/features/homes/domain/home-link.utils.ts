// Links from a mobile dashboard into the 3D home (docs/mobile.md): `/` for the home plan, `?plan=<id>` pins one plan (src/features/plans/domain/plan-merge.utils parsePlanParam),
// `?room=<id>` opens that room on its own once the plan is on screen. Inside Home Assistant's sidebar (`embed`) the 3D view is the embedded scene (src/core/utils/embed.utils:
// `embed=1&interactive=1`, a room by `view=room:<name>`). Pure.

const ROOM_ID = /^[\w.:-]{1,64}$/;

export type HomeLinkOptions = {
  embed?: boolean;
  /** the room's name, which the embedded scene wants instead of its id */ roomName?: string;
};

/** The address of the 3D home: a plan (null = whichever plan this device shows) and optionally one room of it. */
export function homeHref(planId: number | null, room?: string, opts: HomeLinkOptions = {}): string {
  const q = new URLSearchParams();
  if (planId !== null) q.set('plan', String(planId));
  if (opts.embed) {
    q.set('embed', '1');
    q.set('interactive', '1');
    if (opts.roomName) q.set('view', `room:${opts.roomName.slice(0, 80)}`);
  } else if (room && ROOM_ID.test(room)) q.set('room', room);
  const s = q.toString();
  return s ? `/?${s}` : '/';
}

/** The room a `?room=` address asks for, or null (also for anything that is not a plain room id). */
export function roomFromSearch(search: string): string | null {
  const v = new URLSearchParams(search).get('room');
  return v !== null && ROOM_ID.test(v) ? v : null;
}
