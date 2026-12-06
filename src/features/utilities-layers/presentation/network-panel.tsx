'use client';
import { useMemo } from 'react';
import EmptyState from '@/core/components/ui/empty-state';
import { useStore } from '@/features/plans/application/plans.store';
import {
  liveLinks,
  netRole,
  networkItems,
  onlineOf,
  clientsOf,
} from '@/features/utilities-layers/domain/network.utils';
import { roomOfItem } from '@/features/utilities-layers/domain/circuits.utils';
import { onlineTone } from './status-tone.utils';
import './infra-layers.css';

const TAG = { online: 'Online', offline: 'Offline', unknown: 'Unknown' } as const;

/** The Network layer in the Layers panel: every router, switch and access point with whether it is up, where it is, how many cables it has and which clients are on it. */
export default function NetworkPanel() {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const gear = useMemo(() => networkItems(plan), [plan]);
  const links = useMemo(() => liveLinks(plan), [plan]);
  if (!gear.length)
    return (
      <EmptyState
        title="No network gear yet"
        text="Place a router, mesh node, switch or access point from the Appliances catalog."
      />
    );
  return (
    <div className="ul-body">
      <p className="ul-sum">
        {gear.length} device{gear.length === 1 ? '' : 's'} · {links.length} cable
        {links.length === 1 ? '' : 's'}. Link a device to a Home Assistant tracker or ping sensor to
        see if it is up.
      </p>
      <ul className="ul-list">
        {gear.map((i) => {
          const role = netRole(i.kind);
          const up = onlineOf(i.entity, states);
          const name =
            (i.entity && states[i.entity]?.attributes.friendly_name) || role?.label || i.kind;
          const clients = role?.ap ? clientsOf(i, states) : undefined;
          const cables = links.filter((l) => l.a === i.id || l.b === i.id).length;
          return (
            <li key={i.id} className="ul-row" style={{ cursor: 'default' }}>
              <i className="ul-dot" style={{ background: onlineTone(up) }} />
              <span className="ul-main">
                {name}
                <small>
                  {role?.label} · {roomOfItem(plan, i)?.name ?? 'Not in a room'} · {cables} cable
                  {cables === 1 ? '' : 's'}
                  {role?.ap &&
                    (clients
                      ? ` · ${clients.length} client${clients.length === 1 ? '' : 's'}${
                          clients.length
                            ? `: ${clients
                                .slice(0, 5)
                                .map((c) => c.name)
                                .join(', ')}${clients.length > 5 ? '...' : ''}`
                            : ''
                        }`
                      : ' · client list not available from this integration')}
                </small>
              </span>
              <span className="ul-tag">{TAG[up]}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
