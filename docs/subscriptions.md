[← Credit Cards & Pay Later](credit-cards-and-pay-later.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Sources & Categories →](sources-and-categories.md)

# Subscriptions & Recurring Bills

Use the **Subscriptions** view to track rent, streaming plans, broadband, gym memberships, SaaS tools, and recurring bills — and see your true normalized monthly and annual fixed commitment at a glance.

---

## 1. Recurring KPIs at the Top

![Subscriptions & Recurring Bills View](./images/subscriptions-view.png)

Three summary cards update automatically from your **active** (non-paused) recurring rules:

1. **Normalized monthly burn (`/ mo`):** Converts every active frequency into an equivalent monthly cost:
   - **Weekly:** `amount × 4.33`
   - **Monthly:** `amount × 1`
   - **Quarterly:** `amount ÷ 3`
   - **Yearly:** `amount ÷ 12`
   - **Custom interval (`N` days):** `amount × (30 ÷ N)`
2. **Active recurring rules:** Total active rules, broken down by `auto-log` vs `remind & confirm`.
3. **Annualized projection (`/ yr`):** `Normalized monthly burn × 12` — your 12-month fixed recurring commitment.

---

## 2. Two Automation Modes: `Remind & confirm` vs `Auto-log`

When creating a recurring rule, pick the mode that fits the bill:

| Mode | How It Works | Best For |
| :--- | :--- | :--- |
| **`Remind & confirm on dashboard`** *(Default)* | When `Next due date` is today or earlier, an amber **Due Subscriptions** banner appears at the top of the Dashboard with a 1-click **Log Now** button. Nothing is logged until you confirm. | Variable bills (electricity, rent, phone bill) or subscriptions you want to verify before logging |
| **`Auto-log silently on due date`** | Whenever you open FlowLedger (or refresh data) on or after `Next due date`, FlowLedger automatically records the expense in your ledger and advances `Next due date` to the next cycle. | Fixed auto-debited plans (streaming, cloud storage, broadband) |

> [!NOTE]
> Monthly and yearly due dates advance using **calendar-aware dates** (e.g., a bill on Jan 31 advances safely to Feb 28/29 instead of overflowing into March).

---

## 3. Creating a Recurring Rule

You can create a recurring rule in **two ways**:

### Way 1: Directly in the Subscriptions View
1. Open **Subscriptions** in the left sidebar.
2. Fill in the **Add Recurring Subscription or Bill Rule** form:
   - **Service or payee** (e.g., `Streaming Plan`, `Monthly Rent`, `Fiber Internet`)
   - **Amount**
   - **Category** (defaults to `Subscriptions`)
   - **Payment instrument** (works with Standard, Credit Card, or Pay Later — auto-logged card subscriptions also update that card's unsettled due!)
   - **Next due date**
   - **Frequency** (`Weekly`, `Monthly`, `Quarterly`, `Yearly`, or `Custom interval` in days)
   - **Mode** (`Remind & confirm on dashboard` or `Auto-log silently on due date`)
   - **Note** *(optional)*
3. Click **+ Save Rule**.

### Way 2: Inline While Logging in Quick-Add
1. On **Dashboard & Ledger**, enter a transaction in Quick-Add and click **Details**.
2. Toggle **Make Recurring**, set the frequency, next due date, and mode.
3. Submit — FlowLedger logs today's transaction **and** saves the recurring rule linked to it.

---

## 4. Managing Existing Rules

Use either the row action icons or **right-click** any subscription row for full controls:

- **Log Now:** Immediately creates a transaction for that rule and advances `Next due date` by one cycle (handy if you paid rent a few days early).
- **Edit:** Loads the rule into the top form so you can update the price, payment card, due date, or mode.
- **Pause / Resume:** Temporarily suspends a rule without deleting it. Paused rules stop counting toward your **Normalized monthly burn** and won't trigger reminders or auto-logs until resumed.
- **Toggle Mode (Right-Click):** Quickly flip a rule between `Remind & confirm` and `Auto-log`.
- **Copy Amount (Right-Click):** Copies the formatted amount to clipboard.
- **Delete:** Permanently removes the recurring schedule (any past transactions already logged stay untouched in your ledger).

> [!TIP]
> On the Dashboard ledger filter bar, toggle the **`Recurring`** pill to view only transactions generated from your subscription rules.

---

[← Credit Cards & Pay Later](credit-cards-and-pay-later.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Sources & Categories →](sources-and-categories.md)
