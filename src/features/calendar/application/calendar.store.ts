'use client';
import { create } from 'zustand';
import {
  addDays,
  LOCAL_CALENDAR,
  mergeEvents,
  normaliseAll,
  panelRange,
  rangeQuery,
  startOfDay,
  type CalEvent,
  type CalView,
  type Range,
} from '@/features/calendar/domain/calendar.utils';
import {
  createEventData,
  deleteBody,
  type DeleteScope,
  type EventInput,
} from '@/features/calendar/domain/calendar-input.utils';
import { CALENDAR_UNREACHABLE as SAY } from '@/features/calendar/domain/calendar.constants';
import { CalendarRefusal } from '@/features/calendar/domain/calendar.errors';
import type { ICalendarClient } from '@/features/calendar/domain/calendar.http.repository.interface';
import type { HaCalendar } from '@/features/calendar/domain/calendar.model';
import type { ICalendarPreferencesRepository } from '@/features/calendar/domain/calendar-preferences.repository.interface';
import { CALENDAR_TYPES } from '@/features/calendar/domain/calendar.types';
import { getInjection } from '@/core/di/container';
import '@/features/calendar/domain/calendar.module';
import '@/features/devices/domain/devices.module';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesRepository } from '@/features/devices/domain/ha-states.repository.interface';
import { errorMessage } from '@/core/utils/guards.utils';
import { plainError } from '@/core/utils/plain-error.utils';
import { onHomeChange } from '@/core/services/home-assistant/ha-home.utils';

export type { HaCalendar };

/** How often the calendar views re-read the clock (the "in 5 min" texts and the now-line). */
export const CLOCK_TICK_MS = 30_000;
/** The HUD chip looks this many days ahead. */
const UPCOMING_DAYS = 14;

type Loaded = {
  calendars: HaCalendar[];
  haKnown: boolean;
  events: CalEvent[];
  failed: string[];
  local: boolean;
};

/** Everything in a range: the HA calendars that are not hidden, plus the dashboard's own calendar. One source failing does not hide the others. */
async function load(
  client: ICalendarClient,
  range: Range,
  hidden: string[],
  fresh: boolean,
): Promise<Loaded> {
  const iso = rangeQuery(range);
  let calendars: HaCalendar[] = [];
  let haKnown = true;
  try {
    const l = await client.calendars();
    calendars = l.calendars;
    haKnown = !l.error;
  } catch {
    haKnown = false;
  }
  const wanted = calendars.map((c) => c.entity_id).filter((id) => !hidden.includes(id));
  const failed: string[] = [];
  const lists: CalEvent[][] = [];
  if (wanted.length) {
    try {
      const r = await client.haEvents(wanted, iso, fresh);
      for (const [id, raw] of Object.entries(r.calendars)) lists.push(normaliseAll(raw, id));
      failed.push(...r.failed);
    } catch {
      failed.push(...wanted);
    }
  }
  let local = true;
  if (!hidden.includes(LOCAL_CALENDAR)) {
    try {
      lists.push(normaliseAll(await client.localEvents(iso), LOCAL_CALENDAR));
    } catch {
      local = false;
    }
  }
  return { calendars, haKnown, events: mergeEvents(...lists), failed, local };
}

type Calendar = {
  open: boolean;
  view: CalView;
  /** The day the views are built around (local midnight, epoch ms). */
  anchor: number;
  /** The day picked in the month view (local midnight, epoch ms). */
  day: number;
  hidden: string[];
  calendars: HaCalendar[];
  /** False when Home Assistant could not be asked for its calendar list. */
  haKnown: boolean;
  events: CalEvent[];
  upcoming: CalEvent[];
  loaded: boolean;
  loading: boolean;
  failed: string[];
  localFailed: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  close: () => void;
  /** The panel went away: a read in flight is dropped and the shown range is released. The upcoming list and the calendar names stay for the chip and the card. */
  release: () => void;
  setView: (v: CalView) => void;
  setAnchor: (d: Date) => void;
  setDay: (d: Date) => void;
  toggleCalendar: (id: string) => void;
  /** Show the glanceable card on the Live view (when something is coming up). Remembered on this device. */
  card: boolean;
  setCard: (on: boolean) => void;
  hydrateCard: () => void;
  refresh: (fresh?: boolean) => Promise<void>;
  loadUpcoming: (fresh?: boolean) => Promise<void>;
  /** Adds an event to the dashboard calendar or to a Home Assistant calendar (a service call, only from the form). Resolves to a sentence on failure, null on success. */
  add: (calendar: string, input: EventInput) => Promise<string | null>;
  /** Deletes an event (HA calendars through our server, the dashboard calendar from the database), only from a confirmed click. */
  remove: (ev: CalEvent, scope: DeleteScope) => Promise<string | null>;
};

