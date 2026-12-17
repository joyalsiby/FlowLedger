[← Dashboard & Ledger](dashboard-and-ledger.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Subscriptions →](subscriptions.md)

# Credit Cards & Pay Later Dues

FlowLedger tracks every **Credit Card** (like *HDFC Credit Card*) and **Pay Later** account (like *Amazon Pay Later*) independently so you always know how much you owe — without ever double-counting your expenses.

---

## 1. The Credit & Pay Later Strip

![Credit & Pay Later Strip and 1-Click Bill Settlement](./images/credit-cards-settle.png)

Right below the 4 KPI cards on the Dashboard, the **Credit & Pay Later** strip displays:
- **Spend (`<Period>`):** Total card & Pay Later expenses during your active time window.
- **Unsettled:** Total combined balance currently owed across all active Credit Cards and Pay Later accounts.
- **Individual Card Chips:** One chip per active Credit Card or Pay Later account showing its live unsettled due:
  - **Amber balance + `Settle` button** when you owe money (`> ₹0`).
  - **Emerald `₹0.00` + checkmark** when completely settled.

### Quick Actions on Card Chips
- **Click the card name/amount** to filter the ledger below to all transactions involving that card (including expenses on that card, refunds to that card, and settlements paying off that card). Click again to clear.
- **Click `Settle`** to pre-fill the Quick-Add bar with a `Bill Settlement` for the exact remaining balance.
- **Right-click a card chip** to **Settle Full Due**, **Filter in Ledger**, **Copy Due**, or jump to **Manage Cards** in Settings.

> [!TIP]
> You can also settle any unsettled card from anywhere in the app by pressing **`Ctrl+K`** and typing `settle`. An **Unsettled Card Dues** summary widget also appears automatically in the bottom-left sidebar whenever any card has a due balance.

---

## 2. How Unsettled Dues Are Calculated (Chronological Running Balance)

FlowLedger calculates each card's live balance by replaying its transactions **chronologically from oldest to newest**, flooring the balance at **`₹0.00`** after every settlement or refund:

- **`Expense`** paid using that Card / Pay Later → **adds** to the card's due (`due + amount`)
- **`Bill Settlement`** settling that Card / Pay Later → **reduces** the card's due, floored at zero (`max(0, due − amount)`)
- **`Other In`** credited directly to that Card / Pay Later *(card refund or cashback)* → **reduces** the card's due, floored at zero (`max(0, due − amount)`)

![Chronological Running Balance Flow for Cards & Pay Later](./images/diagram-zero-double-counting.svg)

### Why Chronological Flooring Matters
Imagine you start using FlowLedger on June 1 and immediately log a **₹15,000 Bill Settlement** for *May's* credit card bill (whose purchases happened before you installed FlowLedger):
- With a naive all-time subtraction (`spent − settled`), your card would carry a hidden `-₹15,000` credit buffer and silently hide your next ₹15,000 of June spending!
- Because FlowLedger uses a **chronological running balance floored at `₹0`**, that June 1 settlement cleanly zeroes the card to `₹0.00`, and any new June 3 purchase immediately shows up accurately as owed.

---

## 3. Step-by-Step Workflows

### A. Logging a Credit Card or Pay Later Purchase
1. In Quick-Add, leave the type as **`Expense`**.
2. Click your card chip (e.g., **HDFC Credit Card** or **Amazon Pay Later**) in the top right.
3. Enter the **Amount**, **Source**, and **Category**, then press **Enter**.
4. Your **Expenses** KPI and that card's **Unsettled Due** both increase right away.

### B. Paying Off a Card Bill (Full or Partial)
**Fastest way (1-click full payoff):**
1. Click **`Settle`** on the card chip (or press `Ctrl+K` → **Settle `<Card>`**).
2. Quick-Add switches to **`Bill Settlement`**, pre-fills the exact due amount, selects the card in **Settles card / account**, and picks a standard **Paid from** instrument (such as `UPI` or `Bank Transfer`).
3. Verify the **Paid from** instrument (you can choose any active instrument) and press **Enter**.

**Partial payment:**
- Simply edit the pre-filled **Amount** (for example, change `₹4,299` to `₹2,000`) and press **Enter**. FlowLedger reduces the unsettled balance to `₹2,299`.

**Manual entry:**
- Select **`Bill Settlement`** in Quick-Add → pick the card in **Settles card / account** → click the **`Full`** button next to the dropdown if you want to auto-fill the remaining balance → pick **Paid from** → save.

### C. Recording a Credit Card or Pay Later Refund
Suppose you bought a ₹2,000 item on **Amazon Pay Later** and returned it for a refund back to Amazon Pay Later:
1. In Quick-Add, select **`Other In`**.
2. Select **`Amazon Pay Later`** as the **Instrument**.
3. Enter `2000`, Source `Amazon India`, and optional note `Item returned`.
4. Press **Enter**.

Result:
- Your **Income** KPI stays accurate (a refund isn't earned salary).
- Your **Amazon Pay Later Unsettled Due** automatically drops by ₹2,000.

---

## 4. Adding or Managing Your Cards

You can add custom Credit Cards or Pay Later accounts in two places:
- **Inline in Quick-Add:** Click **`+ New`** next to the instrument chips → enter the card name (e.g., `ICICI Sapphiro Card`, `Flipkart Pay Later`) → choose **`Credit Card`** or **`Pay Later`** → click **Add & Select**.
- **Full manager in Settings:** Open **Settings → Payment Instruments, Credit Cards & Pay Later Accounts** to add, rename, change group, toggle Active/Inactive, or delete instruments.

> [!NOTE]
> Deleting a retired card never erases its past transactions — FlowLedger preserves the historical card name on all existing ledger rows.

---

[← Dashboard & Ledger](dashboard-and-ledger.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Subscriptions →](subscriptions.md)
