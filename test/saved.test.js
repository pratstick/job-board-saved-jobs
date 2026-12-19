import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";
import { loadJobs } from "../lib/jobs.js";
import {
  addSavedId,
  loadSavedIds,
  removeSavedId,
  resolveSavedJobs,
  saveSavedIds,
} from "../lib/saved.js";

async function withTempSavedPath(fn) {
  const dir = await mkdtemp(join(tmpdir(), "job-board-test-"));
  const savedPath = join(dir, "saved.json");
  try {
    await fn(savedPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function withServer(savedPath, fn) {
  const server = createApp({ savedPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

test("pure helpers add, deduplicate, remove and resolve saved jobs", async () => {
  const jobs = await loadJobs();

  assert.deepEqual(addSavedId([], "j1"), { ids: ["j1"], added: true });
  assert.deepEqual(addSavedId(["j1"], "j1"), { ids: ["j1"], added: false });
  assert.deepEqual(removeSavedId(["j1", "j2"], "j1"), { ids: ["j2"], removed: true });
  assert.deepEqual(removeSavedId(["j2"], "j999"), { ids: ["j2"], removed: false });

  const resolved = resolveSavedJobs(jobs, ["j2", "missing", "j2", "j4"]);
  assert.deepEqual(resolved.map((j) => j.id), ["j2", "j4"]);
});

test("storage helpers return empty list when missing and round-trip saved IDs", async () => {
  await withTempSavedPath(async (savedPath) => {
    assert.deepEqual(await loadSavedIds(savedPath), []);
    await saveSavedIds(["j1", "j6"], savedPath);
    assert.deepEqual(await loadSavedIds(savedPath), ["j1", "j6"]);
  });
});

test("API saves, deduplicates, lists, persists and removes jobs", async () => {
  await withTempSavedPath(async (savedPath) => {
    await withServer(savedPath, async (baseUrl) => {
      const initial = await fetch(`${baseUrl}/api/saved`);
      assert.equal(initial.status, 200);
      assert.deepEqual(await initial.json(), []);

      const saveFirst = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j2" }),
      });
      assert.equal(saveFirst.status, 201);
      assert.equal((await saveFirst.json()).id, "j2");

      // Saving the same job twice keeps one copy.
      const saveDuplicate = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j2" }),
      });
      assert.equal(saveDuplicate.status, 200);
      assert.equal((await saveDuplicate.json()).id, "j2");

      const listAfterSave = await fetch(`${baseUrl}/api/saved`);
      const saved = await listAfterSave.json();
      assert.equal(saved.length, 1);
      assert.equal(saved[0].company, "Kite Learning");
    });

    // Fresh server instance reads persisted saved.json.
    await withServer(savedPath, async (baseUrl) => {
      const afterRestart = await fetch(`${baseUrl}/api/saved`);
      assert.equal(afterRestart.status, 200);
      assert.deepEqual((await afterRestart.json()).map((j) => j.id), ["j2"]);

      const removeOk = await fetch(`${baseUrl}/api/saved/j2`, { method: "DELETE" });
      assert.equal(removeOk.status, 200);
      assert.deepEqual(await removeOk.json(), { removed: "j2" });

      const removeAgain = await fetch(`${baseUrl}/api/saved/j2`, { method: "DELETE" });
      assert.equal(removeAgain.status, 404);
      assert.ok((await removeAgain.json()).error);

      const finalList = await fetch(`${baseUrl}/api/saved`);
      assert.deepEqual(await finalList.json(), []);
    });
  });
});

test("API rejects unknown job IDs and bad request bodies with clear errors", async () => {
  await withTempSavedPath(async (savedPath) => {
    await withServer(savedPath, async (baseUrl) => {
      const unknown = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "does-not-exist" }),
      });
      assert.equal(unknown.status, 404);
      assert.ok((await unknown.json()).error);

      const missingId = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(missingId.status, 400);
      assert.ok((await missingId.json()).error);

      const badJson = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not json",
      });
      assert.equal(badJson.status, 400);
      assert.ok((await badJson.json()).error);
    });
  });
});
