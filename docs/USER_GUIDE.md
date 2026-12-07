# FlowLedger — Complete User & Feature Guide

This guide explains how every screen, calculation, keyboard shortcut, and AI Agent integration works in **FlowLedger**.

---

## 1. Core Financial Philosophy (Simple, Flat, Zero Double-Counting)

FlowLedger uses a **flat transaction model** designed for real-world personal cash flow without complex double-entry bookkeeping or credit-card billing-cycle date math.

### The 5 Transaction Types
1. **`Expense` (Coral Pill)**:
   - Real money spent on the day of purchase—whether you paid via **UPI, Cash, Debit Card, Credit Card (e.g., HDFC Credit Card)**, or **Pay Later (e.g., Amazon Pay Later)**.
   - Counts immediately toward **Total Expenses** and your **Monthly Category Budget** on the day you buy the item.
   - If paid using a **Credit Card** or **Pay Later** instrument, it also increases that card/account's **Unsettled Due** counter.
2. **`Income` (Emerald Pill)**:
   - Real money earned (salary, freelance income, dividends, interest).
   - Counts toward **Total Income** and increases **Net Cash Flow (`Income − Expenses`)**.
3. **`Other In` (Teal/Amber Pill)**:
   - Money received that is **not** real earned income—such as a friend paying back their share of dinner, a travel reimbursement, or a merchant refund/cashback.
   - Isolated in the **Other In / Out** KPI card so it never artificially inflates your real **Total Income**.
   - **Smart Card Refund Rule:** If you log an `Other In` transaction and select a **Credit Card** or **Pay Later** instrument (for example, an Amazon refund back to `Amazon Pay Later`), it automatically **reduces** that account's unsettled due balance!
4. **`Other Out` (Amber Pill)**:
   - Money temporarily sent to friends/family or reimbursable splits.
   - Isolated in the **Other In / Out** card so it doesn't distort your personal spending analytics.
5. **`Bill Settlement` (Sky Blue Pill)**:
   - Paying off your monthly Credit Card or Pay Later bill from your bank account or UPI.
   - **Never Double-Counted:** Because individual purchases were already counted as `Expense` on the day you bought them, `Bill Settlement` is **excluded from Total Expenses**.
   - Instead, when you select `Bill Settlement`, the Category field switches to **`Settles card / account`**, letting you pick which Credit Card or Pay Later balance you are paying off (with a 1-click **`Full`** button to fill the exact unsettled amount).

---

## 2. Screen-by-Screen Breakdown

### A. Sidebar & Top Workspace Bar
- **Personal Vault Card:** Displays your active database engine (`SQLite WAL`) and default currency (`INR`).
- **Navigation Tabs (7 Views):**
  1. `Dashboard & Ledger`
  2. `Subscriptions` (badge shows active recurring rules count)
  3. `Sources & Categories` (badge shows active saved sources count)
  4. `Analytics & Budgets`
  5. `Import, Export & Backup`
  6. `AI & Agents` (badge shows `Live` in emerald when the HTTP bridge is running, `Off` when stopped, or `N!` if an AI agent has requested a deletion awaiting your approval)
  7. `Settings`
- **Unsettled Card Dues Widget (Sidebar Bottom):** Appears automatically whenever any Credit Card or Pay Later account has an unsettled balance `> ₹0`.
- **AI Agent Bridge Spotlight Card (Sidebar Bottom):**
  - Displays live status of the local Agent HTTP server (`127.0.0.1:7420`).
  - Click **`Ask Agent`** to open the natural-language entry & MCP setup view, or click the **`Power`** button to start/stop the HTTP bridge from anywhere.
- **Adaptive Responsive Sidebar & Top Header:**
  - Automatically adapts to window width and active UI Zoom: displays a full persistent sidebar on wide screens, auto-collapses to a compact icon rail on medium/half-screen widths, and switches to a slide-over navigation drawer (`Menu` button or `Ctrl+B`) on narrow windows so the workspace keeps 100% width.
  - **`Clear Sample Data` (Contextual):** Appears in the top header only while the sample dataset is loaded so you can clear sample entries in one click from any screen (loading sample data is available anytime in **Settings → Sample Personal Finance Dataset**).
  - **Command Palette (`Ctrl+K`):** Quick-log transactions, switch views, settle cards, adjust zoom, or open release notes.
  - **`Sun / Moon`:** Switches between **Orven Obsidian (Dark)** and **Alabaster (Light)** themes.
  - **`Export` (3D Pearl Button):** Jumps directly to the Statement & Report Exporter (or immediately exports CSV if already on the Export tab).

