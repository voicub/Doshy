'use client';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { Group } from '@/features/plan-editor/presentation/inspector-shared';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import {
  assign,
  breakerFor,
  circuitsOf,
  isPowered,
  PANEL_KIND,
  unassign,
} from '@/features/utilities-layers/domain/circuits.utils';
import {
  addLink,
  liveLinks,
  netRole,
  networkItems,
  removeLink,
} from '@/features/utilities-layers/domain/network.utils';
import { DEFAULT_TX } from '@/features/utilities-layers/domain/wifi-model.utils';
import './infra-layers.css';

function CircuitField({ item }: { item: Item }) {
  const plan = useStore((s) => s.plan);
  const circuits = circuitsOf(plan);
  const feed = breakerFor(plan, item.id);
  if (!circuits.length) return null;
  return (
    <Group label="Circuit">
      <label className="ul-field">
        <select
          aria-label="Circuit"
          value={feed?.via === 'item' ? feed.circuit.id : ''}
          onChange={(e) =>
            useStore
              .getState()
              .editPlan((p) =>
                e.target.value
                  ? assign(p, e.target.value, { items: [item.id] })
                  : unassign(p, { items: [item.id] }),
              )
          }
        >
          <option value="">
            {feed?.via === 'room' ? `Through the room: ${feed.circuit.name}` : 'No circuit'}
          </option>
          {circuits.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <span className="ul-sum">
          {feed
            ? `Fed by ${feed.circuit.name} (${feed.circuit.amps ?? 16} A)${feed.via === 'room' ? ` through ${feed.room?.name}` : ''}.`
            : 'Not on a breaker yet.'}
        </span>
      </label>
    </Group>
  );
}

function NetworkField({ item }: { item: Item }) {
  const plan = useStore((s) => s.plan);
  const role = netRole(item.kind);
  if (!role) return null;
  const mine = liveLinks(plan).filter((l) => l.a === item.id || l.b === item.id);
  const others = networkItems(plan).filter(
    (i) => i.id !== item.id && !mine.some((l) => l.a === i.id || l.b === i.id),
  );
  const name = (id: string) => {
    const it = plan.items.find((i) => i.id === id);
    return (it && (netRole(it.kind)?.label ?? CATALOG[it.kind]?.label)) ?? id;
  };
  const tx = typeof item.params?.txDbm === 'number' ? item.params.txDbm : DEFAULT_TX;
  return (
    <Group label="Network">
      {role.ap && (
        <label className="ul-field">
          <span className="ul-sum">Transmit power (dBm, typically 17 to 23)</span>
          <input
            type="number"
            min={0}
            max={36}
            value={tx}
            onChange={(e) =>
              useStore.getState().patch('item', item.id, {
                params: {
                  ...item.params,
                  txDbm: Math.min(36, Math.max(0, Number(e.target.value))),
                },
              })
            }
          />
        </label>
      )}
      {mine.map((l) => {
        const other = l.a === item.id ? l.b : l.a;
        return (
          <button
            key={other}
            className="ul-btn"
            onClick={() => useStore.getState().editPlan((p) => removeLink(p, item.id, other))}
          >
            Remove cable to {name(other)}
          </button>
        );
      })}
      {others.length > 0 && (
        <label className="ul-field">
          <span className="ul-sum">Cable to</span>
          <select
            aria-label="Cable to"
            value=""
            onChange={(e) =>
              e.target.value &&
              useStore
                .getState()
                .editPlan((p) => addLink(p, { a: item.id, b: e.target.value, kind: 'ethernet' }))
            }
          >
            <option value="">Add a cable...</option>
            {others.map((i) => (
              <option key={i.id} value={i.id}>
                {name(i.id)} ({i.x.toFixed(1)}, {i.y.toFixed(1)})
              </option>
            ))}
          </select>
        </label>
      )}
    </Group>
  );
}

/** The inspector sections of this feature for one piece: its breaker (powered pieces) and its cables and transmit power (network gear). */
export default function InfraInspector({ item }: { item: Item }) {
  return (
    <>
      {item.kind !== PANEL_KIND && isPowered(item) && <CircuitField item={item} />}
      <NetworkField item={item} />
    </>
  );
}
