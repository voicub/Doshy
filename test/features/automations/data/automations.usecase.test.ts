import { beforeEach, describe, expect, it } from "vitest";
import { FakeHomeAssistantService } from "@test/core/services/home-assistant/home-assistant.service.fake";
import { KITCHEN_WINDOW_RECIPE, makeAutomationState } from "@test/features/automations/domain/automation.fixture";
import { FakeAutomationsGateway } from "@test/features/automations/data/automations.gateway.fake";
import { HttpError } from "@/core/services/http/http.errors";
import { AutomationsUseCase } from "@/features/automations/data/automations.usecase";

const req = new Request("http://localhost/api/ha/automation");
const writes = (gateway: FakeAutomationsGateway) => ["saveConfig", "removeConfig", "setEnabled", "reload"].flatMap((m) => gateway.callsTo(m as "saveConfig"));

describe("AutomationsUseCase", () => {
  let gateway: FakeAutomationsGateway;
  let ha: FakeHomeAssistantService;
  let useCase: AutomationsUseCase;

  beforeEach(() => {
    gateway = new FakeAutomationsGateway();
    gateway.entities = [...gateway.entities, makeAutomationState("doshy_a"), makeAutomationState("doshy_b", { state: "off" }), makeAutomationState("morning_routine")];
    gateway.configs = new Map([["doshy_a", { description: "Tell me when Kitchen window opens. Made by Doshy; change or remove it from Doshy's automations list." }]]);
    ha = new FakeHomeAssistantService();
    useCase = new AutomationsUseCase(gateway, ha, () => "r4nd0m");
  });

  describe("list", () => {
    it("holds Doshy's automations only, with the notification services that exist", async () => {
      const r = await useCase.list(req);
      expect(r.status).toBe(200);
      expect(r.body.notify).toEqual(["notify.mobile_app_phone"]);
      expect(r.body.automations).toEqual([
        { id: "doshy_a", entity: "automation.doshy_x_a", name: "Doshy: doshy_a", summary: "Tell me when Kitchen window opens", enabled: true, lastTriggered: "2026-01-02T03:04:05+00:00" },
        { id: "doshy_b", entity: "automation.doshy_x_b", name: "Doshy: doshy_b", summary: "doshy_b", enabled: false, lastTriggered: "2026-01-02T03:04:05+00:00" },
      ]);
    });

    it("answers 502 in plain words when Home Assistant cannot be asked", async () => {
      gateway.failNext("states", new Error("connection refused"));
      const r = await useCase.list(req);
      expect(r).toEqual({ status: 502, body: { error: "Home Assistant could not be asked: connection refused" } });
    });
  });

  describe("act", () => {
    const post = (body: unknown, type = "application/json") => new Request("http://localhost/api/ha/automation", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "content-type": type } });

    it("dispatches on the action", async () => {
      expect((await useCase.act(post({ action: "disable", id: "doshy_a" }))).status).toBe(200);
      expect(gateway.callsTo("setEnabled")).toHaveLength(1);
      expect((await useCase.act(post({ action: "delete", id: "morning_routine" }))).status).toBe(400);
    });

    it("refuses another type with 415, a large body with 413 and an unknown action with 400", async () => {
      expect((await useCase.act(post("x", "text/plain"))).status).toBe(415);
      expect((await useCase.act(post("x".repeat(64 * 1024 + 1)))).status).toBe(413);
      expect(await useCase.act(post("not json"))).toEqual({ status: 400, body: { error: "Unknown action." } });
    });

    it("answers 429 after twenty changes in a minute", async () => {
      for (let i = 0; i < 20; i++) await useCase.act(post({ action: "nope" }));
      expect((await useCase.act(post({ action: "nope" }))).status).toBe(429);
    });
  });

  describe("create", () => {
    it("needs the confirmation: without it nothing is asked or written", async () => {
      const r = await useCase.create(req, { recipe: KITCHEN_WINDOW_RECIPE });
      expect(r).toEqual({ status: 400, body: { error: "Press Create in Home Assistant to confirm." } });
      expect(gateway.calls).toHaveLength(0);
      for (const body of [null, "x", { confirm: "true", recipe: KITCHEN_WINDOW_RECIPE }]) expect((await useCase.create(req, body)).status).toBe(400);
      expect(gateway.calls).toHaveLength(0);
    });

    it("saves the automation the server built, under a doshy_ id with the injected random part, and reloads", async () => {
      const r = await useCase.create(req, { confirm: true, recipe: KITCHEN_WINDOW_RECIPE });
      expect(r.status).toBe(200);
      expect(r.body.id).toBe("doshy_notify_open_r4nd0m");
      expect(String(r.body.alias)).toMatch(/^Doshy: /);
      expect(gateway.callsTo("saveConfig")[0].args[1]).toBe("doshy_notify_open_r4nd0m");
      expect(gateway.configs.has("doshy_notify_open_r4nd0m")).toBe(true);
      expect(gateway.callsTo("reload")).toHaveLength(1);
    });

    it("never writes an invalid recipe", async () => {
      for (const recipe of [{ ...KITCHEN_WINDOW_RECIPE, entity: "binary_sensor.nope" }, { ...KITCHEN_WINDOW_RECIPE, notify: "notify.persistent_notification" }, { type: "raw", yaml: "alias: x" }, "x", undefined]) {
        const r = await useCase.create(req, { confirm: true, recipe });
        expect(r.status, JSON.stringify(recipe)).toBe(400);
      }
      expect(writes(gateway)).toHaveLength(0);
    });

    it("maps what Home Assistant answers to a plain sentence", async () => {
      const create = async (status: number) => {
        gateway.refuseWrites = status;
        return useCase.create(req, { confirm: true, recipe: KITCHEN_WINDOW_RECIPE });
      };
      const forbidden = await create(403);
      expect(forbidden.status).toBe(403);
      expect(String(forbidden.body.error)).toMatch(/administrator/);
      expect((await create(401)).status).toBe(403);
      expect(await create(400)).toEqual({ status: 400, body: { error: "Home Assistant says that automation is not valid." } });
      expect((await create(404)).body.error).toBe("Home Assistant has no automation (it may have been removed already).");
      expect(await create(500)).toEqual({ status: 502, body: { error: "Home Assistant did not accept that (HTTP 500)." } });
      expect(gateway.callsTo("reload")).toHaveLength(0);
    });

    it("answers 502 when Home Assistant is down, and lets an unknown home through as an HttpError", async () => {
      gateway.failNext("notifyServices", new Error("connection refused"));
      expect((await useCase.create(req, { confirm: true, recipe: KITCHEN_WINDOW_RECIPE })).status).toBe(502);
      ha.resolveError = new HttpError(404, "unknown_home", "Unknown home.");
      await expect(useCase.create(req, { confirm: true, recipe: KITCHEN_WINDOW_RECIPE })).rejects.toBeInstanceOf(HttpError);
    });
  });

  describe("setEnabled", () => {
    it("switches one of Doshy's automations by its id and flips the state", async () => {
      expect((await useCase.setEnabled(req, "doshy_b", true)).status).toBe(200);
      expect(gateway.callsTo("setEnabled")[0].args.slice(1)).toEqual(["automation.doshy_x_b", true]);
      expect((await useCase.setEnabled(req, "doshy_a", false)).status).toBe(200);
      expect(gateway.callsTo("setEnabled")[1].args.slice(1)).toEqual(["automation.doshy_x_a", false]);
    });

    it("refuses what is not one of Doshy's, and asks nothing", async () => {
      for (const id of ["morning_routine", "automation.morning_routine", "doshy_", "../x", 5, undefined]) {
        expect(await useCase.setEnabled(req, id, true), String(id)).toEqual({ status: 400, body: { error: "That is not one of Doshy's automations." } });
      }
      expect((await useCase.setEnabled(req, "doshy_a", "yes")).status).toBe(400);
      expect(gateway.calls).toHaveLength(0);
    });

    it("answers 404 for an id Home Assistant does not have, 403 when the token may not", async () => {
      expect((await useCase.setEnabled(req, "doshy_missing", true)).status).toBe(404);
      gateway.refuseWrites = 403;
      expect((await useCase.setEnabled(req, "doshy_a", true)).status).toBe(403);
    });
  });

  describe("remove", () => {
    it("deletes one of Doshy's and reloads", async () => {
      expect((await useCase.remove(req, "doshy_a")).status).toBe(200);
      expect(gateway.configs.has("doshy_a")).toBe(false);
      expect(gateway.callsTo("reload")).toHaveLength(1);
    });

    it("only ever touches ids starting doshy_", async () => {
      for (const id of ["morning_routine", "doshy", "doshy_a/../../x", "Doshy_a", "", null, 7, "doshy_a?x=1"]) expect((await useCase.remove(req, id)).status, String(id)).toBe(400);
      expect(gateway.calls).toHaveLength(0);
    });

    it("answers 404 for one that is gone (Home Assistant says 400 or 404), 403 when the token may not, 502 when down", async () => {
      expect((await useCase.remove(req, "doshy_gone")).body.error).toBe("Home Assistant has no such automation (it may have been removed already).");
      gateway.refuseWrites = 400;
      expect((await useCase.remove(req, "doshy_a")).status).toBe(404);
      gateway.refuseWrites = 403;
      expect((await useCase.remove(req, "doshy_a")).status).toBe(403);
      gateway.refuseWrites = null;
      gateway.failNext("removeConfig", new Error("connection refused"));
      expect((await useCase.remove(req, "doshy_a")).status).toBe(502);
    });
  });
});
