import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Banner from '@/core/components/ui/banner';
import EmptyState from '@/core/components/ui/empty-state';
import ErrorState from '@/core/components/ui/error-state';
import Notice, { noticeRole } from '@/core/components/ui/notice';
import Skeleton from '@/core/components/ui/skeleton';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe('Notice', () => {
  it('uses role=alert only for critical and role=status for the rest', () => {
    expect(noticeRole('critical')).toBe('alert');
    for (const s of ['info', 'success', 'warning'] as const) expect(noticeRole(s)).toBe('status');
    expect(html(createElement(Notice, { severity: 'critical', title: 'Leak' }))).toContain(
      'role="alert"',
    );
    const info = html(createElement(Notice, { title: 'Synced' }));
    expect(info).toContain('role="status"');
    expect(info).not.toContain('role="alert"');
  });

  it('is no live region when it is only listed (live is false)', () => {
    const out = html(createElement(Notice, { severity: 'critical', title: 'Leak', live: false }));
    expect(out).not.toContain('role=');
  });

  it('shows the title, the text, one button per action and a named dismiss button', () => {
    const out = html(
      createElement(
        Notice,
        {
          severity: 'warning',
          title: 'Window open',
          actions: [
            { label: 'Snooze', onClick: () => {} },
            { label: 'Details', onClick: () => {} },
          ],
          onDismiss: () => {},
          dismissLabel: 'Dismiss the window notice',
        },
        'Bedroom, 12 min',
      ),
    );
    expect(out).toContain('Window open');
    expect(out).toContain('Bedroom, 12 min');
    expect(out).toContain('>Snooze<');
    expect(out).toContain('>Details<');
    expect(out).toContain('aria-label="Dismiss the window notice"');
    expect(out).toContain('notice-warning');
  });

  it('has no dismiss button and no text row unless asked', () => {
    const out = html(createElement(Notice, { title: 'Synced' }));
    expect(out).not.toContain('notice-x');
    expect(out).not.toContain('notice-text');
  });

  it('draws an icon for every severity, so the colour is never the only signal', () => {
    for (const s of ['info', 'success', 'warning', 'critical'] as const)
      expect(html(createElement(Notice, { severity: s, title: 't' }))).toContain('<svg');
  });

  it('names the severity in words on a row, and not on a banner', () => {
    const words = { info: 'Notice', success: 'Done', warning: 'Warning', critical: 'Critical' };
    for (const [s, w] of Object.entries(words))
      expect(
        html(createElement(Notice, { severity: s as keyof typeof words, title: 't' })),
      ).toContain(`<span class="notice-kind">${w}</span>`);
    expect(html(createElement(Notice, { title: 't', layout: 'banner' }))).not.toContain(
      'notice-kind',
    );
  });
});

describe('Banner', () => {
  it('is a critical Notice in the banner layout with a count of the others', () => {
    const out = html(createElement(Banner, { title: 'Smoke in the kitchen', more: 2 }));
    expect(out).toContain('notice-banner');
    expect(out).toContain('notice-critical');
    expect(out).toContain('role="alert"');
    expect(out).toContain('+2 more');
  });

  it('omits the count when nothing else is waiting', () => {
    expect(html(createElement(Banner, { title: 'Offline', severity: 'warning' }))).not.toContain(
      'more',
    );
  });
});

describe('Skeleton', () => {
  it('is one named status region with aria-hidden bars', () => {
    const out = html(createElement(Skeleton, { label: 'Loading rooms', lines: 4 }));
    expect(out).toContain('role="status"');
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('aria-label="Loading rooms"');
    expect(out.match(/skeleton-bar/g)).toHaveLength(4);
    expect(out.match(/aria-hidden/g)).toHaveLength(4);
  });

  it('draws no bars for a block or a circle and always at least one for lines', () => {
    expect(html(createElement(Skeleton, { shape: 'block' }))).not.toContain('skeleton-bar');
    expect(html(createElement(Skeleton, { lines: 0 })).match(/skeleton-bar/g)).toHaveLength(1);
  });
});

describe('EmptyState', () => {
  it('shows the title, the cause and the one action', () => {
    const out = html(
      createElement(EmptyState, {
        title: 'No scenes yet',
        text: 'Scenes you create in Home Assistant show up here.',
        action: createElement('button', { className: 'btn' }, 'Open Link'),
      }),
    );
    expect(out).toContain('No scenes yet');
    expect(out).toContain('Scenes you create in Home Assistant show up here.');
    expect(out).toContain('Open Link');
  });
});

describe('ErrorState', () => {
  const base = { text: 'The history service did not answer.' };

  it('is an alert with a plain sentence and a Retry button', () => {
    const out = html(createElement(ErrorState, { ...base, onRetry: () => {} }));
    expect(out).toContain('role="alert"');
    expect(out).toContain('The history service did not answer.');
    expect(out).toContain('Try again');
  });

  it('keeps the raw message under a closed Details disclosure and never in the sentence', () => {
    const out = html(
      createElement(ErrorState, {
        ...base,
        details: 'TypeError: x is undefined',
        still: 'Live data still works.',
      }),
    );
    expect(out).toMatch(
      /<details[^>]*><summary>Details<\/summary><pre>TypeError: x is undefined<\/pre>/,
    );
    expect(out).not.toContain('<details open');
    expect(out).toContain('Live data still works.');
  });

  it('has no Retry button without a handler and no Details without a message', () => {
    const out = html(createElement(ErrorState, base));
    expect(out).not.toContain('state-retry');
    expect(out).not.toContain('<details');
  });
});
