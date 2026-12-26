import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSceneReady } from '@/features/models/application/scene-ready.store';

const gate = () => useSceneReady.getState();

describe('scene ready store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    gate().reset();
  });
  afterEach(() => {
    gate().reset();
    vi.useRealTimers();
  });

  it('starts idle, waits for the needed keys, and opens when the last one settles', () => {
    gate().begin(['m_1', 'm_2'], 12_000);
    expect(gate().phase).toBe('waiting');

    gate().settle('m_1', 'loaded');
    expect(gate().phase).toBe('waiting');
    gate().settle('m_2', 'loaded');

    expect(gate().phase).toBe('ready');
    expect(gate().end).toBe('all');
  });

  it('counts a failed model as settled: the stand-in stays and the splash does not hang', () => {
    gate().begin(['m_1', 'm_2'], 12_000);
    gate().settle('m_1', 'failed');
    gate().settle('m_2', 'loaded');

    expect(gate().phase).toBe('ready');
    expect(gate().end).toBe('all');
    expect(gate().settled).toEqual({ m_1: 'failed', m_2: 'loaded' });
  });

  it('waits for each distinct key once however often it is named', () => {
    gate().begin(['m_1', 'm_1', 'skin:look:wood'], 12_000);
    expect(gate().needed).toEqual(['m_1', 'skin:look:wood']);
    gate().settle('m_1', 'loaded');
    gate().settle('m_1', 'loaded');
    expect(gate().phase).toBe('waiting');
    gate().settle('skin:look:wood', 'loaded');
    expect(gate().phase).toBe('ready');
  });

  it('opens when the max wait runs out, whatever is still loading', () => {
    gate().begin(['m_1', 'm_2'], 12_000);
    gate().settle('m_1', 'loaded');

    vi.advanceTimersByTime(11_999);
    expect(gate().phase).toBe('waiting');
    vi.advanceTimersByTime(1);

    expect(gate().phase).toBe('ready');
    expect(gate().end).toBe('timeout');
  });

  it('uses the shorter wait it is given (cached models, an embedded card)', () => {
    gate().begin(['m_1'], 5_000);
    vi.advanceTimersByTime(5_000);
    expect(gate().end).toBe('timeout');

    gate().reset();
    gate().begin(['m_1'], 8_000);
    vi.advanceTimersByTime(7_999);
    expect(gate().phase).toBe('waiting');
    vi.advanceTimersByTime(1);
    expect(gate().end).toBe('timeout');
  });

  it('cuts the wait short when every model turns out to be kept in this browser, counting from the start, and never makes it longer', () => {
    gate().begin(['m_1'], 12_000);
    vi.advanceTimersByTime(3_000);

    gate().shorten(12_000); // longer: ignored
    gate().shorten(5_000);
    vi.advanceTimersByTime(1_999);
    expect(gate().phase).toBe('waiting');
    vi.advanceTimersByTime(1);
    expect(gate().end).toBe('timeout');
  });

  it('opens at once when the shortened wait has already passed', () => {
    gate().begin(['m_1'], 12_000);
    vi.advanceTimersByTime(6_000);
    gate().shorten(5_000);
    vi.advanceTimersByTime(0);
    expect(gate().end).toBe('timeout');
  });

  it('ignores a model that settles after the gate opened, and stops the timer when it opens early', () => {
    gate().begin(['m_1'], 12_000);
    gate().settle('m_1', 'loaded');
    vi.advanceTimersByTime(20_000);
    expect(gate().end).toBe('all'); // the timeout never replaced the reason

    gate().settle('m_1', 'failed');
    expect(gate().settled.m_1).toBe('loaded');
  });

  it('opens at once when the plan needs no model', () => {
    gate().begin([], 12_000);
    expect(gate().phase).toBe('ready');
    expect(gate().end).toBe('none');
  });

  it('is one pass per page start: a later begin does nothing, so a plan switch never brings the splash back', () => {
    gate().begin(['m_1'], 12_000);
    gate().settle('m_1', 'loaded');
    gate().begin(['m_2'], 12_000);

    expect(gate().phase).toBe('ready');
    expect(gate().needed).toEqual(['m_1']);
  });

  it('ignores a key nobody asked for', () => {
    gate().begin(['m_1'], 12_000);
    gate().settle('other', 'loaded');
    expect(gate().settled).toEqual({});
  });

  it('can be released before it began when the plan never arrives, and not after', () => {
    gate().skipIfIdle();
    expect(gate().phase).toBe('ready');
    expect(gate().end).toBe('skipped');

    gate().reset();
    gate().begin(['m_1'], 12_000);
    gate().skipIfIdle();
    expect(gate().phase).toBe('waiting');
  });

  it('counts the frames drawn', () => {
    gate().noteFrame();
    gate().noteFrame();
    expect(gate().frames).toBe(2);
  });
});
