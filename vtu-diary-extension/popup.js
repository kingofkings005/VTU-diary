const HEADERS = [
  "date", "hours_worked", "work_summary", "reference_links",
  "skills_used", "learnings_outcomes", "blockers_risks",
];

const fileInput = document.querySelector("#csvFile");
const statusBox = document.querySelector("#status");
const previewBox = document.querySelector("#preview");
const startButton = document.querySelector("#start");
const resumeButton = document.querySelector("#resume");
const stopButton = document.querySelector("#stop");
let savedBatch = null;
let readyRows = [];
let retryTimer = null;

function watchRetryCountdown() {
  if (retryTimer) clearInterval(retryTimer);
  const tick = async () => {
    const { diaryBatch } = await chrome.storage.local.get("diaryBatch");
    if (diaryBatch?.status !== "waiting" || !diaryBatch.retryAt) {
      clearInterval(retryTimer);
      retryTimer = null;
      return;
    }
    const seconds = Math.max(0, Math.ceil((diaryBatch.retryAt - Date.now()) / 1000));
    const date = diaryBatch.rows?.[diaryBatch.nextIndex]?.date || "current date";
    statusBox.textContent = `Progress ${diaryBatch.nextIndex}/${diaryBatch.rows.length}. Retrying ${date} automatically in ${seconds}s.`;
  };
  tick();
  retryTimer = setInterval(tick, 500);
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  if (!rows.length) throw new Error("CSV is empty.");
  const headers = rows.shift().map(h => h.trim());
  const missing = HEADERS.filter(h => !headers.includes(h));
  if (missing.length) throw new Error(`Missing columns: ${missing.join(", ")}`);
  return rows.map(values => Object.fromEntries(headers.map((h, i) => [h, (values[i] || "").trim()])))
    .filter(r => Object.values(r).some(Boolean));
}

function isoDate(input) {
  const m = input.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!m) throw new Error(`Date "${input}" must be DD/MM/YYYY or DD-MM-YYYY.`);
  const day = Number(m[1]), month = Number(m[2]), year = Number(m[3]);
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day)
    throw new Error(`Date "${input}" is invalid.`);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function validate(rows) {
  const seen = new Set();
  return rows.map((r, i) => {
    const date = isoDate(r.date);
    if (seen.has(date)) throw new Error(`Row ${i + 2}: duplicate date ${r.date}.`);
    seen.add(date);
    const hours = Number(r.hours_worked);
    if (!(hours >= 1 && hours <= 24 && Number.isInteger(hours * 4)))
      throw new Error(`Row ${i + 2}: hours must be 1–24 in 0.25-hour steps.`);
    if (r.work_summary.length < 10 || r.work_summary.length > 2000)
      throw new Error(`Row ${i + 2}: work_summary must be 10–2000 characters.`);
    if (r.learnings_outcomes.length < 10 || r.learnings_outcomes.length > 2000)
      throw new Error(`Row ${i + 2}: learnings_outcomes must be 10–2000 characters.`);
    // The portal expects each skill as a separate dropdown selection.
    // Accept comma or semicolon separated source text for convenience.
    const skillText = r.skills_used.trim();
    const commaInOneLabel = skillText === "3D PRINTING CONCEPTS, DESIGN AND PRINTING";
    const skillParts = skillText.includes(";") ? skillText.split(";")
      : commaInOneLabel ? [skillText] : skillText.split(",");
    const skills = skillParts.map(x => x.trim()).filter(Boolean);
    if (skills.length < 1 || skills.length > 10)
      throw new Error(`Row ${i + 2}: skills_used needs 1–10 dropdown skill names separated by commas or semicolons.`);
    if (r.blockers_risks.length > 1000 || r.reference_links.length > 5000)
      throw new Error(`Row ${i + 2}: an optional field exceeds the portal's length limit.`);
    return { date, hours: String(hours), summary: r.work_summary, links: r.reference_links,
      skills, learnings: r.learnings_outcomes, blockers: r.blockers_risks };
  });
}

fileInput.addEventListener("change", async () => {
  startButton.disabled = true;
  readyRows = [];
  previewBox.hidden = true;
  statusBox.className = "";
  const file = fileInput.files?.[0];
  if (!file) return;
  try {
    readyRows = validate(parseCsv(await file.text()));
    if (!readyRows.length) throw new Error("No completed entry rows found.");
    const dates = readyRows.map(x => x.date).sort();
    statusBox.textContent = `${readyRows.length} entries are ready. Dates: ${dates[0]} to ${dates.at(-1)}.`;
    previewBox.textContent = readyRows.slice(0, 12).map(x => `${x.date} · ${x.hours} hours`).join("\n") +
      (readyRows.length > 12 ? `\n… and ${readyRows.length - 12} more` : "");
    previewBox.hidden = false;
    startButton.disabled = false;
  } catch (error) {
    statusBox.className = "error";
    statusBox.textContent = error.message;
  }
});

