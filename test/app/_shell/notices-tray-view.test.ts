import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import NoticesTrayView, { type TrayViewProps } from '@/app/_shell/notices-tray-view';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';

const n = (id: string, over: Partial<TrayNotice> = {}): TrayNotice => ({
  id,
  severity: 'info',
  title: `Title ${id}`,
  ...over,
});
const view = (over: Partial<TrayViewProps> = {}) =>
  renderToStaticMarkup(
    createElement(NoticesTrayView, {
      top: null,
      rest: [],
      listOpen: false,
      onToggleList: () => {},
      dismissOf: (x: TrayNotice) => x.onDismiss,
      ...over,
    }),
  );
const count = (html: string, part: string) => html.split(part).length - 1;

describe('NoticesTrayView', () => {
  it('draws one notice row with its title, text and a button per action', () => {
    const html = view({
      top: n('a', {
        severity: 'warning',
        text: 'The office window is open',
        actions: [
          { label: 'Snooze', onClick: () => {} },
          { label: 'Details', onClick: () => {} },
        ],
      }),
    });
    expect(count(html, 'class="notice ')).toBe(1);
    expect(html).toContain('Title a');
    expect(html).toContain('The office window is open');
    expect(html).toContain('>Snooze<');
    expect(html).toContain('>Details<');
    expect(html).not.toContain('ntr-chip');
  });

  it('draws a critical notice as the banner with role alert, the rest as status', () => {
    const critical = view({ top: n('leak', { severity: 'critical' }) });
    expect(critical).toContain('notice-banner');
    expect(critical).toContain('role="alert"');
    const calm = view({ top: n('sync') });
    expect(calm).toContain('role="status"');
    expect(calm).not.toContain('role="alert"');
  });

  it('shows the others as a count chip and keeps their rows out of the page until it is opened', () => {
    const rest = [n('b'), n('c')];
    const closed = view({ top: n('a'), rest });
    expect(closed).toContain('>+2<');
    expect(closed).toContain('aria-expanded="false"');
    expect(closed).toContain('aria-label="2 more notices, show"');
    expect(count(closed, 'class="notice ')).toBe(1);
    const open = view({ top: n('a'), rest, listOpen: true });
    expect(open).toContain('aria-expanded="true"');
    expect(count(open, 'class="notice ')).toBe(3);
    expect(open).toContain('id="ntr-list"');
  });

  it('says "3 notices" on the chip alone when only quiet ones wait', () => {
    const html = view({ rest: [n('a', { quiet: true }), n('b'), n('c')] });
    expect(count(html, 'class="notice ')).toBe(0);
    expect(html).toContain('>3 notices<');
    expect(html).toContain('data-chip-only');
  });

  it('draws the body of the shown notice under its row', () => {
    const html = view({
      top: n('first-run', { body: createElement('ol', { className: 'ntr-steps' }) }),
    });
    expect(html).toContain('class="ntr-body"');
    expect(html).toContain('ntr-steps');
  });

  it('gives a notice a close button only when it has a way to close', () => {
    const closable = view({ top: n('a', { onDismiss: () => {}, dismissLabel: 'Hide it' }) });
    expect(closable).toContain('aria-label="Hide it"');
    expect(view({ top: n('a') })).not.toContain('notice-x');
  });

  it('keeps the shown row as the only live region: the opened list is not announced again', () => {
    const rest = [n('b', { severity: 'critical' }), n('c', { severity: 'warning' })];
    const html = view({ top: n('a', { severity: 'critical' }), rest, listOpen: true });
    expect(count(html, 'role="alert"')).toBe(1);
    expect(count(html, 'role="status"')).toBe(0);
    const list = html.slice(html.indexOf('id="ntr-list"'));
    expect(list).not.toContain('role=');
  });
});
