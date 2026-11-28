import assert from "node:assert/strict";
import { describe, expect, it, test } from 'vitest';
import { HttpError } from "@/core/services/http/http.errors";
import { SHARED_SCOPE } from "@/core/services/db/connection.utils";
import { ResourcesSqliteRepository, deleteResource, getResource, getResourceInfo, listResources, putResource, resourceTotals } from "@/features/models/data/resources.sqlite.repository";
import { MAX_RESOURCE_BYTES, MAX_TOTAL_BYTES } from "@/features/models/domain/resources.constants";
import { FakeDatabaseService } from "@test/core/services/db/database.service.fake";
import { tempDb } from "@test/core/services/db/test-db.harness";

const refused = (status: number, code?: string) => (e: unknown) => e instanceof HttpError && e.status === status && (!code || e.code === code);
const glb = (...bytes: number[]) => new Uint8Array([0x67, 0x6c, 0x54, 0x46, ...bytes]);
const model = (id: string, data: Uint8Array, name = id) => ({ id, kind: "model", name, mime: "model/gltf-binary", meta: { ext: "glb" }, data });
const blobs = (db: Parameters<typeof putResource>[0]) => Number(db.prepare("SELECT COUNT(*) AS n FROM blobs").get()?.n);

test("a stored file comes back byte for byte, with its type, name and details", () => {
  const t = tempDb();
  const bytes = glb(...Array.from({ length: 300 }, (_, i) => i % 256));
  const info = putResource(t.db, model("m_1", bytes, "Sofa"), 1000);
  assert.equal(info.size, bytes.byteLength);
  assert.equal(info.hash.length, 64);
  const got = getResource(t.db, "m_1")!;
  assert.deepEqual(Buffer.from(got.data), Buffer.from(bytes));
  assert.equal(got.info.mime, "model/gltf-binary");
  assert.equal(got.info.name, "Sofa");
  assert.deepEqual(got.info.meta, { ext: "glb" });
  assert.equal(getResource(t.db, "nope"), null);
  t.cleanup();
});

test("the same contents under different ids are stored once, and freed with the last user", () => {
  const t = tempDb();
  const a = putResource(t.db, model("m_a", glb(1, 2, 3)));
  const b = putResource(t.db, model("m_b", glb(1, 2, 3)));
  assert.equal(a.deduped, false);
  assert.equal(b.deduped, true);
  assert.equal(a.hash, b.hash);
  assert.equal(blobs(t.db), 1);
  assert.deepEqual(resourceTotals(t.db), { count: 2, bytes: 7, limit: resourceTotals(t.db).limit }, "counted once");
  assert.equal(deleteResource(t.db, "m_a"), true);
  assert.equal(blobs(t.db), 1, "still used by m_b");
  assert.deepEqual(Buffer.from(getResource(t.db, "m_b")!.data), Buffer.from(glb(1, 2, 3)));
  assert.equal(deleteResource(t.db, "m_b"), true);
  assert.equal(blobs(t.db), 0);
  assert.equal(deleteResource(t.db, "m_b"), false);
  t.cleanup();
});

test("replacing an id with new contents frees the old ones and keeps the creation time", () => {
  const t = tempDb();
  putResource(t.db, model("m_a", glb(1)), 1000);
  const again = putResource(t.db, model("m_a", glb(2, 2)), 9000);
  assert.equal(again.createdAt, 1000);
  assert.equal(blobs(t.db), 1);
  assert.equal(getResource(t.db, "m_a")!.info.size, 6);
  t.cleanup();
});

test("a file over 25 MB is refused, one of exactly 25 MB is kept", () => {
  const t = tempDb();
  assert.throws(() => putResource(t.db, model("big", new Uint8Array(MAX_RESOURCE_BYTES + 1).fill(7))), refused(413, "too_big"));
  assert.equal(blobs(t.db), 0);
  assert.equal(putResource(t.db, model("edge", new Uint8Array(MAX_RESOURCE_BYTES).fill(7))).size, MAX_RESOURCE_BYTES);
  t.cleanup();
});

