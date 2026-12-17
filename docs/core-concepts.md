[← Getting Started](getting-started.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Dashboard & Ledger →](dashboard-and-ledger.md)

# Core Concepts & Financial Rules

Most personal finance trackers either force complex double-entry accounting or silently double-count your spending the moment you pay off a credit card bill. FlowLedger uses a **flat 5-type cash-flow model** designed to stay simple, fast, and mathematically honest.

---

## 1. The 5 Transaction Types

Every entry in FlowLedger has one of five types:

| Type | Badge Color | Counts in Expenses? | Counts in Income? | Affects Card / Pay Later Due? | Typical Examples |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **`Expense`** | Coral | Yes | No | **+ Increases due** (if paid via Credit Card / Pay Later) | Swiggy, groceries, rent, Amazon order, Uber |
| **`Income`** | Emerald | No | Yes | No | Monthly salary, freelance invoice, interest, dividends |
| **`Other In`** | Teal | No | No | **− Reduces due** (if credited to a Credit Card / Pay Later) | Friend paying back dinner split, travel reimbursement, merchant refund |
| **`Other Out`** | Amber | No | No | No | Paying a friend's share upfront, temporary loan, reimbursable work spend |
| **`Bill Settlement`** | Sky Blue | **No** | No | **− Reduces due** of the settled Card / Pay Later | Paying your HDFC Credit Card or Amazon Pay Later monthly bill via UPI/Bank |

### Why Separate `Other In` / `Other Out`?
If you pay ₹2,000 for a group dinner and your friend UPIs you ₹1,000 back:
- Logging that ₹1,000 as `Income` would falsely inflate your earnings and savings rate.
- Logging it as **`Other In`** keeps it visible in the **Other In / Out** KPI card without distorting your real Income or Expense numbers.

Similarly, if you temporarily lend ₹5,000 to a sibling, logging it as **`Other Out`** tracks the outflow without blowing up your personal monthly spending budget.

### Why `Bill Settlement` Never Double-Counts
1. On May 10, you buy a keyboard for **₹4,299** on **Amazon Pay Later** → logged as **`Expense`**.
   - **Expenses** goes up by ₹4,299 immediately on the day you actually spent the money.
   - **Amazon Pay Later Unsettled Due** goes up by ₹4,299.
2. On June 5, you pay off that **₹4,299** bill from **UPI** → logged as **`Bill Settlement`** (settling *Amazon Pay Later*, paid from *UPI*).
   - **Expenses** does **not** change (it was already counted on May 10!).
   - **Amazon Pay Later Unsettled Due** drops back to ₹0.

![How FlowLedger Tracks Credit Cards & Pay Later Without Double-Counting](./images/diagram-zero-double-counting.svg)

See **[Credit Cards & Pay Later](credit-cards-and-pay-later.md)** for full details on partial payments, refunds, and chronological running balances.

---

## 2. How Net Cash Flow & Savings Rate Work

For any active time window:

- **Net Cash Flow** = `Total Income − Total Expenses`
- **Net Savings Rate** = `(Net Cash Flow / Total Income) × 100%`
- **Other Net** = `Other In − Other Out` (tracked separately)
- **Bill Settlements** are displayed as informational metadata (`Settled ₹...`) on the Net Cash Flow card and are never subtracted a second time.

---

## 3. Rolling Time Windows (`1D` / `7D` / `1M` / `1Y` / `Lifetime` / `Custom`)

FlowLedger's top period selector filters the **Dashboard KPIs**, **Transactions Ledger**, and **Analytics & Budgets** consistently and remembers your choice across sessions.

| Preset | Window Covered | How Overall & Category Budget Caps Scale |
| :--- | :--- | :--- |
| **`1D · 24h`** | Rolling last **24 hours** from the current local time | `Monthly Cap ÷ 30` |
| **`7D · 7 Days`** | Rolling last **7 calendar days** (including today) | `Monthly Cap × 7 ÷ 30` |
| **`1M · 30 Days`** *(Default)* | Rolling last **30 calendar days** (including today) | `Monthly Cap × 1` |
| **`1Y · 365 Days`** | Rolling last **365 calendar days** (including today) | `Monthly Cap × 12` |
| **`Lifetime`** | All recorded entries in your vault | `Monthly Cap × elapsed 30-day months since first entry` |
| **`Custom`** | Exact `From` and `To` dates you choose | `Monthly Cap × selected days ÷ 30` |

> [!TIP]
> Want to inspect a specific calendar month (like *January 2026* or a tax quarter)? Pick **Custom** and choose your exact start and end dates with the calendar picker.

---

## 4. Payment Instruments & Groups

Every payment method belongs to one of three groups (configured in **Settings** or inline via Quick-Add **`+ New`**):

1. **`Standard`** — Immediate cash/bank instruments that do **not** accrue a bill due:
   - Default seeded: `UPI`, `Debit Card`, `Cash`, `Bank Transfer`, `Subscription / Auto-Debit`.
2. **`CreditCard`** — Accrues unsettled dues on `Expense` entries and clears dues via `Bill Settlement` or card refunds (`Other In`):
   - Default seeded: `HDFC Credit Card`, `Credit Card`.
3. **`PayLater`** — Same due-tracking behavior as Credit Cards, grouped for Buy-Now-Pay-Later accounts:
   - Default seeded: `Amazon Pay Later`, `Pay Later`.

You can rename, deactivate, delete, or add as many custom cards and accounts as you like (e.g., `ICICI Sapphiro Card`, `Simpl`, `Flipkart Pay Later`).

---

## 5. Default Categories

A fresh FlowLedger vault comes pre-seeded with 12 practical categories (all editable in **Sources & Categories**):

| Category | Kind | Default Monthly Target |
| :--- | :--- | :---: |
| Food & Dining | Expense | ₹8,000 |
| Groceries | Expense | ₹6,000 |
| Shopping | Expense | ₹7,000 |
| Travel & Commute | Expense | ₹4,000 |
| Utilities & Bills | Expense | ₹5,000 |
| Rent & Housing | Expense | ₹18,000 |
| Subscriptions | Expense | ₹2,000 |
| Health & Fitness | Expense | ₹3,000 |
| Salary & Freelance | Income | — |
| Interest & Returns | Income | — |
| Transfers & Refunds | Both | — |
| Bill Settlement | Both | — |

---

## 6. Supported Currencies & Mixed-Currency Notice

FlowLedger supports **5 built-in currencies**:
- **INR (`₹`)** — Indian digit grouping (`₹1,00,000.00`, compact Lakhs `₹1.45L` on large KPI tiles)
- **USD (`$`)** — US Dollar
- **EUR (`€`)** — Euro
- **GBP (`£`)** — British Pound
- **AED (`AED`)** — UAE Dirham

You can set your default currency in **Settings** and override the currency for any individual entry right inside the Quick-Add **Amount** prefix dropdown.

> [!NOTE]
> Because FlowLedger is 100% offline with no external FX API calls, if a time window contains transactions in multiple currencies (for example, both `INR` and `USD`), FlowLedger displays an amber banner letting you know that KPI totals are summed nominally without live exchange-rate conversion.

---

[← Getting Started](getting-started.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Dashboard & Ledger →](dashboard-and-ledger.md)