---

### B. View 1: Dashboard & Ledger

#### 1. Period-Scoped 5-Card Bento KPI Strip
- **Cash-Flow & Performance Window Bar:**
  - Switch the dashboard time window between **`1D · Today`**, **`7D · 7 Days`** (rolling last 7 days), **`1M · 1 Month`** (default), **`1Y · 1 Year`**, **`Lifetime`**, and **`Custom`** (with `From` and `To` date pickers).
  - Your selected time window is remembered automatically across sessions and stays synchronized with the **Transactions Ledger** and **Analytics & Budgets** tab.
- **Cash-Flow Health · `<Period>` (Hero Glowing Card):**
  - Automatically prorates your monthly budget target to the active period (`1/30` for `1D`, `7/30` for `7D`, `1×` for `1M`, `12×` for `1Y`, active month span for `Lifetime`), computes a `12–100` score, and displays a 26-segment LED dot-matrix meter (`Good`, `Watch` at 80%+, or `Over Cap` at 100%+).
- **Income · `<Period>`:** Sum of all `Income` entries in the selected time period, plus the number of income entries logged in that window.
- **Expenses · `<Period>`:** Sum of all `Expense` entries in the selected time period, plus percentage used of that period's prorated budget cap.
- **Net Cash Flow · `<Period>`:** `Income − Expenses` for the selected period, plus net savings rate `%` and total `Bill Settlements` paid.
- **Other In / Out · `<Period>`:** Net balance and separate `In` / `Out` totals for refunds, loans, and friend splits in the selected period.
- **Independent Type Filtering:** Clicking the **Income**, **Expenses**, or **Other In / Out** card filters the ledger rows below to that transaction type without zeroing out the other KPI cards.
- **Credit & Pay Later Instruments Strip:**
  - Lists every active Credit Card and Pay Later account (`HDFC Credit Card`, `Amazon Pay Later`, etc.) with period `Card Spend (<Period>)` and live unsettled balance computed as a **chronological running balance** (oldest → newest, floored at `₹0` on each `Bill Settlement` or card refund `Other In` so prior-bill settlements never go negative or eat future spends):
    $$\text{due}_{i} = \begin{cases} \text{due}_{i-1} + \text{Expense} \\ \max(0,\ \text{due}_{i-1} - \text{Bill Settlement}) \\ \max(0,\ \text{due}_{i-1} - \text{Card Refund}) \end{cases}$$
  - **Click any card name** to filter the ledger table below to only transactions involving that card.
  - **Click `Settle`** on any card with a balance `> 0` to pre-fill the Quick-Add bar with a `Bill Settlement` for that exact card and amount.

#### 2. Quick-Add Command Bar (`Ctrl+N` or `/`)
- **Top Bar:**
  - **Transaction Type Pills:** `Expense`, `Income`, `Other In`, `Other Out`, `Bill Settlement`.
  - **Pinned Instrument Chips + `+N more` Dropdown + Inline `+ New` Creator:**
    - Pins your top 5 payment instruments (`UPI`, `HDFC Credit Card`, `Amazon Pay Later`, `Debit Card`, `Cash`) and tucks additional instruments into a viewport-aware **`+N more`** dropdown so the bar never wraps into multiple lines.
    - Click **`+ New`** right next to the instrument pills to create and immediately select a new `Standard`, `Credit Card`, or `Pay Later` instrument inline without leaving the Dashboard.
- **Field 1 — Amount (with Built-in Inline Math, Clear `×` & Currency Override):**
  - Click the currency symbol prefix (`₹`) to override currency for an individual entry (`INR`, `USD`, `EUR`, `GBP`, `AED`).
  - Type numbers or arithmetic expressions directly: `250 + 120 * 2`, `1500 / 3`, `(450 + 180) * 1.05`.
  - As you type, a live **`fx Formula`** badge (`fx 250 + 120 * 2 = ₹490.00`) previews the evaluated total, and pressing `Enter` saves both the final amount (`490`) and the formula (`250 + 120 * 2`).
