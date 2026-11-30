import {
  normalizeForecast,
  type ForecastEntry,
  type ForecastType,
} from '@/features/lovelace/domain/lovelace-media-forecast.utils';

// The live forecast of a weather entity: one `weather/subscribe_forecast` subscription per forecast type, started when the card needs it and stopped when it does not, when the
// entity changes and when the card leaves the page. Home Assistant answers a subscription with the full forecast now and again whenever it changes. A subscription that fails
// (an integration without forecast services) is remembered so the card falls back to the legacy `forecast` attribute. No DOM, no timers: only promises.

export type ForecastConnection = {
  subscribeMessage<T>(cb: (msg: T) => void, msg: Record<string, unknown>): Promise<() => void>;
};

type Sub = { key: string; type: ForecastType; cancelled: boolean; unsub?: () => void };

export class ForecastFeed {
  private subs = new Map<string, Sub>();
  private data = new Map<ForecastType, ForecastEntry[]>();
  private failed = new Set<ForecastType>();
  private entity = '';

  constructor(private readonly onChange: () => void) {}

  /** Make the running subscriptions exactly `types` for `entity` (none when there is no connection or entity). Safe to call on every paint. */
  sync(
    connection: ForecastConnection | undefined,
    entity: string | undefined,
    types: readonly ForecastType[],
  ): void {
    if (!connection || !entity) return this.stop();
    if (entity !== this.entity) {
      this.stop();
      this.entity = entity;
    }
    const wanted = new Map<string, ForecastType>(
      types.filter((t) => !this.failed.has(t)).map((t) => [`${entity}|${t}`, t]),
    );
    for (const [key, sub] of this.subs)
      if (!wanted.has(key)) {
        this.cancel(sub);
        this.subs.delete(key);
        this.data.delete(sub.type);
      }
    for (const [key, type] of wanted)
      if (!this.subs.has(key)) this.start(connection, entity, key, type);
  }

  /** The entries of a type, or null while nothing has arrived (or it failed). */
  entries(type: ForecastType): ForecastEntry[] | null {
    return this.data.get(type) ?? null;
  }

  /** Did the subscription of this type fail? */
  hasFailed(type: ForecastType): boolean {
    return this.failed.has(type);
  }

  /** End every subscription (the card left the page or changed entity). */
  stop(): void {
    for (const sub of this.subs.values()) this.cancel(sub);
    this.subs.clear();
    this.data.clear();
    this.failed.clear();
    this.entity = '';
  }

  /** Subscriptions running or starting (for tests and diagnostics). */
  get active(): number {
    return this.subs.size;
  }

  private cancel(sub: Sub): void {
    sub.cancelled = true;
    sub.unsub?.();
    sub.unsub = undefined;
  }

  private start(
    connection: ForecastConnection,
    entity: string,
    key: string,
    type: ForecastType,
  ): void {
    const sub: Sub = { key, type, cancelled: false };
    this.subs.set(key, sub);
    connection
      .subscribeMessage<{ forecast?: unknown }>(
        (msg) => {
          if (sub.cancelled) return;
          this.data.set(type, normalizeForecast(msg.forecast));
          this.onChange();
        },
        { type: 'weather/subscribe_forecast', forecast_type: type, entity_id: entity },
      )
      .then((unsub) => {
        // the card may have left before Home Assistant answered: end the subscription at once
        if (sub.cancelled) unsub();
        else sub.unsub = unsub;
      })
      .catch(() => {
        if (sub.cancelled) return;
        this.failed.add(type);
        this.subs.delete(key);
        this.onChange();
      });
  }
}
