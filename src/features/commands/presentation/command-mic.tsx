'use client';
import { MicrophoneIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/assist/domain/assist.module';
import { ASSIST_TYPES } from '@/features/assist/domain/assist.types';
import type { IVoiceService } from '@/features/assist/domain/voice.service.interface';

let voiceService: IVoiceService | undefined;
const voiceOf = () => (voiceService ??= getInjection<IVoiceService>(ASSIST_TYPES.Voice));

/** The microphone button (only where the browser can listen on this device): fills the box with what was heard. */
export function Mic({ onText }: { onText: (text: string) => void }) {
  const [stop, setStop] = useState<(() => void) | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [can, setCan] = useState(false);
  const voice = voiceOf();
  useEffect(() => setCan(voice.available()), [voice]);
  useEffect(() => () => stop?.(), [stop]);
  if (!can) return null;
  const toggle = () => {
    if (stop) return stop();
    setProblem(null);
    const stopper = voice.listen(onText, (p) => {
      setStop(null);
      if (p) setProblem(p);
    });
    setStop(stopper ? () => stopper : null);
  };
  return (
    <>
      <button
        type="button"
        className={`icon-btn cbx-mic ${stop ? 'on' : ''}`}
        aria-pressed={!!stop}
        aria-label={stop ? 'Stop listening' : 'Speak a command'}
        onClick={toggle}
      >
        <MicrophoneIcon size={16} weight={stop ? 'fill' : 'regular'} />
      </button>
      {problem && (
        <span className="sr-only" role="alert">
          {problem}
        </span>
      )}
    </>
  );
}
