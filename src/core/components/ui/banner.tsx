import Notice, { type NoticeProps } from './notice';

/** The full-width strip for what needs attention now (alarm, leak, offline): a Notice in the `banner` layout, warning or critical only, with an optional "+N" count of the others waiting. */
export default function Banner({
  severity = 'critical',
  more = 0,
  ...rest
}: Omit<NoticeProps, 'severity' | 'layout'> & {
  severity?: 'warning' | 'critical';
  more?: number;
}) {
  return (
    <Notice severity={severity} layout="banner" {...rest}>
      {rest.children}
      {more > 0 ? <span className="notice-more">{`+${more} more`}</span> : null}
    </Notice>
  );
}
