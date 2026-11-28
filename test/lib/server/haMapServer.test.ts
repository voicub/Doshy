import assert from "node:assert/strict";
import { test } from 'vitest';
import { wsCommand, type Socket } from "@/lib/haNotify";
import { createPerson, deletePerson, listPersons, updatePerson } from "@/lib/server/haPersons";
import { createZone, deleteZone, listZones, updateZone } from "@/lib/server/haZones";
import { MapError, gated, type MapDeps } from "@/lib/server/haMapShared";

type Reply = { success: boolean; result?: unknown; error?: { code: string } } | "close";
/** A Home Assistant that is only a function: every command that reaches the (fake) socket is recorded. */
function fakeHa(handler: (cmd: Record<string, unknown>) => Reply, opts: { authInvalid?: boolean } = {}) {
  const sent: Record<string, unknown>[] = [];
  class FakeSocket implements Socket {
    onmessage: Socket["onmessage"] = null; onerror: Socket["onerror"] = null; onclose: Socket["onclose"] = null;
    constructor(_url: string) { queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ type: "auth_required" }) })); }
    send(data: string) {
      const m = JSON.parse(data);
      if (m.type === "auth") return void queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ type: opts.authInvalid ? "auth_invalid" : "auth_ok" }) }));
      sent.push(m);
      const r = handler(m);
      queueMicrotask(() => (r === "close" ? this.onclose?.({}) : this.onmessage?.({ data: JSON.stringify({ id: m.id, type: "result", ...r }) })));
    }
    close() {}
  }
  return { sent, run: (c: Record<string, unknown>) => wsCommand("http://ha", "secret-token", FakeSocket, c, "failed", 500) };
}

const S = (entity_id: string, attributes: object) => ({ entity_id, state: "x", attributes });
const states = [S("zone.home", { latitude: 1, longitude: 2, radius: 100 }), S("device_tracker.phone", { friendly_name: "Phone" }), S("person.ann", { friendly_name: "Ann", id: "ann" })];
const deps = (run: MapDeps["run"]): MapDeps => ({ run, states: async () => states });
const GYM = { id: "gym", name: "Gym", latitude: 3, longitude: 4, radius: 50, passive: false, icon: "" };

test("zones: list, create, update and delete send exactly the zone commands", async () => {
  let storage: unknown[] = [];
  const ha = fakeHa((c) => {
    if (c.type === "zone/list") return { success: true, result: storage };
    if (c.type === "zone/create") return (storage = [GYM]), { success: true, result: GYM };
    if (c.type === "zone/update") return (storage = [{ ...GYM, radius: 75 }]), { success: true, result: storage[0] };
    return (storage = []), { success: true, result: null };
  });
  const d = deps(ha.run);
  assert.equal((await listZones(d)).zones.length, 1);
  const made = await createZone(d, { name: "Gym", latitude: 3, longitude: 4, radius: 50 });
  assert.equal(made.zone.zoneId, "gym");
  assert.equal(made.zone.editable, true);
  assert.equal((await updateZone(d, { zoneId: "gym", radius: 75 })).zone.radius, 75);
  assert.deepEqual(await deleteZone(d, { zoneId: "gym", confirm: true }), { ok: true });
  assert.ok(ha.sent.every((m) => ["zone/list", "zone/create", "zone/update", "zone/delete"].includes(String(m.type))));
  assert.ok(ha.sent.every((m) => !("user_id" in m) && !("picture" in m)));
  assert.deepEqual(ha.sent.find((m) => m.type === "zone/update"), { id: 1, type: "zone/update", zone_id: "gym", radius: 75 });
});

test("zones: refusals never reach Home Assistant", async () => {
  const ha = fakeHa(() => ({ success: true, result: [] }));
  const d = deps(ha.run);
  for (const body of [{ name: "", latitude: 0, longitude: 0, radius: 5 }, { name: "x", latitude: 99, longitude: 0, radius: 5 }, { name: "x", latitude: 0, longitude: 0, radius: 0 }]) {
    await assert.rejects(createZone(d, body), (e: unknown) => e instanceof MapError && e.status === 400);
  }
  await assert.rejects(deleteZone(d, { zoneId: "gym" }), (e: unknown) => e instanceof MapError && /confirmation/.test(e.message));
  await assert.rejects(updateZone(d, { zoneId: "gym" }), MapError);
  assert.equal(ha.sent.length, 0);
});