const createCalendarStore = (
  client: ICalendarClient,
  prefs: ICalendarPreferencesRepository,
  states: IHaStatesRepository,
) => {
  let seq = 0;
  let upSeq = 0;
  const store = create<Calendar>()((set, get) => {
    const today = () => startOfDay(new Date()).getTime();
    const reload = async () => {
      // a panel closed meanwhile (release) is not filled again by a late add or remove
      await Promise.all([get().open ? get().refresh(true) : undefined, get().loadUpcoming(true)]);
    };
    return {
      open: false,
      view: 'month',
      anchor: today(),
      day: today(),
      hidden: [],
      card: true,
      calendars: [],
      haKnown: true,
      events: [],
      upcoming: [],
      loaded: false,
      loading: false,
      failed: [],
      localFailed: false,
      setOpen: (open) => {
        if (open)
          set({
            open,
            view: prefs.readView(),
            hidden: prefs.readHidden(),
            anchor: today(),
            day: today(),
          });
        else set({ open });
      },
      toggle: () => get().setOpen(!get().open),
      close: () => set({ open: false }),
      release: () => {
        seq++;
        set({ events: [], failed: [], localFailed: false, loaded: false, loading: false });
      },
      setView: (view) => {
        prefs.writeView(view);
        set({ view });
        void get().refresh();
      },
      setAnchor: (d) => {
        set({ anchor: startOfDay(d).getTime() });
        void get().refresh();
      },
      setDay: (d) => {
        const day = startOfDay(d).getTime();
        const a = new Date(get().anchor);
        const monthChanged =
          get().view === 'month' &&
          (d.getMonth() !== a.getMonth() || d.getFullYear() !== a.getFullYear());
        set(monthChanged ? { day, anchor: day } : { day });
        if (monthChanged) void get().refresh();
      },
      setCard: (card) => {
        prefs.writeCard(card);
        set({ card });
      },
      hydrateCard: () => {
        const card = prefs.readCard();
        if (card !== null) set({ card });
      },
      toggleCalendar: (id) => {
        const hidden = get().hidden.includes(id)
          ? get().hidden.filter((h) => h !== id)
          : [...get().hidden, id];
        prefs.writeHidden(hidden);
        set({ hidden });
        void get().refresh();
        void get().loadUpcoming();
      },
      refresh: async (fresh = false) => {
        const mine = ++seq;
        set({ loading: true });
        const { view, anchor, hidden } = get();
        const loaded = await load(client, panelRange(view, new Date(anchor)), hidden, fresh);
        if (mine !== seq) return;
        set({
          calendars: loaded.calendars,
          haKnown: loaded.haKnown,
          events: loaded.events,
          failed: loaded.failed,
          localFailed: !loaded.local,
          loaded: true,
          loading: false,
        });
      },
      loadUpcoming: async (fresh = false) => {
        const mine = ++upSeq;
        const start = startOfDay(new Date());
        const loaded = await load(
          client,
          { start, end: addDays(start, UPCOMING_DAYS) },
          get().hidden.length ? get().hidden : prefs.readHidden(),
          fresh,
        );
        if (mine !== upSeq) return;
        set({ upcoming: loaded.events, calendars: loaded.calendars, haKnown: loaded.haKnown });
      },
      add: async (calendar, input) => {
        try {
          if (calendar === LOCAL_CALENDAR) await client.addLocal(input);
          else
            await states.callService({
              domain: 'calendar',
              service: 'create_event',
              entity_id: calendar,
              data: createEventData(input),
            });
        } catch (e) {
          return e instanceof CalendarRefusal ? e.message : plainError(errorMessage(e), SAY);
        }
        if (get().hidden.includes(calendar))
          get().toggleCalendar(calendar); // a new event on a hidden calendar would not show: show it
        else setTimeout(() => void reload(), calendar === LOCAL_CALENDAR ? 0 : 700); // HA stores a new event a moment after the call
        return null;
      },
      remove: async (ev, scope) => {
        try {
          if (ev.calendar === LOCAL_CALENDAR) {
            if (!ev.uid) return SAY;
            await client.removeLocal(ev.uid);
          } else {
            const body = deleteBody(ev, scope);
            if (!body) return 'That event cannot be deleted from here.';
            await client.removeHa(body);
          }
        } catch (e) {
          return e instanceof CalendarRefusal ? e.message : SAY;
        }
        await reload();
        return null;
      },
    };
  });

  // Another home on screen: its calendars and events are not this home's. (The dashboard's own calendar is the same for every home; it is simply read again with the rest.)
  onHomeChange(() => {
    seq++; // an answer still on its way is from the old home
    upSeq++;
    store.setState({
      calendars: [],
      events: [],
      upcoming: [],
      failed: [],
      loaded: false,
      loading: false,
      haKnown: true,
    });
    void store.getState().loadUpcoming(true);
    if (store.getState().open) void store.getState().refresh(true);
  });
  return store;
};

export const useCalendar = createCalendarStore(
  getInjection<ICalendarClient>(CALENDAR_TYPES.Client),
  getInjection<ICalendarPreferencesRepository>(CALENDAR_TYPES.Preferences),
  getInjection<IHaStatesRepository>(DEVICES_TYPES.StatesRepository),
);
