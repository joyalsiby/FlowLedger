#!/usr/bin/env node
/**
 * FlowLedger MCP Server (stdio JSON-RPC 2.0) for Antigravity, Claude Code, and Hermes
 *
 * Works whether the FlowLedger desktop window is OPEN or CLOSED by reading/writing directly
 * to the configured SQLite WAL database (`expenses.db`) and atomic JSON/CSV mirror files,
 * while also notifying the live desktop HTTP server (`127.0.0.1:7420`) if running.
 */

import readline from "node:readline";
import crypto from "node:crypto";
import http from "node:http";
import {
  getStorageFolder,
  openDb,
  loadSnapshot,
  upsertTransaction,
  evalMathExpression,
  writeMirrorsNow,
  getLocalIsoNow,
  currencySymbol,
  ensureAgentApiToken,
} from "./http-bridge.mjs";

function notifyDesktopBridge(port, token) {
  if (!token) return;
  try {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: Number(port) || 7420,
        path: "/api/agent/notify",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        timeout: 400,
      },
      (res) => {
        res.resume();
      }
    );
    req.on("error", () => {});
    req.on("timeout", () => req.destroy());
    req.end("{}");
  } catch {}
}

const TOOLS = [
  {
    name: "log_transactions",
    description:
      "Log one or more personal expense, income, transfer/refund (OtherIn/OtherOut), or credit card / Pay Later bill settlement transactions. Automatically resolves saved Source -> Category and Payment Method.",
    inputSchema: {
      type: "object",
      properties: {
        agentName: {
          type: "string",
          description: "Identifier of the calling AI agent (e.g. 'antigravity', 'claude-code', 'hermes')",
        },
        transactions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              timestamp: { type: "string", description: "Optional ISO timestamp YYYY-MM-DDTHH:mm (defaults to now)" },
              amount: { type: "number", description: "Numeric amount in INR" },
              rawExpression: { type: "string", description: "Optional inline math expression like '250 + 120 * 2'" },
              txType: {
                type: "string",
                enum: ["Expense", "Income", "OtherIn", "OtherOut", "BillSettlement"],
                description: "Transaction type",
              },
              sourceName: { type: "string", description: "Merchant, person, or source name (e.g. 'Swiggy', 'Amazon', 'Uber')" },
              categoryName: { type: "string", description: "Optional category name (auto-filled if Source already exists)" },
              paymentMethodName: {
                type: "string",
                description: "Payment method (e.g. 'UPI', 'HDFC Credit Card', 'Amazon Pay Later', 'Cash')",
              },
              settlesMethodName: {
                type: "string",
                description: "For BillSettlement only: name of the Credit Card or Pay Later account being settled",
              },
              notes: { type: "string", description: "Optional notes or tags" },
            },
            required: ["sourceName"],
          },
        },
      },
      required: ["transactions"],
    },
  },
  {
    name: "get_financial_summary",
    description:
      "Get current month and overall financial totals, per-card Credit Card & Pay Later unsettled dues, category budget progress, and recent transactions.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Number of recent transactions to include (default 20)" },
      },
    },
  },
  {
    name: "request_delete_transactions",
    description:
      "Flag one or more transactions for deletion. For safety, deletions requested by an AI agent require user confirmation in the FlowLedger desktop app.",
    inputSchema: {
      type: "object",
      properties: {
        agentName: { type: "string" },
        transactionIds: { type: "array", items: { type: "string" } },
        reason: { type: "string" },
      },
      required: ["transactionIds"],
    },
  },
];

