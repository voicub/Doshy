import type { CalView } from './calendar.utils';

/** What this device remembers about the calendar. Private mode (storage refused) just forgets. */
export interface ICalendarPreferencesRepository {
  readHidden(): string[];
  writeHidden(ids: string[]): void;
  readView(): CalView;
  writeView(view: CalView): void;
  /** Whether the glanceable card shows; null when it cannot be read (the caller keeps what it has). */
  readCard(): boolean | null;
  writeCard(on: boolean): void;
}
