import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/time-machine/domain/time-machine.module';
import { EventsHttpRepository } from '@/features/time-machine/data/events.http.repository';
import { SeriesHttpRepository } from '@/features/time-machine/data/series.http.repository';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

describe('time machine browser module', () => {
  it('resolves the repositories to their http implementations', () => {
    expect(getInjection<unknown>(TIME_MACHINE_TYPES.SeriesRepository)).toBeInstanceOf(
      SeriesHttpRepository,
    );
    expect(getInjection<unknown>(TIME_MACHINE_TYPES.EventsRepository)).toBeInstanceOf(
      EventsHttpRepository,
    );
  });
});
