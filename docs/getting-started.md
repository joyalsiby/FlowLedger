[← Docs Home](README.md) &nbsp;·&nbsp; [Next: Core Concepts →](core-concepts.md)

# Getting Started with FlowLedger

This guide walks you through installing **FlowLedger**, exploring the workspace for the first time, trying the built-in sample dataset, and logging your first transaction.

---

## 1. Installing FlowLedger

FlowLedger is built for **Windows 10 and Windows 11** and runs 100% offline with a local SQLite database.

### Option A: Windows Installer (Recommended)
1. Go to the [latest FlowLedger GitHub Release](https://github.com/joyalsiby/FlowLedger/releases/latest).
2. Download either:
   - **`FlowLedger-vX.X.XXX-x64-setup.exe`** (NSIS installer — fastest for personal installs), or
   - **`FlowLedger-vX.X.XXX-x64.msi`** (Windows MSI package).
3. Run the installer and launch **FlowLedger** from your Start Menu or Desktop shortcut.

> [!NOTE]
> FlowLedger uses the native Windows WebView2 runtime already built into Windows 10/11, so the installer stays lightweight (~5–12 MB) and launches quickly.

### Option B: 1-Click Dev App Window (From Source)
If you cloned the repository locally (requires Node.js `>= 22.5.0`):
1. Run `npm install` in the project folder.
2. Double-click `scripts/launch-flowledger.vbs` — or run `scripts/create-shortcut.ps1` to generate a local `FlowLedger.lnk` shortcut with the Fluent wallet icon.
3. FlowLedger opens in a clean, chromeless Windows app window backed by the exact same SQLite WAL database.

---

## 2. Where Your Data Lives

On first launch, FlowLedger creates your personal local vault automatically:

```text
%APPDATA%\FlowLedger\
├── bootstrap_config.json    # Remembers your active storage folder
├── expenses.db              # Primary SQLite database (WAL mode)
├── expenses_mirror.json     # Auto-updated JSON snapshot (safe for cloud sync)
└── expenses_mirror.csv      # Auto-updated Excel-ready CSV mirror (UTF-8 BOM)
```

- **Zero accounts or cloud lock-in:** Your financial data never leaves your PC unless you point your storage folder to a synced folder like Google Drive, OneDrive, Proton Drive, or Dropbox (see [Settings & Shortcuts → Switching Your Storage Folder](settings-and-shortcuts.md#1-switching-your-storage-folder-multi-vault--cloud-sync-ready)).
- **Automatic legacy migration:** If you upgraded from an older build stored in `%APPDATA%\ExpenseCalculator`, FlowLedger carries your vault over automatically on startup.

---

## 3. Take a Quick Tour of the Workspace

![FlowLedger Dashboard & Ledger Workspace](./images/dashboard-overview.png)

FlowLedger is organized around **7 focused views** in the left sidebar:

| View | What You Use It For |
| :--- | :--- |
| **Dashboard & Ledger** | Daily home base: period KPIs, Credit Card / Pay Later dues, Quick-Add entry bar, and searchable ledger table |
| **Subscriptions** | Recurring bills & subscriptions (`Remind & confirm` or `Auto-log`), monthly burn rate, and 12-month projection |
| **Sources & Categories** | Manage saved merchants/payees (auto-fill rules, rename, merge duplicates, archive) and per-category monthly budgets |
| **Analytics & Budgets** | Cash-Flow Health pacing diagnostics, trajectory charts, distribution rings, top sources, and spending rhythm |
| **Import, Export & Backup** | Import bank CSV/Excel sheets, export filtered CSV/XLSX/PDF statements via Windows Save As, and create/restore full backups (Vault Folder, `.db`, or `.json`) |
| **AI & Agents** | Connect Antigravity, Claude Code, or Hermes via MCP or the local HTTP bridge, review audit logs, and approve deletes |
| **Settings** | Non-destructive multi-vault storage folder switching, custom cards & payment methods, currency, budget cap, theme, density, zoom, and in-app updates |

### Adaptive Window Layout
FlowLedger adapts smoothly whether it's maximized or snapped to a narrow Windows 11 side pane — with zero horizontal scrolling needed to read your ledger rows or amounts:
- **Wide desktop (`>= 920` logical px):** Full persistent sidebar on the left and a fluid 6-column ledger table where every column and `Amount` stay cleanly in view.
- **Half-screen / medium width (`680–919` logical px):** Sidebar auto-collapses into a compact icon rail (press `Ctrl+B` anytime to expand or collapse), and the ledger automatically condenses into a crisp 4-column table pairing `Type / Time` and `Category / Instrument` so all fields stay visible without horizontal scrolling.
- **Narrow companion pane (`< 680` logical px):** Sidebar turns into a slide-over drawer (`Menu` button or `Ctrl+B`), and tables automatically switch to clean date-grouped stacked cards.

---

## 4. Preview Everything with Sample Data (Optional)

Want to see charts, unsettled credit card dues, recurring bills, and AI audit trails populated right away?

1. Open **Settings** from the left sidebar.
2. Scroll to **Sample Personal Finance Dataset**.
3. Click **Load Sample Data**.

This loads 9 realistic sample entries (payroll, rent, City Bistro with inline math, Online Store Pay Later purchase + partial settlement, Fresh Market, Streaming Plan, a friend split, and an AI-logged City Transit ride).

> [!TIP]
> Whenever sample data is loaded, a **Clear Sample** button appears in the top header bar so you can remove all sample entries in one click without touching any real entries you've logged.

---

## 5. Log Your First Transaction in 5 Seconds

1. Go to **Dashboard & Ledger** (or press `Ctrl+N` / `/` from anywhere).
2. Keep **Expense** selected (or pick `Income`, `Other In`, `Other Out`, or `Bill Settlement`).
3. Click a payment instrument pill on the top right (for example, **UPI** or **Credit Card**).
4. Type an amount — or an arithmetic expression like `250 + 120 * 2` — into **Amount**.
5. Type a merchant or payee into **Source or merchant** (e.g., `City Bistro`).
6. Pick a **Category** (next time you type `City Bistro`, FlowLedger will auto-fill its category and last payment instrument for you!).
7. Press **Enter** (or click **+ Add Entry**).

Your KPI cards, card dues, charts, and local mirror files update immediately.

> [!TIP]
> You can also press **`Ctrl+K`** from any screen and type a quick-log command like `340 coffee upi`, then hit **Enter** to log an expense without even switching views.

---

## Next Steps

- Learn why FlowLedger never double-counts credit cards in **[Core Concepts & Financial Rules](core-concepts.md)**.
- Master inline math, right-click cell editing, and filters in **[Dashboard & Ledger](dashboard-and-ledger.md)**.

---

[← Docs Home](README.md) &nbsp;·&nbsp; [Next: Core Concepts →](core-concepts.md)
