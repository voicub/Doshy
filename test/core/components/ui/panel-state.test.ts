import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import PanelLoading from '@/core/components/ui/panel-loading';
import PanelState from '@/core/components/ui/panel-state';

const html = (props: Parameters<typeof PanelState>[0]) =>
  renderToStaticMarkup(createElement(PanelState, props, createElement('p', null, 'the body')));

describe('PanelState', () => {
  it('shows a named skeleton while loading, and not the body', () => {
    const out = html({ loading: true, label: 'Loading scenes' });
    expect(out).toContain('aria-label="Loading scenes"');
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain('the body');
  });

  it('shows the error before the empty state and the body', () => {
    const out = html({ error: 'fetch failed', empty: true, onRetry: vi.fn() });
    expect(out).toContain('role="alert"');
    expect(out).toContain('Try again');
    expect(out).not.toContain('the body');
    expect(out).not.toContain('Nothing here yet');
  });

  it('turns a runtime message into a sentence and keeps the raw text under Details only', () => {
    const out = html({ error: 'fetch failed' });
    expect(out).toContain('Doshy cannot reach Home Assistant.');
    const [visible, details] = out.split('<details');
    expect(visible).not.toContain('fetch failed');
    expect(details).toContain('fetch failed');
  });

  it('never prints a raw message it cannot read: the fallback sentence shows instead', () => {
    const out = html({ error: 'TypeError: x is undefined' });
    expect(out.split('<details')[0]).toContain('Something went wrong.');
    expect(out.split('<details')[0]).not.toContain('TypeError');
  });

  it('uses the sentence the caller wrote and shows no Details when there is no raw text', () => {
    const out = html({ error: true, errorText: 'The scenes could not be loaded.' });
    expect(out).toContain('The scenes could not be loaded.');
    expect(out).not.toContain('<details');
  });

  it('shows the empty state with its cause and action, then the body when there is something', () => {
    const empty = html({ empty: true, emptyTitle: 'No scenes yet', emptyText: 'Make one.' });
    expect(empty).toContain('No scenes yet');
    expect(empty).toContain('Make one.');
    expect(html({})).toContain('the body');
  });
});

describe('PanelLoading', () => {
  it('is a framed placeholder with the panel title and a named skeleton', () => {
    const out = renderToStaticMarkup(createElement(PanelLoading, { title: 'Scenes' }));
    expect(out).toContain('Scenes');
    expect(out).toContain('aria-label="Loading scenes"');
    expect(out).toContain('data-side="left"');
    expect(
      renderToStaticMarkup(createElement(PanelLoading, { title: 'Statistics', side: 'right' })),
    ).toContain('data-side="right"');
  });
});
