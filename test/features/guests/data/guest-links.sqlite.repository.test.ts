import assert from "node:assert/strict";
import type { DatabaseSync } from "node:sqlite";
import { test } from 'vitest';
import { SHARED_SCOPE } from "@/core/services/db/connection.utils";
import { HttpError } from "@/core/services/http/http.errors";
import { GuestLinksSqliteRepository } from "@/features/guests/data/guest-links.sqlite.repository";
import { MAX_LINKS_PER_PLAN, TOUCH_EVERY_MS } from "@/features/guests/domain/guest-links.constants";
import type { NewLinkRow } from "@/features/guests/domain/guest-links.repository.interface";
import { DashboardsSqliteRepository } from "@/features/plans/data/dashboards.sqlite.repository";
import { parseCreateBody } from "@/features/plans/domain/dashboard-input.utils";
import { UNDO_WINDOW_MS } from "@/features/plans/domain/plans.constants";
import { FakeDatabaseService } from "@test/core/services/db/database.service.fake";
import { tempDb } from "@test/core/services/db/test-db.harness";
import { guestStack, makeLink } from "./guests.harness";

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const scope = SHARED_SCOPE;
const refused = (status: number, code?: string) => (e: unknown) => e instanceof HttpError && e.status === status && (!code || e.code === code);
let seq = 0;
const row = (over: Partial<NewLinkRow> = {}): NewLinkRow => ({ id: `id${++seq}`, dashboardId: 1, tokenHash: `${seq}`.padStart(64, "0"), pinHash: null, pinSalt: null, createdAt: NOW, expiresAt: null, label: "", live: false, location: false, ...over });
const base = { dashboardId: 1, label: "", pin: null, expires: "7d", live: false, location: false } as const;

function open() {
  const t = tempDb();
  const database = new FakeDatabaseService(t.db);
  const dashboards = new DashboardsSqliteRepository(database);
  return { ...t, dashboards, repo: new GuestLinksSqliteRepository(database, dashboards) };
}

/** Every value in every table of the database, as text: what a stolen database file would show. */
function everythingStored(db: DatabaseSync): string {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => String(r.name));
  return tables.map((t) => JSON.stringify(db.prepare(`SELECT * FROM "${t}"`).all())).join("\n");
}

test("a new link comes with its token once; the database holds only the token's hash and the PIN's salted hash", async () => {
  const t = tempDb();
  const stack = guestStack(t.db);
  const { link, token } = await makeLink(t.db, { ...base, pin: "482913", label: "Mum's iPad" }, NOW);
  assert.equal(link.pin, true);
  assert.equal(link.label, "Mum's iPad");
  assert.equal(link.expiresAt, NOW + 7 * 24 * HOUR);
  const stored = everythingStored(t.db);
  assert.ok(!stored.includes(token), "the address is not in the database");
  assert.ok(!stored.includes("482913"), "neither is the PIN");
  assert.ok(stored.includes(stack.secrets.hashToken(token)));
  assert.equal(stack.links.findByTokenHash(scope, stack.secrets.hashToken(token))?.id, link.id);
  assert.ok(!JSON.stringify(stack.linksUseCase.list(scope, "1", NOW)).includes(token), "the list never carries a token");
  t.cleanup();
});

test("a token's hash finds its link; any other hash finds nothing", () => {
  const t = open();
  const stored = t.repo.create(scope, row({ tokenHash: "a".repeat(64) }));
  assert.equal(t.repo.findByTokenHash(scope, "a".repeat(64))?.id, stored.id);
  for (const other of ["a".repeat(63) + "b", "b".repeat(64), "", "' OR 1=1 --"]) assert.equal(t.repo.findByTokenHash(scope, other), null, other);
  t.cleanup();
});

test("a plan can have 10 links; an eleventh is refused until one is revoked; every plan counts for itself", () => {
  const t = open();
  const second = t.dashboards.create(scope, parseCreateBody({ name: "Beach house" }), NOW);
  const ids: string[] = [];
  for (let i = 0; i < MAX_LINKS_PER_PLAN; i++) ids.push(t.repo.create(scope, row()).id);
  assert.throws(() => t.repo.create(scope, row()), refused(409, "too_many"));
  assert.equal(t.repo.create(scope, row({ dashboardId: second.id })).label, "");
  assert.equal(t.repo.revoke(scope, ids[0]), true);
  t.repo.create(scope, row());
  t.cleanup();
});

test("revoking removes the link at once; a second try, or an id that is not one, says no", () => {
  const t = open();
  const link = t.repo.create(scope, row({ tokenHash: "c".repeat(64) }));
  assert.equal(t.repo.revoke(scope, link.id), true);
  assert.equal(t.repo.findByTokenHash(scope, "c".repeat(64)), null);
  assert.equal(t.repo.revoke(scope, link.id), false);
  assert.equal(t.repo.revoke(scope, "x'; DROP TABLE guest_links; --"), false);
  assert.deepEqual(t.repo.list(scope, 1), []);
  t.cleanup();
});

test("the list is newest first and `last used` is written at most once a minute", () => {
  const t = open();
  const a = t.repo.create(scope, row({ label: "A", tokenHash: "d".repeat(64) }));
  t.repo.create(scope, row({ label: "B", live: true, location: true, createdAt: NOW + 5 }));
  assert.deepEqual(t.repo.list(scope, 1).map((l) => l.label), ["B", "A"]);
  const labelA = () => t.repo.list(scope, 1).find((l) => l.label === "A")?.lastUsedAt;
  t.repo.touch(scope, a, NOW + 100);
  assert.equal(labelA(), NOW + 100);
  t.repo.touch(scope, t.repo.findByTokenHash(scope, "d".repeat(64))!, NOW + 100 + TOUCH_EVERY_MS - 1);
  assert.equal(labelA(), NOW + 100, "not again within a minute");
  t.repo.touch(scope, t.repo.findByTokenHash(scope, "d".repeat(64))!, NOW + 100 + TOUCH_EVERY_MS);
  assert.equal(labelA(), NOW + 100 + TOUCH_EVERY_MS);
  t.cleanup();
});

test("an expired link stays in the list for a week, then goes when the next link is made", () => {
  const t = open();
  const old = t.repo.create(scope, row({ expiresAt: NOW + HOUR }));
  assert.ok(t.repo.list(scope, 1).some((l) => l.id === old.id));
  t.repo.create(scope, row({ createdAt: NOW + 8 * 24 * HOUR }));
  assert.ok(!t.repo.list(scope, 1).some((l) => l.id === old.id), "dropped when the next link is made");
  t.cleanup();
});

test("links belong to a plan: none for a plan that does not exist; they go when the plan is purged", () => {
  const t = open();
  assert.throws(() => t.repo.create(scope, row({ dashboardId: 99 })), refused(404));
  assert.throws(() => t.repo.list(scope, 99), refused(404));
  const d = t.dashboards.create(scope, parseCreateBody({ name: "Temp" }), NOW);
  t.repo.create(scope, row({ dashboardId: d.id, tokenHash: "e".repeat(64) }));
  t.dashboards.softDelete(scope, d.id, NOW);
  assert.equal(t.dashboards.purgeExpired(scope, NOW + UNDO_WINDOW_MS + 1), 1);
  assert.equal(t.repo.findByTokenHash(scope, "e".repeat(64)), null, "no orphan row keeps a working token");
  t.cleanup();
});
