'use client';
import { ArrowDownIcon, ArrowUpIcon } from '@phosphor-icons/react';
import type { ImportCandidate } from '@/features/racks/domain/rack-import.utils';
import { moveKey } from '@/features/racks/domain/rack-import-view.utils';

type Props = {
  candidates: readonly ImportCandidate[];
  /** The ticked devices in the order they are placed. */
  order: readonly string[];
  onOrder: (next: string[]) => void;
};

/** `By your order`: the ticked devices top down, each with Up and Down. The first one takes the highest free rows. */
export default function RackImportOrder({ candidates, order, onOrder }: Props) {
  const name = (key: string): string => candidates.find((c) => c.key === key)?.name ?? key;
  if (!order.length) return <p className="hint">Tick a device to put it in the list.</p>;
  return (
    <ol className="rki-order" aria-label="Order, top of the rack first">
      {order.map((key, i) => (
        <li key={key}>
          <span className="rki-order-n">{i + 1}</span>
          <span className="rki-order-name">{name(key)}</span>
          <button
            type="button"
            className="btn ghost"
            disabled={i === 0}
            aria-label={`Move ${name(key)} up`}
            onClick={() => onOrder(moveKey(order, key, -1))}
          >
            <ArrowUpIcon size={14} aria-hidden />
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={i === order.length - 1}
            aria-label={`Move ${name(key)} down`}
            onClick={() => onOrder(moveKey(order, key, 1))}
          >
            <ArrowDownIcon size={14} aria-hidden />
          </button>
        </li>
      ))}
    </ol>
  );
}
