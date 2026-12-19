const jobsList = document.getElementById("jobs");
const savedList = document.getElementById("saved-jobs");
const savedCount = document.getElementById("saved-count");
const savedEmpty = document.getElementById("saved-empty");
const statusEl = document.getElementById("status");
const search = document.getElementById("search");

let currentJobs = [];
let savedJobs = [];
let savedIds = new Set();

function formatJob(job) {
  return `${job.title} at ${job.company}, ${job.location}. Rs ${job.stipend.toLocaleString("en-IN")} a month.`;
}

function setStatus(message = "") {
  statusEl.textContent = message;
}

function renderJobs() {
  jobsList.innerHTML = "";
  for (const job of currentJobs) {
    const li = document.createElement("li");

    const text = document.createElement("span");
    text.textContent = formatJob(job);

    const btn = document.createElement("button");
    const isSaved = savedIds.has(job.id);
    btn.type = "button";
    btn.textContent = isSaved ? "Saved" : "Save";
    btn.disabled = isSaved;
    btn.addEventListener("click", () => saveJob(job.id));

    li.append(text, btn);
    jobsList.append(li);
  }
}

function renderSaved() {
  savedCount.textContent = String(savedJobs.length);
  savedEmpty.hidden = savedJobs.length > 0;
  savedList.innerHTML = "";

  for (const job of savedJobs) {
    const li = document.createElement("li");

    const text = document.createElement("span");
    text.textContent = formatJob(job);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "remove";
    btn.textContent = "Remove";
    btn.addEventListener("click", () => removeJob(job.id));

    li.append(text, btn);
    savedList.append(li);
  }
}

async function fetchSaved() {
  const res = await fetch("/api/saved");
  if (!res.ok) {
    throw new Error("Could not load saved jobs.");
  }
  savedJobs = await res.json();
  savedIds = new Set(savedJobs.map((job) => job.id));
  renderSaved();
  renderJobs();
}

async function show(query = "") {
  try {
    setStatus("");
    const res = await fetch(`/api/jobs?q=${encodeURIComponent(query)}`);
    if (!res.ok) {
      throw new Error("Could not load jobs.");
    }
    currentJobs = await res.json();
    renderJobs();
  } catch (err) {
    setStatus(err.message);
  }
}

async function saveJob(jobId) {
  try {
    setStatus("");
    const res = await fetch("/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error ?? "Could not save job.");
    }
    await fetchSaved();
  } catch (err) {
    setStatus(err.message);
  }
}

async function removeJob(jobId) {
  try {
    setStatus("");
    const res = await fetch(`/api/saved/${encodeURIComponent(jobId)}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error ?? "Could not remove saved job.");
    }
    await fetchSaved();
  } catch (err) {
    setStatus(err.message);
  }
}

search.addEventListener("input", () => show(search.value));

async function init() {
  try {
    setStatus("");
    await Promise.all([show(), fetchSaved()]);
  } catch (err) {
    setStatus(err.message);
  }
}

init();