test("past the total allowance new files are refused with a clear message, but duplicates and deletes still work", () => {
  const t = tempDb();
  const limit = 100;
  putResource(t.db, model("a", new Uint8Array(60).fill(1)), 1, limit);
  assert.throws(() => putResource(t.db, model("b", new Uint8Array(60).fill(2)), 2, limit), refused(413, "full"));
  assert.equal(putResource(t.db, model("c", new Uint8Array(60).fill(1)), 3, limit).deduped, true, "same contents cost nothing");
  deleteResource(t.db, "a");
  deleteResource(t.db, "c");
  assert.doesNotThrow(() => putResource(t.db, model("b", new Uint8Array(60).fill(2)), 4, limit));
  t.cleanup();
});

test("ids, kinds, types, empty files and details are validated; nothing is written on refusal", () => {
  const t = tempDb();
  const good = model("ok", glb(1));
  for (const id of ["", "a b", "a/b", "../x", "x".repeat(65), "é"]) assert.throws(() => putResource(t.db, { ...good, id }), refused(400, "bad_id"), id);
  assert.throws(() => putResource(t.db, { ...good, kind: "video" }), refused(400, "bad_kind"));
  assert.throws(() => putResource(t.db, { ...good, kind: "piece" }), refused(415, "bad_type"), "a model type is not a piece");
  assert.throws(() => putResource(t.db, { ...good, mime: "text/html" }), refused(415, "bad_type"));
  assert.throws(() => putResource(t.db, { ...good, data: new Uint8Array(0) }), refused(400, "empty"));
  assert.throws(() => putResource(t.db, { ...good, meta: [1] }), refused(400, "bad_meta"));
  assert.throws(() => putResource(t.db, { ...good, meta: { pad: "x".repeat(9000) } }), refused(400, "bad_meta"));
  assert.equal(listResources(t.db).length, 0);
  assert.equal(blobs(t.db), 0);
  assert.equal(putResource(t.db, { ...good, mime: "Model/GLTF-Binary; charset=x" }).mime, "model/gltf-binary", "type parameters are dropped");
  t.cleanup();
});

test("a city model is kept as opaque bytes and refused as readable text", () => {
  const t = tempDb();
  const city = { id: "c1", kind: "city", mime: "application/octet-stream", data: new Uint8Array([0x1f, 0x8b, 8]) };
  assert.equal(putResource(t.db, city).kind, "city");
  assert.throws(() => putResource(t.db, { ...city, id: "c2", mime: "text/html" }), refused(415, "bad_type"));
  t.cleanup();
});

test("names are plain text: markup and control characters become spaces, length is bounded", () => {
  const t = tempDb();
  assert.equal(putResource(t.db, model("n1", glb(1), "<script>alert(1)</script>\u0007Sofa")).name, "script alert(1) /script Sofa");
  assert.equal(putResource(t.db, model("n2", glb(2), "y".repeat(500))).name.length, 120);
  assert.equal(putResource(t.db, model("n3", glb(3), "   ")).name, "n3");
  t.cleanup();
});

test("lists carry no file contents; JSON pieces can be listed with their parsed contents", () => {
  const t = tempDb();
  putResource(t.db, model("m_1", glb(1)), 1000);
  const piece = { kind: "my_table_ab12", name: "Table", w: 1, d: 1, h: 1, parts: [], at: 1 };
  putResource(t.db, { id: "my_table_ab12", kind: "piece", name: "Table", mime: "application/json", data: new TextEncoder().encode(JSON.stringify(piece)) }, 2000);
  const plain = listResources(t.db);
  assert.deepEqual(plain.map((r) => r.id), ["my_table_ab12", "m_1"], "newest first");
  assert.ok(plain.every((r) => !("data" in r) && !("json" in r)));
  assert.deepEqual(listResources(t.db, { kind: "model" }).map((r) => r.id), ["m_1"]);
  const inline = listResources(t.db, { kind: "piece", inline: true });
  assert.deepEqual(inline[0].json, piece);
  assert.deepEqual(listResources(t.db, { inline: true }).map((r) => r.id), ["my_table_ab12"], "inline lists JSON resources only");
  t.cleanup();
});

