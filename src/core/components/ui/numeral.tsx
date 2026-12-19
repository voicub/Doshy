/**
 * A reading in the display numerals (`.numeral`, src/app/refined.css): tabular and lining, so a clock or a temperature never jitters or sinks below the baseline.
 * `unit` is drawn small beside it (a degree sign, `kWh`); `size` is the type scale step: sm 20, md 28 (the one number a card is about), lg 40 (a hero reading).
 * The number is text, so a screen reader reads the value and the unit as written.
 */
export default function Numeral({
  value,
  unit,
  size = 'md',
  className = '',
}: {
  value: string | number;
  unit?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const s = size === 'md' ? '' : ` is-${size}`;
  return (
    <span className={`numeral${s} ${className}`.trim()}>
      <span className="numeral-value">{value}</span>
      {unit ? <span className="numeral-unit">{unit}</span> : null}
    </span>
  );
}
