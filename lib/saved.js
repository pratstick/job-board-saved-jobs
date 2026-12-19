// Reading, writing and updating saved job IDs.
import { readFile, rename, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_SAVED_PATH = new URL("../saved.json", import.meta.url);

function toFsPath(filePath) {
  return filePath instanceof URL ? fileURLToPath(filePath) : filePath;
}

/** Load saved job IDs from disk. Returns [] if the file does not exist yet. */
export async function loadSavedIds(path = DEFAULT_SAVED_PATH) {
  try {
    const raw = await readFile(path, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((id) => typeof id === "string" && id.trim().length > 0))];
  } catch (err) {
    if (err?.code === "ENOENT") return [];
    throw err;
  }
}

/** Atomically write saved job IDs as formatted JSON. */
export async function saveSavedIds(ids, path = DEFAULT_SAVED_PATH) {
  const target = toFsPath(path);
  const tempPath = join(dirname(target), `.saved-${randomBytes(6).toString("hex")}.tmp`);
  await writeFile(tempPath, `${JSON.stringify(ids, null, 2)}\n`, "utf8");
  await rename(tempPath, target);
}

/** Map saved IDs to full job objects, deduplicating and ignoring unknown IDs. */
export function resolveSavedJobs(jobs, savedIds) {
  const byId = new Map(jobs.map((job) => [job.id, job]));
  const seen = new Set();
  const result = [];
  for (const id of savedIds) {
    if (seen.has(id)) continue;
    const job = byId.get(id);
    if (job) {
      seen.add(id);
      result.push(job);
    }
  }
  return result;
}

/** Add a jobId if not already present. */
export function addSavedId(savedIds, jobId) {
  if (savedIds.includes(jobId)) {
    return { ids: [...savedIds], added: false };
  }
  return { ids: [...savedIds, jobId], added: true };
}

/** Remove a jobId if present. */
export function removeSavedId(savedIds, jobId) {
  const next = savedIds.filter((id) => id !== jobId);
  return { ids: next, removed: next.length !== savedIds.length };
}
