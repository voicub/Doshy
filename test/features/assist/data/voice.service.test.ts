import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoiceService } from '@/features/assist/data/voice.service';

type Handlers = { onresult?: (e: unknown) => void; onerror?: (e: unknown) => void; onend?: () => void };

/** A recogniser that listens on this device (it has `processLocally`), as Chromium 139+ has; `started` records its settings. */
function localRecogniser(startFails = false) {
  const made: (Handlers & { lang: string; processLocally: boolean; continuous: boolean; interimResults: boolean; stopped: boolean })[] = [];
  class Recognition {
    processLocally = false;
    lang = '';
    continuous = true;
    interimResults = false;
    stopped = false;
    constructor() {
      made.push(this);
    }
    start() {
      if (startFails) throw new Error('already started');
    }
    stop() {
      this.stopped = true;
    }
  }
  // the capability shows on the prototype, before any instance exists
  Object.defineProperty(Recognition.prototype, 'processLocally', { value: false, writable: true });
  return { Recognition, made };
}

const service = new VoiceService();
afterEach(() => vi.unstubAllGlobals());

describe('VoiceService', () => {
  it('offers the microphone only when the browser listens on this device', () => {
    vi.stubGlobal('window', {});
    expect(service.available()).toBe(false);
    vi.stubGlobal('window', { SpeechRecognition: class {} });
    expect(service.available()).toBe(false);
    vi.stubGlobal('window', { webkitSpeechRecognition: localRecogniser().Recognition });
    expect(service.available()).toBe(true);
  });

  it('is not available without a window (server render)', () => {
    expect(service.available()).toBe(false);
    expect(service.listen(() => {}, () => {})).toBeNull();
  });

  it('listens for one phrase, on this device, and reports what was heard and why it ended', () => {
    const { Recognition, made } = localRecogniser();
    vi.stubGlobal('window', { SpeechRecognition: Recognition });
    vi.stubGlobal('document', { documentElement: { lang: 'de-DE' } });
    const heard: [string, boolean][] = [];
    const ended: (string | undefined)[] = [];
    const stop = service.listen((t, f) => heard.push([t, f]), (p) => ended.push(p));
    expect(stop).not.toBeNull();
    const [rec] = made;
    expect(rec).toMatchObject({ lang: 'de-DE', continuous: false, interimResults: true, processLocally: true });
    rec.onresult?.({ results: [{ 0: { transcript: 'hello' }, isFinal: false }] });
    rec.onerror?.({ error: 'not-allowed' });
    rec.onend?.();
    expect(heard).toEqual([['hello', false]]);
    expect(ended).toEqual(['The microphone is blocked for this page.']);
    stop?.();
    expect(rec.stopped).toBe(true);
  });

  it('answers null when the recogniser cannot start', () => {
    vi.stubGlobal('window', { SpeechRecognition: localRecogniser(true).Recognition });
    vi.stubGlobal('document', { documentElement: { lang: '' } });
    expect(service.listen(() => {}, () => {})).toBeNull();
  });

  it('reads aloud, replacing what was being read, and does nothing without speech output', () => {
    const calls: string[] = [];
    class Utterance {
      constructor(public text: string) {}
    }
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    vi.stubGlobal('window', { speechSynthesis: { cancel: () => calls.push('cancel'), speak: (u: Utterance) => calls.push(`speak ${u.text}`) } });
    service.speak('Done');
    expect(calls).toEqual(['cancel', 'speak Done']);
    vi.stubGlobal('window', {});
    expect(() => service.speak('Done')).not.toThrow();
  });
});
