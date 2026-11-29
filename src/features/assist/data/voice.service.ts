'use client';
import { injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import type { IVoiceService } from '@/features/assist/domain/voice.service.interface';
import { transcript, voiceProblem } from '@/features/assist/domain/voice.utils';

/** The slice of the browser's speech recognizer that the command box uses. */
type Recognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  /** Chromium 139+: recognise on this device only, so no audio goes to a speech service. */
  processLocally: boolean;
  onresult: ((e: unknown) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognizerCtor = new () => Recognizer;

const isCtor = (v: unknown): v is RecognizerCtor =>
  typeof v === 'function' && isRecord(v.prototype) && 'processLocally' in v.prototype;

/**
 * The browser's speech recogniser, only when it can listen on this device (it says so with `processLocally`). Without that, a browser may send the audio to its
 * maker's speech service, so the microphone button is not offered at all: Doshy never sends your voice anywhere.
 */
function recogniser(): RecognizerCtor | null {
  if (typeof window === 'undefined') return null;
  const ctor: unknown = Reflect.get(window, 'SpeechRecognition') ?? Reflect.get(window, 'webkitSpeechRecognition');
  return isCtor(ctor) ? ctor : null;
}

@injectable()
export class VoiceService implements IVoiceService {
  available(): boolean {
    return recogniser() !== null;
  }

  listen(
    onText: (text: string, final: boolean) => void,
    onEnd: (problem?: string) => void,
  ): (() => void) | null {
    const Ctor = recogniser();
    if (!Ctor) return null;
    const rec = new Ctor();
    rec.lang = document.documentElement.lang || 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    rec.processLocally = true;
    let problem: string | undefined;
    rec.onresult = (e) => {
      const t = transcript(e);
      if (t) onText(t.text, t.final);
    };
    rec.onerror = (e) => {
      problem = voiceProblem(e);
    };
    rec.onend = () => onEnd(problem);
    try {
      rec.start();
    } catch {
      return null;
    }
    return () => rec.stop();
  }

  speak(text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }
}
