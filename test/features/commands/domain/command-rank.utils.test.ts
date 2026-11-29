import { describe, expect, it } from 'vitest';
import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import {
  buildCommandRows,
  rankCommands,
  score,
} from '@/features/commands/domain/command-rank.utils';
import { makePaletteContext } from './palette-context.fixture';

const cmd = (id: string, hay: string): Cmd => ({
  id,
  group: 'Actions',
  label: id,
  hay,
  run: () => undefined,
});
const ids = (rows: Cmd[]) => rows.map((r) => r.id);

describe('score', () => {
  it('lists everything for an empty query', () => {
    expect(score('  ', 'anything')).toBe(1);
  });

  it('needs every word as a substring and prefers a prefix match', () => {
    expect(score('light kit', 'Kitchen light')).toBe(2);
    expect(score('kit', 'Kitchen light')).toBe(3);
    expect(score('kit sofa', 'Kitchen light')).toBe(0);
  });

  it('falls back to an in-order character match, weaker', () => {
    expect(score('kchn', 'Kitchen')).toBe(1);
    expect(score('nhck', 'Kitchen')).toBe(0);
  });
});

describe('rankCommands', () => {
  it('keeps the palette order for equal scores and puts prefix matches first', () => {
    const all = [cmd('a', 'open the kitchen'), cmd('b', 'kitchen light'), cmd('c', 'kitchen fan')];
    expect(ids(rankCommands(all, 'kitchen'))).toEqual(['b', 'c', 'a']);
  });

  it('hides loose character matches while some row matches as a substring', () => {
    const all = [cmd('loose', 'kitchen'), cmd('exact', 'kit lamp')];
    expect(ids(rankCommands(all, 'kit'))).toEqual(['loose', 'exact']);
    expect(ids(rankCommands([cmd('only-loose', 'kitchen')], 'kchn'))).toEqual(['only-loose']);
    expect(ids(rankCommands([cmd('loose', 'kitchen'), cmd('sub', 'kc')], 'kc'))).toEqual(['sub']);
  });

  it('lists nothing when nothing matches', () => {
    expect(rankCommands([cmd('a', 'kitchen')], 'zzz')).toEqual([]);
  });
});

describe('buildCommandRows', () => {
  const provider = (
    rows: Record<number, string[]>,
    modes?: ICommandProvider['modes'],
  ): ICommandProvider => ({
    modes,
    blocks: () =>
      Object.entries(rows).map(([slot, list]) => ({
        slot: Number(slot),
        rows: list.map((id) => cmd(id, id)),
      })),
  });

  it('orders the blocks of all providers by slot, keeping each block together', () => {
    const late = provider({ 20: ['l1', 'l2'] });
    const mixed = provider({ 30: ['m3'], 10: ['m1'] });
    expect(ids(buildCommandRows([late, mixed], makePaletteContext()))).toEqual([
      'm1',
      'l1',
      'l2',
      'm3',
    ]);
  });

  it('asks only the providers that serve the palette mode', () => {
    const all = provider({ 1: ['everywhere'] });
    const cards = provider({ 2: ['card'] }, ['all', 'cards']);
    const plans = provider({ 3: ['plan'] }, ['plans']);
    const list = (mode: 'all' | 'cards' | 'plans') =>
      ids(buildCommandRows([all, cards, plans], makePaletteContext({ mode })));
    expect(list('all')).toEqual(['everywhere', 'card']);
    expect(list('cards')).toEqual(['card']);
    expect(list('plans')).toEqual(['plan']);
  });

  it('lists nothing in ask mode: the command box takes the palette body', () => {
    expect(buildCommandRows([provider({ 1: ['x'] })], makePaletteContext({ mode: 'ask' }))).toEqual(
      [],
    );
  });
});
