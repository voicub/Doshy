"use client";
import { useEffect, useState } from "react";
import { errorMessage } from "@/core/utils/guards.utils";
import { fetchForecast, type ForecastRow, type ForecastType } from "@/lib/weatherClient";

const REFRESH_MS = 600_000;

export type ForecastState = { rows: ForecastRow[]; unit: string; /** a plain sentence when there is no forecast (the entity has none of this kind, or the server could not ask) */ note: string | null; loading: boolean };
const NONE: ForecastState = { rows: [], unit: "°C", note: null, loading: false };

/** One kind of forecast for a weather entity: asked when the card appears and every 10 minutes (the client keeps an answer for 5), never more often. `type` null asks nothing. */
export function useForecast(entity: string | undefined, type: ForecastType | null): ForecastState {
  const [state, setState] = useState<ForecastState>(NONE);
  useEffect(() => {
    if (!entity || !type) return setState(NONE);
    const ctl = new AbortController();
    const load = () => {
      setState((s) => ({ ...s, loading: true }));
      fetchForecast(entity, type, ctl.signal)
        .then((f) => !ctl.signal.aborted && setState({ rows: f.forecast, unit: f.unit, note: f.error ?? null, loading: false }))
        .catch((e) => !ctl.signal.aborted && setState({ rows: [], unit: "°C", note: errorMessage(e), loading: false }));
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => { ctl.abort(); clearInterval(t); };
  }, [entity, type]);
  return state;
}
