# FlowLedger User Documentation

Welcome to the **FlowLedger** user handbook. FlowLedger is a fast, 100% offline personal cash-flow calculator for Windows designed around a flat, honest ledger with **zero double-counting** for credit cards and Pay Later accounts.

> [!NOTE]
> **Heads up:** FlowLedger is a **vibe-coded** app, designed and directed by [Joyal Siby](https://joyalsiby.com) and built with AI coding assistants. It includes automated SQLite/Rust tests and built-in automatic mirrors, and you can create a full multi-format backup (Full Vault Folder, `.db`, or `.json`) anytime.

![FlowLedger Dashboard & Ledger Workspace](./images/dashboard-overview.png)

> [!TIP]
> **New to FlowLedger?** Start with **[Getting Started](getting-started.md)** and **[Core Concepts](core-concepts.md)** — you'll be up and running in under 3 minutes.

---

## Guided Reading Path

| # | Guide | What You'll Learn |
| :-: | :--- | :--- |
| 1 | **[Getting Started](getting-started.md)** | Installing on Windows (`.exe`/`.msi` or 1-click app window), where your local vault lives, touring all 7 views, trying Sample Data, and logging your first entry |
| 2 | **[Core Concepts & Financial Rules](core-concepts.md)** | The 5 transaction types (`Expense`, `Income`, `Other In`, `Other Out`, `Bill Settlement`), why bills never double-count, rolling windows (`1D`–`Lifetime`), default categories, and currencies |
| 3 | **[Dashboard & Ledger](dashboard-and-ledger.md)** | Interactive KPI cards, Quick-Add inline math (`250 + 120 * 2`), `Source → Category` auto-fill, `Ctrl+K` quick-log, zero-overflow 3-tier adaptive ledger, pinned full-row & single-cell inline editing, and on-demand bulk selection |
| 4 | **[Credit Cards & Pay Later Dues](credit-cards-and-pay-later.md)** | Tracking Credit Cards, Pay Later & custom cards with chronological running balances, 1-click full or partial `Settle`, and automatic due reductions on card refunds |
| 5 | **[Subscriptions & Recurring Bills](subscriptions.md)** | Setting up `Remind & confirm` vs `Auto-log` rules, understanding normalized monthly burn and 12-month projections, logging early, and pausing rules |
| 6 | **[Sources & Categories](sources-and-categories.md)** | Managing smart auto-fill defaults, renaming merchants across history, merging duplicate sources, archiving/cleaning unused sources, and setting category monthly targets |
| 7 | **[Analytics & Budgets](analytics-and-budgets.md)** | Reading Cash-Flow Health pacing diagnostics, trajectory charts (`Scale: Auto` vs `Cap`), distribution rings, inline budget editing, top sources, and day/time spending rhythm |
| 8 | **[Import, Export & Backup](import-export-and-backup.md)** | Exporting filtered CSV / Excel / A4 PDF statements via Windows Save As dialog, bulk importing bank CSV/XLSX files, full multi-format backups (Vault Folder / `.db` / `.json`) & restore, and automatic cloud-safe mirrors |
| 9 | **[AI & Agents Integration](ai-agents.md)** | Connecting **Antigravity**, **Claude Code**, or **Hermes** via stdio MCP or the Bearer-protected local HTTP bridge (`127.0.0.1:7420`), deletion approval guardrails, and 1-click Undo |
| 10 | **[Settings, Customization & Shortcuts](settings-and-shortcuts.md)** | Non-destructive multi-vault storage folder switching (Google Drive / OneDrive / Proton Drive / Dropbox), custom cards, themes, density, UI Zoom (`75%–150%`), in-app SHA-256 updates, and the full keyboard shortcut sheet |
| 11 | **[Troubleshooting & FAQ](troubleshooting-and-faq.md)** | Quick answers on bill settlements, partial payments, multi-PC cloud sync, recovering `pre_restore_backup_*.db`, resetting UI zoom, and port `7420` / Bearer token issues |

---

## Quick Jump by Task

- **I want to log expenses faster** → [Quick-Add Inline Math](dashboard-and-ledger.md#inline-math-calculator-in-the-amount-field) · [`Ctrl+K` Quick-Log](dashboard-and-ledger.md#3-command-palette-quick-log-ctrlk) · [All Keyboard Shortcuts](settings-and-shortcuts.md#5-complete-keyboard-shortcuts-reference)
- **I want to pay off a credit card or Pay Later bill** → [Paying Off a Card Bill](credit-cards-and-pay-later.md#b-paying-off-a-card-bill-full-or-partial) · [Recording a Card Refund](credit-cards-and-pay-later.md#c-recording-a-credit-card-or-pay-later-refund)
- **I want to edit or clean up existing entries** → [Double-Click & Full-Row Inline Editing](dashboard-and-ledger.md#5-editing-transactions-double-click-single-cell-strip--full-row-editor) · [Bulk Selection](dashboard-and-ledger.md#6-on-demand-bulk-selection--batch-actions) · [Merging Duplicate Sources](sources-and-categories.md#merging-duplicate-sources)
- **I want to switch or sync my vault folder** → [Switching Your Storage Folder](settings-and-shortcuts.md#1-switching-your-storage-folder-multi-vault--cloud-sync-ready) · [Cloud-Safe Mirrors](import-export-and-backup.md#4-automatic-live-cloud-safe-mirrors)
- **I want to connect an AI assistant** → [AI & Agents Setup](ai-agents.md#2-quick-setup-in-3-steps) · [Agent Skill Reference](https://github.com/joyalsiby/FlowLedger/blob/main/agent-bridge/SKILL.md)

---

## Other Documentation in This Repository

- **[Main Project README](https://github.com/joyalsiby/FlowLedger/blob/main/README.md)** — Overview, downloads, architecture map, and local build commands
- **[Changelog](https://github.com/joyalsiby/FlowLedger/blob/main/CHANGELOG.md)** — Chronological release history (`v0.1.0` → current)
- **[Dependencies & Architecture Record](DEPENDENCIES.md)** — Packages, Rust crates, ports, and storage file paths
- **[Release Management Guide](https://github.com/joyalsiby/FlowLedger/blob/main/release/README.md)** — Versioning scheme (`X.X.XXX`) and Windows installer release pipeline

---

Vibe-coded with AI assistance by **[Joyal Siby](https://joyalsiby.com)** · [joyalsiby.com](https://joyalsiby.com) · [GitHub (@joyalsiby)](https://github.com/joyalsiby)
