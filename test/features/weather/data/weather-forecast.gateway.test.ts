import { describe, expect, it, test } from 'vitest';
import type { HaFetch } from '@/core/services/home-assistant/home-assistant.service.interface';
import { FakeHomeAssistantService, MAIN } from '@test/features/weather/data/home-assistant.service.fake';
import assert from "node:assert/strict";
import { WeatherForecastGateway, forecastCache, readForecast, type AskHa } from "@/features/weather/data/weather-forecast.gateway";
import type { Forecast } from "@/features/weather/domain/weather-forecast.model";

const ENTITY = "weather.home";
const ROW = { datetime: "2026-11-28T12:00:00+00:00", condition: "sunny", temperature: 9, templow: 3, precipitation: 0, precipitation_probability: 5, wind_speed: 11 };
const state = (attributes: Record<string, unknown>) => Response.json({ entity_id: ENTITY, state: "sunny", attributes });
const restAnswer = (rows: unknown[]) => Response.json({ changed_states: [], service_response: { [ENTITY]: { forecast: rows } } });

type Call = { path: string; method: string; body: unknown };
/** A fake Home Assistant: records every call, answers the state read with `st` and the forecast service with `service`. */
function fakeHa(st: () => Response, service: () => Response) {
  const calls: Call[] = [];
  const fetchHa: HaFetch = async (path, init) => {
    calls.push({ path, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return path.startsWith("states/") ? st() : service();
  };
  return { calls, fetchHa };
}
const noSocket: AskHa = async () => assert.fail("the WebSocket must not be used");

test("asks the REST response service once and shapes the answer with the entity's unit", async () => {
  const ha = fakeHa(() => state({ temperature_unit: "°F", supported_features: 3 }), () => restAnswer([ROW]));
  const out = await readForecast(ha.fetchHa, noSocket, ENTITY, "hourly");
  assert.deepEqual(out, { forecast: [{ time: ROW.datetime, condition: "sunny", temperature: 9, templow: 3, precipitation: 0, precipitationProbability: 5, windSpeed: 11 }], unit: "°F" });
  assert.deepEqual(ha.calls, [
    { path: `states/${ENTITY}`, method: "GET", body: undefined },
    { path: "services/weather/get_forecasts?return_response", method: "POST", body: { entity_id: ENTITY, type: "hourly" } },
  ]);
});

test("an entity that does not list the type is answered without calling the service", async () => {
  const ha = fakeHa(() => state({ supported_features: 1 }), () => assert.fail("no service call"));
  const out = await readForecast(ha.fetchHa, noSocket, ENTITY, "hourly");
  assert.deepEqual(out, { forecast: [], unit: "°C", error: "This weather source has no hourly forecast." });
  assert.equal(ha.calls.length, 1);
});

test("an entity Home Assistant does not have is a 404, a broken state read a plain error", async () => {
  await assert.rejects(readForecast(fakeHa(() => new Response("", { status: 404 }), () => assert.fail("no call")).fetchHa, noSocket, ENTITY, "daily"), { status: 404 });
  await assert.rejects(readForecast(fakeHa(() => new Response("", { status: 500 }), () => assert.fail("no call")).fetchHa, noSocket, ENTITY, "daily"), /HTTP 500/);
});

test("when REST rejects the service the WebSocket call_service with return_response gives the forecast", async () => {
  const ha = fakeHa(() => state({}), () => new Response("", { status: 400 }));
  const sent: Record<string, unknown>[] = [];
  const ask: AskHa = async (command) => (sent.push(command), { context: {}, response: { [ENTITY]: { forecast: [ROW, { datetime: "bad" }] } } });
  const out = await readForecast(ha.fetchHa, ask, ENTITY, "daily");
  assert.equal(out.forecast.length, 1);
  assert.deepEqual(sent, [{ type: "call_service", domain: "weather", service: "get_forecasts", service_data: { type: "daily" }, target: { entity_id: ENTITY }, return_response: true }]);
});

test("a validation error from Home Assistant means no such forecast, not a failure; other failures stay failures", async () => {
  const ha = fakeHa(() => state({}), () => new Response("", { status: 500 }));
  const unsupported: AskHa = async () => { throw Object.assign(new Error("failed"), { haCode: "service_validation_error" }); };
  assert.deepEqual(await readForecast(ha.fetchHa, unsupported, ENTITY, "twice_daily"), { forecast: [], unit: "°C", error: "This weather source has no twice-daily forecast." });
  const broken: AskHa = async () => { throw new Error("Could not reach Home Assistant"); };
  await assert.rejects(readForecast(ha.fetchHa, broken, ENTITY, "daily"), /Could not reach/);
});

test("an answer without the entity is the same plain empty answer; an empty list is just empty", async () => {
  const missing = fakeHa(() => state({}), () => Response.json({ service_response: {} }));
  assert.equal((await readForecast(missing.fetchHa, noSocket, ENTITY, "daily")).error, "This weather source has no daily forecast.");
  const empty = fakeHa(() => state({}), () => restAnswer([]));
  assert.deepEqual(await readForecast(empty.fetchHa, noSocket, ENTITY, "daily"), { forecast: [], unit: "°C" });
});

test("the cache keeps answers per home, entity and type, hourly for 5 minutes and daily for 10, and shares a call in flight", async () => {
  let now = 0;
  const cache = forecastCache(() => now);
  let loads = 0;
  const load = async (): Promise<Forecast> => ({ forecast: [], unit: `${++loads}` });
  const [a, b] = await Promise.all([cache.get("main", ENTITY, "hourly", load), cache.get("main", ENTITY, "hourly", load)]);
  assert.equal(a, b);
  assert.equal(loads, 1);
  await cache.get("other", ENTITY, "hourly", load);
  await cache.get("main", ENTITY, "daily", load);
  assert.equal(loads, 3, "another home or type is its own answer");
  now = 5 * 60_000 + 1;
  await cache.get("main", ENTITY, "hourly", load);
  await cache.get("main", ENTITY, "daily", load);
  assert.equal(loads, 4, "hourly expired after 5 minutes, daily is still kept");
  now = 10 * 60_000 + 2;
  await cache.get("main", ENTITY, "daily", load);
  assert.equal(loads, 5);
});

test("a failed read is not kept", async () => {
  const cache = forecastCache(() => 0);
  await assert.rejects(cache.get("main", ENTITY, "daily", async () => { throw new Error("down"); }), /down/);
  assert.equal((await cache.get("main", ENTITY, "daily", async () => ({ forecast: [], unit: "°C" }))).unit, "°C");
});

const CLASS_ROW = { datetime: '2026-11-28T12:00:00+00:00', condition: 'sunny', temperature: 9 };



function setupGateway() {
  const paths: string[] = [];
  const fetchHa: HaFetch = async (path) => {
    paths.push(path);
    return path.startsWith('states/') ? Response.json({ attributes: {} }) : Response.json({ service_response: { [ENTITY]: { forecast: [CLASS_ROW] } } });
  };
  return { paths, gateway: new WeatherForecastGateway(new FakeHomeAssistantService(fetchHa)) };
}

describe('WeatherForecastGateway', () => {
  it('reads the forecast through the fetch of the home', async () => {
    const { gateway } = setupGateway();
    const out = await gateway.read(MAIN, ENTITY, 'daily');
    expect(out.forecast).toHaveLength(1);
    expect(out.unit).toBe('°C');
  });

  it('asks Home Assistant once for the same home, entity and type, again for another', async () => {
    const { gateway, paths } = setupGateway();
    await gateway.read(MAIN, ENTITY, 'daily');
    await gateway.read(MAIN, ENTITY, 'daily');
    expect(paths).toHaveLength(2); // one state read and one service call
    await gateway.read({ ...MAIN, id: 'cabin' }, ENTITY, 'daily');
    expect(paths).toHaveLength(4);
  });
});
