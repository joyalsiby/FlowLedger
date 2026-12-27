[← Core Concepts](core-concepts.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Credit Cards & Pay Later →](credit-cards-and-pay-later.md)

# Dashboard & Ledger

**Dashboard & Ledger** is your daily workspace. From top to bottom it combines a period KPI overview, your Credit & Pay Later dues bar, the keyboard-first Quick-Add entry bar, and a fast date-grouped Transactions Ledger.

---

## 1. Period KPI Strip

![FlowLedger Dashboard & Transactions Ledger](./images/dashboard-overview.png)

Four interactive cards summarize the active time window (`1D`, `7D`, `1M`, `1Y`, `Lifetime`, or `Custom`):

1. **Income · `<Period>`** — Total earned income and entry count for the window.
2. **Expenses · `<Period>`** — Total expenses and percentage used of your prorated period budget cap.
3. **Net Cash Flow · `<Period>`** — `Income − Expenses`, net savings rate (`% net rate`), and any `Bill Settlements` paid during the window.
4. **Other In / Out · `<Period>`** — Net balance plus separate `In` and `Out` totals for splits, transfers, and refunds.

### Interactive Card Filtering & Context Menu
- **Click** **Income**, **Expenses**, or **Other In / Out** to filter the ledger rows below to that transaction type (click again or click **Net Cash Flow** to clear).
- Filtering the ledger by clicking a KPI card **never zeroes out** the other KPI cards — KPI cards stay pinned to the active time window.
- **Right-click** any KPI card to **Filter**, **Copy Value**, or jump straight to **Open Analytics**.

---

## 2. Quick-Add Entry Bar (`Ctrl+N` or `/`)

Designed for rapid keyboard-first logging without modal dialogs.

![Quick-Add Bar with Inline Math Preview and Source Auto-Fill](./images/quick-add-inline-math.png)

### Choosing Type & Payment Instrument
- **Transaction Type track (top left):** Switch between `Expense`, `Income`, `Other In`, `Other Out`, and `Bill Settlement`. Switching types automatically selects a sensible default category (e.g., `Salary & Freelance` for Income, `Transfers & Refunds` for Other In/Out).
- **Pinned Instrument chips (top right):** Your top 5 instruments (`UPI`, `Credit Card`, `Pay Later`, `Debit Card`, `Cash`) stay 1 click away. Credit Cards and Pay Later accounts show a subtle amber dot.
- **`+N more` dropdown:** Additional active instruments tuck neatly into an overflow dropdown so the top bar never wraps awkwardly.
- **Inline `+ New` button:** Create a new `Standard`, `Credit Card`, or `Pay Later` instrument right from Quick-Add without leaving the Dashboard or losing what you typed.

### Inline Math Calculator in the Amount Field
Type either a plain number or a full math expression directly into **Amount**:
- Supported operators: `+`, `-`, `*`, `/`, and parentheses `( )`, plus commas and decimals.
- Examples:
  - `250 + 120 * 2` → evaluates to **`₹490.00`**
  - `1500 / 3` → evaluates to **`₹500.00`**
  - `(450 + 180) * 1.05` → evaluates to **`₹661.50`**
- While typing, a live **`fx`** preview badge appears above the field. When you save, FlowLedger stores **both** the evaluated total (`490.00`) and the original formula (`250 + 120 * 2`), displaying a compact `fx` badge in the ledger so you always remember how the number was calculated.

### Smart `Source → Category` Auto-Fill
- Start typing in **Source or merchant** to see matching saved sources.
- Selecting an existing source (or tabbing out after typing an exact match) automatically fills its remembered **Default Category** and **Last Payment Instrument** and shows a brief green `Auto-filled` indicator.
- If you leave Source empty, FlowLedger defaults to `General` (or `Card Bill Settlement` for bill settlements).

### Collapsible Details Row (Date & Time, Note & Recurring)
To keep the ledger visible above the fold, optional fields sit behind the **`Details`** toggle button:
- **Date & Time:** Uses the custom Orven Date & Time picker.
  - Click the **month** or **year** header inside the calendar to jump directly via a Month or 12-Year grid (or type a year directly).
  - Type **Hour** and **Minute** directly (typing 24-hour hours like `18` automatically switches to `06 PM`) or scroll the lists.
  - If you don't manually edit the date/time, FlowLedger automatically stamps the fresh current local time when you submit.
- **Note:** Optional memo, order ID, or `#tag` (searchable in the ledger).
- **Make Recurring:** Turn the entry into a recurring subscription rule right away (`Weekly`, `Monthly`, `Quarterly`, `Yearly`, or `Custom day interval`, in `Remind & confirm` or `Auto-log` mode).

### Fast Batch Logging
Pressing **Enter** saves the transaction, clears the form, and immediately re-focuses **Amount** so you can log a stack of receipts in seconds. Click the compact reset icon (`↺`) anytime to clear a dirty or pre-filled form.

---

## 3. Command Palette Quick-Log (`Ctrl+K`)

Press **`Ctrl+K`** from any screen to open the Spotlight-style Command Palette.

In addition to switching views, settling cards, changing time windows, and adjusting zoom, you can **quick-log an expense directly in the search box**:

```text
340 coffee upi
250 + 50 lunch cash
1499 online store pay later
```