- **Field 2 — Source or Merchant (with Instant Auto-Fill & Clear `×`):**
  - Type freely or pick from saved viewport-aware autocomplete suggestions.
  - **Smart Auto-Fill:** Selecting a saved Source (e.g., `Swiggy`) automatically selects its remembered **Default Category** (`Food & Dining`) and **Last Payment Instrument** (`UPI`), displaying a green `Auto-filled` indicator.
- **Field 3 — Category (or `Settles card / account`):**
  - Pick any category, or when logging a `Bill Settlement`, pick which Credit Card / Pay Later account you are settling.
- **Field 4 — Date & Time (`OrvenDateTimePicker`):**
  - Custom Orven calendar & time popover (`Now` shortcut, 3D pearl selected day, emerald today ring, and **AM / PM + Hour / Min** columns) that automatically flips upward or shifts horizontally to stay inside the workspace frame.
- **Row 2 — Note, Recurring Rule, Clear & Add Entry:**
  - **Note:** Optional context or `#tags` with inline `×` clear button.
  - **`Recurring Rule` button:** Expands an inline bar to make this transaction repeat (`Weekly`, `Monthly`, `Quarterly`, `Yearly`, or `Every N days`), set its `Next due date` (`OrvenDatePicker`), and choose between **`Remind & confirm on dashboard`** or **`Auto-log silently on due date`**.
  - **`Clear` button:** Appears whenever any field is typed, pre-filled, or modified—resetting the entire Quick-Add bar in one click.

#### 3. Multi-Filter Bar & Transactions Ledger
- **Combinable Filters:** Instant search box (`Ctrl+F`) + dropdowns for `Type`, `Category`, `Source`, `Instrument`, and a `Recurring` filter button.
- **Cell-Aware Right-Click Menu (No Cluttered Actions Column):**
  - Right-click any cell in a transaction row to edit **just that specific field** (`Edit Source`, `Edit Note`, `Edit Date & Time`, `Edit Type`, `Edit Category` / `Settled Card`, `Edit Instrument`, or `Edit Amount / Formula` — press `Enter` to save or `Esc` to cancel) or choose **`Edit Full Row`**.
  - Also includes **`Select`** (reveals checkboxes & a bulk action bar with live **Selected Sum**, batch Category/Instrument update, batch Delete, and **`Done`**), **`Log Again`**, 1-click **`Filter by Source / Category / Instrument`**, **`Copy Amount / Summary`**, and **`Delete`** (with floating **`Undo`** toast).

---

### C. View 2: Subscriptions
- **KPI Cards:** Shows **Normalized Monthly Burn** (weekly rules multiplied by `4.33`, quarterly divided by `3`, yearly divided by `12`), **Active Recurring Rules** count, and **12-Month Annualized Projection**.
- **Add Recurring Rule Form:** Create standalone subscription rules with `Remind & confirm` (shows an amber confirmation banner on the Dashboard when due) or `Auto-log` (automatically inserts the transaction on startup when `nextDueDate <= today`).
- **Rule Actions:** Click **`Log Now`** to immediately record an occurrence and advance the next due date, **`Pause / Play`** to suspend or resume a rule, or **`Delete`**.

---

### D. View 3: Sources & Categories
- **Saved Sources Registry (Left Panel):**
  - Every unique Source name you use is automatically saved in SQLite.
  - **Edit Source:** Rename a source (automatically updating all linked historical transactions!) or change its default auto-fill Category and Payment Method.
  - **Merge Duplicates:** Select `Merge duplicate...` → `into Target source...` and click **`Merge`** to consolidate misspelled or duplicate merchants (e.g., `Swiggy India` into `Swiggy`) across all transactions and subscriptions.
  - **Archive:** Hide old one-off sources from autocomplete suggestions without deleting their past transactions.
- **Categories & Monthly Budgets (Right Panel):**
  - Add or edit categories, pick from 10 vibrant color swatches, and set an optional **Monthly Target (`₹`)** per category.
  - Displays a live 22-segment LED dot-matrix budget bar for each category.

---

### E. View 4: Analytics & Budgets
- **Analytics Time Window & Dimension Slicer Bar:**
  - Switch the analytics horizon between **`1D · Today`**, **`7D · 7 Days`**, **`1M · 1 Month`**, **`1Y · 1 Year`**, **`Lifetime`**, and **`Custom`**.
  - Slice the entire analytics page by a single **Category** or **Payment Instrument** with one click.
