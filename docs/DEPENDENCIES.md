# FlowLedger — Dependency & Runtime Architecture Record

This document catalogs every dependency, runtime requirement, port, and file path used by **FlowLedger** so any developer or AI assistant can maintain, audit, or extend the project without guesswork.

---

## 1. Runtime & Toolchain Versions

| Component | Version / Engine | Purpose |
| :--- | :--- | :--- |
| **Node.js** | `v26.14.0` (or `>= 22.5.0`) | Runs Vite build tool, built-in `node:sqlite` (`DatabaseSync`) WAL driver for `agent-bridge/`, and `node:test` automated test suite |
| **TypeScript** | `~5.6.2` | Strict static typechecking (`strict`, `noUnusedLocals`, `noUnusedParameters`) across `src/` |
| **Vite** | `^5.4.11` | Frontend bundler (with lazy view & exporter chunks) + dev server on `http://localhost:1420` + origin-checked `/__flowledger/*` SQLite WAL middleware |
| **Rust / Cargo** | `edition = "2021"` (`rustc >= 1.77`, locked via `src-tauri/Cargo.lock`) | Compiles native Windows Tauri v2 binary, runs `cargo test --locked` unit tests, and packages `.msi` / NSIS `.exe` installers |
| **Windows WebView2** | Native OS WebView2 | Renders UI natively on Windows 10/11 without bundling Chromium (keeps installer ~5–12 MB) |

---

## 2. Frontend Dependencies (`package.json`)

### Production Dependencies (`dependencies`)
| Package | Version | Why It Is Used |
| :--- | :--- | :--- |
| `react` & `react-dom` | `^18.3.1` | Core UI rendering and state hooks |
| `lucide-react` | `^0.460.0` | Crisp geometric SVG icons across all views and `OrvenUI` components |
| `@tauri-apps/api` | `^2.1.1` | Tauri v2 frontend IPC bridge (`invoke`, `listen` for real-time `agent-data-changed` events) |
| `@tauri-apps/plugin-dialog` | `^2.0.3` | Native Windows folder picker, Save As, and Open File dialogs for Storage Folder, Statement Exports, and Vault Backup/Restore |
| `@tauri-apps/plugin-fs` | `^2.0.3` | Native filesystem permissions in Tauri v2 |
| `@tauri-apps/plugin-global-shortcut` | `^2.0.3` | Global Windows hotkey (`Ctrl+Alt+E`) registration |
| `xlsx` | `^0.18.5` | Dynamically imported on demand to parse `.csv`/`.xlsx` files in the Bulk Statement Importer and generate formatted `.xlsx` workbooks with Summary Totals and Card Dues sheets |
| `jspdf` & `jspdf-autotable` | `^2.5.2` / `^3.8.4` | Dynamically imported on demand to generate printable A4 `.pdf` financial statements with summary cards, card dues tables, and paginated transaction tables |

### Development Dependencies (`devDependencies`)
| Package | Version | Why It Is Used |
| :--- | :--- | :--- |
| `@tauri-apps/cli` | `^2.1.0` | `npm run tauri dev` and `npm run tauri build` CLI |
| `@vitejs/plugin-react` | `^4.3.3` | React Fast Refresh and JSX compilation |
| `tailwindcss`, `postcss`, `autoprefixer` | `^3.4.15` | Utility CSS styling paired with custom Orven design tokens in `src/index.css` |
| `@types/react`, `@types/react-dom` | `^18.3.12` | TypeScript definitions for React 18 |

---

## 3. Rust Backend Crates (`src-tauri/Cargo.toml`)

| Crate | Version | Features | Purpose |
| :--- | :--- | :--- | :--- |
| `tauri` | `2` | `[]` | Core Tauri v2 windowing, IPC command handler, and event emitter |
| `tauri-plugin-dialog` | `2` | `[]` | Native Windows directory/file selection dialogs |
| `tauri-plugin-fs` | `2` | `[]` | File read/write integration |
| `tauri-plugin-global-shortcut` | `2` | `[]` | System-wide shortcut listener |
| `rusqlite` | `0.32` | `["bundled"]` | Compiles SQLite C source directly into the Rust binary with WAL mode support (zero external DLL dependencies) |
| `serde` & `serde_json` | `1` | `["derive"]` | JSON serialization for IPC payloads, backup files, and `expenses_mirror.json` |
| `chrono` | `0.4` | `["serde"]` | Local timestamps and recurring subscription due-date arithmetic |
| `uuid` | `1` | `["v4", "serde"]` | Collision-free primary keys (`tx-...`, `src-...`, `cat-...`, `sub-...`, `audit-...`) |
| `tiny_http` | `0.12` | `[]` | Lightweight embedded HTTP server for the local AI Agent API (`127.0.0.1:7420`) |
| `dirs` | `5.0` | `[]` | Resolves Windows `%APPDATA%` (`C:\Users\<User>\AppData\Roaming\FlowLedger`) |

