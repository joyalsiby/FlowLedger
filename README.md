<div align="center">

<a href="https://github.com/joyalsiby/FlowLedger">
  <img src=".github/social-preview.png" width="100%" alt="FlowLedger — Personal Cash-Flow Calculator" />
</a>

<br /><br />

[![Download Windows Installer](https://img.shields.io/github/v/release/joyalsiby/FlowLedger?style=for-the-badge&logo=windows11&logoColor=white&label=Download%20Windows&color=10B981)](https://github.com/joyalsiby/FlowLedger/releases/latest)
&nbsp;
[![Read User Guide](https://img.shields.io/badge/Documentation-Read%20Handbook-181717?style=for-the-badge&logo=bookstack&logoColor=white)](https://flowledger.joyalsiby.com/)

<br />

[![Build](https://img.shields.io/github/actions/workflow/status/joyalsiby/FlowLedger/build-release.yml?style=flat-square&logo=githubactions&logoColor=white&label=build)](https://github.com/joyalsiby/FlowLedger/actions)
[![Downloads](https://img.shields.io/github/downloads/joyalsiby/FlowLedger/total?style=flat-square&logo=github&label=downloads&color=111111)](https://github.com/joyalsiby/FlowLedger/releases)
[![Platform](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D4?style=flat-square&logo=windows11&logoColor=white)](https://github.com/joyalsiby/FlowLedger/releases/latest)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-FFC131?style=flat-square&logo=tauri&logoColor=black)](docs/DEPENDENCIES.md)
[![AI Bridge](https://img.shields.io/badge/AI%20Bridge-MCP%20%2B%20HTTP-0EA5E9?style=flat-square)](agent-bridge/SKILL.md)

[**📖 Docs Site**](https://flowledger.joyalsiby.com/) &nbsp;·&nbsp; [**📚 Repo Docs**](docs/README.md) &nbsp;·&nbsp; [**📝 Changelog**](CHANGELOG.md) &nbsp;·&nbsp; [**📦 Releases**](https://github.com/joyalsiby/FlowLedger/releases) &nbsp;·&nbsp; [**🤖 Agent Skill**](agent-bridge/SKILL.md) &nbsp;·&nbsp; [**🌐 joyalsiby.com**](https://joyalsiby.com)

</div>

---

## 💡 How It Works

Most expense trackers force clunky double-entry accounting or double-count your spending the moment you pay off a credit card bill. **FlowLedger keeps a flat, honest ledger — fast to enter, completely offline, and always accurate.**

<table>
<tr>
<td align="center" width="33%">
<h3>⚡</h3>
<b>Log in seconds</b><br />
<sub>Type inline math like <code>250 + 120 * 2</code>, hit <code>Ctrl+K</code>, and let <code>Source → Category</code> auto-fill the rest.</sub>
</td>
<td align="center" width="33%">
<h3>💳</h3>
<b>Zero double-counting</b><br />
<sub>Purchases count on the day you spend. <code>Bill Settlement</code> clears Card &amp; Pay Later dues without recounting.</sub>
</td>
<td align="center" width="33%">
<h3>🤖</h3>
<b>Local vault, AI-ready</b><br />
<sub>Stored in local SQLite WAL with live JSON/CSV mirrors — plus an MCP &amp; HTTP bridge for your AI assistants.</sub>
</td>
</tr>
</table>

---

## ✨ Highlights

<table>
<tr>
<td width="50%" valign="top">

#### 🧮 Inline Math & Command Palette
Evaluate expressions directly in the Amount box (`(450 + 180) * 1.05`) with live formula previews, or press `Ctrl+K` to quick-log (`340 coffee upi`), jump views, or settle cards.

</td>
<td width="50%" valign="top">

#### 💳 Smart Card & Pay Later Dues
Track your Credit Cards, Pay Later accounts, or any custom card with a chronological running balance. Refunds automatically reduce dues, and **Settle** pre-fills exact payoff amounts.

</td>
</tr>
<tr>
<td width="50%" valign="top">

#### 📊 Rolling Analytics & Pacing Health
Slice your cash flow across `1D`, `7D`, `1M`, `1Y`, `Lifetime`, or `Custom` windows with trajectory charts, distribution rings, a 7-day spending rhythm equalizer, and prorated budget health.

</td>
<td width="50%" valign="top">

#### 🗂️ Power Ledger & Native Desktop UX
Zero-overflow 3-tier adaptive ledger (`6-col` wide, `4-col` condensed medium, `cards` narrow), pinned full-row & single-cell inline editors with live math preview, on-demand bulk selection with live sum, recurring subscriptions (`Auto-log` or `Remind`), hover shortcut tooltips, and Dark/Light Orven themes.

</td>
</tr>
<tr>
<td width="50%" valign="top">

#### 🤖 Built-In AI Agent Bridge
Connect **Antigravity**, **Claude Code**, or **Hermes** via stdio MCP or the Bearer-protected local HTTP server (`127.0.0.1:7420`). Includes an audit timeline, 1-click Undo, and deletion approval guardrails.

</td>
<td width="50%" valign="top">

#### 💾 Cloud-Safe Mirrors, Multi-Vault & Clean Exports
Atomic JSON & UTF-8 BOM CSV mirrors update automatically, and you can switch storage folders non-destructively without migrating or overwriting data. Bulk import bank CSV/XLSX sheets, export CSV/Excel/A4 PDF statements via Windows **Save As**, and back up or restore full vaults (Folder, `.db`, or `.json`).

</td>
</tr>
</table>

<p align="center"><a href="https://flowledger.joyalsiby.com/"><b>Explore the full User Documentation Website →</b></a> &nbsp;·&nbsp; <a href="docs/README.md">Browse in repo</a></p>

---

## 📸 Interface Preview

<table>
<tr>
<td width="50%" valign="top">
<a href="docs/dashboard-and-ledger.md"><img src="docs/images/dashboard-overview.png" alt="Dashboard & Ledger (Dark Obsidian)" /></a>
<p align="center"><sub><b>Dashboard &amp; Ledger</b> — KPIs, Credit Card dues, inline-math Quick-Add &amp; date-grouped ledger</sub></p>
</td>
<td width="50%" valign="top">
<a href="docs/analytics-and-budgets.md"><img src="docs/images/analytics-budgets-view.png" alt="Analytics & Budgets" /></a>
<p align="center"><sub><b>Analytics &amp; Budgets</b> — Cash-Flow Health pacing, 6 velocity KPIs, charts &amp; rhythm</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="docs/ai-agents.md"><img src="docs/images/ai-agents-view.png" alt="AI & Agents Bridge" /></a>
<p align="center"><sub><b>AI &amp; Agents Bridge</b> — Antigravity, Claude Code &amp; Hermes MCP/HTTP setup with 1-click Undo</sub></p>
</td>
<td width="50%" valign="top">
<a href="docs/settings-and-shortcuts.md"><img src="docs/images/theme-light-dashboard.png" alt="Alabaster Light Theme" /></a>
<p align="center"><sub><b>Orven Obsidian &amp; Alabaster Light</b> — Switch themes with 75%–150% uniform UI Zoom</sub></p>
</td>
</tr>
</table>

---

## ⚖️ FlowLedger vs. Spreadsheets & Cloud Trackers

| | Spreadsheets / Cloud Trackers | <img src="public/logo.svg" width="16" height="16" align="top" /> **FlowLedger** |
| :--- | :---: | :---: |
| Credit card & Pay Later bills | ❌ Easy to double-count or manual formulas | ✅ **`Bill Settlement` + chronological running dues** |
| Data privacy & ownership | ❌ Cloud accounts & lock-in | ✅ **100% local SQLite WAL + live JSON/CSV mirrors** |
| Entry speed & math | ❌ Slow forms or manual cells | ✅ **Inline math, `Source → Category` auto-fill & `Ctrl+K`** |
| AI assistant logging | ❌ None or third-party cloud APIs | ✅ **Local MCP + Bearer HTTP bridge with Undo & guardrails** |
| Exports & backups | 💰 Paywalled or raw CSVs | ✅ **Save As Excel, A4 PDF, UTF-8 CSV & full backups (Folder / `.db` / `.json`)** |
| Desktop footprint | ❌ Heavy Electron (~150 MB+) | ✅ **Native Tauri v2 (~5–12 MB) or 1-click app window** |

---

## 📦 Install & Quick Start

| Method | How |
| :--- | :--- |
| ⬇️ **Windows Installer (`.exe` / `.msi`)** | Download `FlowLedger-v*-x64-setup.exe` (or `.msi`) from the [latest GitHub Release](https://github.com/joyalsiby/FlowLedger/releases/latest) and run it. |
| 🖥️ **1-Click Dev App Window** | Clone the repo, run `npm install`, and launch **[scripts/launch-flowledger.vbs](scripts/launch-flowledger.vbs)** (or run `scripts/create-shortcut.ps1` to generate a local `FlowLedger.lnk`) for a chromeless Windows 11 window. |
| 🔄 **In-App Updates & Release Notes** | Built in: open **Settings → About & Updates** or press `Ctrl+K` → **Release Notes** to download, SHA-256 verify, and install new releases directly inside FlowLedger with live progress. |

> [!NOTE]
> **Full transparency:** FlowLedger is a **vibe-coded** app — designed and directed by [Joyal Siby](https://joyalsiby.com) and built with AI coding assistants, then verified with automated Node/SQLite and Rust test suites. Keep occasional full backups (Vault Folder, `.db`, or `.json` — built right into the app) and feel free to open an issue if you spot a quirk.

> [!TIP]
> Want to preview all charts, card dues, budgets, and AI audit timelines right away? Open **Settings → Sample Personal Finance Dataset** and click **Load Sample Data** (removable in one click anytime).

### Run Locally & Release Workflow

```powershell
# Run locally (Vite + SQLite WAL on http://localhost:1420)
npm install
npm run dev

# Preview or build the VitePress User Documentation site locally
npm run docs:dev
npm run docs:build

# Run automated Node SQLite/HTTP tests & build frontend (strict TS + Vite)
npm test
npm run build

# Run Rust unit tests & build native Tauri v2 Windows installers locally (requires Rust)
cargo test --manifest-path src-tauri/Cargo.toml --locked
npm run tauri build

# Prepare a new GitHub Release using X.X.XXX importance-based versioning:
#   1s (+001 fix) | 10s (+010 polish) | 100s (+100 feature) | minor (+0.1.000) | major (+1.0.000)
npm run version:bump -- 1s
# Edit release/v<version>.md & CHANGELOG.md, commit, then push tag:
git tag -a v1.0.511 -m "FlowLedger v1.0.511"
git push origin main dev v1.0.511
```

---

## 🛠️ Built With

[![Tauri v2](https://img.shields.io/badge/Tauri-v2-FFC131?style=flat-square&logo=tauri&logoColor=black)](https://v2.tauri.app)
[![Rust](https://img.shields.io/badge/Rust-SQLite%20WAL-000000?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![React 18](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-Orven%20UI-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![SQLite](https://img.shields.io/badge/SQLite-WAL%20Mode-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org)
[![Node.js](https://img.shields.io/badge/Node.js-MCP%20%2B%20HTTP%20Bridge-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev)

<details>
<summary><b>📁 Project Structure & Architecture Map</b></summary>

<br />

```text
FlowLedger/
├── src/
│   ├── components/
│   │   ├── ui/OrvenUI.tsx              # Reusable Orven Component & Chart Library (ALWAYS reuse)
│   │   ├── ErrorBoundary.tsx           # Top-level crash recovery boundary with UI cache reset
│   │   ├── CommandPalette.tsx          # Spotlight Ctrl+K quick-log & workspace command palette
│   │   ├── ReleaseNotesModal.tsx       # Offline changelog viewer & GitHub Releases update checker
│   │   ├── QuickAddBar.tsx             # Keyboard-first entry bar with inline math & auto-fill
│   │   ├── SummaryCards.tsx            # 4-card period KPI strip + Credit Card / Pay Later dues bar
│   │   ├── LedgerView.tsx              # Date-grouped ledger with cell editing, right-click menu & Undo
│   │   ├── SubscriptionsView.tsx       # Recurring rules manager (Auto-log vs Remind & Confirm)
│   │   ├── SourcesCategoriesView.tsx   # Source rename/merge/archive registry & Category LED budgets
│   │   ├── AnalyticsBudgetsView.tsx    # Pacing diagnostics, trajectory & donut charts, rhythm matrix
│   │   ├── StatementExporter.tsx       # Shared Export panel & top-bar Export modal (CSV/XLSX/PDF + Save As)
│   │   ├── ImportExportView.tsx        # CSV/XLSX importer, unified exporter & multi-format Vault Backup/Restore
│   │   ├── AiAgentsView.tsx            # Local HTTP bridge controls, MCP/SKILL.md export & audit log
│   │   └── SettingsView.tsx            # Non-destructive vault switching, custom cards, currency & sample data
│   ├── services/backend.ts             # 4-tier RPC layer (Tauri IPC → Vite SQLite → :7420 → Local)
│   ├── utils/                          # mathEval.ts, formatters.ts, exporters.ts
│   ├── types/index.ts                  # Shared TypeScript interfaces matching SQLite & Rust models
│   ├── App.tsx                         # Edge-to-edge desktop shell, sidebar, header & shortcuts
│   └── index.css                       # Orven tonal design tokens, density & theme variables
├── src-tauri/
│   ├── Cargo.toml / tauri.conf.json    # Tauri v2 + rusqlite (bundled) + tiny_http + Windows bundler
│   └── src/                            # db.rs, models.rs, commands.rs, agent_api.rs, mirror.rs, seed.rs
├── agent-bridge/
│   ├── http-bridge.mjs                 # Node native node:sqlite WAL engine + controllable HTTP bridge
│   ├── mcp-server.mjs                  # Zero-dependency stdio MCP Server (works when app is closed)
│   ├── pick-folder.ps1                 # Native Windows 11 folder, Save As, and Open File dialog helper
│   └── SKILL.md                        # AI Agent skill documentation
├── .github/
│   ├── workflows/build-release.yml     # Automated Windows Tauri v2 build & GitHub Release pipeline
│   ├── workflows/deploy-docs.yml       # Automated VitePress build & GitHub Pages deployment
│   ├── workflows/sync-wiki.yml         # Automated docs/ -> GitHub Wiki sync (_Sidebar + images)
│   └── social-preview.png              # 1280×640 Orven Dark Obsidian repository preview banner
├── docs/
│   ├── .vitepress/                     # VitePress config & Orven Obsidian/Alabaster docs theme
│   ├── images/                         # Live UI screenshots & Orven conceptual SVG diagrams
│   ├── index.md                        # GitHub Pages documentation site homepage
│   ├── README.md                       # Linked User Documentation Handbook home (11 topic guides)
│   ├── getting-started.md              # Install, vault tour, sample data & first transaction
│   ├── core-concepts.md                # 5 transaction types, rolling windows & currencies
│   ├── dashboard-and-ledger.md         # KPIs, inline math Quick-Add, filters, editing & selection
│   ├── credit-cards-and-pay-later.md   # Chronological running dues, refunds & Bill Settlements
│   ├── subscriptions.md                # Recurring rules, Remind vs Auto-log & monthly burn
│   ├── sources-and-categories.md       # Auto-fill sources, duplicate merge & category targets
│   ├── analytics-and-budgets.md        # Health diagnostics, charts, rhythm & inline caps
│   ├── import-export-and-backup.md     # CSV/XLSX import, Save As CSV/Excel/PDF export & multi-format Backup/Restore
│   ├── ai-agents.md                    # Antigravity, Claude Code & Hermes MCP/HTTP setup
│   ├── settings-and-shortcuts.md       # Non-destructive vault switching, custom cards, zoom, updates & shortcuts
│   ├── troubleshooting-and-faq.md      # Common questions, cloud sync & recovery
│   └── DEPENDENCIES.md                 # Packages, Rust crates, ports & storage path reference
├── tests/
│   └── flowledger.test.mjs             # Automated Node SQLite, math, mirror & HTTP bridge test suite
├── release/                            # X.X.XXX version.json, per-version release notes & builds/
├── scripts/                            # sync-version, generate-release-notes & Windows launchers
└── CHANGELOG.md                        # Chronological release history (v0.1.0 → v1.0.511)
```

</details>

<details>
<summary><b>🧭 Documentation Map & Rules for Developers / AI Agents</b></summary>

<br />

If you are opening this repository in a fresh session, read in order:
1. **[README.md](README.md)** — Overview, architecture, and build commands.
2. **[CHANGELOG.md](CHANGELOG.md)** — Complete chronological log of changes (`v0.1.0` → `v1.0.511`).
3. **[docs/README.md](docs/README.md)** — Structured, linked user documentation handbook covering every screen, financial rule, shortcut, and AI workflow.
4. **[docs/DEPENDENCIES.md](docs/DEPENDENCIES.md)** — Packages, Cargo crates, Node built-ins, ports, and storage paths.
5. **[src/components/ui/OrvenUI.tsx](src/components/ui/OrvenUI.tsx)** — Centralized UI component, chart, picker, and context-menu library.

**Repository Rules:**
1. **Reuse `src/components/ui/OrvenUI.tsx`**: Do not create ad-hoc card styles or unstyled buttons. Always import primitives (`SurfaceCard`, `ActionButton`, `IconActionButton`, `SegmentedTabs`, `OrvenInput`, `OrvenSelect`, `OrvenDatePicker`, `OrvenDateTimePicker`, `SegmentedMeter`, `TrendBadge`, `StatusPill`, `FormulaBadge`, `ConfirmModal`, `OrvenContextMenuProvider`, `useWorkspaceLayout`) and Orven container-query/density/theme classes so UI automatically respects **narrow/half-screen/desktop layouts**, **Comfortable / Compact** density, **UI Zoom (`75%–150%`)**, and **Dark / Light** themes.
2. **Keep `src-tauri/src/db.rs` and `agent-bridge/http-bridge.mjs` Synchronized**: Both operate on the same SQLite WAL database (`expenses.db`) and atomic mirror files (`expenses_mirror.json`, `expenses_mirror.csv`). Any schema or query rule change must be reflected in both files.
3. **Update `CHANGELOG.md`**: Record every new feature or schema change in `CHANGELOG.md`.

</details>

---

<div align="center">

### 👨‍💻 Made by Joyal Siby

*Product Designer, UI/UX Specialist & Creative Developer*<br />
<sub>Vibe-coded with AI assistance · “I create experiences — not just pixels.”</sub>

[![Website](https://img.shields.io/badge/joyalsiby.com-10B981?style=for-the-badge&logo=googlechrome&logoColor=white)](https://joyalsiby.com)
[![GitHub](https://img.shields.io/badge/@joyalsiby-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/joyalsiby)

<sub>If FlowLedger helps you stay on top of your cash flow, consider giving it a ⭐</sub>

</div>
