import { describe, expect, it } from 'vitest';
import type { Cmd } from '@/features/commands/domain/command.model';
import { pushRecent, startRows } from '@/features/commands/domain/command-start.utils';

const cmd = (id: string, group: Cmd['group'] = 'Actions'): Cmd => ({
  id,
  group,
  label: id,
  hay: id,
  run: () => undefined,
});
const rooms = ['a', 'b', 'c', 'd', 'e', 'f'].map((r) => cmd(`room:${r}`, 'Rooms'));
const all = [...rooms, cmd('act:scenes'), cmd('act:graphics'), cmd('act:other')];

describe('pushRecent', () => {
  it('puts the newest first, drops a repeat and keeps five', () => {
    expect(pushRecent(['a', 'b'], 'b')).toEqual(['b', 'a']);
    expect(pushRecent(['1', '2', '3', '4', '5'], '6')).toEqual(['6', '1', '2', '3', '4']);
  });
});

describe('startRows', () => {
  it('lists Recent, then Suggested without repeats, then four rooms', () => {
    const rows = startRows(all, ['act:graphics', 'gone'], null);
    expect(rows.map((r) => `${r.group}:${r.id}`)).toEqual([
      'Recent:recent:act:graphics',
      'Suggested:sugg:act:scenes',
      'Rooms:room:a',
      'Rooms:room:b',
      'Rooms:room:c',
      'Rooms:room:d',
    ]);
  });

  it('puts the focused room first and never lists the whole palette', () => {
    const rows = startRows(all, [], 'e');
    expect(rows.filter((r) => r.group === 'Rooms')[0].id).toBe('room:e');
    expect(rows.some((r) => r.id === 'act:other')).toBe(false);
  });
});