- **6-Card Financial Intelligence & Velocity KPI Grid:**
  - **Expenses · `<Period>`**: Period spend, `%` of prorated period cap, LED meter, and remaining headroom in `₹`.
  - **Daily Burn · `<Period>`**: Average daily burn across active days (`₹.../d`) and 30-day projected run-rate (`30D pace`).
  - **Income & Net · `<Period>`**: Period income, net savings rate (`% saved`), and income transaction count.
  - **Avg & Peak Ticket · `<Period>`**: Average expense transaction size and largest single expense (`Peak: ₹... (Source)`).
  - **Card Spend · `<Period>`**: Credit Card & Pay Later spend in the window, `% of spend`, and current unsettled dues.
  - **Other In / Out · `<Period>`**: Net transfers, friend splits, loans, and refunds (`In: ₹...` / `Out: ₹...`).
- **Interactive Cash-Flow Trajectory & Peak Burn Chart:**
  - **Granularity Switcher:** Switch between **`14D Daily`**, **`1M (3-Day)`**, **`8W Weekly`**, and **`8M Monthly`** buckets.
  - **Metric Mode Switcher:** Toggle between **`Expenses`**, **`Income vs Exp`** (dual sky-blue income + emerald/hatched expense bars), and **`Exp + Other Out`**.
  - **Scale Toggle (`Scale: Auto` vs `Scale: Cap`):** Defaults to auto-scaling bars to your actual peak data height so smaller amounts are never squished flat by a `50k` budget cap line; toggle `Scale: Cap` anytime to include the full budget cap line in the Y-axis scale.
- **Multi-Mode Distribution Ring Chart:**
  - Switch the center-metric donut ring chart and dotted-leader legend between **`Instrument`**, **`Category`**, and **`Flow Type`** (Expenses, Income, Other Out, Other In, Card Bill Settlements).
- **Period-Scoped Category Budget Health Matrix (with Inline Target Editing):**
  - Compares each category's spend in the selected window against its prorated period target (`1D`, `7D`, `1M`, `1Y`, `Lifetime`, `Custom`).
  - Filter categories by **`All`**, **`Active`**, or **`With Spend`**, and click the edit pencil on any category (or the overall period cap pill) to update monthly budget caps inline.
- **Multi-Mode Top Sources Leaderboard & Spending Rhythm (Day & Time):**
  - Rank top sources by **`Expenses`**, **`Other Out`**, or **`Income`** with transaction counts (`N×`), amounts, and `%` share.
  - **Spending Rhythm Card:** Displays a 7-day (`Sun`–`Sat`) weekday mini bar matrix plus 4 time-of-day slots (**Morning 6a–12p**, **Afternoon 12p–5p**, **Evening 5p–10p**, **Late Night 10p–6a**) highlighting when outflows peak.

---

### F. View 5: Import, Export & Backup
1. **Filtered Statement & Report Exporter:**
   - Filter by any combination of Period, Type, Category, Source, or Payment Method, preview the live totals bar, and export to:
     - **`.csv` (UTF-8 with BOM):** Opens cleanly in Microsoft Excel with `₹` symbols intact.
     - **`.xlsx` (Formatted Excel Workbook):** Auto-sized columns, bottom Summary Totals block, plus a dedicated second worksheet for **Card & PayLater Dues**.
     - **`.pdf` (Printable A4 Statement):** Clean A4 report with summary header grid and paginated ledger table.
2. **Bulk CSV / Excel Statement Importer:**
   - Upload any `.csv` or `.xlsx` bank or expense sheet, map the columns (`Amount *`, `Source / Payee`, `Date`, `Category`, `Type`, `Method`, `Notes`), and import hundreds of rows in one atomic transaction.
3. **Full JSON Database Backup & One-Click Restore:**
   - Download a complete `.json` snapshot of your entire database.
   - Restore in **Merge** mode (keeps existing data and upserts backup entries) or **Replace** mode (automatically saves a safety backup `pre_restore_backup_<timestamp>.db` in your storage folder before replacing).

---

### G. View 6: AI & Agents (Antigravity, Claude Code, Hermes)
- **Start / Stop Local HTTP Bridge (`http://127.0.0.1:7420`) & Local Bearer Token Auth:**
  - Start or stop the local REST API server directly from the UI, change the port, or click **`Probe Health`** to verify connectivity.
  - **Local Bearer Token (`fl_<hex>`):** FlowLedger automatically generates and persists a random local bearer token (`agent_api_token`) required on all non-`GET` HTTP mutation endpoints (`Authorization: Bearer <token>` or `X-Agent-Token`), preventing any unauthenticated local tab or process from mutating your vault.
