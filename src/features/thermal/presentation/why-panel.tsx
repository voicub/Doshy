'use client';
import { plainError } from '@/core/utils/plain-error.utils';
import { useMemo, useState } from 'react';
import EmptyState from '@/core/components/ui/empty-state';
import PanelState from '@/core/components/ui/panel-state';
import HudPanel from '@/core/components/ui/hud-panel';
import { useStore } from '@/features/plans/application/plans.store';
import { useReplay } from '@/features/replay/application/replay.store';
import { useThermalUi } from '@/features/thermal/application/thermal-ui.store';
import { useRoomPicks } from '@/features/thermal/application/use-room-climate';
import { useWhyCold, WHY_HEIGHT, WHY_WIDTH } from '@/features/thermal/application/use-why-cold';
import { indoorRooms } from '@/features/thermal/domain/room-links.utils';
import './climate.css';

const pad = (n: number) => String(n).padStart(2, '0');
/** The value of a datetime-local input for an instant, in the clock's own zone. */
const toInput = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** The most recent 3 am before now. */
const lastThreeAm = (now: number) => {
  const d = new Date(now);
  d.setHours(3, 0, 0, 0);
  return d.getTime() > now ? d.getTime() - 86_400_000 : d.getTime();
};

/** Pick a room and a moment: the temperature curve with the heating, windows, outdoor temperature and setting behind it, and the probable causes in plain words. */
export default function WhyPanel({ onClose }: { onClose: () => void }) {
  const plan = useStore((s) => s.plan);
  const picks = useRoomPicks();
  const { roomId, whyAt, open } = useThermalUi();
  const rooms = useMemo(
    () => indoorRooms(plan).filter((r) => picks[r.id]?.temperature),
    [plan, picks],
  );
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const [picked, setPicked] = useState<number | null>(whyAt);
  const probe = useWhyCold(room?.id ?? null, null);
  const at = picked ?? probe.coldest;
  const why = useWhyCold(room?.id ?? null, at);
  const report = why.report;
  return (
    <HudPanel title="Why was it cold?" onClose={onClose} className="drawer cl-panel">
      <div className="cl-body">
        {rooms.length === 0 ? (
          <EmptyState
            title="No temperature sensor yet"
            text="Put a temperature sensor in a room in Link mode first."
          />
        ) : (
          <>
            <label className="cl-field">
              <span>Room</span>
              <select
                value={room?.id ?? ''}
                onChange={(e) => {
                  setPicked(null);
                  open('why', e.target.value, null);
                }}
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="cl-field">
              <span>When</span>
              <input
                type="datetime-local"
                value={at ? toInput(at) : ''}
                max={toInput(Date.now())}
                onChange={(e) => {
                  const t = Date.parse(e.target.value);
                  if (Number.isFinite(t)) setPicked(t);
                }}
              />
            </label>
            <div className="cl-actions">
              <button
                type="button"
                className="cl-btn"
                onClick={() => setPicked(lastThreeAm(Date.now()))}
              >
                Last night at 3 am
              </button>
              <button
                type="button"
                className="cl-btn"
                disabled={probe.coldest === null}
                onClick={() => setPicked(probe.coldest)}
              >
                Coldest moment today
              </button>
            </div>
            {at === null && <p role="status">Pick a time to start.</p>}
            <PanelState
              loading={why.status === 'loading'}
              label="Loading the history around that time"
              lines={4}
              error={why.error}
              errorTitle="Could not load the history"
              errorText={plainError(
                why.error,
                'Doshy could not read the history around that time.',
              )}
              still="The live temperatures on the plan keep updating."
              onRetry={why.retry}
            >
              {report && (
                <>
                  <p className="cl-sentence" role="status">
                    {report.summary}
                  </p>
                  {why.chart && (
                    <>
                      <svg
                        className="cl-chart"
                        viewBox={`-24 -4 ${WHY_WIDTH + 28} ${WHY_HEIGHT + 22}`}
                        role="img"
                        aria-label={`Temperature of ${room?.name ?? 'the room'} before the chosen time`}
                      >
                        {why.chart.bands.map((b, i) => (
                          <rect
                            key={i}
                            x={b.x}
                            y={b.kind === 'window' ? 0 : WHY_HEIGHT - 10}
                            width={b.w}
                            height={b.kind === 'window' ? WHY_HEIGHT : 10}
                            fill={
                              b.kind === 'window'
                                ? 'rgb(var(--info-rgb) / 0.22)'
                                : 'rgb(var(--warn-rgb) / 0.55)'
                            }
                          />
                        ))}
                        {why.chart.yTicks.map((t) => (
                          <g key={t.y}>
                            <line
                              x1={0}
                              x2={WHY_WIDTH}
                              y1={t.y}
                              y2={t.y}
                              stroke="rgb(var(--line-rgb) / 0.15)"
                            />
                            <text
                              x={-4}
                              y={t.y + 3}
                              textAnchor="end"
                              fontSize={9}
                              fill="var(--text-dim)"
                            >
                              {t.label}
                            </text>
                          </g>
                        ))}
                        {why.chart.xTicks.map((t, i, all) => (
                          <text
                            key={t.x}
                            x={t.x}
                            y={WHY_HEIGHT + 12}
                            textAnchor={i === 0 ? 'start' : i === all.length - 1 ? 'end' : 'middle'}
                            fontSize={9}
                            fill="var(--text-dim)"
                          >
                            {t.label}
                          </text>
                        ))}
                        {why.chart.lines.map((l) => (
                          <path
                            key={l.id}
                            d={l.d}
                            fill="none"
                            strokeWidth={l.id === 'temp' ? 2 : 1.2}
                            strokeDasharray={l.id === 'setpoint' ? '4 3' : undefined}
                            stroke={
                              l.id === 'temp'
                                ? 'var(--accent)'
                                : l.id === 'outdoor'
                                  ? 'var(--info)'
                                  : 'var(--text-dim)'
                            }
                          />
                        ))}
                        <line
                          x1={why.chart.cursorX}
                          x2={why.chart.cursorX}
                          y1={0}
                          y2={WHY_HEIGHT}
                          stroke="var(--text)"
                          strokeWidth={1}
                        />
                      </svg>
                      <div className="cl-chart-key">
                        <span>
                          <i style={{ background: 'var(--accent)' }} />
                          Room
                        </span>
                        <span>
                          <i style={{ background: 'var(--info)' }} />
                          Outdoors
                        </span>
                        <span>
                          <i style={{ background: 'var(--text-dim)' }} />
                          Setting
                        </span>
                        <span>
                          <i style={{ background: 'rgb(var(--warn-rgb) / 0.8)' }} />
                          Heating on
                        </span>
                        <span>
                          <i style={{ background: 'rgb(var(--info-rgb) / 0.5)', height: 8 }} />
                          Window open
                        </span>
                      </div>
                    </>
                  )}
                  {report.causes.length > 0 && (
                    <ol className="cl-causes" aria-label="Probable causes, most likely first">
                      {report.causes.map((c, i) => (
                        <li key={`${c.kind}${i}`}>
                          <span className="cl-rank">{i + 1}.</span>
                          <strong>{c.title}</strong>
                          <small>{c.detail}</small>
                        </li>
                      ))}
                    </ol>
                  )}
                  <p className="cl-note">
                    Worked out by fixed rules from{' '}
                    {why.used.length ? why.used.join(', ') : 'the history'}, not guessed: a window
                    open for a while, heating off or set low, a cold day outside. The order is how
                    strong each sign is.
                  </p>
                  <div className="cl-actions">
                    <button
                      type="button"
                      className="cl-btn"
                      onClick={() => void useReplay.getState().jumpTo(report.at)}
                    >
                      Show the house then
                    </button>
                  </div>
                </>
              )}
            </PanelState>
          </>
        )}
      </div>
    </HudPanel>
  );
}
