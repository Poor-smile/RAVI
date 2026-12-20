import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createFirstRunStore } from "../desktop/first-run-store.mjs";

test("completion survives a new process/store and only an explicit reset clears it", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "raavi-first-run-"));
  try {
    const file = path.join(directory, "first-run.json");
    const store = createFirstRunStore(file);
    assert.equal((await store.get()).completed, false);
    await store.complete();
    assert.equal(JSON.parse(await readFile(file, "utf8")).completed, true);
    const restarted = createFirstRunStore(file);
    assert.equal((await restarted.get()).completed, true);
    await restarted.reset();
    assert.equal((await createFirstRunStore(file).get()).completed, false);
    await writeFile(file, "invalid-json");
    assert.equal((await createFirstRunStore(file).get()).completed, false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("a failed completion write rejects instead of reporting success", async () => {
  const store = createFirstRunStore(path.join(os.tmpdir(), `missing-${Date.now()}`, "first-run.json"));
  await assert.rejects(store.complete());
});
