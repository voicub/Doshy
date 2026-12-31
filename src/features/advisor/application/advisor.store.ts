'use client';
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/advisor/domain/advisor.module';
import { advise, type AdvisorResult } from '@/features/advisor/domain/advisor.utils';
import {
  advisorAppliances,
  indoorTemperature,
  pressureAdvice,
} from '@/features/advisor/domain/advisor-plan.utils';
import { makeFmt } from '@/features/advisor/domain/advisor-format.utils';
import {
  DEFAULT_SETTINGS,
  type AdvisorSettings,
} from '@/features/advisor/domain/advisor-settings.utils';
import { analyseSun, sunRooms } from '@/features/advisor/domain/advisor-sun.utils';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';
import type { IAdvisorRepository } from '@/features/advisor/domain/advisor.repository.interface';
import { errorMessage } from '@/core/utils/guards.utils';
import { onHomeChange } from '@/core/services/home-assistant/ha-home.utils';
import { sceneDevices } from '@/features/scenes/domain/scene-devices.utils';
import { siteOf } from '@/features/site/domain/site.model';
import { useStore } from '@/features/plans/application/plans.store';
import { usePressure } from '@/features/appliances/application/use-pressure';
import { useSiteState } from '@/features/site/application/site.store';
import { neighboursOf } from '@/features/daylight/domain/daylight-neighbours.utils';

type State = {
  settings: AdvisorSettings;
  loaded: boolean;
  tokenSaved: boolean;
  result: AdvisorResult | null;
  updatedAt: number | null;
  busy: boolean;
  error: string | null;
  loadSettings: () => Promise<void>;
  saveSettings: (settings: AdvisorSettings, token?: string, clearToken?: boolean) => Promise<void>;
  refresh: () => Promise<void>;
};
const DATA_TIMEOUT_MS = 40_000;
const repository = getInjection<IAdvisorRepository>(ADVISOR_TYPES.Repository);
let epoch = 0;
let running: AbortController | null = null;
const sched = {
  now: () => performance.now(),
  later: (fn: () => void) => {
    const id = setTimeout(fn, 0);
    return () => clearTimeout(id);
  },
};

export const useAdvisor = create<State>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  tokenSaved: false,
  result: null,
  updatedAt: null,
  busy: false,
  error: null,
  loadSettings: async () => {
    const mine = epoch;
    try {
      const { settings, tokenSaved } = await repository.loadSettings();
      if (mine === epoch) set({ settings, tokenSaved, loaded: true, error: null });
    } catch (e) {
      if (mine === epoch) set({ error: errorMessage(e) });
    }
  },
  saveSettings: async (settings, token, clearToken) => {
    const mine = epoch;
    const saved = await repository.saveSettings(settings, token, clearToken);
    if (mine !== epoch) return;
    running?.abort();
    set({
      settings: saved.settings,
      tokenSaved: saved.tokenSaved,
      loaded: true,
      result: null,
      updatedAt: null,
      busy: false,
      error: null,
    });
  },
  refresh: async () => {
    if (get().busy) return;
    const mine = epoch;
    const ctl = new AbortController();
    running = ctl;
    set({ busy: true, error: null });
    try {
      if (!get().loaded) await get().loadSettings();
      if (!get().loaded)
        throw new Error(
          'Advisor settings could not be read. Try again when the server is reachable.',
        );
      const settings = get().settings;
      const { plan, states } = useStore.getState();
      const site = siteOf(plan.site);
      const data = await repository.loadData(
        site.enabled && site.lat !== undefined && site.lon !== undefined
          ? { lat: site.lat, lon: site.lon }
          : undefined,
        AbortSignal.any([ctl.signal, AbortSignal.timeout(DATA_TIMEOUT_MS)]),
      );
      const now = Date.now();
      const devices = sceneDevices(plan, states);
      const sun = data.place
        ? await analyseSun(plan, sunRooms(plan), data.place, now, data.zone, {
            sched,
            budgetMs: 5,
            neighbours: neighboursOf(plan, useSiteState.getState().data),
            cancelled: () => ctl.signal.aborted || mine !== epoch,
          })
        : [];
      if (ctl.signal.aborted || mine !== epoch || plan !== useStore.getState().plan) return;
      const appliances = advisorAppliances(plan, states, settings, now);
      const currency = data.currency ?? settings.currency;
      const result = advise({
        now,
        fmt: makeFmt(currency, settings.units, data.zone),
        prices: data.prices,
        tomorrowExpected: settings.price.source !== 'tariff' && settings.price.source !== 'none',
        pv: data.pv,
        hours: data.hours,
        indoorC: indoorTemperature(plan, states, settings),
        comfort: settings.climate,
        baseLoadKw: settings.solar.baseLoadW / 1000,
        appliances,
        rooms: sun.map((r) => ({
          ...r,
          curtains: devices
            .filter((d) => d.roomId === r.roomId && d.kind === 'cover')
            .map((d) => ({ entity: d.entity, name: d.name })),
        })),
        solarUses: appliances
          .map((a) => a.name.toLowerCase())
          .concat(plan.items.some((it) => /car/.test(it.kind)) ? ['the car'] : []),
        weatherChange: pressureAdvice(usePressure.getState().tendency, now),
      });
      set({
        result: { advice: result.advice, notes: [...data.notes, ...result.notes] },
        updatedAt: data.updatedAt ?? now,
      });
    } catch (e) {
      if (mine === epoch && !ctl.signal.aborted) set({ error: errorMessage(e) });
    } finally {
      if (running === ctl) {
        running = null;
        set({ busy: false });
      }
    }
  },
}));
onHomeChange(() => {
  epoch++;
  running?.abort();
  useAdvisor.setState({ loaded: false, result: null, updatedAt: null, busy: false, error: null });
  void useAdvisor.getState().loadSettings();
});

/** The Live view goes away: a refresh in flight is cancelled (the sun trace included) and its advice is released. The settings stay: they are a few fields. */
export function destroyAdvisor(): void {
  epoch++;
  running?.abort();
  running = null;
  useAdvisor.setState({ result: null, updatedAt: null, busy: false, error: null });
}
