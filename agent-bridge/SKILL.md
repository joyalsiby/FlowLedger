---
name: flowledger-expenses
description: Log personal expenses, income, friend transfers/refunds, and credit card / Pay Later bill settlements, or query budgets and unsettled dues in FlowLedger Expense Calculator. Activate whenever the user asks to log an expense, record spending, settle a credit card or Amazon Pay Later bill, or check their expenses/budgets.
---

# FlowLedger Personal Expense & Cash-Flow Calculator Skill

Use this skill whenever the user asks to record transactions, check spending summaries, check unsettled Credit Card / Pay Later dues, or manage sources/categories/subscriptions in **FlowLedger**.

## How to Connect

FlowLedger provides two synchronized entry points operating on the same SQLite WAL database (`%APPDATA%\FlowLedger\expenses.db`) and atomic `expenses_mirror.json` / `expenses_mirror.csv` files:

1. **Live Local HTTP API (`http://127.0.0.1:7420`)** — Active whenever the FlowLedger desktop app or `npm run agent-bridge` is running.
2. **Direct MCP / CLI Bridge (`<path-to-FlowLedger>/agent-bridge/mcp-server.mjs`)** — Works even when the desktop app is closed.

### Quick HTTP Examples

#### 1. Fetch Live Context (Categories, Saved Sources, Payment Methods & Unsettled Card Dues)
> Note: All local HTTP data and mutation endpoints require the local Bearer token shown in the **AI & Agents** tab (`Authorization: Bearer <token>` or `X-Agent-Token`).

```bash
curl -s http://127.0.0.1:7420/api/context \
  -H "Authorization: Bearer $FLOWLEDGER_TOKEN"
```

#### 2. Log One or Multiple Transactions from Natural Chat

```bash
curl -X POST http://127.0.0.1:7420/api/agent/log \
  -H "Authorization: Bearer $FLOWLEDGER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "agentName": "antigravity",
    "transactions": [
      {
        "amount": 380,
        "rawExpression": "260 + 120",
        "txType": "Expense",
        "sourceName": "Swiggy",
        "paymentMethodName": "UPI",
        "notes": "Dinner order"
      },
      {
        "amount": 1499,
        "txType": "Expense",
        "sourceName": "Amazon India",
        "categoryName": "Shopping",
        "paymentMethodName": "Amazon Pay Later",
        "notes": "USB-C hub"
      }
    ]
  }'
```

#### 3. Request Transaction Deletion (Stages Confirmation in Desktop App)
```bash
curl -X POST http://127.0.0.1:7420/api/agent/delete-request \
  -H "Authorization: Bearer $FLOWLEDGER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "agentName": "antigravity",
    "transactionIds": ["tx-123"],
    "reason": "User asked to remove duplicate entry"
  }'
```

## Transaction Type Rules
- `Expense`: Real money spent on the day of purchase (including `UPI`, `Cash`, `Debit Card`, `Credit Card`, `HDFC Credit Card`, and `Amazon Pay Later`).
- `Income`: Salary, freelance income, dividends, interest.
- `OtherIn` / `OtherOut`: Friend splits, reimbursements, or refunds. (Note: `OtherIn` on a Credit Card or Pay Later account reduces that card's unsettled due balance.)
- `BillSettlement`: Paying off a Credit Card or Pay Later bill. Always specify `settlesMethodName` (e.g., `"HDFC Credit Card"` or `"Amazon Pay Later"`) and `paymentMethodName` (e.g., `"UPI"` or `"Bank Transfer"`).
