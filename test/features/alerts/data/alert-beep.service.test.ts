import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertBeepService } from '@/features/alerts/data/alert-beep.service';

type Listener = (e: Event) => void;
let listeners: Map<string, Listener>;
let tones: number[];
let contexts: number;

class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  constructor() {
    contexts++;
  }
  resume() {
    return Promise.resolve();
  }
  createGain() {
    const node = {
      gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined },
      connect: () => ({ connect: () => undefined }),
    };
    return node;
  }
  createOscillator() {
    const osc = {
      frequency: { value: 0 },
      connect: () => ({ connect: () => undefined }),
      start: () => tones.push(osc.frequency.value),
      stop: () => undefined,
    };
    return osc;
  }
}

beforeEach(() => {
  listeners = new Map();
  tones = [];
  contexts = 0;
  vi.stubGlobal('window', {
    addEventListener: (type: string, fn: Listener) => void listeners.set(type, fn),
    removeEventListener: (type: string) => void listeners.delete(type),
  });
  vi.stubGlobal('AudioContext', FakeAudioContext);
});
afterEach(() => vi.unstubAllGlobals());

describe('AlertBeepService', () => {
  it('stays silent until the page has been touched', () => {
    const beep = new AlertBeepService();
    beep.watchForGesture();
    beep.play();
    expect(tones).toEqual([]);
    expect(contexts).toBe(0);
  });

  it('plays two tones after a real gesture and reuses one audio context', () => {
    const beep = new AlertBeepService();
    beep.watchForGesture();
    listeners.get('pointerdown')?.(new Event('pointerdown'));
    beep.play();
    beep.play();
    expect(tones).toEqual([880, 660, 880, 660]);
    expect(contexts).toBe(1);
  });

  it('stops listening when told to', () => {
    const stop = new AlertBeepService().watchForGesture();
    expect([...listeners.keys()].sort()).toEqual(['keydown', 'pointerdown']);
    stop();
    expect(listeners.size).toBe(0);
  });

  it('never throws when there is no audio device', () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('no audio');
        }
      },
    );
    const beep = new AlertBeepService();
    beep.watchForGesture();
    listeners.get('keydown')?.(new Event('keydown'));
    expect(() => beep.play()).not.toThrow();
  });
});
