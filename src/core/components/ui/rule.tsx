/**
 * A divider with a little character (`.rule`, src/app/refined.css): `diamond` (default) or `dot` in the middle of a hairline, `double` for an engraved pair of lines, `plain` for the hairline alone.
 * `align="left"` starts the ornament after a short lead-in, for the line under a title. Purely decorative: hidden from assistive technology (use a heading to say a section starts).
 */
export default function Rule({
  variant = 'diamond',
  align = 'center',
  className = '',
}: {
  variant?: 'diamond' | 'dot' | 'double' | 'plain';
  align?: 'center' | 'left';
  className?: string;
}) {
  const v = variant === 'diamond' ? '' : ` is-${variant}`;
  const a = align === 'left' ? ' is-left' : '';
  const ornament = variant === 'diamond' || variant === 'dot';
  return (
    <div className={`rule${v}${a} ${className}`.trim()} aria-hidden="true">
      {ornament ? <i className="rule-orn" /> : null}
    </div>
  );
}