test("zones: a non-admin token still lists rows, read-only, with a plain reason", async () => {
  const ha = fakeHa(() => ({ success: false, error: { code: "unauthorized" } }));
  const r = await listZones(deps(ha.run));
  assert.equal(r.zones.length, 1);
  assert.equal(r.zones[0].editable, false);
  assert.match(r.editError ?? "", /administrator/);
  await assert.rejects(updateZone(deps(ha.run), { zoneId: "gym", radius: 5 }), (e: unknown) => e instanceof MapError && e.status === 403 && !/secret-token/.test(e.message));
});

test("zones: not-editable, bad token and unreachable are plain sentences", async () => {
  const nf = fakeHa((c) => (c.type === "zone/delete" ? { success: false, error: { code: "not_found" } } : { success: true, result: [] }));
  await assert.rejects(deleteZone(deps(nf.run), { zoneId: "yaml", confirm: true }), (e: unknown) => e instanceof MapError && e.status === 404 && /cannot be edited/.test(e.message));
  const bad = fakeHa(() => ({ success: true }), { authInvalid: true });
  const r = await listZones(deps(bad.run));
  assert.match(r.editError ?? "", /refused the access token/);
  const gone = fakeHa(() => "close");
  assert.match((await listZones(deps(gone.run))).editError ?? "", /unreachable/);
  await assert.rejects(createZone(deps(gone.run), { name: "x", latitude: 0, longitude: 0, radius: 5 }), (e: unknown) => e instanceof MapError && e.status === 502 && /unreachable/.test(e.message));
});

test("the gate refuses any other command", async () => {
  const ha = fakeHa(() => ({ success: true }));
  const run = gated(ha.run);
  for (const type of ["call_service", "config/auth/delete", "person/update_user", ""]) assert.throws(() => run({ type }), MapError);
  assert.equal(ha.sent.length, 0);
});

test("persons: list reads storage, create/update send only name and trackers, delete needs confirm", async () => {
  let storage: unknown[] = [{ id: "ann", name: "Ann", user_id: "u1", device_trackers: [], picture: "/x.png" }];
  const ha = fakeHa((c) => {
    if (c.type === "person/list") return { success: true, result: { storage, config: [] } };
    if (c.type === "person/create") return (storage = [...storage, { id: "bob", name: "Bob", device_trackers: ["device_tracker.phone"] }]), { success: true, result: { id: "bob" } };
    if (c.type === "person/update") return (storage = [{ id: "ann", name: "Ann B", device_trackers: ["device_tracker.phone"] }]), { success: true, result: {} };
    return { success: true, result: null };
  });
  const d = deps(ha.run);
  const l = await listPersons(d);
  assert.deepEqual(l.persons.map((p) => [p.entityId, p.editable]), [["person.ann", true]]);
  assert.deepEqual(l.trackers, [{ entityId: "device_tracker.phone", name: "Phone" }]);
  assert.equal((await createPerson(d, { name: "Bob", deviceTrackers: ["device_tracker.phone"] })).person.personId, "bob");
  const u = await updatePerson(d, { personId: "ann", name: "Ann B", deviceTrackers: ["device_tracker.phone"], user_id: "evil", picture: "evil" });
  assert.equal(u.person.name, "Ann B");
  await assert.rejects(updatePerson(d, { personId: "ann", deviceTrackers: ["device_tracker.ghost"] }), (e: unknown) => e instanceof MapError && e.status === 400);
  await assert.rejects(deletePerson(d, { personId: "ann" }), MapError);
  assert.deepEqual(await deletePerson(d, { personId: "ann", confirm: true }), { ok: true });
  for (const m of ha.sent) {
    assert.ok(["person/list", "person/create", "person/update", "person/delete"].includes(String(m.type)));
    assert.ok(!("user_id" in m) && !("picture" in m));
  }
  assert.deepEqual(ha.sent.find((m) => m.type === "person/update"), { id: 1, type: "person/update", person_id: "ann", name: "Ann B", device_trackers: ["device_tracker.phone"] });
});
