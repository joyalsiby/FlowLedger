# FlowLedger — Personal Expense & Cash-Flow Calculator

Offline-first Windows desktop **Personal Expense & Cash-Flow Calculator** built with **Tauri v2 (Rust + SQLite WAL) + React 18 + TypeScript + Tailwind CSS**, featuring the **Orven Dark Obsidian Design System**, a reusable UI Component Library, and a built-in **AI Agent Bridge** for **Antigravity, Claude Code, and Hermes**.

---

## Documentation Map (For Developers & AI Agents in Fresh Sessions)

If you are opening this project in a new session or handing it off to another AI agent, read these files in order:
1. **[README.md](file:///d:/Expense%20Calculator%20Project/README.md)** — Architecture overview, directory map, and build/run commands.
2. **[CHANGELOG.md](file:///d:/Expense%20Calculator%20Project/CHANGELOG.md)** — Complete chronological log of all past and current changes (`v0.1.0` → `v1.0.12`).
3. **[USER_GUIDE.md](file:///d:/Expense%20Calculator%20Project/USER_GUIDE.md)** — Exhaustive breakdown of every screen, field, financial rule, keyboard shortcut, and AI Agent workflow.
4. **[DEPENDENCIES.md](file:///d:/Expense%20Calculator%20Project/DEPENDENCIES.md)** — Complete record of npm packages, Rust Cargo crates, Node built-ins, ports, and storage paths.
5. **[src/components/ui/OrvenUI.tsx](file:///d:/Expense%20Calculator%20Project/src/components/ui/OrvenUI.tsx)** — Reusable UI Component & Element Library (`SurfaceCard`, `ActionButton`, `IconActionButton`, `SegmentedTabs`, `OrvenInput`, `SectionHeader`, `EmptyStateBox`, `SegmentedMeter`, `TrendBadge`, `StatusPill`, `FormulaBadge`, `KpiCardHeader`, `OrvenTrajectoryChart`, `OrvenDonutRing`, `OrvenRhythmMatrix`, `FloatingPortalPopover`, `OrvenSelect`, `OrvenDatePicker`, `OrvenDateTimePicker`, `ConfirmModal`).

---

## Project Structure

```text
d:\Expense Calculator Project\
├── src/
│   ├── components/
│   │   ├── ui/
│   │   │   └── OrvenUI.tsx             # Reusable Component & Element Library (ALWAYS reuse for new UI)
│   │   ├── QuickAddBar.tsx             # Keyboard-first entry bar with inline math & Source->Category auto-fill
│   │   ├── SummaryCards.tsx            # 5-card glowing Bento KPI strip + per-card Unsettled Dues bar
│   │   ├── LedgerView.tsx              # Multi-filter two-line context ledger with inline edit & Undo
│   │   ├── SubscriptionsView.tsx       # Recurring rules manager (Auto-log vs Remind & Confirm)
│   │   ├── SourcesCategoriesView.tsx   # Source rename/merge/archive registry & Category LED budget targets
│   │   ├── AnalyticsBudgetsView.tsx    # SVG diagonal-hatch + neon peak bar chart & center-metric ring chart
│   │   ├── ImportExportView.tsx        # CSV/XLSX column-mapping importer + CSV/XLSX/PDF/JSON exporters
│   │   ├── AiAgentsView.tsx            # Start/Stop HTTP bridge, Agent cards, MCP/SKILL.md export, Audit timeline
│   │   └── SettingsView.tsx            # Storage folder migration, custom cards/methods, currency, sample data
│   ├── services/
│   │   └── backend.ts                  # 4-tier unified RPC service (Tauri IPC -> Vite SQLite -> Port 7420 -> Local)
│   ├── utils/
│   │   ├── mathEval.ts                 # Deterministic recursive-descent inline arithmetic evaluator
│   │   ├── formatters.ts               # INR (1,00,000.00) & multi-currency formatters, date & filter engines
│   │   └── exporters.ts                # UTF-8 BOM CSV, formatted XLSX, printable A4 PDF, and JSON backup writers
│   ├── types/index.ts                  # Shared TypeScript interfaces matching SQLite & Rust models
│   ├── App.tsx                         # Floating obsidian sidebar, spotlight AI card, header, shortcuts
│   └── index.css                       # Orven design tokens, 3D pearl/glass buttons, density CSS variables
├── src-tauri/
│   ├── Cargo.toml                      # Tauri v2 + rusqlite (bundled) + tiny_http + chrono + uuid
│   ├── tauri.conf.json                 # Windows WebView2 window & MSI/NSIS bundler configuration
│   └── src/
│       ├── models.rs                   # Rust structs for Transactions, Sources, Categories, Dues, Settings
│       ├── db.rs                       # SQLite WAL schema, auto-fill resolution, unsettled card dues queries
│       ├── mirror.rs                   # Debounced (1.5s) atomic temp-rename writer for JSON & CSV mirrors
│       ├── commands.rs                 # Tauri IPC commands + start/stop agent bridge commands
│       ├── agent_api.rs                # Controllable local HTTP REST server (127.0.0.1:7420)
│       ├── seed.rs                     # Sample Indian personal finance dataset seeder
│       └── lib.rs / main.rs            # Tauri v2 application bootstrap
├── agent-bridge/
│   ├── http-bridge.mjs                 # Node 26 native `node:sqlite` WAL engine + controllable HTTP bridge
│   ├── mcp-server.mjs                  # Zero-dependency stdio MCP Server for Antigravity / Claude Code / Hermes
│   └── SKILL.md                        # Ready-to-use Agent Skill instructions
├── CHANGELOG.md                        # Chronological log of all past and current changes
├── USER_GUIDE.md                       # Complete feature & option guide
├── DEPENDENCIES.md                     # Dependency & port reference
└── .gitignore                          # Git ignore rules
```

---

## Quick Start & Build Commands

### 1. Launch Immediately in a Clean Desktop Window (Zero-Install 1-Click Launcher)
Double-click **[FlowLedger.lnk](file:///d:/Expense%20Calculator%20Project/FlowLedger.lnk)** (or **[Launch FlowLedger.vbs](file:///d:/Expense%20Calculator%20Project/Launch%20FlowLedger.vbs)**) to start the Vite + SQLite WAL server silently in the background and open FlowLedger in a chromeless standalone Windows 11 app window (no browser tabs or URL bar). Closing the window automatically stops the dev server. You can copy or pin `FlowLedger.lnk` to your Desktop, Start Menu, or Taskbar.

Or run manually in a terminal:
```powershell
npm run dev
```
Then open `http://localhost:1420` (and click **Load Sample Data** in **Settings → Sample Personal Finance Dataset** to preview all charts, card dues, and audit timelines immediately).

### 2. Run Native Tauri v2 Windows Desktop App
> Requires Rust (`winget install Rustlang.Rustup`).
```powershell
npm run tauri dev
```

### 3. Build Production Bundle & Windows Installer (`.msi` & NSIS `.exe`)
```powershell
# Verify TypeScript & Vite production build
npm run build

# Verify Rust backend & build final Windows installer (~5-12 MB)
cd src-tauri && cargo check && cd ..
npm run tauri build
```

---

## Rules for Future AI SessionsModifying This Repo

1. **Always Reuse `src/components/ui/OrvenUI.tsx`**: Do not create ad-hoc card styles or raw unstyled buttons. Always import `SurfaceCard`, `ActionButton` (`variant="pearl"` or `"glass"`), `SegmentedMeter`, `TrendBadge`, `StatusPill`, `FormulaBadge`, and `KpiCardHeader`, and use `.orven-input`, `.fl-panel`, `.fl-input`, `.fl-cell`, and `.fl-metric` so new UI automatically supports **Comfortable / Compact** density, **UI Zoom (`100%–115%`)**, and **Dark / Light** themes.
2. **Keep `src-tauri/src/db.rs` and `agent-bridge/http-bridge.mjs` Synchronized**: Both the Rust Tauri backend and the Node 26 MCP/HTTP bridge operate on the same SQLite WAL database (`expenses.db`) and atomic mirror files (`expenses_mirror.json` and `expenses_mirror.csv`). Any schema addition must be reflected in both files.
3. **Update `CHANGELOG.md`**: Record every new feature or schema change in `CHANGELOG.md`.
