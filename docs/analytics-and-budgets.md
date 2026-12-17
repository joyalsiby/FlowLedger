[← Sources & Categories](sources-and-categories.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Import, Export & Backup →](import-export-and-backup.md)

# Analytics & Budgets

The **Analytics & Budgets** view turns your local ledger into real-time pacing diagnostics, trend charts, category budget health, top merchants, and day/time spending patterns.

---

## 1. Time Window & Dimension Slicers

- **Top Period Tabs (`1D` / `7D` / `1M` / `1Y` / `Lifetime` / `Custom`):** Stays synchronized with your Dashboard period selector.
- **Category & Instrument Slicers:** Narrow the entire Analytics view to a single **Category** (e.g., `Food & Dining`) or a single **Payment Instrument** (e.g., `HDFC Credit Card`) to inspect its dedicated burn rate, trajectory, and rhythm. Click **Reset** to clear slicers.

---

## 2. Cash-Flow Health & Pacing Diagnostics

![Analytics & Budgets — Health Diagnostics and Velocity KPIs](./images/analytics-budgets-view.png)

At the top of Analytics, the **Cash-Flow Health** diagnostic card gives you a composite `10–100` score and verdict (`Healthy`, `On Track`, `Watch Pace`, or `Over Cap`) backed by real drivers — not a black-box number:

- **Budget Utilization:** Starts from how much of your prorated period budget cap remains.
- **Savings Bonus / Penalty:** Rewards strong net savings (`>= 30%` net rate) and flags negative net cash flow (`< 0%`).
- **Unsettled Card Exposure:** Flags high unsettled Credit Card / Pay Later balances relative to your monthly budget (`> 25%` or `> 50%`).
- **Pacing Callouts:** Shows remaining **Budget Headroom**, **Safe Daily Spend** for the remaining days, **30D Burn Pace vs Cap**, **Net Savings Rate**, and **Unsettled Card Exposure**.

---

## 3. The 6-Card Financial Velocity KPI Grid

Below the slicers, 6 velocity KPIs summarize the active window (and active Category/Instrument slicers):

| Card | What It Measures |
| :--- | :--- |
| **Expenses · `<Period>`** | Total period spend, `%` of prorated cap, segmented LED meter, and remaining headroom |
| **Daily Burn · `<Period>`** | Average spend per day (`₹.../d`) and projected **30D pace** (`daily burn × 30`) |
| **Income & Net · `<Period>`** | Period income, net savings rate (`% saved`), and income entry count |
| **Avg & Peak Ticket · `<Period>`** | Average expense size and your single largest expense (`Peak: ₹... (Source)`) |
| **Card Spend · `<Period>`** | Credit Card + Pay Later spending in the window, `%` share of expenses, and current unsettled dues |
| **Other In / Out · `<Period>`** | Net transfers, friend splits, and refunds (`In` vs `Out`) |

---

## 4. Cash-Flow Trajectory Chart

![Cash-Flow Trajectory Chart, Distribution Ring, Category Budget Matrix, and Top Sources](./images/analytics-rhythm-budgets.png)

Track how your spending and income move over time:

- **Granularity Tabs:**
  - **`14D Daily`** — Last 14 days (1 bar per day)
  - **`30D (3-Day)`** — Last 30 days grouped into 10 consecutive rolling 3-day buckets
  - **`8W Weekly`** — Last 8 weeks
  - **`8M Monthly`** — Last 8 months
  *(Granularity auto-adjusts when you switch the top time window, and you can override it anytime.)*
- **Metric Mode Tabs:**
  - **`Expenses`** — Pure expenses
  - **`Income vs Exp`** — Side-by-side Sky Cyan (Income) and Emerald (Expenses) bars
  - **`Exp + Other Out`** — Combined total outflows
- **`Scale: Auto` vs `Scale: Cap` Toggle:**
  - Defaults to **`Scale: Auto`** so bars scale cleanly to your actual peak spending instead of looking squashed under a high budget cap line.
  - Toggle **`Scale: Cap`** to pull the dashed target cap line into the Y-axis scale for direct visual comparison.
- **Hover Inspector:** Hover over any bucket to see exact `Expenses`, `Income`, and `Other Out` amounts in the live readout strip above the chart.

---

## 5. Multi-Mode Distribution Ring Chart

Interactive donut ring chart with a live center readout (hover any slice to inspect its exact amount and `%` share):

- **`Instrument`** — Breakdown by payment method (UPI, HDFC Credit Card, Amazon Pay Later, Cash, etc.)
- **`Category`** — Breakdown by expense category
- **`Flow Type`** — Comparison across Expenses, Income, Other Out, Other In, and Card Bill Settlements

---

## 6. Category Budget Health Matrix (With Inline Target Editing)

Compares every category's actual spending in the selected time window against its **prorated period cap** (`1D`, `7D`, `1M`, `1Y`, `Lifetime`, or `Custom`).

- **Quick Filter Tabs:**
  - **`All`** — Every category
  - **`Active`** — Categories with spending or a configured monthly target
  - **`With Spend`** — Categories with spending or budget warnings (`>= 80%` / over cap)
- **Inline Budget Editing:**
  - Click the **edit pencil** on any category row to update its monthly budget cap without leaving Analytics.
  - Click the **overall monthly cap** edit button in the header to adjust your global monthly spending target on the spot.

---

## 7. Top Sources Leaderboard & Spending Rhythm

- **Top Sources Leaderboard:** Ranks your top 6 merchants/payees in the active window. Switch tabs between **`Expenses`**, **`Other Out`**, and **`Income`** to see entry count (`N×`), total amount, average ticket, and `%` share.
- **Spending Rhythm (Day & Time):**
  - **7-Day Equalizer (`Sun`–`Sat`):** Vertical LED columns showing which days of the week you spend most, with entry counts (`N×`) and peak weekday highlight.
  - **Time-of-Day Cards:** Breaks outflows across **Morning (6a–12p)**, **Afternoon (12p–5p)**, **Evening (5p–10p)**, and **Late Night (10p–6a)** with entry counts and share meters so you can spot late-night delivery or weekend spending habits.

---

[← Sources & Categories](sources-and-categories.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Import, Export & Backup →](import-export-and-backup.md)