---

## 4. Built-in Node.js Modules Used by `agent-bridge/`

Both `agent-bridge/http-bridge.mjs`, `agent-bridge/mcp-server.mjs`, and `tests/flowledger.test.mjs` have **zero external npm dependencies** and use only Node.js built-ins:
- `node:sqlite` (`DatabaseSync` with `PRAGMA journal_mode = WAL;` and 7 transaction indexes)
- `node:http` (Local REST API server on `127.0.0.1:7420` with exact local-origin CORS allowlist and constant-time Bearer token auth)
- `node:readline` (JSON-RPC 2.0 stdio transport for the MCP Server)
- `node:test` & `node:assert/strict` (Automated Node test suite via `npm test`)
- `node:fs`, `node:path`, `node:os`, `node:crypto`, `node:child_process`, `node:events`

---

## 5. Ports, Storage Paths & File Inventory

| Resource | Default Value / Location | Notes |
| :--- | :--- | :--- |
| **Vite Dev Server** | `http://localhost:1420` | Includes `/__flowledger/rpc` (including `save_export_file`, `switch_storage_folder`, `create_vault_backup`, `restore_vault_backup`), `/__flowledger/pick-folder`, `/__flowledger/pick-save-file`, `/__flowledger/pick-open-file`, and `/__flowledger/bridge/*` middleware |
| **AI Agent HTTP Bridge** | `http://127.0.0.1:7420` | Startable/stoppable from inside the app UI; port configurable in **AI & Agents**; exact local-origin CORS allowlist; fail-closed constant-time Bearer token (`agent_api_token` in `app_settings`) required on `/api/context`, `/api/snapshot`, and all mutations |
| **Bootstrap Config** | `%APPDATA%\FlowLedger\bootstrap_config.json` | Stores the active `storageFolder` path (falls back to `./data/bootstrap_config.json` if `%APPDATA%` is restricted) |
| **Primary SQLite DB** | `<storageFolder>\expenses.db` | Runs in `WAL` mode with `busy_timeout = 5000`, `PRAGMA user_version = 1`, and 7 transaction indexes |
| **Live JSON Mirror** | `<storageFolder>\expenses_mirror.json` | Written atomically (`.tmp` → retry rename) 1.5s after any database change; `agentApiToken` is redacted |
| **Live CSV Mirror** | `<storageFolder>\expenses_mirror.csv` | UTF-8 with BOM (`\uFEFF`) written atomically 1.5s after any database change with CSV formula-injection guards |
| **Reusable UI Library** | `src/components/ui/OrvenUI.tsx` | Exports `SurfaceCard`, `ActionButton`, `IconActionButton`, `SegmentedTabs`, `OrvenInput`, `SectionHeader`, `EmptyStateBox`, `SegmentedMeter`, `TrendBadge`, `StatusPill`, `FormulaBadge`, `KpiCardHeader`, `OrvenTrajectoryChart`, `OrvenDonutRing`, `OrvenRhythmMatrix`, `FloatingPortalPopover`, `OrvenSelect`, `OrvenDatePicker`, `OrvenDateTimePicker`, `ConfirmModal`, `OrvenContextMenuProvider`, `WorkspaceLayoutProvider`, `useWorkspaceLayout` |
| **Unified Statement Exporter** | `src/components/StatementExporter.tsx` | Shared filtered exporter panel (`StatementExporterPanel`) and top-bar **Export** overlay (`ExportModal`) supporting `.csv`, `.xlsx`, and `.pdf` via native Windows **Save As** dialogs (`save_export_file`) |
| **Windows Native Dialog Helper** | `agent-bridge/pick-folder.ps1` | PowerShell STA WinForms helper supporting `-Mode folder`, `-Mode save`, and `-Mode open` for the Vite/browser runtime (Tauri desktop builds use `tauri-plugin-dialog` natively) |
| **In-App Updater Staging** | `%TEMP%\FlowLedger-Updates\` | Stores SHA-256 verified `.exe`/`.msi` installers downloaded in-app via `download_app_update` (checked against `SHA256SUMS.txt` using pure-Rust FIPS 180-4 SHA-256) before launching `install_downloaded_update` |
