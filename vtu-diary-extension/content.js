(() => {
  if (window.__vtuDiaryBatchInstalled) return;
  window.__vtuDiaryBatchInstalled = true;
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const RATE_LIMIT_COOLDOWN_MS = 60_000;
  const MAX_SAVE_RETRIES = 1;
  const text = el => (el?.innerText || el?.textContent || "").trim();
  const fail = message => { throw new Error(message); };

  function setField(el, value) {
    if (!el) fail("A required form field was not found.");
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    setter ? setter.call(el, value) : (el.value = value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  async function until(predicate, label, timeout = 10000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const value = predicate();
      if (value) return value;
      await delay(150);
    }
    fail(`Timed out waiting for ${label}.`);
  }

  async function waitForSaveResult(timeout = 15000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (location.pathname.endsWith("/dashboard/student/project-diary-entries")) return;
      if (/too many diary submission attempts/i.test(document.body?.innerText || "")) {
        fail("The portal rate limit was reached.");
      }
      await delay(150);
    }
    fail("Timed out waiting for save result.");
  }

  function statusPanel() {
    let panel = document.querySelector("#vtu-diary-batch-status");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "vtu-diary-batch-status";
      panel.style.cssText = "position:fixed;z-index:2147483647;left:16px;top:16px;max-width:340px;padding:12px 16px;border-radius:10px;background:#17212f;color:white;font:14px/1.4 Segoe UI,sans-serif;box-shadow:0 4px 18px #0004;pointer-events:none";
      document.documentElement.appendChild(panel);
    }
    return panel;
  }

  async function chooseProject() {
    const combo = await until(() => document.querySelector("#projectId") ||
      [...document.querySelectorAll('[role="combobox"]')].find(el => /select project/i.test(el.getAttribute("aria-label") || el.textContent || "")), "project selector");
    if (/nexamind/i.test(text(combo))) return;
    combo.click();
    const option = await until(() => [...document.querySelectorAll('[role="option"]')].find(el => /nexamind/i.test(text(el))), "NexaMind project option");
    option.click();
    await delay(200);
  }

  function fireSelect(select, value) {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
    setter ? setter.call(select, value) : (select.value = value);
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  async function chooseDate(iso) {
    const [year, month, day] = iso.split("-").map(Number);
    const monthName = new Date(year, month - 1, 1).toLocaleString("en-US", { month: "long" });
    const monthShort = new Date(year, month - 1, 1).toLocaleString("en-US", { month: "short" }).replace(".", "");
    const datePattern = /^(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(st|nd|rd|th)?,\s+\d{4}$/i;
    const button = await until(() => [...document.querySelectorAll("button")].find(el =>
      datePattern.test(text(el)) || /pick a date/i.test(text(el))), "diary date button");
    button.click();
    await delay(150);
    const yearSelect = await until(() => [...document.querySelectorAll("select")].find(el => /year/i.test(el.getAttribute("aria-label") || "")), "calendar year selector");
    const yearOption = [...yearSelect.options].find(o => o.value === String(year) || text(o) === String(year));
    if (!yearOption) fail(`The portal date picker doesn't offer year ${year}.`);
    fireSelect(yearSelect, yearOption.value);
    await delay(100);
    const monthSelect = await until(() => [...document.querySelectorAll("select")].find(el => /month/i.test(el.getAttribute("aria-label") || "")), "calendar month selector");
    const monthOption = [...monthSelect.options].find(o => {
      const label = text(o).trim().replace(".", "").toLowerCase();
      return label === monthName.toLowerCase() || label === monthShort.toLowerCase();
    });
    if (!monthOption) fail(`The portal date picker doesn't offer ${monthName}.`);
    fireSelect(monthSelect, monthOption.value);
    await delay(150);
    const dayButton = await until(() => [...document.querySelectorAll("button[aria-label]")].find(el => {
      const label = el.getAttribute("aria-label") || "";
      return label.toLowerCase().includes(monthName.toLowerCase()) && label.includes(String(year)) &&
        new RegExp(`\\b${day}(st|nd|rd|th)?\\b`).test(label);
    }), `day ${iso}`);
    dayButton.click();
    await delay(150);
  }

  async function chooseSkills(skills) {
    const input = await until(() => document.querySelector("#skills") ||
      [...document.querySelectorAll('input[role="combobox"]')].find(el => /skills/i.test(el.id || el.getAttribute("aria-label") || "")), "skills input");
    for (const skill of skills) {
      setField(input, skill);
      let option;
      try {
        option = await until(() => [...document.querySelectorAll('[role="option"]')].find(el =>
          text(el).trim().replace(/\s+/g, " ").toLowerCase() === skill.trim().replace(/\s+/g, " ").toLowerCase()), `skill option "${skill}"`, 6000);
      } catch {
        fail(`Skill "${skill}" is not available in the portal dropdown. Use the exact skill option name shown by the portal.`);
      }
      option.click();
      await delay(100);
    }
  }

  async function prepareEntry(entry) {
    if (!location.pathname.endsWith("/dashboard/student/project-diary")) {
      const link = document.querySelector('a[href="/dashboard/student/project-diary"]');
      if (link) link.click();
      else location.href = "/dashboard/student/project-diary";
      await until(() => location.pathname.endsWith("/dashboard/student/project-diary"), "Project Diary page");
    }
    await chooseProject();
    await chooseDate(entry.date);
    const continueButton = await until(() => [...document.querySelectorAll("button")].find(el => text(el) === "Continue"), "Continue button");
    continueButton.click();
    await until(() => /create-project-diary-entry|edit-project-diary-entry/.test(location.pathname), "diary entry form");
    await delay(250);
    if (/edit-project-diary-entry/.test(location.pathname)) return "Skipped (entry already exists)";
    if (!document.querySelector("#description")) fail("The create-entry form didn't load.");
    const displayedProject = document.querySelector("main")?.innerText || document.body.innerText;
    if (!/NexaMind/i.test(displayedProject)) fail("The entry form isn't for NexaMind.");
    setField(document.querySelector("#hours"), entry.hours);
    setField(document.querySelector("#description"), entry.summary);
    setField(document.querySelector("#links"), entry.links);
    await chooseSkills(entry.skills);
    setField(document.querySelector("#learnings"), entry.learnings);
    setField(document.querySelector("#blockers"), entry.blockers);
    const save = await until(() => [...document.querySelectorAll("button")].find(el => text(el) === "Save Entry"), "Save Entry button");
    save.click();
    await waitForSaveResult();
    return "Saved";
  }

  let running = false;
  let stopRequested = false;
  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.type === "GET_DIARY_BATCH_STATUS") {
      respond({ running, stopRequested });
      return;
    }
    if (message?.type === "STOP_DIARY_BATCH") {
      if (!running) { respond({ ok: false, error: "No batch is currently running." }); return; }
      stopRequested = true;
      respond({ ok: true });
      return;
    }
    if (message?.type !== "START_DIARY_BATCH") return;
    if (running) { respond({ ok: false, error: "A batch is already running." }); return; }
    if (!Array.isArray(message.rows) || message.rows.length === 0) { respond({ ok: false, error: "No rows received." }); return; }
    const startIndex = Number.isInteger(message.startIndex) ? message.startIndex : 0;
    if (startIndex < 0 || startIndex >= message.rows.length) { respond({ ok: false, error: "The saved resume point is invalid." }); return; }
    running = true;
    stopRequested = false;
    respond({ ok: true });
    const panel = statusPanel();
    const rows = message.rows;
    const report = Array.isArray(message.results) ? message.results.slice() : [];
    (async () => {
      let nextIndex = startIndex;
      try {
        await chrome.storage.local.set({ diaryBatch: { rows, nextIndex, status: "running", lastError: "", results: report } });
        for (let i = startIndex; i < rows.length; i++) {
          nextIndex = i;
          if (stopRequested) {
            await chrome.storage.local.set({ diaryBatch: { rows, nextIndex, status: "paused", lastError: "", results: report } });
            panel.textContent = `Paused before ${rows[i].date}. Progress saved; use Resume saved batch to continue.`;
            break;
          }
          await chrome.storage.local.set({ diaryBatch: { rows, nextIndex, status: "running", lastError: "", results: report } });
          const entry = rows[i];
          panel.textContent = `NexaMind diary: ${i + 1}/${rows.length} · ${entry.date}`;
          let result;
          let saveRetries = 0;
          while (!result) {
            try {
              result = await prepareEntry(entry);
            } catch (error) {
              const isRateLimit = /portal rate limit was reached/i.test(error.message);
              const isSaveTimeout = /timed out waiting for save result/i.test(error.message);
              if (!isRateLimit && !isSaveTimeout) throw error;
              saveRetries++;
              if (saveRetries > MAX_SAVE_RETRIES) {
                fail(`The save still failed after one automatic retry. Progress is saved at ${entry.date}; resume later.`);
              }
              const reason = isRateLimit ? "portal rate limit" : "save-result timeout";
              const retryAt = Date.now() + RATE_LIMIT_COOLDOWN_MS;
              await chrome.storage.local.set({ diaryBatch: { rows, nextIndex: i, status: "waiting", lastError: error.message, retryAt, results: report } });
              const retrySeconds = Math.ceil(RATE_LIMIT_COOLDOWN_MS / 1000);
              for (let remaining = retrySeconds; remaining > 0; remaining--) {
                panel.textContent = `A ${reason} occurred on ${entry.date}. Retrying automatically in ${remaining}s…`;
                await delay(1000);
                if (stopRequested) break;
              }
              if (stopRequested) {
                await chrome.storage.local.set({ diaryBatch: { rows, nextIndex: i, status: "paused", lastError: "Stopped during the rate-limit wait.", results: report } });
                panel.textContent = `Paused at ${entry.date}. Progress saved; use Resume saved batch to continue.`;
                break;
              }
            }
          }
          if (!result) break;
          report.push(`${entry.date}: ${result}`);
          nextIndex = i + 1;
          await chrome.storage.local.set({ diaryBatch: { rows, nextIndex, status: "running", lastError: "", results: report } });
          panel.textContent = `NexaMind diary: ${i + 1}/${rows.length} · ${result}`;
          if (stopRequested) {
            await chrome.storage.local.set({ diaryBatch: { rows, nextIndex, status: "paused", lastError: "", results: report } });
            panel.textContent = `Paused after ${i + 1} dates. Progress saved; use Resume saved batch to continue.`;
            break;
          }
          if (nextIndex < rows.length) {
            panel.textContent = `Completed ${i + 1}/${rows.length}. Waiting 2 seconds before the next date…`;
            await delay(2000);
          }
        }
        if (nextIndex >= rows.length) {
          const saved = report.filter(line => line.endsWith(": Saved")).length;
          const skipped = report.filter(line => line.includes(": Skipped")).length;
          await chrome.storage.local.set({ diaryBatch: { rows, nextIndex, status: "complete", lastError: "", results: report, saved, skipped } });
          panel.textContent = `Batch run complete: ${report.length} dates processed (${saved} saved, ${skipped} skipped). Check Project Diary Entries.`;
        }
      } catch (error) {
        panel.textContent = `Stopped: ${error.message}. No later rows were attempted.`;
        await chrome.storage.local.set({ diaryBatch: { rows, nextIndex, status: "paused", lastError: error.message, results: report } });
      } finally {
        running = false;
        stopRequested = false;
      }
    })();
  });
})();
