import { describe, expect, it } from 'vitest';
import type { SceneRun } from '@/features/scenes/application/scenes-run.store';
import {
  sceneRunProblems,
  sceneRunTitle,
} from '@/features/scenes/presentation/scene-run-text.utils';

const run = (over: Partial<SceneRun> = {}): SceneRun => ({
  id: 1,
  name: 'Movie night',
  command: false,
  phase: 'done',
  problems: [],
  before: {},
  restoring: false,
  restored: false,
  ...over,
});

describe('sceneRunTitle', () => {
  it('words a scene in quotes and a typed command as an action', () => {
    expect(sceneRunTitle(run())).toBe('"Movie night" is on');
    expect(sceneRunTitle(run({ command: true, name: 'Lights off' }))).toBe('Done: Lights off');
  });

  it('says what is happening or went wrong', () => {
    expect(sceneRunTitle(run({ phase: 'running' }))).toBe('Running "Movie night"...');
    expect(sceneRunTitle(run({ phase: 'running', restoring: true }))).toBe(
      'Putting things back...',
    );
    expect(sceneRunTitle(run({ phase: 'partial' }))).toBe(
      '"Movie night" ran, but some devices did not answer',
    );
    expect(sceneRunTitle(run({ phase: 'failed' }))).toBe('"Movie night" did not run');
    expect(sceneRunTitle(run({ restored: true }))).toBe('Restored what "Movie night" changed');
  });
});

describe('sceneRunProblems', () => {
  it('lists at most four devices and counts the rest', () => {
    const problems = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(sceneRunProblems(run({ problems }))).toEqual(['a', 'b', 'c', 'd', 'and 2 more']);
    expect(sceneRunProblems(run({ problems: ['a'] }))).toEqual(['a']);
  });
});

describe('sceneRunProblems wording', () => {
  it('keeps a device line and turns a whole-run failure into a sentence', () => {
    expect(
      sceneRunProblems(run({ problems: ['Kitchen light: no answer', 'Failed to fetch'] })),
    ).toEqual(['Kitchen light: no answer', 'Doshy cannot reach Home Assistant.']);
  });
});
