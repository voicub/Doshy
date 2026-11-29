/** The device's speech: the browser's recogniser (only when it listens on this device) and its speech output. */
export interface IVoiceService {
  /** True when the browser can listen on this device (it says so with `processLocally`); otherwise the microphone is not offered at all. */
  available(): boolean;
  /** Listens for one phrase. `onText` gets what was heard so far; `onEnd` runs when listening stops (with a plain reason when it failed). Returns a stopper, or null when voice is not available. */
  listen(
    onText: (text: string, final: boolean) => void,
    onEnd: (problem?: string) => void,
  ): (() => void) | null;
  /** Reads the text aloud, replacing what is being read; nothing when the browser cannot speak. */
  speak(text: string): void;
}
