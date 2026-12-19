// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { findJob, loadJobs, searchJobs } from "./lib/jobs.js";
import {
  DEFAULT_SAVED_PATH,
  addSavedId,
  loadSavedIds,
  removeSavedId,
  resolveSavedJobs,
  saveSavedIds,
} from "./lib/saved.js";

const PORT = Number(process.env.PORT ?? 3000);
const DEFAULT_JOBS_PATH = new URL("./jobs.json", import.meta.url);
const MAX_BODY_BYTES = 64 * 1024;

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw createHttpError(413, "Request body too large");
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    throw createHttpError(400, "Invalid JSON");
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw createHttpError(400, "Invalid JSON");
  }
}

export function createApp({ jobsPath = DEFAULT_JOBS_PATH, savedPath = DEFAULT_SAVED_PATH } = {}) {
  let writeChain = Promise.resolve();

  function enqueueWrite(task) {
    const result = writeChain.then(task);
    writeChain = result.catch(() => {});
    return result;
  }

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");

      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs(jobsPath);
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }

      if (req.method === "GET" && url.pathname === "/api/saved") {
        const [jobs, savedIds] = await Promise.all([loadJobs(jobsPath), loadSavedIds(savedPath)]);
        return sendJson(res, 200, resolveSavedJobs(jobs, savedIds));
      }

      if (req.method === "POST" && url.pathname === "/api/saved") {
        const body = await readJsonBody(req);
        const jobId = typeof body?.jobId === "string" ? body.jobId.trim() : "";
        if (!jobId) {
          return sendJson(res, 400, { error: "jobId is required" });
        }
        const jobs = await loadJobs(jobsPath);
        const job = findJob(jobs, jobId);
        if (!job) {
          return sendJson(res, 404, { error: "Job not found" });
        }
        const { added } = await enqueueWrite(async () => {
          const savedIds = await loadSavedIds(savedPath);
          const next = addSavedId(savedIds, jobId);
          if (next.added) {
            await saveSavedIds(next.ids, savedPath);
          }
          return next;
        });
        return sendJson(res, added ? 201 : 200, job);
      }

      if (req.method === "DELETE" && url.pathname.startsWith("/api/saved/")) {
        const rawId = url.pathname.slice("/api/saved/".length);
        let jobId;
        try {
          jobId = decodeURIComponent(rawId).trim();
        } catch {
          return sendJson(res, 400, { error: "Invalid jobId" });
        }
        if (!jobId) {
          return sendJson(res, 400, { error: "jobId is required" });
        }
        const { removed } = await enqueueWrite(async () => {
          const savedIds = await loadSavedIds(savedPath);
          const next = removeSavedId(savedIds, jobId);
          if (next.removed) {
            await saveSavedIds(next.ids, savedPath);
          }
          return next;
        });
        if (!removed) {
          return sendJson(res, 404, { error: "Saved job not found" });
        }
        return sendJson(res, 200, { removed: jobId });
      }

      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/app.js")) {
        const file = url.pathname === "/" ? "index.html" : "app.js";
        const type = file.endsWith(".html") ? "text/html" : "text/javascript";
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (err?.status) {
        return sendJson(res, err.status, { error: err.message });
      }
      console.error(err);
      sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}
