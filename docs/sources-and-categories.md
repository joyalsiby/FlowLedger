[← Subscriptions](subscriptions.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Analytics & Budgets →](analytics-and-budgets.md)

# Sources & Categories

The **Sources & Categories** view is split into two panels: **Saved Sources** on the left (every merchant, payee, or person you transact with) and **Categories & Monthly Budgets** on the right. Keeping this view tidy makes Quick-Add auto-fill nearly effortless.

---

## 1. Saved Sources & Smart Auto-Fill

![Sources & Categories Registry and Monthly Budget Meters](./images/sources-categories-view.png)

Every time you log a transaction with a new merchant or payee (such as `City Bistro`, `Fresh Market`, or `Employer Payroll`), FlowLedger automatically saves it as a **Source** and remembers:
- Its **Default Category** (e.g., `City Bistro → Food & Dining`)
- Its **Last Payment Method** (e.g., `City Bistro → UPI`)
- Its **Transaction Count** (`N entries`)

Next time you type `City Bistro` in Quick-Add, FlowLedger auto-fills both the Category and Payment Instrument for you.

> [!NOTE]
> Editing an *existing* past transaction in the ledger will **not** overwrite a source's saved auto-fill defaults. To intentionally update a source's defaults, edit it here in **Sources & Categories**.

### Managing Saved Sources
- **Search:** Filter your saved sources instantly using the search bar.
- **Edit a Source (Pencil icon or Right-Click → Edit):**
  - **Rename** the source — FlowLedger automatically updates the name across all linked historical transactions.
  - Change its **Default Category** or **Last Payment Instrument** for future Quick-Add auto-fill.
- **Filter Ledger (Right-Click → Filter Ledger):** Jumps straight to the Dashboard ledger filtered to that merchant.
- **Archive / Restore:** Hides old one-off merchants from Quick-Add autocomplete suggestions without deleting their historical entries. Check **Show archived** at the top right to view or restore archived sources.
- **Clean Unused:** If you have saved sources with `0` linked transactions, a **`Clean N Unused`** button appears in the header to remove them all in one click.
- **Delete:** Permanently removes the source from the registry while **preserving its original name** on all past ledger entries so your history never turns blank.

### Merging Duplicate Sources
Accidentally logged entries under both `City Bistro` and `City Bistro Delivery` (or `Online Store` and `Online Store EU`)?

1. In the **Consolidate duplicates** bar under Saved Sources search:
   - Pick the duplicate (e.g., `City Bistro Delivery`) in **Duplicate source...**.
   - Pick the canonical name (e.g., `City Bistro`) in **Target source...**.
2. Click **Merge**.

FlowLedger reassigns all historical transactions and subscription rules from the duplicate into the target source and deletes the duplicate cleanly.

---

## 2. Categories & Monthly Budgets

Use the right-hand panel to organize your spending buckets and assign monthly budget targets.

### Creating or Editing a Category
1. Enter a **Category name** (e.g., `Coffee`, `Cloud & AI`, `Electronics`).
2. Choose its **Kind**:
   - `Expense` — Spending categories
   - `Income` — Earnings categories
   - `Both` — Transfers, refunds, or settlements
3. Set an optional **Monthly target** (leave blank if you don't want a budget cap for that category — it will display as `No target`).
4. Pick one of the **10 color swatches** used across ledger dots, donut rings, and category badges.
5. Click **+ Add** (or **Update** when editing an existing category).

### Reading Category Budget Meters
Each category card displays:
- Color dot, name, and kind
- Current month spending vs monthly target
- A **22-segment LED progress meter** that shifts tone automatically:
  - **Emerald:** Under `80%` of target
  - **Amber:** `80%–99%` of target (approaching limit)
  - **Rose:** `100%+` (over monthly target)

### Right-Click Shortcuts on Categories
Right-click any category card to:
- **Filter Ledger** by that category
- **Edit** name, color, kind, or monthly target
- **Delete** the category (with confirmation)

> [!TIP]
> You can also edit any category's monthly target inline directly inside **[Analytics & Budgets](analytics-and-budgets.md#6-category-budget-health-matrix-with-inline-target-editing)** while reviewing your period-prorated budget breakdown.

---

[← Subscriptions](subscriptions.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Analytics & Budgets →](analytics-and-budgets.md)