- **Select Active Agent Instrument (`Antigravity`, `Claude Code`, `Hermes`):**
  - Displays official vector brand logos for **Google Antigravity**, **Anthropic Claude Code**, and **NousResearch (Hermes)** and tailors the generated `SKILL.md` and natural-language tester to your chosen AI assistant.
- **Quick Natural-Language Multi-Item Entry Bar:**
  - Type multi-item sentences like:
    `Spent 340 on Swiggy via UPI and 1250 on Amazon India via Amazon Pay Later`
  - Automatically parses amounts (including inline math), sources, payment methods, and transaction types, resolves saved `Source → Category`, logs the transactions, and records an audit event.
- **1-Click MCP Server Config & `SKILL.md` Exporter (with Auto-Injected Bearer Token):**
  - Copy the ready-to-paste `mcpServers` JSON config for **Antigravity, Claude Code, or Hermes** (pre-populated with `FLOWLEDGER_PORT` and `FLOWLEDGER_TOKEN`, using `agent-bridge/mcp-server.mjs` which works even when the desktop window is closed!).
  - Copy or save the live `SKILL.md` (pre-populated with your active Bearer Token, Categories, Cards, and Saved Sources) directly to your storage folder.
- **Pending Agent Deletion Confirmations (Safety Guardrail):**
  - AI agents can **never** permanently delete transactions on their own. When an agent calls `request_delete_transactions`, the entry is queued here (and on the Dashboard) for you to click **`Confirm Delete`** or **`Keep Entry`**.
- **Agent Audit Trail Timeline & 1-Click Undo:**
  - Vertical timeline showing every single or batch action performed by an AI agent with a 1-click **`Undo Event`** button.

---

### H. View 7: Settings
- **Local Storage Folder & Live Cloud-Safe Mirrors:**
  - Change where `expenses.db`, `expenses_mirror.json`, and `expenses_mirror.csv` are stored (e.g., move them into a Google Drive, OneDrive, or Dropbox folder).
  - Clicking **`Browse Folder`** opens a native Windows folder dialog; clicking **`Migrate & Verify`** flushes SQLite WAL checkpoints, copies the database, runs `PRAGMA integrity_check`, and writes fresh mirrors.
- **Payment Instruments, Credit Cards & Pay Later Accounts:**
  - Add custom named cards or apps (e.g., `ICICI Sapphiro Card`, `Flipkart Pay Later`, `Simpl`) and classify them as `Credit Card`, `Pay Later Account`, or `Standard Method`.
- **Currency, Budget Target, Theme, Density & Display Scale:**
  - Configure default currency (`INR` with `1,00,000.00` grouping, `USD`, `EUR`, `GBP`, `AED`), overall monthly budget cap, theme, row density, and **UI Zoom & Display Scale (`75%–150%`)** via a clean dropdown.
- **Keyboard Shortcuts Reference & In-App Updates:**
  - Quick reference for zoom and navigation shortcuts, plus **About & Updates** with in-app update download (live progress bar) and automatic installer launch without leaving FlowLedger.

---

## 3. Keyboard Shortcuts Quick Reference

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + N` or `/` | Jump to Dashboard & focus the Quick-Add **Amount** input |
| `Enter` (in Quick-Add) | Evaluate inline math expression, save entry, and refocus Amount for fast batch entry |
| `Ctrl + F` | Jump to Dashboard & focus the instant **Ledger Search** input |
| `Ctrl + Shift + D` | Toggle between **Comfortable** and **Compact** layout density app-wide |
| `Ctrl + +` / `Ctrl + =` | Zoom In / Upscale UI (`+5%`, up to `150%`) |
| `Ctrl + -` | Zoom Out / Downscale UI (`-5%`, down to `75%`) |
| `Ctrl + 0` | Reset UI Zoom back to `100%` |
| `Ctrl + Scroll Wheel` | Smoothly zoom UI in or out (`75%–150%`) |
| `Ctrl + K` | Open the Spotlight **Command Palette** (quick-log, navigation, zoom, release notes) |
| `Ctrl + B` | Collapse or expand the left sidebar |
| `Ctrl + Alt + E` | Global Windows shortcut (in Tauri desktop build) to focus Quick-Add from any app |
