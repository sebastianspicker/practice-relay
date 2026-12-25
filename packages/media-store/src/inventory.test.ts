/** Legacy filesystem inventory completeness and identity checks. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, realpath, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { Database } from "@practice-relay/database";
import { importMediaSnapshot, scanFilesystemMediaInventory } from "./inventory.ts";
import { createFilesystemMediaStore } from "./filesystem-media-store.ts";
import { removeStaleTemporaries } from "./staging.ts";

async function withRoot(run: (root: string) => Promise<void>): Promise<void> {
  const root = await mkdtemp(path.join(await realpath(os.tmpdir()), "practice-relay-inventory-"));
  try { await run(root); } finally { await rm(root, { recursive: true, force: true }); }
}

test("filesystem inventory rejects orphan object bytes", async () => withRoot(async (root) => {
  await mkdir(path.join(root, "record"), { mode: 0o700 });
  await writeFile(path.join(root, "record/orphan.bin"), "orphan", { mode: 0o600 });
  await assert.rejects(scanFilesystemMediaInventory(root), /has no metadata: record\/orphan\.bin/u);
}));

test("filesystem inventory rejects root files and hidden object artifacts", async () => withRoot(async (root) => {
  await writeFile(path.join(root, "orphan.bin"), "orphan", { mode: 0o600 });
  await assert.rejects(scanFilesystemMediaInventory(root), /unsupported media inventory entry: orphan\.bin/u);
  await rm(path.join(root, "orphan.bin"));
  await mkdir(path.join(root, "record"), { mode: 0o700 });
  await writeFile(path.join(root, "record/.orphan.bin"), "orphan", { mode: 0o600 });
  await assert.rejects(scanFilesystemMediaInventory(root), /has no metadata: record\/\.orphan\.bin/u);
}));

test("filesystem inventory rejects a sidecar assigned to the wrong record", async () => withRoot(async (root) => {
  const bytes = Buffer.from("media");
  await mkdir(path.join(root, "record"), { mode: 0o700 });
  await writeFile(path.join(root, "record/take.bin"), bytes, { mode: 0o600 });
  await writeFile(path.join(root, "record/take.bin.meta.json"), JSON.stringify({
    storageKey: "record/take.bin",
    recordId: "different-record",
    takeId: "take",
    contentType: "application/octet-stream",
    byteSize: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    createdAt: new Date().toISOString(),
  }), { mode: 0o600 });
  await assert.rejects(scanFilesystemMediaInventory(root), /metadata record mismatch/u);
}));

test("filesystem inventory accepts explicitly known state-managed objects", async () => withRoot(async (root) => {
  await mkdir(path.join(root, "record"), { mode: 0o700 });
  await writeFile(path.join(root, "record/managed.bin"), "managed", { mode: 0o600 });
  const inventory = await scanFilesystemMediaInventory(root, {
    knownStorageKeys: new Set(["record/managed.bin"]),
  });
  assert.deepEqual(inventory.entries, []);
}));

test("snapshot import locks and rejects a nonempty media namespace even for no items", async () => {
  const queries: string[] = [];
  const database = {
    async query(text: string) {
      queries.push(text);
      if (text.includes("AS count")) return { rows: [{ count: "1" }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Database;
  await assert.rejects(
    importMediaSnapshot(database, { items: [], dryRun: true }),
    /destination namespace is not empty/u,
  );
  assert.match(queries[0]!, /pg_advisory_xact_lock/u);
  assert.match(queries[1]!, /practice_relay_media_cleanup_jobs/u);
});

test("filesystem inventory skips temporaries left by an interrupted write or delete", async () => withRoot(async (root) => {
  const uuid = "0f8fad5b-d9cb-469f-a165-70867728950e";
  await writeFile(path.join(root, `.${uuid}.tmp`), "{}", { mode: 0o600 });
  await mkdir(path.join(root, "record"), { mode: 0o700 });
  await writeFile(path.join(root, `record/.${uuid}.delete`), "old", { mode: 0o600 });
  await writeFile(path.join(root, `record/take.bin.${uuid}.tmp`), "partial", { mode: 0o600 });
  assert.deepEqual((await scanFilesystemMediaInventory(root)).entries, []);
  await writeFile(path.join(root, "record/.not-a-uuid.tmp"), "x", { mode: 0o600 });
  await assert.rejects(scanFilesystemMediaInventory(root), /has no metadata/u);
}));

test("a complete inventory covers objects tracked only by the store's state file", async () => withRoot(async (root) => {
  const store = createFilesystemMediaStore(root);
  await store.initialize();
  const reservation = await store.reserveUpload({ recordId: "record", takeId: "take", contentType: "video/mp4" });
  const staged = await store.stageUpload(reservation, Readable.from([Buffer.from("bytes")]));
  await store.storeUpload(reservation, staged);
  await store.attachUpload(reservation);
  await staged.cleanup();
  const { entries } = await scanFilesystemMediaInventory(root);
  assert.deepEqual(entries.map(({ storageKey, state, byteSize }) => [storageKey, state, byteSize]), [[reservation.storageKey, "attached", 5]]);
  await writeFile(path.join(root, reservation.storageKey), "other", { mode: 0o600 });
  await assert.rejects(scanFilesystemMediaInventory(root), /sha256/u);
}));

test("startup removes only day-old generated staging files", async () => withRoot(async (root) => {
  const name = (digit: string) => `${digit.repeat(8)}-0000-4000-8000-000000000000.stage`;
  for (const file of [name("a"), name("b"), "notes.stage"]) await writeFile(path.join(root, file), "x");
  const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
  await utimes(path.join(root, name("a")), old, old);
  await utimes(path.join(root, "notes.stage"), old, old);
  assert.equal(await removeStaleTemporaries(root), 1);
  assert.deepEqual((await readdir(root)).sort(), [name("b"), "notes.stage"].sort());
  assert.equal(await removeStaleTemporaries(path.join(root, "absent")), 0);
}));

test("startup skips only regular files named .DS_Store and names them", async (t) => withRoot(async (root) => {
  const warn = t.mock.method(console, "warn", () => undefined);
  await mkdir(path.join(root, "record"), { mode: 0o700 });
  for (const file of [".DS_Store", "record/.DS_Store"]) await writeFile(path.join(root, file), "finder", { mode: 0o600 });
  const started = createFilesystemMediaStore(root);
  await started.initialize();
  await started.close();
  assert.equal(warn.mock.callCount(), 2);
  assert.ok((await readdir(root)).includes(".DS_Store"), "the file is left alone");
  await assert.rejects(scanFilesystemMediaInventory(root), /unsupported media inventory entry: \.DS_Store/u, "migration stays strict");

  for (const name of [".DS_Store2", ".ds_store_copy", "notes.txt"]) {
    await writeFile(path.join(root, name), "x", { mode: 0o600 });
    await assert.rejects(createFilesystemMediaStore(root).initialize(), /unsupported media inventory entry/u, name);
    await rm(path.join(root, name));
  }
  await rm(path.join(root, ".DS_Store"));
  await symlink(path.join(root, "record"), path.join(root, ".DS_Store"));
  await assert.rejects(createFilesystemMediaStore(root).initialize(), /unsupported media inventory entry/u, "a link is not skipped");
}));
