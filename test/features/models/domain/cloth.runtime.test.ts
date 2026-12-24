import { afterEach, describe, expect, it } from 'vitest';
import { dropAwake, turnToSimulate } from '@/features/models/domain/cloth.runtime';

// The registry is module state shared by every curtain of the scene, so each test uses its own ids and a frame clock that only moves forward.
let frame = 0;
const nextFrame = () => ++frame;
const ids = new Set<string>();
const turn = (id: string, wants: boolean, dist: number, max: number) => {
  ids.add(id);
  return turnToSimulate(id, wants, dist, frame, max);
};

afterEach(() => {
  for (const id of ids) dropAwake(id);
  ids.clear();
});

describe('which model curtains simulate', () => {
  it('a lone curtain that wants to simulate gets its turn from the second frame on and keeps it', () => {
    nextFrame();
    expect(turn('solo', true, 3, 2)).toBe(false); // the answer is made from the asks of the frame before
    nextFrame();
    expect(turn('solo', true, 3, 2)).toBe(true);
    nextFrame();
    expect(turn('solo', true, 3, 2)).toBe(true);
  });

  it('a curtain that wants to but is not yet allowed keeps its place in the queue (it is not dropped on the first no)', () => {
    nextFrame();
    turn('near', true, 1, 1);
    turn('far', true, 5, 1);
    nextFrame();
    expect(turn('near', true, 1, 1)).toBe(true);
    expect(turn('far', true, 5, 1)).toBe(false);
    nextFrame();
    expect(turn('near', true, 1, 1)).toBe(true);
    expect(turn('far', true, 5, 1)).toBe(false);
    // the near one stops wanting (off screen) and gives its place up: the far one, which never stopped asking, takes it at once
    nextFrame();
    expect(turn('near', false, 1, 1)).toBe(false);
    expect(turn('far', true, 5, 1)).toBe(true);
  });

  it('a curtain that does not want to simulate never does, and gives its place up at once', () => {
    nextFrame();
    turn('shy', true, 1, 2);
    nextFrame();
    expect(turn('shy', true, 1, 2)).toBe(true);
    expect(turn('shy', false, 1, 2)).toBe(false);
    nextFrame();
    expect(turn('shy', true, 1, 2)).toBe(false); // it has to ask again
  });

  it('no curtain is allowed on a tier that allows none', () => {
    nextFrame();
    turn('eco', true, 1, 0);
    nextFrame();
    expect(turn('eco', true, 1, 0)).toBe(false);
  });
});
