'use client';

export type LegendItem = { id: string; name: string; color: string; value?: string };

/** Series names with their colour and latest value. Each is a button that hides or shows its line (the chart keeps at least one visible). */
export default function Legend({
  items,
  hidden,
  onToggle,
}: {
  items: LegendItem[];
  hidden: ReadonlySet<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <ul className="mvc-legend">
      {items.map((it) => (
        <li key={it.id}>
          <button type="button" aria-pressed={!hidden.has(it.id)} onClick={() => onToggle(it.id)}>
            <i style={{ background: it.color }} aria-hidden />
            <span>{it.name}</span>
            {it.value && <strong>{it.value}</strong>}
          </button>
        </li>
      ))}
    </ul>
  );
}
