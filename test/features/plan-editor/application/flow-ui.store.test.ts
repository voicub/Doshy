import { beforeEach, describe, expect, it } from 'vitest';
import { useFlowUi } from '@/features/plan-editor/application/flow-ui.store';

const get = () => useFlowUi.getState();

describe('Connect tool state', () => {
  beforeEach(() => useFlowUi.setState(useFlowUi.getInitialState(), true));

  it('starts closed with no line in progress', () => {
    expect(get()).toMatchObject({ on: false, from: null, to: null, flow: null });
  });

  it('picks the two ends in turn: first click starts, second ends', () => {
    get().setOn(true);
    get().pick('a');
    expect(get()).toMatchObject({ from: 'a', to: null });
    get().pick('b');
    expect(get()).toMatchObject({ from: 'a', to: 'b' });
  });

  it('clicking the start again starts over', () => {
    get().pick('a');
    get().pick('a');
    expect(get()).toMatchObject({ from: null, to: null });
  });

  it('a third click begins a new line from that item', () => {
    get().pick('a');
    get().pick('b');
    get().pick('c');
    expect(get()).toMatchObject({ from: 'c', to: null, flow: null });
  });

  it('switching the tool clears the draft and the chosen line', () => {
    get().selectFlow('f1');
    get().pick('a');
    get().setOn(false);
    expect(get()).toMatchObject({ on: false, from: null, to: null, flow: null });
  });

  it('selecting a line opens the tool and drops the draft; clearing it keeps the tool as it was', () => {
    get().pick('a');
    get().selectFlow('f1');
    expect(get()).toMatchObject({ on: true, flow: 'f1', from: null, to: null });
    get().selectFlow(null);
    expect(get()).toMatchObject({ on: true, flow: null });
  });

  it('resetDraft forgets both ends only', () => {
    get().selectFlow('f1');
    useFlowUi.setState({ from: 'a', to: 'b' });
    get().resetDraft();
    expect(get()).toMatchObject({ from: null, to: null, flow: 'f1' });
  });
});
