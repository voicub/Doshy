import { describe, expect, it } from 'vitest';
import { firstRun, type FirstRunFacts } from '@/app/_shell/first-run.utils';

const facts = (over: Partial<FirstRunFacts> = {}): FirstRunFacts => ({
  loaded: true,
  connected: false,
  devicesLinked: false,
  roomsMapped: false,
  themeChosen: false,
  dismissed: false,
  ...over,
});

describe('firstRun', () => {
  it('lists the four steps in the order a person takes them', () => {
    expect(firstRun(facts()).steps.map((s) => s.id)).toEqual([
      'connect',
      'devices',
      'room',
      'theme',
    ]);
  });

  it('counts the steps done and points at the first open one', () => {
    const run = firstRun(facts({ connected: true, themeChosen: true }));
    expect(run.done).toBe(2);
    expect(run.next?.id).toBe('devices');
  });

  it('is shown on a new twin once the first poll has answered, not before', () => {
    expect(firstRun(facts()).show).toBe(true);
    expect(firstRun(facts({ loaded: false })).show).toBe(false);
  });

  it('stays closed once the person closed it', () => {
    expect(firstRun(facts({ dismissed: true })).show).toBe(false);
  });

  it('goes away by itself when the twin has a connection, a linked device and a mapped room', () => {
    const twin = { connected: true, devicesLinked: true, roomsMapped: true };
    expect(firstRun(facts(twin)).show).toBe(false);
    expect(firstRun(facts({ ...twin, roomsMapped: false })).show).toBe(true);
  });

  it('does not keep itself up for the theme alone', () => {
    const run = firstRun(
      facts({ connected: true, devicesLinked: true, roomsMapped: true, themeChosen: false }),
    );
    expect(run.show).toBe(false);
    expect(run.next?.id).toBe('theme');
  });

  it('says why Home Assistant is not connected when asked to', () => {
    expect(firstRun(facts(), 'Doshy cannot reach Home Assistant.').steps[0].hint).toBe(
      'Doshy cannot reach Home Assistant.',
    );
    expect(firstRun(facts()).steps[0].hint).toContain('Plans, Homes');
  });
});
