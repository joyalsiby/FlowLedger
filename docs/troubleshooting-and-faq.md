[← Settings & Shortcuts](settings-and-shortcuts.md) &nbsp;·&nbsp; [Docs Home](README.md)

# Troubleshooting & FAQ

Answers to the most common questions about FlowLedger's calculations, data storage, backups, and AI bridge.

---

## Financial Logic & Calculations

### Why didn't my Total Expenses increase when I logged a `Bill Settlement`?
That's by design! In FlowLedger, every credit card or Pay Later purchase is counted in **Expenses** on the day you buy it. Logging the monthly bill payment as a **`Bill Settlement`** lowers that card's **Unsettled Due** without counting the same spending twice. See **[Credit Cards & Pay Later](credit-cards-and-pay-later.md)**.

### I just started using FlowLedger and paid last month's credit card bill. Will it break my card balance?
No. FlowLedger calculates each card's unsettled due as a **chronological running balance floored at `₹0.00`** after every settlement or refund. Paying an older pre-app bill zeroes out the balance cleanly instead of creating a negative credit buffer that hides future purchases.

### How should I log a friend paying me back or a merchant refund?
- **Friend paying you back (e.g., via UPI):** Log as **`Other In`** with **Instrument = `UPI`**. It appears in **Other In / Out** without inflating your real Income.
- **Refund back to a Credit Card or Pay Later account:** Log as **`Other In`** with **Instrument = `<that card>`** (e.g., `Pay Later`). FlowLedger automatically reduces that card's unsettled due by the refund amount.

### Why does `1M` show the last 30 days instead of only the current calendar month?
FlowLedger's quick presets (`1D`, `7D`, `1M`, `1Y`) are **rolling windows** (`24h`, `7 days`, `30 days`, `365 days`) so your analytics don't suddenly reset to empty on the 1st of every month. To view a specific calendar month (like `2026-11-01` to `2026-11-30`), select **`Custom`** in the period bar and pick those dates.

### Why am I seeing a "Mixed currencies in view" amber banner?
FlowLedger is 100% offline and does not call external currency-exchange APIs. If the active time window contains entries in more than one currency (for example, both `INR` and `USD`), FlowLedger alerts you that KPI totals are summed nominally in your default currency without FX conversion.

---

## Vault Storage, Sync & Backups

