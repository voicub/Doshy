import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Notification } from '@/features/alerts/domain/notification.model';
import {
  BOARD_TICK_MS,
  remindDue,
  watchClock,
  type ClockDocument,
  type ReminderInbox,
} from '@/features/maintenance/application/maintenance-reminder.service';
import {
  buildBoard,
  type Board,
  type Reminded,
} from '@/features/maintenance/domain/maintenance-board.utils';
import { addTask } from '@/features/maintenance/domain/maintenance.utils';
import { FakeMaintenanceReminderRepository } from '@test/features/maintenance/data/maintenance-reminder.local.repository.fake';
import {
  NOW,
  TODAY,
  makePlan,
  makeTask,
} from '@test/features/maintenance/domain/maintenance.fixture';

class FakeDocument extends EventTarget {
  hidden = false;
}

describe('watchClock', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('ticks every minute', () => {
    const doc = new FakeDocument();
    const onTick = vi.fn();
    watchClock(onTick, doc as unknown as ClockDocument);
    vi.advanceTimersByTime(BOARD_TICK_MS - 1);
    expect(onTick).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onTick).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(BOARD_TICK_MS * 2);
    expect(onTick).toHaveBeenCalledTimes(3);
  });

  it('is a minute long', () => {
    expect(BOARD_TICK_MS).toBe(60_000);
  });

  it('skips the tick of a hidden tab and ticks again when it becomes visible', () => {
    const doc = new FakeDocument();
    const onTick = vi.fn();
    watchClock(onTick, doc as unknown as ClockDocument);
    doc.hidden = true;
    vi.advanceTimersByTime(BOARD_TICK_MS * 3);
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(onTick).not.toHaveBeenCalled();
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(onTick).toHaveBeenCalledTimes(1);
  });

  it('stops its timer and its listener', () => {
    const doc = new FakeDocument();
    const onTick = vi.fn();
    const stop = watchClock(onTick, doc as unknown as ClockDocument);
    stop();
    vi.advanceTimersByTime(BOARD_TICK_MS * 5);
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(onTick).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('remindDue', () => {
  const dueBoard = (...ids: string[]): Board =>
    buildBoard({
      plan: ids.reduce(
        (plan, id) => addTask(plan, makeTask({ id, name: id, due: '2026-03-01' })),
        makePlan(),
      ),
      states: {},
      now: NOW,
      today: TODAY,
    });
  const run = (board: Board, today = TODAY, planId = 5) => ({ planId, board, today, now: NOW });

  function setup(toast: Notification | null = null) {
    const repository = new FakeMaintenanceReminderRepository();
    const memories = new Map<number, Reminded>();
    const posted: Notification[] = [];
    const inbox: ReminderInbox = { hasToast: () => toast !== null, post: (n) => posted.push(n) };
    return { repository, memories, posted, inbox };
  }

  it('posts one toast for what is due, with an id of the plan and the day and the time of the run', () => {
    const { repository, memories, posted, inbox } = setup();
    remindDue(repository, memories, inbox, run(dueBoard('a', 'b')));
    expect(posted).toEqual([
      {
        id: 'maintenance:5:2026-03-10',
        title: 'Maintenance',
        message: '2 things need attention: a, b.',
        created_at: new Date(NOW).toISOString(),
      },
    ]);
  });

  it('remembers what was due, in memory and in the repository', () => {
    const { repository, memories, inbox } = setup();
    remindDue(repository, memories, inbox, run(dueBoard('a')));
    expect(memories.get(5)).toEqual({ day: TODAY, ids: ['a'] });
    expect(repository.callsTo('write').map((c) => c.args)).toEqual([
      [5, { day: TODAY, ids: ['a'] }],
    ]);
  });

  it('is quiet when it runs again the same day, even for a new job', () => {
    const { repository, memories, posted, inbox } = setup();
    remindDue(repository, memories, inbox, run(dueBoard('a')));
    remindDue(repository, memories, inbox, run(dueBoard('a', 'b')));
    expect(posted).toHaveLength(1);
  });

  it('speaks again the next day for a job that became due, not for one already told about', () => {
    const { repository, memories, posted, inbox } = setup();
    remindDue(repository, memories, inbox, run(dueBoard('a')));
    remindDue(repository, memories, inbox, run(dueBoard('a'), '2026-03-11'));
    expect(posted).toHaveLength(1);
    remindDue(repository, memories, inbox, run(dueBoard('a', 'b'), '2026-03-12'));
    expect(posted).toHaveLength(2);
    expect(posted[1].id).toBe('maintenance:5:2026-03-12');
  });

  it('reads the repository once and then trusts its memory for the visit', () => {
    const { repository, memories, inbox } = setup();
    remindDue(repository, memories, inbox, run(dueBoard('a')));
    remindDue(repository, memories, inbox, run(dueBoard('a')));
    expect(repository.callsTo('read')).toHaveLength(1);
  });

  it('knows from the repository what an earlier visit told, so a reload does not repeat it', () => {
    const { memories, posted, inbox } = setup();
    const repository = new FakeMaintenanceReminderRepository({ 5: { day: TODAY, ids: ['a'] } });
    remindDue(repository, memories, inbox, run(dueBoard('a', 'b')));
    expect(posted).toEqual([]);
  });

  it('keeps plans apart', () => {
    const { repository, memories, posted, inbox } = setup();
    remindDue(repository, memories, inbox, run(dueBoard('a'), TODAY, 5));
    remindDue(repository, memories, inbox, run(dueBoard('a'), TODAY, 6));
    expect(posted.map((n) => n.id)).toEqual([
      'maintenance:5:2026-03-10',
      'maintenance:6:2026-03-10',
    ]);
  });

  it('leaves another toast its turn and remembers nothing, so the next minute tries again', () => {
    const busy = setup({ id: 'x', title: 'Other', message: 'm', created_at: '' });
    remindDue(busy.repository, busy.memories, busy.inbox, run(dueBoard('a')));
    expect(busy.posted).toEqual([]);
    expect(busy.memories.size).toBe(0);
    expect(busy.repository.calls).toEqual([]);
    const free = setup();
    remindDue(free.repository, free.memories, free.inbox, run(dueBoard('a')));
    expect(free.posted).toHaveLength(1);
  });

  it('counts only what is due now, not what is soon', () => {
    const { repository, memories, posted, inbox } = setup();
    const board = buildBoard({
      plan: addTask(makePlan(), makeTask({ id: 'later', due: '2026-03-12' })),
      states: {},
      now: NOW,
      today: TODAY,
    });
    remindDue(repository, memories, inbox, run(board));
    expect(posted).toEqual([]);
    expect(memories.get(5)).toEqual({ day: undefined, ids: [] });
  });
});
