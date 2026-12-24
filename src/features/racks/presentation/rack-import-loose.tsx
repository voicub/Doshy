'use client';
import Eyebrow from '@/core/components/ui/eyebrow';
import type { ImportCandidate } from '@/features/racks/domain/rack-import.utils';
import type { Assigned } from '@/features/racks/domain/rack-import-loose.utils';
import type { LooseService } from '@/features/racks/domain/rack-import-virtual.utils';
import { SERVICE_KIND_WORD } from '@/features/racks/domain/rack-service.utils';

type Props = {
  loose: readonly LooseService[];
  /** The machines a service can run on. */
  hosts: readonly ImportCandidate[];
  assigned: Assigned;
  editable: boolean;
  onAssign: (key: string, host: string) => void;
};

/** Guests Home Assistant gives no host for: the owner says which machine runs each one (or leaves it out). Nothing is guessed. */
export default function RackImportLoose({ loose, hosts, assigned, editable, onAssign }: Props) {
  if (loose.length === 0 || hosts.length === 0) return null;
  return (
    <section className="rki-loose" aria-label="Which machine runs it?">
      <Eyebrow as="h4">Which machine runs it?</Eyebrow>
      <p className="field-note">
        Home Assistant does not say where these run. Pick the machine for each; one left on
        &quot;Leave it out&quot; is not added.
      </p>
      <ul className="rki-loose-list">
        {loose.map((l) => (
          <li key={l.key}>
            <label>
              <span className="rki-loose-name">
                {l.service.label} <i>{SERVICE_KIND_WORD[l.service.kind]}</i>
              </span>
              <select
                value={assigned[l.key] ?? ''}
                disabled={!editable}
                aria-label={`Machine that runs ${l.service.label}`}
                onChange={(e) => onAssign(l.key, e.target.value)}
              >
                <option value="">Leave it out</option>
                {hosts.map((h) => (
                  <option key={h.key} value={h.key}>
                    {h.name}
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
