import { describe, expect, it } from 'vitest';
import { transcript, voiceProblem } from '@/features/assist/domain/voice.utils';

const alt = (text: string, isFinal = true) => ({ 0: { transcript: text }, isFinal });

describe('transcript', () => {
  it('joins the parts and is final only when every part is', () => {
    expect(transcript({ results: [alt('turn on '), alt('the lights')] })).toEqual({
      text: 'turn on the lights',
      final: true,
    });
    expect(transcript({ results: [alt('turn on '), alt('the li', false)] })).toEqual({
      text: 'turn on the li',
      final: false,
    });
  });

  it('is null for anything that is not a recogniser event', () => {
    for (const e of [null, 'x', {}, { results: 5 }, { results: {} }])
      expect(transcript(e)).toBeNull();
  });

  it('skips parts without a text', () => {
    expect(transcript({ results: [null, { 0: {} }, alt('ok')] })).toEqual({
      text: 'ok',
      final: true,
    });
  });
});

describe('voiceProblem', () => {
  it('names the problems a person can fix', () => {
    expect(voiceProblem({ error: 'not-allowed' })).toBe('The microphone is blocked for this page.');
    expect(voiceProblem({ error: 'language-not-supported' })).toMatch(/no offline speech/);
  });

  it('says nothing when the person was simply silent or stopped', () => {
    expect(voiceProblem({ error: 'no-speech' })).toBeUndefined();
    expect(voiceProblem({ error: 'aborted' })).toBeUndefined();
  });

  it('says the microphone did not work for anything else', () => {
    expect(voiceProblem({ error: 'audio-capture' })).toBe('The microphone did not work.');
    expect(voiceProblem(null)).toBe('The microphone did not work.');
  });
});
