'use client';
import Eyebrow from '@/core/components/ui/eyebrow';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { ImportCandidate } from '@/features/racks/domain/rack-import.utils';
import type {
  KindGroup,
  RowPick,
  WizardPicks,
} from '@/features/racks/domain/rack-import-view.utils';
import RackImportRow from './rack-import-row';

type Props = {
  /** The devices to place (and the ones already in a rack). */
  rows: readonly ImportCandidate[];
  /** Machines nothing says are in a rack: listed apart and unticked. */
  elsewhere: readonly ImportCandidate[];
  picks: WizardPicks;
  linked: ReadonlySet<string>;
  states: Readonly<Record<string, HAState | undefined>>;
  kinds: readonly KindGroup[];
  editable: boolean;
  onChange: (key: string, next: RowPick) => void;
};

/** The list of the wizard: the devices it found, then "Also found: not placed" (machines that run services but that nothing puts in a rack, with their services shown). */
export default function RackImportRows({
  rows,
  elsewhere,
  picks,
  linked,
  states,
  kinds,
  editable,
  onChange,
}: Props) {
  if (rows.length === 0 && elsewhere.length === 0)
    return (
      <p className="hint">
        Nothing that looks like rack equipment was found. Doshy looks for the devices below.
      </p>
    );
  const row = (c: ImportCandidate) => (
    <RackImportRow
      key={c.key}
      c={c}
      pick={picks[c.key]}
      linked={linked}
      states={states}
      kinds={kinds}
      editable={editable}
      onChange={(next) => onChange(c.key, next)}
    />
  );
  return (
    <>
      {rows.length > 0 && <ul className="rki-rows">{rows.map(row)}</ul>}
      {elsewhere.length > 0 && (
        <>
          <Eyebrow as="h4" className="rki-sec">
            Also found: not placed
          </Eyebrow>
          <p className="field-note">
            These run services, but nothing in Home Assistant says they sit in a rack. They start
            unticked: tick one to mount it.
          </p>
          <ul className="rki-rows">{elsewhere.map(row)}</ul>
        </>
      )}
    </>
  );
}
