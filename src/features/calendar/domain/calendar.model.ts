/** A Home Assistant calendar as the panel lists it. */
export type HaCalendar = { entity_id: string; name: string };

type When = { date: string } | { dateTime: string };

/** An event the way Home Assistant's calendar API shapes it (`uid` is our id for the dashboard's own events), so one reader handles both sources. */
export type StoredEvent = {
  uid: string;
  summary: string;
  start: When;
  end: When;
  description: string;
  location: string;
};

/** Home Assistant's events per calendar entity, and the entities that could not be read (one failing does not hide the others). */
export type CalendarEvents = { calendars: Record<string, unknown[]>; failed: string[] };

/** The calendar list reply: `error: true` when Home Assistant could not be asked. */
export type CalendarList = { calendars: HaCalendar[]; error?: boolean };
