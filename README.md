# VTU Project Diary CSV and Chrome Helper

This repository contains a prompt for creating a project-diary CSV, a blank CSV template, and a Chrome extension that fills the VTU Internyet Project Diary form for **NexaMind**.

The workflow is:

1. Give the AI chat the project information, dates, and entry count.
2. Use the included prompt to create and download a filled CSV.
3. Review the CSV and fill any required information that is missing.
4. Upload that CSV in the extension and run the batch in your signed-in Chrome tab.

The prompt creates a **CSV**, not a PDF. The extension accepts CSV files.

## Files in this repository

- [DIARY_GENERATION_PROMPT.txt](DIARY_GENERATION_PROMPT.txt) — the complete prompt to copy into an AI chat.
- [project_diary_entries_template.csv](project_diary_entries_template.csv) — a blank CSV header template showing the required columns.
- [vtu-diary-extension/](vtu-diary-extension/) — the Chrome extension.

The blank template is only a schema reference; it has no diary rows, so it cannot be submitted as-is. Create a populated CSV with the prompt and upload that downloaded file.

## Step 1: Prepare the project context

In the AI chat where you will use the prompt:

1. Attach or paste the project report, proposal, source notes, and other material that describes the work.
2. State the required date range and total number of entries. Include the actual dates to use if the period has gaps.
3. Say whether the diary is shared by a group. If so, the prompt creates a shared draft for group members to review and personalize.
4. Provide actual hours, reference links, and any real blockers if you have them. The prompt does not invent these details.

## Step 2: Generate the populated CSV

1. Open [DIARY_GENERATION_PROMPT.txt](DIARY_GENERATION_PROMPT.txt).
2. Copy the entire prompt into the AI chat that contains the project context.
3. Let the AI create the downloadable UTF-8 CSV.
4. Download the generated file and keep it separate from the blank template. For example, name it nexamind_diary_entries.csv.

The generated CSV should use this exact column order:

<pre>date,hours_worked,work_summary,reference_links,skills_used,learnings_outcomes,blockers_risks</pre>

Dates must be DD-MM-YYYY or DD/MM/YYYY. Work summaries and learning outcomes are required. The extension also requires actual hours from 1 to 24 in 0.25-hour steps. If the prompt leaves hours blank because they were not provided, enter the actual hours before starting the batch; do not guess them.

Use skill labels exactly as shown in the prompt and by the portal. Separate multiple skill names with semicolons when possible. This avoids confusing a comma inside a skill label with a separator. Leave optional links and blockers blank if you have none.

Open the CSV and review the dates, entry count, summaries, skills, and hours before uploading it. Correct any factual errors or entries that do not describe work that was actually done. For a shared diary, have the group review and personalize the shared draft first.

## Step 3: Install the Chrome extension

Use desktop Google Chrome.

1. Extract or clone this repository to a folder on your computer.
2. In Chrome, open chrome://extensions.
3. Turn on **Developer mode**.
4. Select **Load unpacked**.
5. Choose the vtu-diary-extension folder inside this repository.
6. Leave the extension installed. When updating its files, select **Reload** on its extension card, then refresh the VTU tab. Do this only when a batch is stopped.

The extension is scoped to https://vtu.internyet.in/*. It does not collect your password or read browser cookies. The batch checkpoint and progress are stored locally in Chrome extension storage.

## Step 4: Sign in and upload the generated CSV

1. Open [VTU Internyet](https://vtu.internyet.in/) in Chrome and sign in normally.
2. Complete any human verification yourself in the same browser.
3. Open the student dashboard and confirm your NexaMind project is available.
4. Keep the signed-in VTU tab open.
5. Select the **VTU Diary Batch Helper** extension icon.
6. Choose the populated CSV you downloaded in Step 2. Do not choose the blank template.
7. Review the row count and date range shown by the helper.
8. Select **Start batch** and confirm the prompt.

The helper chooses NexaMind, selects each date, fills the entry, and saves it. If an entry for a date already exists, it skips that date without editing it.

## Pause, resume, and rate limits

- The helper waits 2 seconds between dates.
- If the portal displays **“Too many diary submission attempts”** or the save-result wait times out, the helper shows a 60-second countdown and retries that date once.
- If the retry fails, it saves progress and pauses. Use **Resume saved batch** after the portal accepts submissions again.
- **Stop after this entry** finishes the current date and saves a checkpoint. **Resume saved batch** continues from that checkpoint.
- If a save timed out after the portal may have accepted it, the helper checks that date again and skips it if it exists.
- Do not reload the extension or refresh the VTU tab while a batch is running or counting down. Reloading invalidates the active extension context. Wait for it to finish or use **Stop after this entry** first.
- If Chrome reports **“Could not establish connection. Receiving end does not exist”**, refresh the VTU tab so Chrome loads the extension script, then choose **Resume saved batch**. The checkpoint is retained.
- If the portal continues to reject the save after the single retry, stop and wait for its cooldown to clear. The helper will keep the current date as the resume point.

## Privacy

The repository's CSV is a blank template. Do not commit a generated, populated diary CSV to this public repository: it may contain personal project or study details. Keep your generated CSV on your computer and upload it only through the extension to the VTU portal.