test("the details of a file can be read without its contents", () => {
  const t = tempDb();
  const info = putResource(t.db, model("m_x", glb(9, 8, 7), "Lamp"), 1000);
  assert.deepEqual(getResourceInfo(t.db, "m_x"), { ...getResource(t.db, "m_x")!.info });
  assert.equal(getResourceInfo(t.db, "m_x")!.hash, info.hash);
  assert.equal(getResourceInfo(t.db, "nope"), null);
  t.cleanup();
});

test("Poly Haven lighting pictures and textures are kept only when they really are one", () => {
  const t = tempDb();
  const hdr = new Uint8Array([...new TextEncoder().encode("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 4 +X 8\n"), ...new Uint8Array(80)]);
  assert.equal(putResource(t.db, { id: "hdri-a", kind: "hdri", mime: "application/octet-stream", data: hdr }).kind, "hdri");
  assert.throws(() => putResource(t.db, { id: "hdri-b", kind: "hdri", mime: "application/octet-stream", data: new Uint8Array(200) }), refused(415, "bad_type"));
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
  const head = new TextEncoder().encode(JSON.stringify({ v: 1, asset: "x", name: "X", authors: [], maps: { diff: { off: 0, len: jpeg.length } } }));
  const file = new Uint8Array(8 + head.length + jpeg.length);
  file.set(new TextEncoder().encode("DMAT"));
  new DataView(file.buffer).setUint32(4, head.length, true);
  file.set(head, 8);
  file.set(jpeg, 8 + head.length);
  assert.equal(putResource(t.db, { id: "mat-a", kind: "material", mime: "application/octet-stream", data: file }).kind, "material");
  assert.throws(() => putResource(t.db, { id: "mat-b", kind: "material", mime: "application/octet-stream", data: jpeg }), refused(415, "bad_type"));
  t.cleanup();
});

// ---------- the repository class on a scope ----------

describe("ResourcesSqliteRepository", () => {
  const open = () => {
    const t = tempDb();
    return { ...t, repo: new ResourcesSqliteRepository(new FakeDatabaseService(t.db)) };
  };

  it("keeps, lists, reads and removes through the scope, like the functions on the connection", () => {
    const t = open();
    try {
      const saved = t.repo.put(SHARED_SCOPE, model("m_1", glb(1, 2), "Sofa"), 100);
      t.repo.put(SHARED_SCOPE, { id: "p_1", kind: "piece", mime: "application/json", data: new TextEncoder().encode('{"a":1}') }, 200);

      expect(saved).toMatchObject({ id: "m_1", kind: "model", name: "Sofa", size: 6, deduped: false });
      expect(t.repo.list(SHARED_SCOPE).map((r) => r.id)).toEqual(["p_1", "m_1"]);
      expect(t.repo.list(SHARED_SCOPE, { kind: "piece", inline: true })[0].json).toEqual({ a: 1 });
      expect(t.repo.info(SHARED_SCOPE, "m_1")?.hash).toBe(saved.hash);
      expect(Array.from(t.repo.get(SHARED_SCOPE, "m_1")?.data ?? [])).toEqual(Array.from(glb(1, 2)));
      expect(t.repo.totals(SHARED_SCOPE)).toMatchObject({ count: 2, limit: MAX_TOTAL_BYTES });

      expect(t.repo.remove(SHARED_SCOPE, "m_1")).toBe(true);
      expect(t.repo.remove(SHARED_SCOPE, "m_1")).toBe(false);
      expect(t.repo.get(SHARED_SCOPE, "m_1")).toBeNull();
      expect(t.repo.info(SHARED_SCOPE, "m_1")).toBeNull();
    } finally {
      t.cleanup();
    }
  });

  it("refuses with the allowance given and writes nothing", () => {
    const t = open();
    try {
      expect(() => t.repo.put(SHARED_SCOPE, model("big", glb(1, 2, 3)), 1, 2)).toThrow(expect.objectContaining({ status: 413, code: "full" }));
      expect(t.repo.totals(SHARED_SCOPE).count).toBe(0);
    } finally {
      t.cleanup();
    }
  });
});
