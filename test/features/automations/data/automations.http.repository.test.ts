import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeHomeScope } from "@test/core/services/home-assistant/home-scope.fake";
import { KITCHEN_WINDOW_RECIPE } from "@test/features/automations/domain/automation.fixture";
import { bindHomeScope } from "@/core/services/home-assistant/ha-home.utils";
import { AutomationsHttpRepository } from "@/features/automations/data/automations.http.repository";
import { REPLAY_OFF, setReplaying } from "@/features/replay/domain/replay-gate.utils";

const realFetch = globalThis.fetch;
type Sent = { url: string; init: RequestInit | undefined };

function stubFetch(answer: () => Response): Sent[] {
  const sent: Sent[] = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(url), init });
    return answer();
  }) as typeof fetch;
  return sent;
}

const bodyOf = (s: Sent): unknown => JSON.parse(String(s.init?.body));

describe("AutomationsHttpRepository", () => {
  const repo = new AutomationsHttpRepository();

  beforeEach(() => bindHomeScope(new FakeHomeScope(null)));
  afterEach(() => {
    globalThis.fetch = realFetch;
    setReplaying(false);
    bindHomeScope(null);
  });

  it("loads the automations, dropping what is malformed, and the notify services that are text", async () => {
    const sent = stubFetch(() => Response.json({ automations: [{ id: "doshy_a", entity: "automation.a", name: "Doshy: a", summary: "s", enabled: true, lastTriggered: "t" }, { id: "doshy_b", entity: "automation.b", name: "n", summary: "s", enabled: "yes", lastTriggered: 5 }, { id: 3 }, "x"], notify: ["notify.phone", 7] }));
    const list = await repo.loadAutomations();
    expect(sent[0].url).toBe("/api/ha/automation");
    expect(sent[0].init?.cache).toBe("no-store");
    expect(list.notify).toEqual(["notify.phone"]);
    expect(list.automations).toEqual([
      { id: "doshy_a", entity: "automation.a", name: "Doshy: a", summary: "s", enabled: true, lastTriggered: "t" },
      { id: "doshy_b", entity: "automation.b", name: "n", summary: "s", enabled: false, lastTriggered: null },
    ]);
  });

  it("gives an empty list for an answer that is not JSON", async () => {
    stubFetch(() => new Response("oops"));
    expect(await repo.loadAutomations()).toEqual({ automations: [], notify: [] });
  });

  it("throws the server's plain sentence, else a generic one", async () => {
    stubFetch(() => Response.json({ error: "Home Assistant would not let Doshy change automations." }, { status: 403 }));
    await expect(repo.loadAutomations()).rejects.toThrow("Home Assistant would not let Doshy change automations.");
    stubFetch(() => new Response("<html>", { status: 500 }));
    await expect(repo.createAutomation(KITCHEN_WINDOW_RECIPE)).rejects.toThrow("The dashboard server answered 500.");
  });

  it("creates only with the confirmation flag set", async () => {
    const sent = stubFetch(() => Response.json({ ok: true }));
    await repo.createAutomation(KITCHEN_WINDOW_RECIPE);
    expect(sent[0].init?.method).toBe("POST");
    expect(bodyOf(sent[0])).toEqual({ action: "create", confirm: true, recipe: KITCHEN_WINDOW_RECIPE });
  });

  it("switches on or off and deletes by id", async () => {
    const sent = stubFetch(() => Response.json({ ok: true }));
    await repo.setAutomationEnabled("doshy_a", true);
    await repo.setAutomationEnabled("doshy_a", false);
    await repo.deleteAutomation("doshy_a");
    expect(sent.map(bodyOf)).toEqual([{ action: "enable", id: "doshy_a" }, { action: "disable", id: "doshy_a" }, { action: "delete", id: "doshy_a" }]);
  });

  it("sends nothing from a history replay", async () => {
    const sent = stubFetch(() => Response.json({ ok: true }));
    setReplaying(true);
    await expect(repo.createAutomation(KITCHEN_WINDOW_RECIPE)).rejects.toThrow(REPLAY_OFF);
    await expect(repo.deleteAutomation("doshy_a")).rejects.toThrow(REPLAY_OFF);
    expect(sent).toHaveLength(0);
  });
});