FlowLedger parses the leading amount or math expression, matches the payment instrument, looks up your saved source's default category, and logs the expense when you press **Enter**.

![Command Palette Quick-Log Preview](./images/command-palette.png)

---

## 4. Searching, Filtering & Sorting the Ledger

Above the ledger table, combine as many filters as you need:
- **Search (`Ctrl+F`):** Matches across Source, Category, Payment Instrument, Settled Card, Notes, and Amount.
- **Dropdown Filters:** `Type`, `Category`, `Source`, and `Instrument`.
- **`Recurring` toggle:** Show only transactions generated from subscription rules.
- **Sorting:** Click `Source`, `Date & Time`, `Type`, `Category`, or `Amount` column headers to sort ascending/descending. When sorted by **Date & Time**, rows are automatically grouped under clean date dividers (`Today`, `Yesterday`, formatted dates) with per-day entry counts, spend/income subtotals, and crisp 12-hour times (`3:28 PM`).
- **Pagination:** Choose `25 / page`, `50 / page`, `100 / page`, or `All (500)` at the bottom.
- **Reset Filters:** Clears table filters while preserving your active time window.
- **Quick Export (`Export` button in top header):** Opens the unified **Export Statement & Reports** modal pre-filled with your current filters so you can export `.csv`, `.xlsx`, or printable A4 `.pdf` directly via the native Windows **Save As** dialog (see [Import, Export & Backup](import-export-and-backup.md#1-filtered-statement--report-exporter)).

> [!NOTE]
> **Zero-overflow adaptive layout:** The ledger adapts automatically across three workspace tiers so `Amount` and date totals stay visible without horizontal scrolling or manual zooming:
> - **Wide desktop (`>= 920` logical px):** Fluid 6-column table with fixed column proportions, compact medium-width padding, and full hover tooltips on truncated text.
> - **Medium / half-screen windows (`680–919` logical px):** Condensed 4-column table that cleanly pairs `Type / Time` and `Category / Instrument` alongside `Source & Context` and `Amount` — preserving independent double-click and right-click actions on every field.
> - **Narrow companion panes (`< 680` logical px):** Date-grouped card list with a dedicated **`⋮`** action button on every card.

![Zero-Overflow Responsive Ledger & Pinned Inline Editors](./images/diagram-responsive-ledger-editing.svg)

---

## 5. Editing Transactions (Double-Click, Single-Cell Strip & Full-Row Editor)

FlowLedger keeps the table clean by removing the cramped Actions column and giving you direct editing right where you click:

### Double-Click Any Cell (Attached Quick-Edit Strip)
**Double-click** any cell in a ledger row to open a compact, non-clipping quick-edit strip directly beneath the highlighted row for just that field:
- Source / Merchant
- Description / Note
- Date & Time
- Transaction Type
- Category *(or Settled Card for a Bill Settlement)*
- Payment Instrument *(Paid-From)*
- Amount / Inline Math Formula *(with live `= ₹...` preview while typing)*

Press **`Enter`** to save, **`Esc`** to cancel, or click **`Edit all`** to expand directly into the full-row editor.

### Right-Click Context Menu & Full-Row Inline Editor
**Right-click** any cell in a row for context-aware actions:
- **Edit `<Field>`** (e.g., `Edit Source`, `Add/Edit Note`, `Edit Date & Time`, `Edit Category`, `Edit Settled Card`, `Edit Paid-From`, `Edit Amount`)
- **Edit Full Row** — Opens a full-width inline editor spanning the row with a **pinned top action bar** (`Cancel` and `Save Changes` always visible right above the fields as you move left-to-right) and a balanced 2-row grid covering every field (including live inline-math preview and both **Paid from** and **Settles card / account** for `Bill Settlement` rows)
- **Select / Deselect** — Enters Selection Mode
- **Log Again** — Copies the entry into the Quick-Add bar so you can tweak the amount/note and log a repeat
- **Filter by ▸** — 1-click filter by that row's Source, Category, or Payment Instrument
- **Copy ▸** — Copy Amount, formatted Summary, or Selected Sum
- **Delete** — Removes the entry and pops up a floating **Undo** toast at the bottom of the screen

---

## 6. On-Demand Bulk Selection & Batch Actions

Bulk checkboxes stay hidden until you need them:
1. **Right-click** any ledger row and click **Select** (or tap **`⋮` → Select** in narrow mode).
2. Check additional rows — or hold **`Shift + Click`** on a checkbox to select a contiguous range.
3. Use the bulk action bar that appears above the table to:
   - View the live **Selected Sum** of checked entries.
   - Reassign **Category** across all selected rows in one click.
   - Reassign **Instrument** across all selected rows in one click.
   - **Delete** all selected rows (with confirmation).
4. Click **Done** or press **`Esc`** to exit Selection Mode.

---

## 7. Action Banners on the Dashboard

Two helpful banners appear automatically above the ledger only when something needs your attention:
- **Due Subscription Reminders (Amber):** Lists any `Remind & confirm` recurring bills whose `nextDueDate` is today or earlier, with a 1-click **Log Now** button.
- **Pending AI Agent Delete Requests (Rose):** If an AI assistant asked to delete a transaction, it stays quarantined here until you explicitly click **Confirm Delete** or **Keep Entry**.

---

[← Core Concepts](core-concepts.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Credit Cards & Pay Later →](credit-cards-and-pay-later.md)
