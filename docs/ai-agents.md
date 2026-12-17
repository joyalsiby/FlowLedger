[← Import, Export & Backup](import-export-and-backup.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Settings & Shortcuts →](settings-and-shortcuts.md)

# AI & Agents Integration

FlowLedger lets you log expenses, settle credit card bills, and check budgets directly from **Google Antigravity**, **Claude Code**, **Hermes**, or any MCP/HTTP-compatible AI assistant — completely locally, with **Bearer token auth**, **deletion approval guardrails**, and **1-click Undo**.

---

## 1. Two Ways AI Assistants Connect

![Local AI Agent Bridge & Safety Guardrails Architecture](./images/diagram-ai-bridge.svg)

FlowLedger provides two synchronized local bridges that read and write the exact same SQLite WAL database (`expenses.db`) and atomic mirrors:

| Bridge | How It Runs | Works When App Is Closed? | Best For |
| :--- | :--- | :---: | :--- |
| **Stdio MCP Server** (`agent-bridge/mcp-server.mjs`) | Launched automatically by your AI assistant over stdio | **Yes!** Reads/writes SQLite WAL directly & notifies the open desktop app if running | **Antigravity**, **Claude Code**, and MCP clients |
| **Local HTTP Bridge** (`http://127.0.0.1:7420`) | Built into FlowLedger (toggleable from the sidebar or **AI & Agents**) | Only while FlowLedger (or `npm run agent-bridge`) is running | **Hermes**, shell scripts, `curl`, and live webhooks |

---

## 2. Quick Setup in 3 Steps

![AI & Agents View in FlowLedger](./images/ai-agents-view.png)

1. Open **AI & Agents** in the left sidebar (or click **Ask Agent** at the bottom-left of the sidebar).
2. Pick your active assistant card (**Antigravity**, **Claude Code**, or **Hermes**).
3. Copy the ready-to-paste **MCP Server JSON** (already pre-filled with your exact `mcp-server.mjs` path, port, and local Bearer token):

```json
{
  "mcpServers": {
    "flowledger": {
      "command": "node",
      "args": ["<path-to-FlowLedger>\\agent-bridge\\mcp-server.mjs"],
      "env": {
        "FLOWLEDGER_PORT": "7420",
        "FLOWLEDGER_TOKEN": "fl_..."
      }
    }
  }
}
```

- You can also click **Copy `SKILL.md`** or **Save `SKILL.md` to Vault** to export a live skill guide pre-populated with your current **Bearer Token**, **Categories**, **Cards / Payment Methods**, and **Saved Sources**. (See also [agent-bridge/SKILL.md](https://github.com/joyalsiby/FlowLedger/blob/main/agent-bridge/SKILL.md).)

---

## 3. Controlling the Local HTTP Bridge

You can start or stop the local HTTP server (`127.0.0.1:7420`) from anywhere:
- Click the **Power** button on the bottom-left sidebar **AI Agent Bridge** card.
- Open **AI & Agents** to:
  - **Start / Stop** the bridge
  - Change the **Port** (default `7420`) while stopped
  - Toggle **Auto-start bridge on app launch**
  - Click **Probe Health** to verify the server responds
- Or press **`Ctrl+K`** and run **Start / Stop Local AI Agent HTTP Bridge**.

### Local Security & Bearer Token Authentication
- FlowLedger automatically generates a random local Bearer token (`fl_<hex>`) stored in `expenses.db` and displayed in **AI & Agents** with a 1-click copy button.
- Every data endpoint (`/api/context`, `/api/snapshot`) and every write/mutation endpoint (`/api/agent/log`, `/api/agent/delete-request`, `/api/rpc`) requires `Authorization: Bearer <token>` (or `X-Agent-Token`).
- The HTTP server binds strictly to `127.0.0.1` (localhost only), enforces a strict local-origin CORS allowlist (no wildcard `*`), and redacts `agentApiToken` from `expenses_mirror.json` and JSON backups.

---

## 4. What Your AI Assistant Can Do (MCP Tools)

Once connected via MCP, your assistant gets 3 focused tools:

1. **`log_transactions`** — Logs one or multiple `Expense`, `Income`, `OtherIn`, `OtherOut`, or `BillSettlement` entries in a single batch. Automatically evaluates inline math expressions (`rawExpression`), resolves saved `Source → Category`, and updates card dues.
2. **`get_financial_summary`** — Returns current totals, per-card Credit Card & Pay Later unsettled dues, categories, payment methods, and recent transactions.
3. **`request_delete_transactions`** — Flags transactions for deletion **without** permanently deleting them (see Safety Guardrails below).

### Example Prompts You Can Say to Your Assistant
- *"Log ₹340 on Swiggy via UPI and ₹1,499 on Amazon India via Amazon Pay Later."*
- *"How much do I owe on my HDFC Credit Card and Amazon Pay Later right now?"*
- *"I paid off ₹4,299 on Amazon Pay Later from UPI — log the bill settlement."*
- *"Check my Food & Dining spending so far this month."*
- *"Remove that duplicate Uber entry from today."* *(Stages a deletion confirmation for your approval!)*

---

## 5. Built-In Natural-Language Entry Tester

Right inside **AI & Agents**, you can test multi-item natural-language logging directly without even opening an external AI client. Type sentences separated by `and`, `;`, or new lines:

```text
Spent 340 on Swiggy via UPI and 1250 on Amazon India via Amazon Pay Later
```

FlowLedger parses amounts (including inline math like `260 + 120`), sources, payment methods, and transaction types, logs the batch, and records an entry in the Audit Trail.

---

## 6. Safety Guardrails: Deletion Approval & 1-Click Undo

FlowLedger treats AI write access conservatively:

- **No Silent Permanent Deletes:** AI assistants can never hard-delete transactions on their own. When an assistant calls `request_delete_transactions`, the affected entries are flagged (`pending_delete`), an amber **`N!`** badge appears on the **AI & Agents** sidebar tab, and a banner appears on both **Dashboard** and **AI & Agents**. Nothing is erased until you click **Confirm Delete** (or cancel with **Keep Entry**).
- **Full Audit Timeline with 1-Click Undo:** Every AI-logged single or batch action is recorded chronologically in the **Agent Activity Log** inside **AI & Agents**. Click **Undo Event** on any audit item to cleanly revert the transactions created in that event.

---

[← Import, Export & Backup](import-export-and-backup.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Settings & Shortcuts →](settings-and-shortcuts.md)
