'use client';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  MagnifyingGlassIcon,
  SlidersHorizontalIcon,
} from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import DeviceGlyph from '@/features/devices/presentation/device-glyph';
import { useNow } from '@/core/hooks/use-now';
import {
  agoWords,
  filterRows,
  groupByRoom,
  roomIndex,
  sortRows,
  tableRows,
  type SortKey,
  type TableRow,
} from '@/features/mobile/domain/mobile-table.utils';
import { useMobile } from './mobile-card.context';
import { tapFor } from '@/features/mobile/application/tap-for.utils';
import './mobile-table.css';

export type TableOptions = {
  colState: boolean;
  colRoom: boolean;
  colChanged: boolean;
  valueOnly: boolean;
  sort: SortKey;
  compact: boolean;
  /** rows under their room's heading */ group: boolean;
};

const PAGE = 60;
const MORE = 50;
const MINUTE_MS = 60_000;
const HEAD: Record<SortKey, string> = {
  name: 'Name',
  state: 'State',
  room: 'Room',
  changed: 'Changed',
};

function Row({
  row,
  cols,
  now,
}: {
  row: TableRow;
  cols: Pick<TableOptions, 'colState' | 'colRoom' | 'colChanged'>;
  now: number;
}) {
  const { home, preview, openDevice } = useMobile();
  const tap = tapFor(row.id, home.states[row.id], openDevice);
  return (
    <tr
      className="mvt-row"
      data-on={row.lit ? '1' : undefined}
      data-gone={row.gone ? '1' : undefined}
      onClick={preview || row.gone ? undefined : tap.run}
    >
      <th scope="row">
        <button
          type="button"
          className="mvt-name"
          aria-label={tap.label}
          disabled={preview || row.gone}
        >
          <DeviceGlyph entity={row.id} size={18} />
          <span>{row.name}</span>
        </button>
      </th>
      {cols.colState && (
        <td className="mvt-state">
          <span>{row.state}</span>
        </td>
      )}
      {cols.colRoom && <td className="mvt-room">{row.room}</td>}
      {cols.colChanged && <td className="mvt-ago">{agoWords(row.changed, now)}</td>}
    </tr>
  );
}

/**
 * Devices as one table: search, sort by any column, optional room headings, a column chooser. A row does what the device's tile does. Draws the first rows
 * only (a Raspberry Pi should not build 400 of them); "Show more" adds the next ones.
 */
export default function MobileTable({ ids, init }: { ids: string[]; init: TableOptions }) {
  const { home } = useMobile();
  const now = useNow(MINUTE_MS);
  const [query, setQuery] = useState('');
  const [key, setKey] = useState<SortKey>(init.sort);
  const [desc, setDesc] = useState(false);
  const [group, setGroup] = useState(init.group);
  const [cols, setCols] = useState({
    colState: init.colState,
    colRoom: init.colRoom,
    colChanged: init.colChanged,
  });
  const [chooser, setChooser] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  // the room of each device only changes with the plan, the areas or the device list, not with every state poll
  const deviceCount = Object.keys(home.states).length;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rooms = useMemo(
    () => roomIndex(home),
    [home.plan, home.areas, home.entityArea, deviceCount],
  );
  const all = useMemo(
    () => tableRows(ids, home, rooms, init.valueOnly),
    [ids, home, rooms, init.valueOnly],
  );
  const shown = useMemo(
    () =>
      sortRows(
        filterRows(all, query),
        group && key !== 'room' ? 'room' : key,
        group && key !== 'room' ? false : desc,
      ),
    [all, query, key, desc, group],
  );
  const page = shown.slice(0, limit);
  const sections = group ? groupByRoom(page) : [{ room: '', rows: page }];
  const span = 1 + Number(cols.colState) + Number(cols.colRoom) + Number(cols.colChanged);

  const sortBy = (k: SortKey) => {
    if (k === key) setDesc(!desc);
    else {
      setKey(k);
      setDesc(false);
    }
  };
  const th = (k: SortKey) => {
    const on = k === key;
    return (
      <th scope="col" aria-sort={on ? (desc ? 'descending' : 'ascending') : 'none'}>
        <button type="button" className="mvt-sort" onClick={() => sortBy(k)}>
          {HEAD[k]}
          {on &&
            (desc ? (
              <ArrowDownIcon size={12} weight="bold" aria-hidden />
            ) : (
              <ArrowUpIcon size={12} weight="bold" aria-hidden />
            ))}
        </button>
      </th>
    );
  };

  return (
    <div className="mvt" data-compact={init.compact ? '1' : undefined}>
      <div className="mvt-bar">
        <label className="mvt-search">
          <MagnifyingGlassIcon size={18} aria-hidden />
          <input
            type="search"
            value={query}
            placeholder="Search devices"
            aria-label="Search devices"
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
          />
        </label>
        <button
          type="button"
          className="mvt-btn"
          aria-pressed={group}
          onClick={() => setGroup(!group)}
        >
          By room
        </button>
        <button
          type="button"
          className="mvt-btn"
          aria-expanded={chooser}
          aria-label="Choose columns"
          onClick={() => setChooser(!chooser)}
        >
          <SlidersHorizontalIcon size={18} aria-hidden />
        </button>
      </div>
      {chooser && (
        <div className="mvt-cols" role="group" aria-label="Columns">
          {(
            [
              ['colState', 'State'],
              ['colRoom', 'Room'],
              ['colChanged', 'Last changed'],
            ] as const
          ).map(([k, label]) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={cols[k]}
                onChange={(e) => setCols({ ...cols, [k]: e.target.checked })}
              />
              {label}
            </label>
          ))}
        </div>
      )}
      <p className="mvt-count" role="status">
        {shown.length} {shown.length === 1 ? 'device' : 'devices'}
        {query && ' found'}
      </p>
      <div className="mvt-wrap" tabIndex={0} aria-label="Devices table, scrolls sideways">
        <table>
          <thead>
            <tr>
              {th('name')}
              {cols.colState && th('state')}
              {cols.colRoom && th('room')}
              {cols.colChanged && th('changed')}
            </tr>
          </thead>
          {sections.map((s) => (
            <tbody key={s.room || 'all'}>
              {group && (
                <tr className="mvt-group">
                  <th colSpan={span} scope="colgroup">
                    {s.room}
                    <small>{s.rows.length}</small>
                  </th>
                </tr>
              )}
              {s.rows.map((r) => (
                <Row key={r.id} row={r} cols={cols} now={now} />
              ))}
            </tbody>
          ))}
        </table>
        {shown.length === 0 && <p className="mv-empty">Nothing matches.</p>}
      </div>
      {shown.length > limit && (
        <button type="button" className="mvt-more" onClick={() => setLimit(limit + MORE)}>
          Show {Math.min(MORE, shown.length - limit)} more
        </button>
      )}
    </div>
  );
}