async function activeDiaryTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url?.startsWith("https://vtu.internyet.in/dashboard/student/")) {
    throw new Error("Open the signed-in VTU Internyet student tab first.");
  }
  return tab;
}

async function refreshSavedBatch() {
  const stored = await chrome.storage.local.get("diaryBatch");
  savedBatch = stored.diaryBatch || null;
  if (savedBatch?.rows?.length && savedBatch.nextIndex < savedBatch.rows.length) {
    const done = Math.max(0, savedBatch.nextIndex || 0);
    const errorText = savedBatch.lastError ? ` Last stop: ${savedBatch.lastError}` : "";
    statusBox.textContent = `Saved progress: ${done}/${savedBatch.rows.length}. Next date: ${savedBatch.rows[done].date}.${errorText}`;
    resumeButton.hidden = false;
    resumeButton.disabled = false;
    try {
      const tab = await activeDiaryTab();
      const state = await chrome.tabs.sendMessage(tab.id, { type: "GET_DIARY_BATCH_STATUS" });
      stopButton.hidden = !state?.running;
      if (state?.running) resumeButton.disabled = true;
    } catch {
      stopButton.hidden = true;
    }
  } else if (savedBatch?.status === "complete") {
    const recorded = savedBatch.results?.length || 0;
    statusBox.textContent = `Batch complete: checkpoint ${savedBatch.nextIndex}/${savedBatch.rows?.length || 0}. Results recorded for ${recorded} dates (${savedBatch.saved || 0} saved, ${savedBatch.skipped || 0} skipped). Check Project Diary Entries.`;
    resumeButton.hidden = true;
    stopButton.hidden = true;
  } else {
    resumeButton.hidden = true;
    stopButton.hidden = true;
  }
}

async function launchBatch(rows, startIndex, priorResults = []) {
  const tab = await activeDiaryTab();
  try {
    const state = await chrome.tabs.sendMessage(tab.id, { type: "GET_DIARY_BATCH_STATUS" });
    if (state?.running) throw new Error("A diary batch is already running in this tab. Stop it before starting or resuming another batch.");
  } catch (error) {
    if (error.message?.includes("already running")) throw error;
  }
  const checkpoint = { rows, nextIndex: startIndex, status: "running", lastError: "", results: priorResults };
  await chrome.storage.local.set({ diaryBatch: checkpoint });
  watchRetryCountdown();
  try {
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: "START_DIARY_BATCH", rows, startIndex, results: priorResults,
    });
    if (!response?.ok) throw new Error(response?.error || "The batch could not start.");
    statusBox.textContent = `Batch started at ${rows[startIndex].date}. Follow progress on the VTU page.`;
    startButton.disabled = true;
    resumeButton.hidden = true;
    stopButton.hidden = false;
  } catch (error) {
    await chrome.storage.local.set({ diaryBatch: { ...checkpoint, status: "paused", lastError: error.message } });
    statusBox.className = "error";
    statusBox.textContent = `${error.message} The batch is saved so you can resume it.`;
    await refreshSavedBatch();
  }
}

startButton.addEventListener("click", async () => {
  if (!readyRows.length) return;
  const replacing = savedBatch?.rows?.length && savedBatch.nextIndex < savedBatch.rows.length;
  const warning = replacing ? " This replaces the saved resume point." : "";
  if (!confirm(`Start ${readyRows.length} NexaMind diary entries from the first row? Existing dates will be skipped.${warning}`)) return;
  try {
    await launchBatch(readyRows, 0);
  } catch (error) {
    statusBox.className = "error";
    statusBox.textContent = error.message;
  }
});

resumeButton.addEventListener("click", async () => {
  await refreshSavedBatch();
  if (!savedBatch?.rows?.length || savedBatch.nextIndex >= savedBatch.rows.length) return;
  const index = savedBatch.nextIndex;
  if (!confirm(`Resume at ${savedBatch.rows[index].date} (${savedBatch.rows.length - index} dates remain)? The interrupted date will be checked for an existing entry before retry.`)) return;
  try {
    await launchBatch(savedBatch.rows, index, savedBatch.results || []);
  } catch (error) {
    statusBox.className = "error";
    statusBox.textContent = error.message;
  }
});

stopButton.addEventListener("click", async () => {
  try {
    const tab = await activeDiaryTab();
    const response = await chrome.tabs.sendMessage(tab.id, { type: "STOP_DIARY_BATCH" });
    statusBox.textContent = response?.ok
      ? "Stop requested. The helper will finish the current date, save progress, and pause."
      : (response?.error || "No batch is currently running.");
  } catch (error) {
    statusBox.className = "error";
    statusBox.textContent = error.message;
  }
});

refreshSavedBatch().then(watchRetryCountdown).catch(() => {});