### Where is my data saved if I want to back it up manually?
By default, `%APPDATA%\FlowLedger\` (you can check or change the exact path in **Settings → Storage Folder**). The primary file is `expenses.db`, alongside live `expenses_mirror.json` and `expenses_mirror.csv` mirrors.

### Can I switch between multiple vaults (e.g., personal vs. demo folder) without overwriting my data?
Yes! Changing **Settings → Storage Folder** never copies or overwrites data between folders. Your previous folder retains all of its files untouched. Pointing to an empty folder initializes a fresh empty vault there, and pointing back to a folder that already has `expenses.db` loads that vault immediately.

### Can I sync FlowLedger across two Windows PCs with Google Drive, OneDrive, Proton Drive, or Dropbox?
Yes — place your vault in a synced cloud folder and point **Settings → Storage Folder** to it on both PCs. Just make sure you **close FlowLedger on one PC and let cloud sync finish** before opening it on the other PC so SQLite doesn't get written simultaneously from two machines.

### I restored a backup in `Replace` mode and want my previous database back!
FlowLedger automatically creates a safety copy named **`pre_restore_backup_<timestamp>.db`** inside your storage folder before replacing anything. To recover:
1. Close FlowLedger.
2. Open your storage folder (`%APPDATA%\FlowLedger` or your custom path).
3. Rename the current `expenses.db` (and delete any `expenses.db-wal` / `expenses.db-shm` files).
4. Rename `pre_restore_backup_<timestamp>.db` to `expenses.db`.
5. Relaunch FlowLedger.

### I accidentally deleted a transaction or source. Can I recover it?
- **Single deleted transaction:** Click **Undo** on the floating toast immediately after deleting.
- **AI-logged batch:** Open **AI & Agents** and click **Undo Event** on the audit trail entry.
- **Deleted source or payment card:** Past transactions still keep their original source and payment instrument names automatically (`source_fallback` / `pm_fallback`) — your history is never wiped.

---

## UI, Zoom & App Behavior

### The interface looks too big or too small on my display. How do I reset it?
Press **`Ctrl + 0`** anytime to snap UI Zoom back to `100%`, or adjust smoothly between `75%` and `150%` via **`Ctrl + +`** / **`Ctrl + -`**, **`Ctrl + Scroll Wheel`**, or **Settings → UI Zoom & Display Scale**.

### Do I need to zoom out or scroll horizontally to see the Amount column on smaller windows?
No. FlowLedger's ledger automatically adapts across three zero-overflow tiers based on workspace width and UI Zoom: a fluid 6-column table on wide windows (`>= 920` logical px), a condensed 4-column table pairing `Type / Time` and `Category / Instrument` on medium/half-screen windows (`680–919` logical px), and date-grouped cards on narrow panes (`< 680` logical px). Every row and `Amount` stays visible without needing `Ctrl + Scroll` or a bottom scrollbar.

### Where did the Ledger checkboxes and Edit/Delete buttons go?
- **Edit any field:** **Double-click** that cell directly to open an attached single-cell quick-edit strip right below the row (`Save`, `Cancel`, or **`Edit all`**), or **right-click** the row for cell-specific edits and **Edit Full Row** (which opens a 2-row inline editor with pinned **`Save Changes`** / **`Cancel`** controls in its top bar). In narrow window mode, tap the **`⋮`** menu button on any card.
- **Bulk checkboxes:** Right-click any row and choose **Select** to enter Selection Mode (press **`Esc`** or click **Done** to hide them again).

### How do I clear the Sample Data without deleting my own transactions?
Click **Clear Sample** in the top header bar (or open **Settings → Sample Personal Finance Dataset → Clear Sample Data**). FlowLedger removes only `#sample`-tagged sample transactions, sample subscriptions, sample audit logs, and now-unused sample sources — leaving your real transactions untouched.

---

## AI Bridge & Updates

### My AI assistant gets `401 Unauthorized` when calling `http://127.0.0.1:7420`
All data and write HTTP endpoints require the local Bearer token shown in **AI & Agents**. Make sure your client sends:
```text
Authorization: Bearer <your-fl_...-token>
```
or copy the fresh **MCP Server JSON** / **`SKILL.md`** directly from **AI & Agents** so the latest `FLOWLEDGER_TOKEN` is included.

### Port `7420` is already in use by another app
Open **AI & Agents**, make sure the bridge is stopped, change the **Port** field to another free local port (e.g., `7425`), and click **Start Bridge**. Then update `FLOWLEDGER_PORT` in your MCP JSON config.

### In-app update download fails, says offline, or hits a GitHub API rate limit
- Verify your internet connection and check that GitHub (`github.com`) is reachable.
- Desktop builds check the static `latest.json` release asset and GitHub Releases web redirect directly (bypassing the 60 requests/hour `api.github.com` unauthenticated limit) and cache silent startup checks for 30 minutes.
- If you are running in browser/dev mode and hit GitHub's hourly REST API rate limit, FlowLedger shows the reset time; you can always download the `.exe` / `.msi` directly from the [GitHub Releases page](https://github.com/joyalsiby/FlowLedger/releases/latest).
- FlowLedger verifies every downloaded installer against `SHA256SUMS.txt` before installing; if a download is interrupted or checksum verification fails, simply retry.

---

## About FlowLedger

### Was FlowLedger vibe-coded?
Yes — to be completely transparent, FlowLedger is a **vibe-coded** app designed and directed by [Joyal Siby](https://joyalsiby.com) and built with AI coding assistants. Core database rules, security checks, and calculations are backed by automated Node/SQLite and Rust unit tests, and FlowLedger keeps live local JSON/CSV mirrors plus full multi-format backups (Full Vault Folder, `.db`, and `.json`). If you ever run into a bug or rough edge, feel free to open an issue on [GitHub](https://github.com/joyalsiby/FlowLedger/issues).

---

[← Settings & Shortcuts](settings-and-shortcuts.md) &nbsp;·&nbsp; [Docs Home](README.md)
