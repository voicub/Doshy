import { fmtStamp } from '@/features/live/domain/stats.utils';

export type ScrubRow = { id: string; name: string; color: string; value: string };

/** What the finger or pointer is on: the time and one row per series. The box sits in the top corner opposite the cursor (`side`: the cursor is on the right half, so it goes left), so it never leaves the card or hides what is being read. */
export default function ScrubTip({
  onRight,
  time,
  rows,
}: {
  onRight: boolean;
  time: number;
  rows: ScrubRow[];
}) {
  return (
    <div className="mvc-tip" data-side={onRight ? 'l' : 'r'} aria-hidden>
      <b>{fmtStamp(time)}</b>
      {rows.map((r) => (
        <span key={r.id}>
          <i style={{ background: r.color }} />
          <em>{r.name}</em>
          <strong>{r.value}</strong>
        </span>
      ))}
    </div>
  );
}
