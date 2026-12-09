# VTU Project Diary Chrome Helper

This helper runs in the regular signed-in Chrome tab for `vtu.internyet.in`. It does not launch a second browser, collect credentials, read cookies, or contact any other site. You must sign in and complete any verification yourself.

## Use

1. Load this folder as an unpacked Chrome extension.
2. Open the VTU Internyet student dashboard and sign in normally.
3. Open **Project Diary** and make sure NexaMind is available.
4. Choose `project_diary_entries_template.csv`, review the row count and date range, then select **Start batch**.
5. Confirm the batch in the prompt. Skills in `skills_used` are selected from the portal dropdown by exact label. Existing entries are opened only to detect that they exist, then skipped without editing.

The helper fills the visible portal forms and clicks **Save Entry** for each new date, with a 2-second wait between dates. If the portal shows its diary-attempt rate-limit message or the save-result wait times out, it shows a 60-second countdown and retries that date once. If the retry fails, it saves the checkpoint and pauses. It saves progress and each date's outcome after every result. **Stop after this entry** pauses at the next date; **Resume saved batch** continues from the checkpoint. Before retrying a save timeout, it rechecks the date and skips it if the portal already saved it. It stops on other errors or verification blocks. When complete, it shows the checkpoint and saved/skipped counts in the helper. If the page signs out or reloads, sign in normally again before resuming.

For multiple skills, separate labels with semicolons when any chosen skill label itself contains a comma.

The extension only has access to the VTU Internyet site. Its manifest does not request password, cookie, browsing-history, or broad tab permissions.
