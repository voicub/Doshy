import { FakeBase } from '@test/support/fake-base';
import type { ICalendarPreferencesRepository } from '@/features/calendar/domain/calendar-preferences.repository.interface';
import type { CalView } from '@/features/calendar/domain/calendar.utils';

/** What the device remembers, in memory. `card` is null to play a storage that cannot be read. */
export class FakeCalendarPreferencesRepository
  extends FakeBase<keyof ICalendarPreferencesRepository>
  implements ICalendarPreferencesRepository
{
  hidden: string[] = [];
  view: CalView = 'month';
  card: boolean | null = true;

  readHidden(): string[] {
    this.record('readHidden', []);
    return this.hidden;
  }

  writeHidden(ids: string[]): void {
    this.record('writeHidden', [ids]);
    this.hidden = ids;
  }

  readView(): CalView {
    this.record('readView', []);
    return this.view;
  }

  writeView(view: CalView): void {
    this.record('writeView', [view]);
    this.view = view;
  }

  readCard(): boolean | null {
    this.record('readCard', []);
    return this.card;
  }

  writeCard(on: boolean): void {
    this.record('writeCard', [on]);
    this.card = on;
  }
}