function handleToolCall(name, args = {}) {
  const storageFolder = getStorageFolder();
  const db = openDb(storageFolder);
  try {
    if (name === "log_transactions") {
      const agentName = args.agentName || "mcp-agent";
      const items = Array.isArray(args.transactions) ? args.transactions : [];
      const createdIds = [];
      const descs = [];
      const defaultCurRow = db
        .prepare("SELECT value FROM app_settings WHERE key = 'default_currency'")
        .get();
      const defaultCur = defaultCurRow?.value || "INR";

      db.exec("BEGIN IMMEDIATE;");
      try {
        for (const item of items) {
          const amt =
            typeof item.amount === "number"
              ? item.amount
              : evalMathExpression(item.rawExpression || "0");
          const id = upsertTransaction(db, {
            ...item,
            amount: amt,
            createdBy: `agent:${agentName}`,
          });
          createdIds.push(id);
          const sym = currencySymbol(item.currency || defaultCur);
          descs.push(`${sym}${amt.toFixed(2)} at ${item.sourceName}`);
        }

        const summary = `[${agentName}] Logged ${createdIds.length} transaction(s): ${descs.join(", ")}`;
        db.prepare(
          `INSERT INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
           VALUES (?, ?, ?, 'batch_create', ?, ?, 0)`
        ).run(
          `audit-${crypto.randomUUID()}`,
          getLocalIsoNow(true),
          agentName,
          summary,
          JSON.stringify({ createdIds })
        );
        db.exec("COMMIT;");

        writeMirrorsNow(storageFolder);
        const snap = loadSnapshot(db, storageFolder);
        notifyDesktopBridge(snap.settings.agentApiPort, ensureAgentApiToken(db));
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  summary,
                  createdIds,
                  cardDues: snap.cardDues,
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (err) {
        try {
          db.exec("ROLLBACK;");
        } catch {}
        throw err;
      }
    }

    if (name === "get_financial_summary") {
      const snap = loadSnapshot(db, storageFolder);
      const activeTxs = snap.transactions.filter((t) => !t.pendingDelete);
      const totalIncome = activeTxs
        .filter((t) => t.txType === "Income")
        .reduce((a, b) => a + b.amount, 0);
      const totalExpense = activeTxs
        .filter((t) => t.txType === "Expense")
        .reduce((a, b) => a + b.amount, 0);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                storageFolder,
                totals: {
                  totalIncome,
                  totalExpense,
                  netBalance: totalIncome - totalExpense,
                },
                cardDues: snap.cardDues,
                categories: snap.categories,
                paymentMethods: snap.paymentMethods,
                recentTransactions: activeTxs.slice(0, args.limit || 20),
              },
              null,
              2
            ),
          },
        ],
      };
    }

    if (name === "request_delete_transactions") {
      const agentName = args.agentName || "mcp-agent";
      const ids = Array.isArray(args.transactionIds) ? args.transactionIds : [];
      let summary = "";

      db.exec("BEGIN IMMEDIATE;");
      try {
        const stmt = db.prepare("UPDATE transactions SET pending_delete = 1 WHERE id = ?");
        for (const id of ids) stmt.run(id);

        summary = `[${agentName}] Flagged ${ids.length} transaction(s) for deletion confirmation (${args.reason || "requested in chat"})`;
        db.prepare(
          `INSERT INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
           VALUES (?, ?, ?, 'request_delete', ?, ?, 0)`
        ).run(
          `audit-${crypto.randomUUID()}`,
          getLocalIsoNow(true),
          agentName,
          summary,
          JSON.stringify({ flaggedDeleteIds: ids })
        );
        db.exec("COMMIT;");
      } catch (err) {
        try {
          db.exec("ROLLBACK;");
        } catch {}
        throw err;
      }

      writeMirrorsNow(storageFolder);
      const portRow = db
        .prepare("SELECT value FROM app_settings WHERE key = 'agent_api_port'")
        .get();
      notifyDesktopBridge(portRow?.value || 7420, ensureAgentApiToken(db));

      return {
        content: [{ type: "text", text: summary }],
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  } finally {
    db.close();
  }
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let parsedId = null;
  try {
    const msg = JSON.parse(line);
    parsedId = msg.id ?? null;
    if (msg.method === "initialize") {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: msg.id,
          result: {
            protocolVersion: "2024-11-05",
            capabilities: { tools: {} },
            serverInfo: { name: "flowledger-expense-mcp", version: "1.0.0" },
          },
        }) + "\n"
      );
    } else if (msg.method === "tools/list") {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: msg.id,
          result: { tools: TOOLS },
        }) + "\n"
      );
    } else if (msg.method === "tools/call") {
      const res = handleToolCall(msg.params?.name, msg.params?.arguments);
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: msg.id,
          result: res,
        }) + "\n"
      );
    } else if (msg.id !== undefined) {
      process.stdout.write(
        JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: {} }) + "\n"
      );
    }
  } catch (err) {
    process.stdout.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: parsedId,
        error: { code: -32603, message: String(err.message || err) },
      }) + "\n"
    );
  }
});
