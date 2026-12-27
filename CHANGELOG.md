# FlowLedger — Complete Change Log & Evolution History

This file records all architectural, UI/UX, and backend milestones from initial scaffolding to the current **v1.0.511 Rate-Limit-Proof In-App Update Checker**. It is written so any developer or AI agent in a fresh session can immediately understand what was built, why each decision was made, and where every module lives.

---

## [v1.0.511] — 2026-12-28: Rate-Limit-Proof In-App Update Checker

- **Zero-Rate-Limit Desktop Update Checks (`src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, `.github/workflows/build-release.yml`)**:
  - Added `check_latest_github_release` in Rust using System32 `curl.exe` (`--proto =https --proto-redir =https`, `CREATE_NO_WINDOW`) to read a static `latest.json` manifest from GitHub's release asset CDN (`releases/latest/download/latest.json`) and fall back to resolving the `/releases/latest` redirect + `SHA256SUMS.txt`, bypassing the 60 requests/hour unauthenticated `api.github.com` rate limit (`HTTP 403`).
  - Updated `.github/workflows/build-release.yml` to generate and publish `latest.json` alongside Windows `.exe`/`.msi` installers and `SHA256SUMS.txt` on every release, and added Rust unit tests for release tag extraction and `SHA256SUMS.txt` filename parsing.
- **Silent Check Caching & Friendly Rate-Limit Messaging (`src/utils/releaseNotes.ts`, `src/App.tsx`, `docs/troubleshooting-and-faq.md`)**:
  - Added a 30-minute `localStorage` cache (`flowledger_update_check_cache_v1`) for silent startup update checks while keeping manual **Check for Updates** actions fresh (`bypassCache: true`).
  - Added `X-RateLimit-Remaining` / `X-RateLimit-Reset` parsing in browser/dev mode so rate-limited responses show the exact local reset time and a direct GitHub Releases download note instead of raw `GitHub API returned HTTP 403.`.

---

## [v1.0.510] — 2026-12-28: Zero-Overflow Responsive Ledger & Pinned Inline Editors

- **Zero-Overflow 3-Tier Adaptive Transactions Ledger (`src/components/LedgerView.tsx`, `src/index.css`)**:
  - Upgraded the desktop Transactions Ledger (`>= 920px` logical workspace) to a `table-fixed w-full` layout with zoom-normalized `<colgroup>` proportions for `lg` (`920–1183px`) and `xl` (`>= 1184px`), container-queried compact cell padding below `74rem`, and `min-w-0 truncate` + full hover tooltips on `Source`, `Note`, `Category`, and `Instrument` so `Amount` and date-group totals stay completely visible without horizontal scrolling or manual `Ctrl+Scroll` zooming.
  - Added a condensed 4-column desktop table for medium / half-screen workspaces (`680–919px` logical workspace) pairing `Type / Time` and `Category / Instrument` alongside `Source & Context` and `Amount`, preserving sortable headers and independent double-click & right-click editing on every sub-field.
  - Added accessible scroll-region attributes (`tabIndex={0}`, `role="region"`, `aria-label="Transactions ledger"`) on the `.fl-ledger-scroll` wrapper.
- **Pinned Full-Row Inline Editor & Attached Single-Cell Quick-Edit Strip (`src/components/LedgerView.tsx`, `src/index.css`)**:
  - Replaced the wide 6-column full-row edit row (where `Save` / `Close` sat at the extreme right of the `Amount` cell) with a full-width inline editor spanning `colSpan` inside `sticky left-0 max-w-[100cqi]`, featuring a dedicated top action bar (`Cancel` / `Save Changes` sustained across left-to-right movement, plus global `Esc` cancel) above a balanced 2-row container-queried field grid (`.fl-ledger-edit-grid`) with live `= ₹...` inline math previews.
  - Upgraded double-click / right-click single-cell editing to a compact attached edit strip directly beneath the highlighted row with `Save`, `Cancel`, and 1-click `Edit all` expansion so narrow columns (`Time`, `Type`, `Amount`) never clip controls or shift table columns.
- **Documentation & Diagrams (`docs/images/diagram-responsive-ledger-editing.svg`, `docs/dashboard-and-ledger.md`, `docs/getting-started.md`, `docs/troubleshooting-and-faq.md`, `docs/README.md`, `docs/.vitepress/theme/FlowLedgerHome.vue`, `README.md`)**:
  - Added an Orven Obsidian visual diagram for the 3-tier adaptive ledger and pinned inline editors and refreshed all User Handbook guides, VitePress homepage copy, FAQ entries, and `README.md`.

---

## [v1.0.502] — 2026-12-26: Clean Plain-Text Notes & Streamlined Export Cleanup

- **Restored Compact Plain-Text Notes & Original Statement Export Columns (`src/components/ui/OrvenUI.tsx`, `src/components/QuickAddBar.tsx`, `src/components/LedgerView.tsx`, `src/components/SubscriptionsView.tsx`, `src/utils/exporters.ts`, `src/components/StatementExporter.tsx`, `src/components/SettingsView.tsx`, `src/utils/releaseNotes.ts`, `src-tauri/src/commands.rs`)**:
  - Removed the Markdown note toolbar/link-editor UI (`src/utils/markdown.ts`, `OrvenMarkdownInput`, `OrvenMarkdownText`, `OrvenLinkEditorModal`) and extra `Attachment Links` export columns/preview strips, restoring FlowLedger's clean single-line notes, original CSV/Excel/PDF table layouts, and strict `https://`-only `open_external_url`.
  - Preserved all genuine FlowLedger improvements from `v1.0.500–v1.0.501`: Windows NSIS installer icon & `publisher: "flowledger"` upgrade fix, detached post-exit updater launch, generic new-vault defaults, scoped shortcuts & layered `Escape`, responsive container-query layout fixes, and descriptive/shortcut hover tooltips.

---

## [v1.0.501] — 2026-12-26: Windows NSIS Installer Icon, Upgrade Registry Fix & Clean Update Exit

- **Fixed NSIS Upgrade Registry Mismatch (`src-tauri/tauri.conf.json`)**:
  - Explicitly set `bundle.publisher` to `"flowledger"` so Tauri v2's NSIS bundler resolves the original `HKCU\Software\flowledger\FlowLedger` installation-directory key written by `v1.0.100–v1.0.401` (preventing empty `_?=` uninstaller calls that caused `NSIS Error: Error launching installer` / `Unable to uninstall!`) while keeping `identifier: "com.joyalsiby.flowledger"`.
- **Custom Fluent Wallet Installer Icon (`src-tauri/tauri.conf.json`, `src-tauri/icons/icon.ico`)**:
  - Added `bundle.windows.nsis.installerIcon: "icons/icon.ico"` and `installMode: "currentUser"`, and regenerated `src-tauri/icons/icon.ico` via `tauri icon` so `FlowLedger-v*-x64-setup.exe` displays the FlowLedger logo instead of the generic NSIS globe icon.
- **Clean Post-Exit In-App Installer Launch (`src-tauri/src/commands.rs`)**:
  - Updated `install_downloaded_update` on Windows to spawn the `.exe` / `.msi` installer via a hidden detached process (`CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP`) after a 1.2s delay while `app.exit(0)` runs in 150ms, ensuring FlowLedger and WebView2 release all file locks before the installer begins.

---

## [v1.0.500] — 2026-12-25: Markdown Notes & Smart Links, Prominent Export Links, Scoped Shortcuts, Generic Defaults & Responsive Polish

- **Prominent Separated Attachment Links Across CSV, Excel & PDF Exports (`src/utils/markdown.ts`, `src/utils/exporters.ts`, `src/components/StatementExporter.tsx`)**:
  - Added `extractPlainNoteAndLinks` so all 3 statement exports display clean plain-text notes alongside prominent separated attachment links: dedicated `Attachment Links` column in CSV and Excel (with native clickable `.xlsx` cell hyperlinks), bold emerald clickable `Links` column plus a dedicated **Attached Links & References** table in A4 PDF statements, and a live Attached Links preview strip in the Statement Exporter.
- **Descriptive & Keyboard-Shortcut Hover Tooltips (`src/App.tsx`, `src/components/ui/OrvenUI.tsx`, `src/components/*.tsx`)**:
  - Added `title` tooltip support on `OrvenSelect` and added descriptive hover tooltips—including exact keyboard shortcuts (`Ctrl+B`, `Ctrl+I`, `Ctrl+Shift+K`, `Ctrl+K`, `Ctrl+N`/`/`, `Ctrl+F`, `Ctrl+Shift+D`, `Ctrl++/- /0`, `Enter`, `Esc`)—across header, Quick-Add, Ledger, Exporter, Import/Backup, Subscriptions, Sources/Categories, AI Agents, and Settings controls.

- **Neutralized Initial-Dev Bank & Regional Brand Remnants (`src-tauri/src/db.rs`, `src-tauri/src/seed.rs`, `agent-bridge/http-bridge.mjs`, `agent-bridge/mcp-server.mjs`, `agent-bridge/SKILL.md`, `src/services/backend.ts`, `src/components/*.tsx`, `docs/*.md`, `README.md`)**:
  - Removed brand-specific `HDFC Credit Card` and `Amazon Pay Later` from newly seeded vault defaults (keeping generic `UPI`, `Credit Card`, `Pay Later`, `Debit Card`, `Cash`, `Bank Transfer`, `Subscription / Auto-Debit`, while leaving all existing user vaults completely untouched).
  - Replaced regional/bank brand names across Sample Data, UI placeholders, MCP/SKILL examples, and documentation with clean generic global names while retaining `INR (₹)` as the default currency.
- **Scoped Global Shortcuts & Layered Escape Handling (`src/App.tsx`, `src/components/ui/OrvenUI.tsx`, `src/components/CommandPalette.tsx`, `src/components/StatementExporter.tsx`, `src/components/ReleaseNotesModal.tsx`, `src/components/LedgerView.tsx`)**:
  - Scoped `Ctrl+B` (sidebar toggle) so it never fires while typing inside inputs, textareas, or `contentEditable` fields (allowing `Ctrl+B` bold formatting in Description & Notes without toggling the sidebar) or while a modal/menu is open.
  - Added strict modifier checks (`!shiftKey && !altKey`), `defaultPrevented` guards, and modal awareness across `Ctrl+K`, `Ctrl+N`, `Ctrl+F`, `/`, and `Ctrl+Shift+D`, plus layered `Escape` propagation (`stopPropagation` on context menus → popovers → `ConfirmModal` → modals → drawer / selection mode) and portaled `ConfirmModal` to `document.body` (`z-[9998]`).
- **Markdown Description & Notes with Smart Hyperlinks (`src/utils/markdown.ts`, `src/components/ui/OrvenUI.tsx`, `src/components/QuickAddBar.tsx`, `src/components/LedgerView.tsx`, `src/components/SubscriptionsView.tsx`, `src-tauri/src/commands.rs`, `src/utils/releaseNotes.ts`)**:
  - Added reusable `OrvenMarkdownInput`, `OrvenMarkdownText`, and `OrvenLinkEditorModal` components supporting **Bold (`Ctrl+B`)**, *Italic (`Ctrl+I`)*, ~~Strikethrough (`Ctrl+Shift+X`)~~, `` `Inline Code` (Ctrl+`) ``, **Insert/Edit Link (`Ctrl+Shift+K`)**, inline formatting toolbar, and live Preview toggle.
  - Pasting a valid URL (`https://`, `http://`, `www.`) onto selected text automatically hyperlinks it (`[selected text](url)`), and right-clicking a link (in the editor or directly in the Ledger / Subscriptions view) lets users **Edit Attached Link...**, **Open Link**, **Copy Link URL**, or **Remove Link**.
- **Responsive Layout, Truncation & Container-Query Stability (`src/index.css`, `src/App.tsx`, `src/components/ui/OrvenUI.tsx`, `src/components/SummaryCards.tsx`, `src/components/QuickAddBar.tsx`, `src/components/LedgerView.tsx`, `src/components/AnalyticsBudgetsView.tsx`, `src/components/SubscriptionsView.tsx`, `src/components/SourcesCategoriesView.tsx`, `src/components/SettingsView.tsx`)**:
  - Tuned container-query breakpoints (`fl-grid-kpi-4`, `fl-grid-kpi-6`, `fl-grid-3`, `fl-grid-form-12`, `fl-grid-filters-5`, `fl-grid-diag-4`), gave Category Budget Health Matrix (`fl-cat-matrix`) and Date-Time Picker (`fl-datetime-popover`) self-contained container queries, tuned fluid KPI metric `cqi` scaling without destructive number truncation, prevented header title crushing and premature label disappearance, and replaced viewport-only `sm:`/`lg:` squeezes inside split panels with workspace-aware wrapping.

---

## [v1.0.402] — 2026-12-24: Project-Wide FlowLedger Naming Consistency

- **Manifest & Rust Crate Unification (`package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/src/main.rs`)**:
  - Renamed remaining legacy `expense-calculator` / `expense_calculator_lib` package and crate identifiers to `flowledger` / `flowledger_lib` while preserving the silent one-time `%APPDATA%\ExpenseCalculator` legacy vault migration fallback.
- **Tauri Bundle Identifier (`src-tauri/tauri.conf.json`)**:
  - Updated `identifier` from `com.flowledger.expensecalculator` to `com.joyalsiby.flowledger`.
- **AI Bridge & Release Tooling (`agent-bridge/mcp-server.mjs`, `agent-bridge/SKILL.md`, `src/components/AiAgentsView.tsx`, `scripts/sync-version.mjs`)**:
  - Standardized MCP `serverInfo.name` to `flowledger-mcp` and Agent Skill metadata to `flowledger`.
  - Updated `scripts/sync-version.mjs` to automatically keep `src-tauri/Cargo.lock` synchronized during version bumps.

---

## [v1.0.401] — 2026-12-21: Export Modal Orven Design System & Portal Density Fix

- **Portal Density Token Inheritance (`src/index.css`, `src/App.tsx`)**:
  - Defined default density CSS custom properties (`--ctrl-height`, `--ctrl-font`, `--label-font`, `--panel-pad`, `--panel-gap`, `--metric-value`) on `:root` and synced `.app-density-comfortable` / `.app-density-compact` onto `document.documentElement` so all portaled modals and popovers inherit exact control heights and typography across Comfortable/Compact density and `75%–150%` UI Zoom.
- **Export Overlay Visual Parity (`src/components/StatementExporter.tsx`)**:
  - Upgraded `ExportModal` to use the exact `.orven-card` tonal surface (enabling `.orven-card .orven-input` recessed dropdown styling), `max-w-[66rem]` container width (matching the 5-column filter row and 4-column totals strip of **Import, Export & Backup**), and a single unified `SectionHeader` + `IconActionButton` close control.

---

## [v1.0.400] — 2026-12-21: 12-Hour Ledger Time, Non-Destructive Vault Switching, Unified Native-Dialog Exporter & Full Multi-Format Backup/Restore

- **12-Hour Ledger Time Display (`src/utils/formatters.ts`)**:
  - Added `formatTime12Hour` and updated `formatDateTimeDisplay` to display times in 12-hour `h:mm AM/PM` format (e.g., `3:28 PM`, `12:05 AM`) across desktop ledger rows, narrow responsive ledger cards, right-click summary copies, and printable A4 PDF statements.
- **Non-Destructive Storage Folder Switching (`src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, `agent-bridge/http-bridge.mjs`, `src/services/backend.ts`, `src/components/SettingsView.tsx`, `src/App.tsx`)**:
  - Replaced forced file-migration copy logic with direct, non-destructive vault switching (`switch_storage_folder`): switching to an empty folder starts a fresh empty vault while retaining all previous data untouched in the old folder, and pointing to a folder with an existing `expenses.db` loads that folder's data directly without overwriting it.
  - Cleanly flushes WAL checkpoints and mirrors on the previous folder before detaching, validates `PRAGMA integrity_check` on the target vault before persisting `bootstrap_config.json`, prevents `localStorage` from overriding the backend's active storage path, and refreshes the AI Agent Bridge status/token on switch.
- **Native Windows Save/Open Dialogs & Unified Export Modal (`agent-bridge/pick-folder.ps1`, `src-tauri/src/commands.rs`, `vite.config.ts`, `src/utils/exporters.ts`, `src/components/StatementExporter.tsx`, `src/components/ImportExportView.tsx`, `src/App.tsx`, `src/components/CommandPalette.tsx`)**:
  - Added native Windows Save As and Open File dialogs across both Tauri v2 (`@tauri-apps/plugin-dialog` + `save_export_file` IPC) and the local Vite desktop bridge (`pick-folder.ps1` with `-Mode folder|save|open`, DPI awareness, and foreground focus), replacing silent browser Downloads folder dumps.
  - Built a single shared `StatementExporterPanel` (filters, 4-card live totals, format dropdown for `.csv` / `.xlsx` / `.pdf`, and primary Save As button) reused both inline in **Import, Export & Backup** and inside the new **ExportModal** overlay opened by the top-bar **Export** button, workspace context menu, and `Ctrl+K` Command Palette.
- **Complete Multi-Format Vault Backup & Restore (`src-tauri/src/db.rs`, `src-tauri/src/mirror.rs`, `src-tauri/src/commands.rs`, `agent-bridge/http-bridge.mjs`, `src/components/ImportExportView.tsx`)**:
  - Added `create_vault_backup` supporting three full-data formats via dropdown: **Full Vault Folder** (`expenses.db` + `expenses_mirror.json` + `expenses_mirror.csv`), standalone **SQLite Database (`.db`)** via atomic `VACUUM INTO`, and **Full JSON Backup (`.json`)**.
  - Added `restore_vault_backup` supporting **`.db` files**, **`.json` files**, and **Full Vault Folders** in both `Merge` and `Replace` modes with automatic `pre_restore_backup_*.db` safety snapshots and SQLite integrity/schema validation.
  - Upgraded backup/mirror snapshot loaders and lossless 7-table restore across Rust and Node so every format carries 100% of vault data (all categories, payment methods, sources including `isArchived`, subscriptions, transactions including deleted-source/instrument fallbacks, complete uncapped `agent_audit_log`, and app settings).
- **Automated Tests & Docs (`tests/flowledger.test.mjs`, `src-tauri/src/commands.rs`, `docs/*.md`, `README.md`)**:
  - Added Node and Rust tests covering non-destructive vault switching, multi-format backup & restore round-trips (folder, `.db`, `.json`, `merge` & `replace`), `save_export_file` extension allowlisting, and external HTTP RPC blocking.

---

## [v1.0.301] — 2026-12-15: Uniform UI Zoom Scaling & Control Height Alignment

- **Unified `rem` Control Heights & OrvenUI Scaling (`src/components/ui/OrvenUI.tsx`, `src/index.css`)**:
  - Replaced hardcoded pixel heights (`h-[30px]`, `h-[34px]`, `w-[30px]`) on `ActionButton` and `IconActionButton` with uniform `rem` tiers (`sm` = `h-8`, `md` = `h-9`, `lg` = `fl-input`; `IconActionButton` `md` = `w-8 h-8`) and added custom height/size override guards so caller classes never conflict in CSS cascade order.
  - Standardized `SegmentedTabs` (`xs`/`sm` = `h-8`, `md` = `h-9`) with `h-full` inner segments and `rem`-scaled labels (`text-[0.6875rem]` / `text-xs`), converted `FlowLedgerLogo` sizing to `${size / 16}rem`, and scaled `FloatingPortalPopover`'s `preferredMaxHeight` with root font scale.
  - Converted all remaining HTML `px` typography, widths, and spacing in `OrvenUI` (`SectionHeader`, `SegmentedMeter`, `StatusPill`, `FormulaBadge`, `OrvenDonutRing`, `OrvenRhythmMatrix`, `OrvenSelect`, `OrvenDatePicker`/`OrvenDateTimePicker`, `OrvenContextMenuProvider`) to `rem` while keeping SVG `viewBox` user-unit labels in `OrvenTrajectoryChart` intact.
- **Top Bar, Sidebar `Ask Agent` Button & Cross-View Height Parity (`src/App.tsx`, `src/components/*.tsx`)**:
  - Aligned all top header controls (Period Tabs, **Clear Sample**, **Command `Ctrl+K`**, **Theme Toggle**, and **Export**) to an identical `2rem` (`h-8`) height across `75%–150%` UI Zoom.
  - Rebuilt the sidebar **Ask Agent** button with `<ActionButton variant="glass" size="sm">` paired with a matching `h-8 w-8` Power button, and converted sidebar `FlowLedger` title/subtitle, `Settle` badge, `N synced` pill, and `Ctrl+K` keycap to `rem`.
  - Converted remaining fixed-`px` text sizes, heights (`Restore from Backup JSON`), widths, timeline offsets, and markdown indents across `QuickAddBar`, `SummaryCards`, `LedgerView`, `AnalyticsBudgetsView`, `SubscriptionsView`, `SourcesCategoriesView`, `ImportExportView`, `AiAgentsView`, `SettingsView`, `CommandPalette`, `ReleaseNotesModal`, and `ErrorBoundary` to `rem`, aligning neighboring buttons, selects, and inputs to matching heights.

---

## [v1.0.300] — 2026-12-08: Security Hardening, Data Integrity, UI Audit Polish & Automated Test Suite

- **Security Hardening (`src-tauri/src/agent_api.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/mirror.rs`, `src-tauri/tauri.conf.json`, `agent-bridge/http-bridge.mjs`, `vite.config.ts`, `src/utils/exporters.ts`)**:
  - Removed wildcard `Access-Control-Allow-Origin: *` across both Rust and Node HTTP bridges; replaced with an exact local-origin allowlist + `Vary: Origin`, fail-closed constant-time Bearer token authentication on `/api/context`, `/api/snapshot`, and all mutations, minimal unauthenticated `/api/health`, 5 MB request size cap (HTTP 413), and restricted `/api/rpc` to safe ledger commands.
  - Enforced strict Tauri WebView CSP in `src-tauri/tauri.conf.json`.
  - Added pure-Rust FIPS 180-4 SHA-256 checksum verification against `SHA256SUMS.txt`, HTTPS-only redirects (`--proto =https --proto-redir =https`), and System32 `curl.exe` execution in `download_app_update`, plus hardened `open_external_url`.
  - Replaced `Function(...)` in `agent-bridge/http-bridge.mjs`'s `evalMathExpression` with a deterministic recursive-descent math parser.
  - Neutralized CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) across Rust mirrors, Node mirrors, and frontend CSV exports, and redacted `agentApiToken` from `expenses_mirror.json`, HTTP snapshots, and exported JSON backups.
- **Data Integrity & Rust–Node Backend Parity (`src-tauri/src/db.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, `src-tauri/src/mirror.rs`, `src-tauri/src/seed.rs`, `agent-bridge/http-bridge.mjs`, `agent-bridge/mcp-server.mjs`)**:
  - Synchronized all 7 SQLite indexes (`idx_tx_timestamp`, `idx_tx_type`, `idx_tx_source`, `idx_tx_category`, `idx_tx_payment`, `idx_tx_settles`, `idx_tx_pending`), schema v1 migration (`source_fallback`, `pm_fallback`, `PRAGMA user_version = 1`), default category palette, and `pm-autodebit` naming between Rust and Node.
  - Preserved historical source and payment instrument names when deleting a source or payment method (`COALESCE(s.name, t.source_fallback, 'General')`).
  - Made `upsert_transaction` FK-safe if default categories/methods are deleted, stopped overwriting source defaults on edits of existing transactions, and wrapped all multi-statement mutations in explicit SQLite transactions.
  - Upgraded `restore_json_backup` to checkpoint WAL before taking a safety backup and atomically restore all 7 tables (`categories`, `payment_methods`, `sources`, `subscriptions`, `transactions`, `agent_audit_log`, and safe `app_settings`).
  - Hardened `migrate_storage_folder` to back up any existing target vault and clear stale `-wal`/`-shm` sidecars before copy, added Windows cloud-sync rename retries, wired the `Ctrl+Alt+E` global desktop shortcut and graceful exit flush, and added `AutoLog` due-subscription processing + calendar-aware month advancement in both Rust and Node.
  - Updated `agent-bridge/mcp-server.mjs` to flush mirrors on delete-request, preserve JSON-RPC error `id`, use currency-aware audit summaries, and notify the live desktop HTTP bridge (`/api/agent/notify`).
- **Frontend Stability, Performance & UI Integrity (`src/App.tsx`, `src/services/backend.ts`, `src/components/ErrorBoundary.tsx`, `src/components/ui/OrvenUI.tsx`, `src/components/*.tsx`, `src/utils/*.ts`)**:
  - Fixed `rpcCall` to throw real backend application errors instead of silently falling back to `localStorage`, wrapped mutations in centralized error handling with toast feedback, and added a top-level React `ErrorBoundary`.
  - Code-split non-Dashboard views with `React.lazy` + `Suspense` and dynamically loaded `xlsx`, `jspdf`, and `jspdf-autotable` on demand.
  - Fixed Quick-Add stale timestamps, dynamic MCP script path in `AiAgentsView`, reactive `system` theme listener, local-timezone export filenames & custom date math, PDF Card Dues table rendering, budget pacing remaining-days calculation, and mixed-currency indicators.
  - Fixed all 23 invalid Tailwind v3 utility classes (`h-7.5`, `w-7.5`, `h-8.5`, `py-0.2`, `/12`, `/22`) so buttons, badges, and focus rings render as designed; added keyboard navigation to `OrvenSelect` and context submenus, focus trapping to dialogs, and a touch/keyboard action menu button on narrow-mode ledger cards.
- **Testing, Strict TS, CI & Docs (`tests/flowledger.test.mjs`, `tsconfig.json`, `package.json`, `.github/workflows/build-release.yml`, `docs/USER_GUIDE.md`, `agent-bridge/SKILL.md`)**:
  - Enabled `noUnusedLocals` and `noUnusedParameters` in `tsconfig.json`.
  - Added automated Node SQLite/HTTP test suite (`npm test`) and Rust `#[cfg(test)]` unit tests, wired both + Git tag mismatch validation into `.github/workflows/build-release.yml`, and refreshed documentation.

---

## [v1.0.200] — 2026-12-07: App-Wide Responsive Overhaul, In-App Updater & UI Zoom Dropdown

- **In-App Update Download & Install (`src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, `src/utils/releaseNotes.ts`, `src/App.tsx`, `src/components/SettingsView.tsx`, `src/components/ReleaseNotesModal.tsx`)**:
  - Added native Tauri commands `download_app_update` (downloads official GitHub Release `.exe`/`.msi` assets atomically into `%TEMP%\FlowLedger-Updates` while emitting live `update-download-progress` events) and `install_downloaded_update` (flushes SQLite WAL mirrors, stops the local HTTP agent bridge, launches the installer, and exits cleanly for in-place upgrades).
  - Updated **Settings → About & Updates** and **Release Notes & Updates** so clicking **Update to vX.X.XXX** / **Update Now** downloads with a live segmented progress bar and launches the installer directly inside the app.
- **UI Zoom & Display Scale Dropdown + Clean Typography (`src/components/SettingsView.tsx`)**:
  - Added a clean **UI Zoom & Display Scale** `OrvenSelect` dropdown (`75%–150%`) inside **Settings → Currency, Budget Target, Theme & Display Scale** (no slider or horizontal pill strip).
  - Standardized Keyboard Shortcuts and zoom badges on clean native UI sans-serif typography with plain ASCII `-` symbols instead of monospace/unicode glyphs.
- **3-Tier Adaptive Sidebar & Compact Header (`src/App.tsx`, `src-tauri/tauri.conf.json`)**:
  - Added zoom-normalized logical viewport breakpoints (`innerWidth / (uiScale / 100)`) so the sidebar automatically switches between **Slide-Over Navigation Drawer** (`< 768` logical px, giving the workspace 100% width with backdrop + `Esc`/tap-outside dismiss), **Auto-Collapsed Icon Rail** (`768–1119` logical px, expandable on demand via `Ctrl+B`), and **Full Persistent Sidebar** (`>= 1120` logical px).
  - Rebuilt the top header so the primary bar always stays on a crisp single row across all widths (progressively condensing synced/command/export labels) and places the period selector into a dedicated single-line sub-strip whenever inline space is tight.
  - Lowered the Tauri window minimum dimensions from `1024×680` to `420×540` so FlowLedger can snap cleanly into narrow Windows 11 companion panes.
- **Container-Query Grid System & Fluid KPI Typography (`src/index.css`, `src/components/ui/OrvenUI.tsx`)**:
  - Added `rem`-based CSS Container Queries (`.fl-workspace`, `.fl-kpi-surface`) and a thresholded `WorkspaceLayoutProvider` / `useWorkspaceLayout` context so every grid, padding token, and card adapts to the **actual workspace width and active UI Zoom (`75%–150%`)**.
  - Enabled fluid container-relative KPI typography (`clamp(1.125rem, 11.5cqi, var(--metric-value))`) and non-truncating `TrendBadge` primary values so large currency figures and percentages never clip to `₹33,03...` or `5...`.
  - Upgraded `SegmentedTabs` (`scrollable` + `compact`/`shortLabel`), `SectionHeader` (wrapping titles), `OrvenTrajectoryChart` (adaptive height & label density), `OrvenDonutRing`, `OrvenRhythmMatrix`, `FloatingPortalPopover` (`maxWidth` clamping), `OrvenContextMenuProvider`, `ConfirmModal`, `CommandPalette`, and `ReleaseNotesModal`.
- **Every View Upgraded for Narrow, Half-Screen & Wide Layouts**:
  - **Dashboard, Quick-Add & Ledger (`SummaryCards.tsx`, `QuickAddBar.tsx`, `LedgerView.tsx`)**: Container-responsive KPI and form grids, scrollable single-line transaction type tabs, responsive filter bar, and a full-parity **Date-Grouped Responsive Card-List Mode** for narrow workspaces (`< 680` logical px) with inline editing, sorting, selection mode, and cell-aware context menus.
  - **Subscriptions & Sources/Categories (`SubscriptionsView.tsx`, `SourcesCategoriesView.tsx`)**: Container-responsive KPI/form/split grids plus stacked mobile/narrow card lists replacing cramped horizontal tables below `680` logical px.
  - **Analytics, Import/Export, AI Agents & Settings (`AnalyticsBudgetsView.tsx`, `ImportExportView.tsx`, `AiAgentsView.tsx`, `SettingsView.tsx`)**: Stepped `1 → 2 → 3 → 6` Analytics KPI grid, workspace-aware `7/5` chart & budget splits, auto-fit CSV importer mapper, non-overflowing Bearer token pill, and responsive Settings forms & grids.

---

## [v1.0.111] — 2026-12-07: Streamlined Settings Keyboard Shortcuts Reference

- **Settings Cleanup (`src/components/SettingsView.tsx`, `src/App.tsx`)**:
  - Removed the manual UI Zoom slider, stepper, and preset controls from **Settings** and replaced them with a clean **Keyboard Shortcuts** reference grid showing all zoom keybinds (`Ctrl + +`, `Ctrl + −`, `Ctrl + 0`, `Ctrl + Scroll`) and core navigation shortcuts alongside a live `UI Zoom: N%` readout.
  - Full keyboard, mouse wheel, Command Palette (`Ctrl+K`), and right-click **View ▸** zoom functionality (`75%–150%`) stays active app-wide.

---

## [v1.0.110] — 2026-12-07: Full UI Zoom & Display Scaling (`75%–150%`) in Settings & Shortcuts

- **UI Zoom & Display Scale Controls (`src/components/SettingsView.tsx`, `src/services/backend.ts`)**:
  - Expanded UI scaling from `[100–115%]` to a full **`75%–150%`** range in `5%` increments with automatic clamping and persistence (`localStorage`).
  - Added a dedicated **UI Zoom & Display Scale** control bar inside **Settings → Preferences** featuring a live percentage badge, **Zoom Out / Range Slider / Zoom In** stepper, quick preset pills (`80%`, `90%`, `100%`, `110%`, `125%`, `150%`), and a **Reset (`100%`)** button.
- **Desktop Keyboard, Mouse Wheel, Command Palette & Context Menu Support (`src/App.tsx`, `src/components/CommandPalette.tsx`, `docs/USER_GUIDE.md`)**:
  - Added app-wide shortcuts: `Ctrl + +` / `Ctrl + =` (Zoom In), `Ctrl + -` (Zoom Out), `Ctrl + 0` (Reset to `100%`), and `Ctrl + Scroll Wheel` (preventing double native WebView2/browser zoom).
  - Upgraded the `Ctrl+K` Command Palette and right-click **View ▸** context menu with **Zoom In**, **Zoom Out**, and **Reset Zoom** actions.

---

## [v1.0.101] — 2026-12-07: Default `%APPDATA%\FlowLedger` Vault, Automatic Legacy Migration & Repository Polish

- **Default AppData Vault Renamed to `%APPDATA%\FlowLedger` (`src-tauri/src/db.rs`, `agent-bridge/http-bridge.mjs`, `src/App.tsx`, `src/services/backend.ts`, `vite.config.ts`)**:
  - Switched the default Windows data directory and folder presets from `ExpenseCalculator` to **`FlowLedger`** (`%APPDATA%\FlowLedger`), removing hardcoded local user paths from browser fallback presets.
  - Added automatic, non-destructive first-launch migration from legacy `%APPDATA%\ExpenseCalculator` so existing vaults and custom `bootstrap_config.json` paths carry over seamlessly.
- **Repository Organization & Social Preview (`docs/`, `scripts/`, `.github/social-preview.png`, `README.md`, `.gitattributes`, `.editorconfig`)**:
  - Moved `USER_GUIDE.md` and `DEPENDENCIES.md` into `docs/`, moved `Launch FlowLedger.vbs` to `scripts/launch-flowledger.vbs` with `scripts/create-shortcut.ps1`, removed duplicate `src-tauri/icons/flowledger-icon.ico`, and added `.gitattributes` and `.editorconfig`.
  - Designed and added an Orven Dark Obsidian `1280×640` GitHub social preview banner (`.github/social-preview.png`) as the README header image.

---

## [v1.0.100] — 2026-12-07: Release Folder, X.X.XXX Importance Versioning, In-App Release Notes & Automated Windows Release Pipeline

- **Structured `release/` Folder & `X.X.XXX` Importance-Based Versioning (`release/version.json`, `release/README.md`, `release/v1.0.100.md`, `scripts/sync-version.mjs`)**:
  - Added a dedicated `release/` folder storing `version.json` (single source of truth), per-version release notes (`release/vX.X.XXX.md`), and local installer staging (`release/builds/`).
  - Adopted importance-weighted **`X.X.XXX`** version numbering scaling from **1s (`+001`) → 10s (`+010`) → 100s (`+100`) → 2nd value (`+0.1.000`) → Main value (`+1.0.000`)** via `npm run version:bump -- 1s|10s|100s|minor|major`, with automatic SemVer normalization for Cargo, Tauri, WiX, and npm manifests.
- **In-App Release Notes & Update Checker (`src/components/ReleaseNotesModal.tsx`, `src/utils/releaseNotes.ts`, `src/components/SettingsView.tsx`, `src/components/CommandPalette.tsx`, `src/App.tsx`)**:
  - Added a built-in **Release Notes & Updates** modal (accessible from **Settings → About & Updates**, the `Ctrl+K` Command Palette, and the global workspace context menu) that bundles offline version history parsed directly from `CHANGELOG.md` and checks GitHub Releases (`joyalsiby/FlowLedger`) for newer desktop builds.
  - Shows live update availability (`Update` pill on **Settings** and **Download Installer `.exe` / `.msi`** buttons with file sizes), renders GitHub Release notes inline, and notifies once on launch after upgrading to a newer version.
  - Added a safe `open_external_url` Tauri command (`src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`) so download and GitHub links open directly in the user's default Windows browser.
- **GitHub Actions Windows Desktop Build & Release Automation (`.github/workflows/build-release.yml`, `scripts/generate-release-notes.mjs`)**:
  - Added automated `windows-latest` CI workflow to verify `X.X.XXX` version sync, extract release notes from `release/vX.X.XXX.md` (or `CHANGELOG.md`), build native Tauri v2 Windows installers (`FlowLedger-vX.X.XXX-x64-setup.exe` NSIS & `FlowLedger-vX.X.XXX-x64.msi` WiX), compute `SHA256SUMS.txt`, upload artifacts, and publish/update GitHub Releases on `v*` tag pushes or manual `workflow_dispatch`.
  - Updated `productName` to `FlowLedger` and fixed a missing `std::io::Read` import in `src-tauri/src/agent_api.rs` for clean Rust release compilation.
- **Professional Visual README (`README.md`)**:
  - Redesigned `README.md` with a centered Fluent wallet hero header, GitHub Release & Build badges, 3-column How It Works strip, 2×3 Highlights grid, comparison table, and collapsible architecture/handoff reference.

---

## [v1.0.12] — 2026-12-07: Anti-Slop Visual Polish, Edge-to-Edge Desktop Shell, Ledger Date Grouping & Ctrl+K Command Palette

- **Edge-to-Edge Native Desktop Shell & Decluttered Top Header (`src/App.tsx`, `src/index.css`)**:
  - Removed floating outer margins (`p-2.5 gap-2.5`) and double-wrapped rounded pane borders so the sidebar and main workspace meet cleanly edge-to-edge with a single vertical divider.
  - Tuned native Windows 11 typography (`Segoe UI Variable Display` for metrics/headings + `Segoe UI Variable Text` for body UI).
  - Removed AI-template corner radial blobs (`.orven-glow-*`) and KPI hover zoom scaling (`hover:scale-[1.005]`), replaced non-AI `<Sparkles />` icons across `App.tsx`, `QuickAddBar.tsx`, `SourcesCategoriesView.tsx`, and `SettingsView.tsx`, moved version info out of permanent sidebar chrome into **Settings → About**, and cleared the pre-filled demo string in `AiAgentsView.tsx` to placeholder-only.
  - **Borderless Tonal Elevation & Cohesive Orven Active States (`src/index.css`, `OrvenUI.tsx`, `SummaryCards.tsx`, `QuickAddBar.tsx`, `SourcesCategoriesView.tsx`, `ImportExportView.tsx`, `SettingsView.tsx`, `AiAgentsView.tsx`, `App.tsx`)**: Replaced 4-sided card, secondary button, resting input, export-format tile, payment-instrument tile, and code-block borders with clean tonal surface contrast, and standardized all active/focused states (inputs, dropdowns, filtered KPI cards, and AI Agent cards) on crisp neutral tonal elevation + subtle silver highlight (zero neon glows or colored edge stripes).
  - Decluttered the top header bar by removing permanent `Zoom %` and `Comfortable/Compact` buttons (accessible via Settings, `Ctrl+Shift+D`, `Ctrl+K`, and `View ▸` context menu) and folding the `1D / 7D / 1M / 1Y / Lifetime / Custom` period switcher directly into the header on Dashboard & Analytics.
- **Focused 4-Card Dashboard KPI Strip & Actionable Analytics Health Diagnostics (`SummaryCards.tsx`, `AnalyticsBudgetsView.tsx`)**:
  - Removed the opaque Health Score card from the Dashboard (leaving a crisp 4-column `Income / Expenses / Net Cash Flow / Other In-Out` strip) and introduced an insightful **Cash-Flow Health & Pacing Diagnostic** card in **Analytics & Budgets** showing composite score alongside Budget Headroom & Safe Daily Spend, 30D Burn Pace vs Cap, Savings Rate, and Unsettled Card Exposure.
- **Compact Single-Row Quick-Add Bar (`QuickAddBar.tsx`)**:
  - Collapsed `Date & Time`, `Note`, and `Recurring` behind a sleek `Details` toggle button (auto-expanded when prefilled/active) so the Transactions Ledger stays above the fold.
- **Ledger Power Upgrades (`LedgerView.tsx`, `SubscriptionsView.tsx`)**:
  - Added **Date Group Dividers** (`Today`, `Yesterday`, formatted dates with per-day entry count & spend/income totals) when sorted by time, displaying concise times on each row.
  - Added **Double-Click any cell** to open single-field inline editing directly, **`Shift+Click` range selection** & **`Esc` to exit Selection Mode**, and clean Lucide sort arrows shown only on the active column (replacing raw `⇅` glyphs).
- **Command Palette (`Ctrl+K`) (`src/components/CommandPalette.tsx`)**:
  - Added a Spotlight-style `Ctrl+K` palette supporting instant quick-log parsing (e.g. `340 swiggy upi`), view navigation, unsettled card settlements, period switching, and workspace toggles.

---

## [v1.0.11] — 2026-12-07: Native Orven Context Menus, Cell-Specific Ledger Editing & On-Demand Selection Mode

- **Orven Desktop Context Menu System (`src/components/ui/OrvenUI.tsx`, `src/main.tsx`)**:
  - Suppressed the browser's default right-click menu globally and introduced `OrvenContextMenuProvider` + `useContextMenu` with portal rendering, viewport edge clamping, Windows 11-style hover/click flyout submenus (`children`), keyboard navigation (`↑` / `↓` / `Enter` / `Esc`), shortcut badges, headers, dividers, and dark/light frosted obsidian styling.
  - Added React-safe clipboard context menu (`Cut`, `Copy`, `Paste`, `Select All`) for all `<input>` / `<textarea>` fields and selected text.
- **Streamlined Ledger Table with Cell-Aware Editing & On-Demand Selection Mode (`src/components/LedgerView.tsx`)**:
  - Removed the dedicated `Actions` column to reclaim horizontal space for transaction details and moved all row actions into a compact right-click menu (`Edit <Cell>`, `Edit Full Row`, `Select`, `Log Again`, `Filter by ▸`, `Copy ▸`, `Delete`).
  - Added **cell-specific inline editing**: right-clicking a specific column offers quick single-field editing for just that cell (`Edit Source / Merchant`, `Edit Description / Note`, `Edit Date & Time`, `Edit Transaction Type`, `Edit Category` / `Edit Settled Card`, `Edit Payment Instrument`, or `Edit Amount / Formula`) with `Enter` to save and `Esc` to cancel, alongside `Edit Full Row`.
  - Hid bulk selection checkboxes by default; clicking **`Select`** in any row's context menu enables Selection Mode, reveals the checkbox column, displays a live **Selected Sum** alongside batch Category/Instrument/Delete actions, and provides a **`Done`** button to exit cleanly.
- **App-Wide Context Menus (`SummaryCards.tsx`, `SubscriptionsView.tsx`, `SourcesCategoriesView.tsx`, `App.tsx`)**:
  - Added context menus to Credit Card / Pay Later chips (`Settle Full Due`, `Filter`, `Copy Due`, `Manage Cards`), KPI Summary cards (`Filter`, `Copy Value`, `Open Analytics`), Subscriptions rows (`Log Now`, `Edit`, `Pause/Resume`, `Toggle Mode`, `Copy Amount`, `Delete`), Saved Sources & Categories (`Filter Ledger`, `Edit`, `Archive/Restore`, `Copy`, `Delete`), Sidebar Personal Vault & AI Agent Bridge cards, and the empty workspace background.

---

## [v1.0.10] — 2026-12-07: Windows 11 Fluent Design App Icon & Brand Mark

- **Fluent Wallet Vault Vector Master (`public/logo.svg` & `public/favicon.png`)**:
  - Designed a custom full-bleed (~91% canvas fill) Windows 11 Fluent Design 2.5D layered app icon featuring a vibrant emerald-to-cyan peeking payment card, luminous emerald-teal satin wallet body with full-silhouette specular rim lighting (high visibility on both Dark and Light modes), two bright frosted ledger bars, a frosted acrylic right clasp, and a glowing mint-emerald accent dot.
  - Added SVG + 64×64 PNG favicon links to `index.html`.
- **Multi-Resolution Windows `.ico` & Tauri Icon Bundle (`src-tauri/icons/`, `src-tauri/tauri.conf.json`)**:
  - Replaced the placeholder `src-tauri/icons/icon.png` and `icon.ico` with true-alpha rendered assets (`32x32.png`, `128x128.png`, `128x128@2x.png`, `512x512` `icon.png`, and a 7-resolution `16–256px` Windows `icon.ico`).
- **Reusable Brand Component & Sidebar Lockup (`src/components/ui/OrvenUI.tsx`, `src/App.tsx`)**:
  - Exported `<FlowLedgerLogo />` from `OrvenUI.tsx` and upgraded the sidebar brand header to a prominent lockup: `38px` Fluent Wallet icon with subtle emerald ambient glow, two-tone `FlowLedger` gradient wordmark (`Flow` + emerald-cyan `Ledger`), soft borderless `v1.0` badge, `Personal Cash-Flow` subtitle, and a bottom divider.
  - Relocated the Sidebar Collapse/Expand button (`Ctrl+B`) from inside the brand row to the top-left of the main workspace header (separated by a vertical hairline before the active view title) so it never jumps position between expanded and collapsed states and leaves the brand header uncluttered.
- **1-Click Chromeless Desktop Window Launcher (`FlowLedger.lnk`, `Launch FlowLedger.vbs`, `scripts/launch-flowledger.ps1`, `vite.config.ts`)**:
  - Added a silent zero-terminal Windows launcher that starts the Vite + SQLite WAL dev server in the background (or reuses an existing `localhost:1420` instance), opens FlowLedger in an isolated chromeless app window (`--app=http://localhost:1420` with profile stored outside the repo in `%LOCALAPPDATA%\FlowLedger\app-profile` and zero account sign-in/sync), and shuts down the server cleanly when the window closes.
  - Added `**/data/**` to `server.watch.ignored` in `vite.config.ts` so Vite never watches or hits `EBUSY` on SQLite WAL or mirror files.
  - Added a Fluent-icon Windows shortcut (`FlowLedger.lnk`) in the project root ready to pin to Desktop, Start Menu, or Taskbar.

---

## [v1.0.9] — 2026-12-04: Chronological Running Balance for Credit Card & Pay Later Unsettled Dues

- **Chronological Running Balance (`src-tauri/src/db.rs`, `agent-bridge/http-bridge.mjs`, `src/services/backend.ts`)**:
  - Replaced the all-time aggregate `max(0, totalSpent - totalSettled - totalRefunded)` calculation with a chronological running balance (`timestamp ASC, rowid ASC`) that adds `Expense` entries and floors `outstandingDue` at `0` on each `BillSettlement` or `OtherIn` card refund (`max(0, due - amount)`), rounded to 2 decimal places.
  - Prevents initial/pre-app bill settlements from creating a negative credit buffer that silently absorbs subsequent card expenses, while still tracking partial bill payments accurately.
  - Aligned the browser fallback in `src/services/backend.ts` with SQL settlement matching (`settlesMethodId === pm.id || (!settlesMethodId && paymentMethodId === pm.id)`).

---

## [v1.0.8] — 2026-12-02: Rolling Time Windows (24h / 7D / 30D / 365D) & Calendar Year / Time Input Upgrades

### 1. True Rolling Date Range Presets (`src/utils/formatters.ts`, `src/components/AnalyticsBudgetsView.tsx`, `src/components/ImportExportView.tsx`)
- **`1D · 24h` (`today`)**: Changed from matching only the current calendar date to matching a rolling **last 24 hours** from the current local timestamp.
- **`7D · 7 Days` (`week`)**: Preserved rolling **last 7 days** ending today.
- **`1M · 30 Days` (`month`)**: Changed from matching the current calendar month (`YYYY-MM`) to matching a rolling **last 30 days** ending today.
- **`1Y · 365 Days` (`year`)**: Changed from matching the current calendar year (`YYYY`) to matching a rolling **last 365 days** ending today.
- **Analytics Consistency**: Updated `effectiveElapsedDays` (30 days for `1M`, 365 days for `1Y`), the `30D (3-Day)` trajectory chart buckets (10 consecutive rolling 3-day buckets across the last 30 days instead of 1st–31st of the current month), and period labels across Dashboard, Analytics, and Import/Export. Specific calendar months/years remain selectable via **Custom** range.

### 2. Calendar Month/Year Selector & Direct Time Inputs (`src/components/ui/OrvenUI.tsx`)
- **Clickable Month & Year Selectors (`OrvenDatePicker` & `OrvenDateTimePicker`)**: Clicking the month or year in the calendar header now switches to an inline 3×4 **Month grid** or 12-year **Year grid** (with ±12-year arrows and a direct **Type year** jump input) so users never have to click month arrows repeatedly to reach another year.
- **Direct Hour & Minute Numeric Inputs (`OrvenDateTimePicker`)**: Added typeable `HH : MM` numeric input fields directly above the scrollable Hour/Minute lists (with focus-safe multi-digit typing, auto-select on focus, `ArrowUp`/`ArrowDown` stepping, and automatic 24h-to-12h AM/PM conversion when typing `13–23` or `00`).

### 3. Bill Settlement Instrument & Settlement Account Controls (`src/components/QuickAddBar.tsx`, `src/components/LedgerView.tsx`, `src/App.tsx`)
- **All Active Instruments Selectable in `Paid from:` (`QuickAddBar.tsx`)**: Removed the `Standard`-only filter when `Bill Settlement` is selected so any active payment instrument (bank, UPI, debit/credit card, or Pay Later account) can be chosen as the payment source, and replaced the hardcoded `"pm-upi"` fallback with automatic selection of a valid active instrument.
- **Full Inline Editing of Settlement Account & Paid-From Instrument (`LedgerView.tsx`)**: Added an editable **`Settles card / account`** selector (`editSettlesMethodId`) alongside the **`Paid from`** instrument selector in Ledger inline edit mode whenever the row type is `Bill Settlement`, and wired `saveInlineEdit` to persist both fields cleanly.

---

## [v1.0.7] — 2026-11-30: Anti-Slop Design System Refinement, Borderless Soft Badges, Recessed Segmented Controls & Visual Hierarchy Overhaul

### 1. Core Surface, Badge & Pill Redesign (`src/index.css` & `src/components/ui/OrvenUI.tsx`)
- **Eliminated Harsh Outlined Capsule Pills (`StatusPill`, `FormulaBadge`, `SegmentedMeter`)**:
  - Replaced `1px solid` neon-bordered `rounded-full` capsules (`border-emerald-500/30`, `border-amber-500/30`, `border-rose-500/30`) across transaction types, period badges, sync status, and meter readouts with soft, borderless surface badges (`rounded-md`, `px-2 py-0.5`, `10%` semantic tint fill).
  - Removed the column of glowing green-outlined percentage pills (`0%`, `7%`, `9%`) on `SegmentedMeter`; meter labels now render as clean, borderless tabular typography.
- **Fixed `SegmentedMeter` Health Score Color Bug**:
  - Fixed `tone="auto"` logic where a `99 / 100` (`Good`) Cash-Flow Health meter previously turned yellow at 60% width and red at 85% width. Meter tone now reflects the actual metric state (`emerald` when healthy, `amber` at `80%+` cap usage, `rose` at `100%+`).
- **Redesigned `SegmentedTabs` (Recessed Track + Elevated Active Segment)**:
  - Replaced blinding white `.orven-btn-pearl` and neon-green-bordered active tabs inside segmented controls with a recessed obsidian/slate track (`dark:bg-[#090b0e]`) and a crisp elevated active surface (`dark:bg-[#1e222b]`).
- **Redesigned `TrendBadge` (Removed Boxed Borders & Fake Neutral Up-Arrows)**:
  - Removed the `1px solid` square border around trend arrows and replaced misleading green upward `↗` arrows on neutral/static metadata (`0 auto-log`, `12-month horizon`) with a clean inline indicator dot.
- **Quiet Tactile `IconActionButton`s**:
  - Removed heavy `1px solid` boxes around every table and list row action (`+`, `Edit`, `Delete`, `Archive`, `Pause/Play`), replacing them with quiet borderless tactile icon buttons that highlight on hover.
- **Whisper-Subtle Ambient Card Glows (`.orven-glow-*` & `.orven-input`)**:
  - Replaced loud `0.32` neon card borders and heavy corner radial blobs with subtle top-right ambient tinting (`0.08` opacity) and balanced input depth (`rgba(255, 255, 255, 0.03)`).

### 2. Cross-View UI/UX Consistency & Hierarchy Fixes (`App.tsx` & All 7 Views)
- **App Shell & Sidebar (`src/App.tsx`)**:
  - Eliminated the double stacked white pearl squares (`₹` and `FL`) in the top-left of the sidebar; the brand emblem now uses an emerald-tinted badge and `Personal Vault` uses a clean `Database` icon with a live WAL status dot.
  - Changed the bottom-left `Ask Agent` button from a full-width glaring white pearl button to a quiet `.orven-btn-glass` control so it no longer competes with the active view's primary CTA.
- **Dashboard, KPI Strip, Quick-Add & Ledger (`SummaryCards.tsx`, `QuickAddBar.tsx`, `LedgerView.tsx`)**:
  - Changed the 5 KPI cards from an uneven `3+2+2+3+2` grid to a balanced 5-column (`xl:grid-cols-5`) grid and streamlined the **Credit & Pay Later** bar with inline metrics and borderless card chips.
  - Unified the **Quick-Add** top bar: Transaction Types now sit in a recessed `SegmentedTabs` track, and Payment Instrument chips share a single cohesive pill style (using a subtle amber dot for Credit Cards instead of wrapping entire buttons in yellow borders, and removing the raw dashed outline on `+ New`).
  - Removed the duplicate `1D / 7D / 1M / 1Y / Lifetime / Custom` period selector bar above `LedgerView` (keeping the Dashboard top period bar as the single source of truth) and replaced the column of glaring white `+` (`pearl`) row buttons with quiet tactile action icons.
- **Analytics, Subscriptions & Sources/Categories (`AnalyticsBudgetsView.tsx`, `SubscriptionsView.tsx`, `SourcesCategoriesView.tsx`)**:
  - Removed redundant green `CheckCircle2` icons next to every category's colored dot and removed outlined `0%` pills in **Category budget health**.
  - Deduplicated `1M Budget Cap` vs `Monthly Base` readout when `1M` is selected.
  - Separated the **Saved Sources** search input from the **Consolidate duplicates** merge sub-bar so controls never crowd on a single row, and improved category color swatches and `"No target"` labels.
- **Import/Export, AI Agents & Settings (`ImportExportView.tsx`, `AiAgentsView.tsx`, `SettingsView.tsx`)**:
  - Upgraded the Export totals bar to a 4-column metric grid, unified all 3 export format cards (`CSV`, `Excel`, `PDF`) to use consistent button and icon styling, and replaced raw radio inputs with `SegmentedTabs` for Backup Restore mode.
  - Removed triple-nested colored borders on **AI Agent** instrument cards and styled the Bearer Token pill and code blocks cleanly.
  - Replaced raw browser checkboxes (`[✓] Active`) on **Settings** Payment Instrument cards with clean clickable status pill toggles, and made `Save` / `Apply` / `Load Sample Data` buttons reflect dirty/secondary hierarchy.

---

## [v1.0.6] — 2026-11-30: Orven Chart & Data-Viz Overhaul + Expanded Component Library

### 1. Expanded Orven Component Library (`src/components/ui/OrvenUI.tsx`)
- **`SegmentedTabs`**: Standardized segmented pill control supporting `size="xs" | "sm" | "md"`, `tone="pearl" | "emerald"`, dot indicators, and counts across Dashboard period selectors, Ledger date range pills, Analytics granularity/metric/distribution/leaderboard/budget-filter switchers, and Quick-Add instrument group tabs.
- **`OrvenInput`**: Unified clearable input field with built-in leading icon, trailing adornment, and inline `×` clear button across Quick-Add, Ledger search, Subscriptions, Sources search, Categories, Settings, and AI Agents natural-language prompt bar.
- **`IconActionButton`**: Standardized square tactile action buttons (`pearl`, `glass`, `emerald`, `danger`, `amber`, `ghost`) for row actions (`+`, `Edit`, `Delete`, `Archive`, `Pause/Play`) and calendar navigation.
- **`SectionHeader` & `EmptyStateBox`**: Standardized card header and empty-state patterns across views.

### 2. Redesigned Analytics Charts & Rhythm Cards (`src/components/ui/OrvenUI.tsx` & `src/components/AnalyticsBudgetsView.tsx`)
- **`OrvenTrajectoryChart`**:
  - **Eliminated Zero-Bucket "UFO" Nodes**: Empty (`0`) buckets now render a subtle 2px baseline tick instead of a 4px hatched pill with a floating hollow circle on top.
  - **True Side-by-Side Dual Bars**: When comparing **Income vs Exp**, Income (Sky Cyan) and Expense (Emerald) bars sit side-by-side in their bucket slot instead of overlapping at `x - 4` and `x + 3`.
  - **Clean Human-Readable Y-Axis Multiples**: Added `maxChartVal` step snapping so the 5 Y-axis grid lines always land on clean round numbers (`0`, `4k`, `8k`, `12k`, `16k`) instead of awkward fractions like `3.8k`, `7.6k`, `11.4k`, `15.1k`.
  - **Non-Colliding Target Cap Pill & Interactive Hover Inspector**: Moved the `Cap ₹...` badge into a left-aligned pill on the dashed target line so it never collides with rightmost bars, and added a live hover inspection bar above the plot showing exact `Expenses`, `Income`, and `Other Out` for any hovered bucket.
- **`OrvenDonutRing`**:
  - Interactive multi-segment ring chart with hover segment highlighting and live center-metric readout that updates to the hovered slice's amount and percentage share.
- **`OrvenRhythmMatrix`**:
  - **7-Day Vertical Segmented LED Equalizer**: Replaced the oversized solid emerald blocks in **Spending rhythm (day & time)** with 8-segment vertical LED equalizer columns per weekday, entry count badge (`N×`), weekday highlight, and compact amount readout.
  - **Progress-Backed Time-of-Day Cards**: Upgraded the 4 time-of-day cards (`Morning`, `Afternoon`, `Evening`, `Late Night`) to include entry counts (`N entries`), peak highlight state, and an 18-segment `<SegmentedMeter />` showing each slot's share of daily outflow.

---

## [v1.0.5] — 2026-11-30: Viewport-Aware Portal Popovers, Orven Calendar & Time Pickers, Inline Instrument Creation, Brand Logos & Local Bridge Bearer Auth

### 1. Viewport- & Frame-Aware Portal Popover Engine (`src/components/ui/OrvenUI.tsx` & `src/components/QuickAddBar.tsx`)
- **`FloatingPortalPopover`**: Built a portal-based (`createPortal(..., document.body)`) fixed-position popover engine (`z-[9999]`) that escapes all `overflow: hidden` and `overflow-x: auto` parent cards, tables, and scroll containers.
- **Automatic Vertical Flip & Dynamic Height**: Measures available space between the trigger and the boundaries of both the `<main>` workspace frame and the window viewport—automatically flipping **upward** when near the bottom edge (e.g., `25 / page` pagination select or lower filter dropdowns) and clamping `maxHeight` dynamically so menus never crop off.
- **Horizontal Edge Clamping & Live Tracking**: Shifts horizontal `left` coordinates inward if a menu or calendar would overflow the left or right boundary of the workspace frame or screen, and repositions live on scroll or resize.
- **Wired Across All Popovers**: Connected `OrvenSelect`, `OrvenDatePicker`, `OrvenDateTimePicker`, the Quick-Add `+N more` overflow instruments menu, the `+ New` instrument creator popover, and the Source/merchant autocomplete dropdown to `FloatingPortalPopover`.

### 2. Custom Orven Calendar & Time Pickers (`src/components/ui/OrvenUI.tsx`, `QuickAddBar.tsx`, `LedgerView.tsx`, `SubscriptionsView.tsx`, `ImportExportView.tsx`)
- **`OrvenDatePicker` & `OrvenDateTimePicker`**: Replaced all OS/browser-native `<input type="date">` and `<input type="datetime-local">` controls with custom Orven obsidian glass calendar popovers featuring 3D pearl selected-day highlights, an emerald ring for today's date, `Now` / `Today` / `Clear` / `Done` actions, and an integrated **Hour / Min / AM-PM** time selector.

### 3. Scalable Instrument Pills & Inline `+ New` Instrument Creator (`src/components/QuickAddBar.tsx` & `src/App.tsx`)
- **Pinned Top 5 Instruments + `+N more` Overflow Dropdown**: Pinned the top 5 payment instruments (`UPI`, `HDFC Credit Card`, `Amazon Pay Later`, `Debit Card`, `Cash`) directly in the Quick-Add bar and tucked additional active instruments into a compact `+N more` dropdown pill so adding more cards never wraps the header into multiple lines.
- **Inline `+ New` Instrument Creator Popover**: Added a dashed `+ New` pill right next to the instrument pills in `QuickAddBar` to create and immediately select a new `Standard`, `Credit Card`, or `Pay Later` instrument without leaving the Dashboard or losing in-progress form text.

### 4. Inline Field Clear (`×`) Buttons & Form Reset Controls (`QuickAddBar.tsx`, `LedgerView.tsx`, `SubscriptionsView.tsx`, `SourcesCategoriesView.tsx`, `ImportExportView.tsx`, `AiAgentsView.tsx`, `SettingsView.tsx`)
- Added inline `×` clear buttons inside text and numeric inputs across **Quick-Add** (`Amount`, `Source or merchant`, `Note`), **Subscriptions** (`Service or payee`, `Amount`, `Note`), **Sources & Categories** (`Category name`, `Monthly target (₹)`), **AI & Agents** (natural-language prompt bar), and **Settings** (new payment instrument name).
- Added 1-click **`Clear`** / **`Reset Filters`** buttons in `QuickAddBar`, `SubscriptionsView`, `SourcesCategoriesView`, and `ImportExportView` whenever fields or filters are dirty or pre-filled.

### 5. Local Bridge Bearer Token Authentication & Official Agent Brand Logos (`agent-bridge/http-bridge.mjs`, `agent-bridge/mcp-server.mjs`, `agent-bridge/SKILL.md`, `src-tauri/src/agent_api.rs`, `src-tauri/src/db.rs`, `src/components/AiAgentsView.tsx`)
- **Random Local Bearer Token (`fl_<hex>`)**: Auto-generates and persists `agent_api_token` in `app_settings` (`expenses.db`).
- **Mutation Endpoint Protection**: Both the Node HTTP bridge (`agent-bridge/http-bridge.mjs`) and the Rust Tauri HTTP bridge (`src-tauri/src/agent_api.rs`) now require `Authorization: Bearer <token>` (or `X-Agent-Token`) on all non-`GET` mutation routes (`401 Unauthorized` otherwise).
- **Auto-Injected MCP JSON & `SKILL.md` Snippets**: `AiAgentsView.tsx` displays a 1-click copyable Bearer Token pill and automatically injects `FLOWLEDGER_TOKEN` and `-H "Authorization: Bearer ..."` into the live MCP Server JSON and `SKILL.md` snippets.
- **Official Vector Brand Logos**: Replaced the `AG`, `CC`, and `HM` text initials on the AI Agent instrument cards with the official vector logos for **Google Antigravity**, **Anthropic Claude**, and **NousResearch (Hermes)**.

### 6. Global Header Density, Text/Table Clipping & Local Timezone Consistency (`src/App.tsx`, `agent-bridge/http-bridge.mjs`, `src-tauri/src/commands.rs`, `src-tauri/src/seed.rs`)
- **Decluttered Global Header**: Moved `Load Sample Data` out of the global top bar (leaving it in **Settings → Sample Personal Finance Dataset**); the top header only shows `Clear Sample Data` while sample entries are actively loaded.
- **Synced UI Zoom Scale**: Updated the top-bar zoom cycle to `100% / 105% / 110% / 115%` to include the default `105%` scale.
- **Local Timezone & Sample Cleanup**: Unified local timestamp/month calculations (`getLocalIsoNow` / `formatLocalDate`) across Node, MCP, and frontend, cleaned up 0-entry sample sources when clearing sample data, and wired the Rust Tauri `batch_save_transactions` command to record `agent_audit_log` entries.

---

## [v1.0.4] — 2026-11-29: Period-Scoped KPI Overview, Analytics & Budgets Intelligence Suite & Form Grid Alignment

### 1. Period-Scoped KPI Cards & Dedicated Time-Window Selector (`src/components/SummaryCards.tsx`, `src/utils/formatters.ts`, `src/App.tsx`, `src/services/backend.ts`)
- **Top Period Selector Bar**: Added a segmented time-window selector above the 5 KPI cards supporting **`1D · Today`**, **`7D · 7 Days`** (rolling last 7 days), **`1M · 1 Month`** (default on launch & persisted in `UiPrefs`), **`1Y · 1 Year`**, **`Lifetime`**, and **`Custom`** (with inline From/To `OrvenDatePicker` inputs).
- **Period-Prorated Budget Caps (`computePeriodBudgetInfo`)**:
  - Automatically prorates the user's monthly budget target to the active period (`monthly / 30` for `1D`, `monthly * 7 / 30` for `7D`, `monthly` for `1M`, `monthly * 12` for `1Y`, active day span for `Custom`, and active month span since first recorded transaction for `Lifetime`).
- **Dynamic Period-Scoped Card Titles & Context**:
  - Replaced static `"Total income"` / `"Total expenses"` labels with period-scoped titles (`Cash-flow health · 1M`, `Income · 1 Month`, `Expenses · 1 Month`, `Net cash flow · 1 Month`, `Other in / out · 1M`, `Card Spend (1M)`).
  - Updated the Income card's `TrendBadge` to show entry count in the active period (`N entries in 1M`) instead of duplicating the currency amount.
- **Decoupled KPI Period Metrics from Ledger Type Filters**:
  - Passed `periodTransactions` (filtered by active date window) to `SummaryCards` separately from `filteredTransactions`, so clicking the **Income**, **Expenses**, or **Other in / out** card to filter the ledger rows below never zeroes out the other KPI cards.
  - Updated `resetFilters` in `LedgerView.tsx` so resetting table search/type/category/source filters preserves the active time period.

### 2. Expanded Analytics & Budgets Intelligence Suite (`src/components/AnalyticsBudgetsView.tsx` & `src/App.tsx`)
- **Analytics Time Window & Dimension Slicer Bar**:
  - Added the `1D` / `7D` / `1M` / `1Y` / `Lifetime` / `Custom` period selector directly to the top of **Analytics & Budgets**, plus **Category** and **Payment Instrument** dropdown slicers to filter the entire analytics dashboard by any dimension.
- **6-Card Financial Intelligence & Velocity KPI Grid**:
  1. **Expenses · `<Period>`**: Period expenses, `%` of prorated period cap, LED meter, and remaining headroom in `₹`.
  2. **Daily Burn · `<Period>`**: Average daily burn across active days (`₹.../d`) and projected 30-day run-rate (`30D pace`).
  3. **Income & Net · `<Period>`**: Period income, net savings rate (`% saved`), and income transaction count.
  4. **Avg & Peak Ticket · `<Period>`**: Average expense transaction amount and largest single expense (`Peak: ₹... (Source)`).
  5. **Card Spend · `<Period>`**: Credit Card & Pay Later spend in the window, `% of spend`, and current unsettled dues.
  6. **Other In / Out · `<Period>`**: Net friend splits, transfers, loans, and refunds (`In: ₹...` / `Out: ₹...`).
- **Interactive Cash-Flow Trajectory Chart**:
  - **Granularity Switcher**: `14D Daily`, `1M (3-Day)`, `8W Weekly`, and `8M Monthly` buckets (auto-syncs when switching time presets).
  - **Metric Mode Switcher**: `Expenses`, `Income vs Exp` (dual sky-blue income + emerald/hatched expense bars), and `Exp + Other Out`.
  - **Auto-Scale vs Cap-Scale Toggle**: Defaults to `Scale: Auto` so bars fill the chart proportionally to actual peak spend instead of being flattened by a `50k` budget cap line; clicking `Scale: Cap` includes the full target cap line in the Y-axis scale.
- **3-Mode Distribution Ring Chart**:
  - Added mode tabs to switch the donut ring chart and dotted-leader legend between **`Instrument`**, **`Category`**, and **`Flow Type`** (Expenses, Income, Other Out, Other In, Card Bill Settlements).
- **Period-Scoped Category Budget Matrix with Inline Target Editing**:
  - Prorates each category's monthly budget cap to the active time window, adds `All` / `Active` / `With Spend` filter pills, and allows inline editing of both individual category monthly caps and the overall monthly budget cap directly from the Analytics page.
- **Multi-Mode Top Sources Leaderboard & Spending Rhythm**:
  - Added **`Expenses` / `Other Out` / `Income`** tabs to the Top Sources leaderboard (showing entry count `N×`, total, and `%` share).
  - Added a **Spending Rhythm (Day & Time)** card with a 7-day (`Sun`–`Sat`) weekday mini bar matrix and 4 time-of-day slots (**Morning 6a–12p**, **Afternoon 12p–5p**, **Evening 5p–10p**, **Late Night 10p–6a**).

### 3. Settings & Cross-View Form Grid Alignment Fixes (`src/components/SettingsView.tsx`, `QuickAddBar.tsx`, `SubscriptionsView.tsx`, `SourcesCategoriesView.tsx`, `ImportExportView.tsx`)
- Fixed vertical misalignment in `SettingsView.tsx` ("Currency, Monthly Budget Target & Layout Density") where `"Overall Monthly Budget Target"` wrapped onto two lines and pushed its input + Save button down relative to adjacent dropdowns.
- Applied `items-end`, `min-w-0`, single-line `truncate` on form labels, and improved responsive breakpoints (`sm:grid-cols-2 2xl:grid-cols-4` for Settings preferences, `md:grid-cols-2 2xl:grid-cols-3` for payment instrument cards, and flex row layouts for Add Payment Instrument / Add Category / Sample Dataset cards) so controls stay aligned across all desktop widths and UI zoom levels (`100%–115%`).

---

## [v1.0.3] — 2026-11-27: Simplified Storage Folder Panel

- **Decluttered `SettingsView.tsx` storage card**: now just a title, one-line description, path input, **Browse** (opens the native Windows / Tauri folder dialog directly via `openNativeFolderDialog`) and **Apply** (disabled until the path changes).
- **Removed from the UI**: the in-app directory explorer (presets, drive bar, Up to Parent, New Folder, subfolder grid), the "Atomic JSON & CSV Mirror Active" pill, the always-visible "Active Vault" line and the Clear button. The current folder and an Undo link are shown only while an unsaved path is pending; success/error is a single short line.
- `browse_directory` / `list_folder_presets` RPCs remain in `backend.ts` and `http-bridge.mjs` but are no longer used by the UI.

---

## [v1.0.2] — 2026-11-27: Custom Storage Path Fixes & Modern Windows 11 Folder Picker

- **Custom path no longer reverts**: `SettingsView.tsx` tracks `isFolderDirty` so the 5s background refresh never overwrites a path you are typing; the active folder is also persisted in `UiPrefs`.
- **Quote-safe paths**: `sanitizeFolderPath()` strips quotes from Explorer's "Copy as path" (`"D:\My Folder"`).
- **Interactive directory explorer** (`browse_directory` RPC): drives, Up to Parent, subfolders, + New Folder, Use Selected Folder & Migrate.
- **Modern Explorer-style folder picker** (`agent-bridge/pick-folder.ps1`): replaced `System.Windows.Forms.FolderBrowserDialog` (which shows the legacy XP-era "Browse For Folder" tree under Windows PowerShell 5.1 / .NET Framework) with the Vista+ `IFileOpenDialog` + `FOS_PICKFOLDERS` COM API, run asynchronously with a TopMost owner. In the compiled Tauri app, `@tauri-apps/plugin-dialog` already uses the same modern dialog.
- **Vite middleware cache-busting**: `vite.config.ts` re-imports `http-bridge.mjs` using its mtime so backend edits apply without restarting the dev server; bridge server state is kept on `globalThis`.

---

## [v1.0.1] — 2026-11-27: Interactive Button Reliability, Non-Blocking Folder Picker & Event-Loop Safeguards

1. **Eliminated Node.js Event-Loop Freeze on `Browse Folder` (`agent-bridge/http-bridge.mjs` & `src/components/SettingsView.tsx`)**:
   - **Root Cause**: Clicking `Browse Folder` previously executed `execFileSync("powershell.exe", ... FolderBrowserDialog.ShowDialog())` synchronously on the main Node.js thread. On Windows, the modal often opened behind the browser window and blocked Vite's entire single-threaded event loop for up to 60 seconds, causing all subsequent button clicks in the app to hang waiting for `/__flowledger/rpc`.
   - **Fix**: Added non-blocking `list_folder_presets` RPC returning instant selectable directory presets (`AppData\Roaming\ExpenseCalculator`, `Project Local Vault`, `Documents\FlowLedgerVault`, `Desktop\FlowLedgerVault`) alongside an in-app folder selector drawer in `SettingsView.tsx` (while still supporting native `@tauri-apps/plugin-dialog` inside the compiled Tauri desktop binary).
2. **Fixed `ActionButton` Prop-Spread Order Overwriting Styling (`src/components/ui/OrvenUI.tsx`)**:
   - **Root Cause**: `ActionButton` previously spread `{...props}` *after* `className={...}`, causing any caller passing `className="lg:col-span-2"` or `className="sm:col-span-3"` (such as `+ Save Rule` in Subscriptions or `+ Add` in Categories) to overwrite the base `.orven-btn-pearl` and `.orven-btn-glass` classes.
   - **Fix**: Destructured `{ className = "", type = "button", ...restProps }` and spread `{...restProps}` *before* the merged `className`.
3. **Instant HTTP Keep-Alive Termination on `Stop Agent Bridge` (`agent-bridge/http-bridge.mjs`)**:
   - Added `activeAgentServer.closeAllConnections()` before `activeAgentServer.close()` so stopping the AI Agent HTTP Bridge from the UI completes immediately instead of waiting on open browser keep-alive sockets.
4. **Added Request Timeout Guard (`src/services/backend.ts`)**:
   - Added `fetchWithTimeout` (`2200ms` `AbortController`) on all local RPC calls so the UI never hangs on a stalled socket and seamlessly falls back if needed.
5. **Interactive Feedback & Clickable Controls Across All Views**:
   - **Quick-Add Bar (`src/components/QuickAddBar.tsx`)**: Removed `disabled` / `pointer-events-none` from `+ Add Entry` when empty; clicking now focuses the Amount input and shows a clear red highlight ring and prompt toast (`Enter an amount (e.g. 250 or 250 + 120 * 2) to log a transaction.`).
   - **Validation Feedback (`SubscriptionsView.tsx`, `SourcesCategoriesView.tsx`, `SettingsView.tsx`)**: Clicking `+ Save Rule`, `+ Add` (Category), `Merge` (Sources), or `+ Add Account` (Payment Methods) with empty inputs now displays an immediate explanatory toast instead of silently returning.
   - **Interactive KPI Cards (`src/components/SummaryCards.tsx`)**: Clicking `Total Income`, `Total Expenses`, or `Other In / Out` filters the ledger table by that transaction type (click again to clear); clicking `Cash-Flow Health Score` opens `Analytics & Budgets`.
   - **Sortable Ledger Columns (`src/components/LedgerView.tsx`)**: Clicking `Source & Category ⇅`, `Date & Time ⇅`, or `Amount ⇅` sorts the ledger ascending/descending with visual sort indicators.
   - **Header & Sidebar Controls (`src/App.tsx`)**: Made the `Personal Vault` selector card in the sidebar clickable (opens Vault Storage Settings), added confirmation toasts to `Comfortable / Compact`, `Theme`, and `Zoom %` toggles, and made the top-bar `Export` button trigger an immediate CSV export if clicked while already on the Export tab.

---

## [v1.0.0] — 2026-11-27: Orven Design System Overhaul, Reusable Component Library & Full Documentation Suite

### 1. Reusable Component & Element Library (`src/components/ui/OrvenUI.tsx` & `src/index.css`)
- Created a centralized UI component library (`src/components/ui/OrvenUI.tsx`) so all views share consistent primitives:
  - **`SurfaceCard`**: Obsidian bento cards (`.orven-card`) with subtle top inner specular highlight (`inset 0 1px 0 rgba(255,255,255,0.06)`) and directional bottom-right radial corner glows (`glow="emerald" | "amber" | "rose" | "none"`).
  - **`ActionButton`**:
    - `variant="pearl"` (`.orven-btn-pearl`): Tactile 3D metallic silver/pearl primary action buttons (`#ffffff` → `#e9ecf1` → `#cfd4dc` gradient with crisp dark label).
    - `variant="glass"` (`.orven-btn-glass`): Dark obsidian glass secondary buttons with hairline specular border.
    - `variant="emerald"` / `variant="danger"` / `variant="ghost"`: Semantic action buttons.
  - **`SegmentedMeter`**: Signature dot-matrix LED progress meter (`18`–`28` vertical lit ticks transitioning across emerald `#22c55e`, cyber gold `#eab308`, and coral `#ef4444` with glowing status pill).
  - **`TrendBadge`**: Square directional trend indicator (`↗` in emerald or `↘` in coral) paired with tabular numeric delta and muted comparison context.
  - **`StatusPill`**: Semantic pill badges (`emerald`, `amber`, `rose`, `sky`, `neutral`) with optional live pulse dot.
  - **`FormulaBadge`**: Trust-layer inline formula pill (`fx 250 + 120 * 2 = ₹490.00`) with syntax-highlighted green math expression.
  - **`KpiCardHeader`**: Standardized bento card header with title and hover info tooltip icon.

### 2. Visual & Layout Overhaul Across All 7 Views
- **Floating Obsidian Sidebar & Spotlight Agent Card (`src/App.tsx`)**:
  - Added the **Personal Vault** selector card (`FL · Personal Vault · SQLite WAL`).
  - Added the bottom-left **AI Agent Bridge Spotlight Card** (`.orven-spotlight-card`) with top-center silver radial spotlight glow, 3D dark metallic sparkle icon cube, live status readout, 3D pearl **Ask Agent** button, and 1-click power toggle.
  - Updated top workspace header with live date, green sync dot (`• X entries synced`), `Load/Clear Sample Data`, `UI Zoom %`, `Comfortable / Compact`, `Theme`, and 3D pearl `Export` button.
- **5-Card Glowing Bento KPI Strip (`src/components/SummaryCards.tsx`)**:
  - Replaced basic 4-box summary with a 5-card Bento KPI row:
    1. **Cash-Flow Health Score** (Hero card with corner radial glow + `<SegmentedMeter />` LED matrix + `Good` / `Watch` / `Over Cap` pill).
    2. **Total Income** (with `TrendBadge`).
    3. **Total Expenses** (with `% of monthly budget` `TrendBadge`).
    4. **Net Cash Flow** (with net savings rate `%` and settled bill summary).
    5. **Other In / Out** (friend splits & refunds isolated from real expenses).
- **Diagonal-Hatch + Neon Peak Bar Chart & Center-Metric Ring Chart (`src/components/AnalyticsBudgetsView.tsx`)**:
  - Built an SVG diagonal-hatch bar chart (`#orvenDiagonalHatch`) with circular peak nodes (`○`), a glowing neon-emerald highlight bar for the peak/active month, and a floating value pill above the peak.
  - Built a center-metric multi-segment ring chart showing total spend inside the donut center and a dotted-leader legend below.
  - Styled Category Monthly Budgets as a readiness matrix with status icons (`CheckCircle2` / `AlertTriangle`) and `<SegmentedMeter />` LED bars.
- **Two-Line Context Ledger & Square Action Buttons (`src/components/LedgerView.tsx`)**:
  - Upgraded ledger rows to show bold source title + muted category/note subtext, clock icon + formatted date/time, glowing `StatusPill`, `FormulaBadge` for inline math entries, and square 3D pearl `+` duplicate buttons.
- **AI Agent Instrument Cards & Vertical Audit Trail Timeline (`src/components/AiAgentsView.tsx`)**:
  - Styled `Antigravity`, `Claude Code`, and `Hermes` as selectable instrument cards with `✓ Active` status badges.
  - Redesigned the **Agent Activity Log** as a vertical audit timeline with glowing white nodes, event type tags (`event:batch_create`), and 1-click `Undo Event` buttons.

### 3. Project Documentation & Handoff Records
- Added `.gitignore`, `CHANGELOG.md`, `DEPENDENCIES.md`, `USER_GUIDE.md`, and updated `README.md`.

---

## [v0.3.0] — 2026-11-27: App-Wide Density System, UI Scale Zoom & Multi-Tier RPC Fallback

- **App-Wide Comfortable / Compact Density (`src/index.css` & `src/App.tsx`)**:
  - Introduced CSS custom properties (`.app-density-comfortable` and `.app-density-compact`) controlling panel padding (`.fl-panel`), grid gap (`.fl-grid-gap`), control height (`.fl-input`), table cell padding (`.fl-cell`), and metric font size (`.fl-metric`).
  - Made `Comfortable ↔ Compact` and `Theme` switches update synchronously in `0ms` and persist in `localStorage` (`flowledger_ui_prefs_v3`) so background refreshes never overwrite user UI preferences.
- **UI Zoom Scale (`100%` / `108%` / `115%`)**:
  - Added root font-size scaling in the top bar for high-resolution desktop monitors.
- **2-Row Spacious Quick-Add Grid (`src/components/QuickAddBar.tsx`)**:
  - Separated primary fields (`Amount`, `Source`, `Category`, `Date & Time`) from `Notes`, `Recurring Rule`, and `Add Entry` so no input or date picker ever truncates.
- **4-Tier Backend Resolution (`src/services/backend.ts`)**:
  - Automatic resolution across: (1) Tauri v2 Rust IPC → (2) Vite SQLite WAL middleware (`/__flowledger/rpc`) → (3) Standalone Agent HTTP server (`http://127.0.0.1:7420/api/rpc`) → (4) In-browser persistent fallback with full sample dataset seeding.

---

## [v0.2.0] — 2026-11-27: Startable AI Agent Bridge, Native Folder Picker & Typography Cleanup

- **In-App Start / Stop AI Agent Bridge (`agent-bridge/http-bridge.mjs`, `vite.config.ts`, `src-tauri/src/agent_api.rs`)**:
  - Made the local HTTP Agent Server (`http://127.0.0.1:7420`) startable and stoppable directly from the UI in both Vite dev mode and Tauri v2 desktop mode.
  - Added automatic fallback from `%APPDATA%\ExpenseCalculator` to `./data` if the OS sandbox restricts `%APPDATA%` writes.
- **Typography & Case Discipline**:
  - Removed all screaming `UPPERCASE` labels, replaced slashed-zero monospace numerals on KPI cards with `tabular-nums` sans-serif numerals, and removed raw markdown backticks from JSX strings.

---

## [v0.1.0] — 2026-11-27: Initial Tauri v2 + React + TypeScript + SQLite WAL Scaffold

- Scaffolded Tauri v2 (`src-tauri/`) with `rusqlite` (bundled, WAL mode) and debounced (`1.5s`) atomic write-to-temp-and-rename mirror writer (`expenses_mirror.json` and UTF-8 BOM `expenses_mirror.csv`).
- Implemented the 5-type flat transaction model (`Expense`, `Income`, `OtherIn`, `OtherOut`, `BillSettlement`), inline arithmetic parser (`src/utils/mathEval.ts`), Indian digit grouping formatter (`src/utils/formatters.ts`), `Source → Default Category + Last Payment Method` auto-fill, per-card Credit Card & Pay Later unsettled dues tracker, recurring subscriptions, CSV column-mapping importer, CSV/XLSX/PDF/JSON exporters (`src/utils/exporters.ts`), and the stdio MCP Server (`agent-bridge/mcp-server.mjs`).
