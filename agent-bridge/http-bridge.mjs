/**
 * FlowLedger SQLite WAL Engine + Atomic Mirror + Controllable AI Agent HTTP Bridge
 *
 * Operates on `%APPDATA%\FlowLedger\expenses.db` (or `./data/expenses.db` fallback)
 * in SQLite WAL mode and writes debounced atomic `expenses_mirror.json` & `expenses_mirror.csv` files.
 * Can be started/stopped dynamically from inside the FlowLedger desktop app or run standalone.
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

export function sanitizeFolderPath(rawPath) {
  const cleaned = String(rawPath || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
  if (!cleaned) return resolveWritableAppDir();
  return path.resolve(cleaned);
}

function migrateLegacyAppDataIfNeeded(newDir, legacyDir) {
  if (!fs.existsSync(legacyDir) || path.resolve(newDir) === path.resolve(legacyDir)) {
    return;
  }
  const hasNewDb = fs.existsSync(path.join(newDir, "expenses.db"));
  const hasNewCfg = fs.existsSync(path.join(newDir, "bootstrap_config.json"));
  if (hasNewDb || hasNewCfg) return;

  try {
    fs.mkdirSync(newDir, { recursive: true });
    const legacyCfg = path.join(legacyDir, "bootstrap_config.json");
    if (fs.existsSync(legacyCfg)) {
      const parsed = JSON.parse(fs.readFileSync(legacyCfg, "utf8"));
      if (
        parsed?.storageFolder &&
        path.resolve(parsed.storageFolder) !== path.resolve(legacyDir)
      ) {
        fs.copyFileSync(legacyCfg, path.join(newDir, "bootstrap_config.json"));
        return;
      }
    }
    for (const fname of [
      "expenses.db",
      "expenses.db-wal",
      "expenses.db-shm",
      "expenses_mirror.json",
      "expenses_mirror.csv",
    ]) {
      const src = path.join(legacyDir, fname);
      const dst = path.join(newDir, fname);
      if (fs.existsSync(src) && !fs.existsSync(dst)) {
        fs.copyFileSync(src, dst);
      }
    }
  } catch {
    // Non-fatal: continue with fresh FlowLedger vault if legacy files are locked
  }
}

function resolveWritableAppDir() {
  const appData =
    process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
  const primary = path.join(appData, "FlowLedger");
  const legacy = path.join(appData, "ExpenseCalculator");
  try {
    fs.mkdirSync(primary, { recursive: true });
    const testFile = path.join(primary, ".write_test");
    fs.writeFileSync(testFile, "ok");
    fs.unlinkSync(testFile);
    migrateLegacyAppDataIfNeeded(primary, legacy);
    return primary;
  } catch {
    const fallback = path.resolve(process.cwd(), "data");
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

export function getBootstrapConfigPath() {
  const dir = resolveWritableAppDir();
  return path.join(dir, "bootstrap_config.json");
}

export function getStorageFolder() {
  const cfgPath = getBootstrapConfigPath();
  if (fs.existsSync(cfgPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      if (parsed.storageFolder) {
        fs.mkdirSync(parsed.storageFolder, { recursive: true });
        return parsed.storageFolder;
      }
    } catch {}
  }
  return resolveWritableAppDir();
}

export function setStorageFolder(newFolder) {
  fs.mkdirSync(newFolder, { recursive: true });
  fs.writeFileSync(
    getBootstrapConfigPath(),
    JSON.stringify({ storageFolder: newFolder }, null, 2),
    "utf8"
  );
}

export function openDb(storageFolder = getStorageFolder()) {
  fs.mkdirSync(storageFolder, { recursive: true });
  const dbPath = path.join(storageFolder, "expenses.db");
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        kind TEXT NOT NULL DEFAULT 'Expense',
        color TEXT NOT NULL DEFAULT '#3b82f6',
        icon TEXT NOT NULL DEFAULT 'Tag',
        monthly_budget REAL
    );

    CREATE TABLE IF NOT EXISTS payment_methods (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        method_group TEXT NOT NULL DEFAULT 'Standard',
        is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS sources (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        default_category_id TEXT,
        last_payment_method_id TEXT,
        is_archived INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY(default_category_id) REFERENCES categories(id) ON DELETE SET NULL,
        FOREIGN KEY(last_payment_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
        id TEXT PRIMARY KEY,
        source_id TEXT,
        category_id TEXT,
        payment_method_id TEXT,
        amount REAL NOT NULL,
        frequency TEXT NOT NULL DEFAULT 'Monthly',
        custom_interval_days INTEGER,
        next_due_date TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'RemindConfirm',
        is_active INTEGER NOT NULL DEFAULT 1,
        notes TEXT NOT NULL DEFAULT '',
        FOREIGN KEY(source_id) REFERENCES sources(id) ON DELETE SET NULL,
        FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE SET NULL,
        FOREIGN KEY(payment_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        amount REAL NOT NULL,
        raw_expression TEXT,
        currency TEXT NOT NULL DEFAULT 'INR',
        tx_type TEXT NOT NULL DEFAULT 'Expense',
        source_id TEXT,
        category_id TEXT,
        payment_method_id TEXT,
        settles_method_id TEXT,
        subscription_id TEXT,
        notes TEXT NOT NULL DEFAULT '',
        created_by TEXT NOT NULL DEFAULT 'user',
        pending_delete INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY(source_id) REFERENCES sources(id) ON DELETE SET NULL,
        FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE SET NULL,
        FOREIGN KEY(payment_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL,
        FOREIGN KEY(settles_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS agent_audit_log (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        agent_name TEXT NOT NULL,
        action_type TEXT NOT NULL,
        summary TEXT NOT NULL,
        undo_payload_json TEXT NOT NULL,
        is_reverted INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
  `);

  const catCount = db.prepare("SELECT COUNT(*) as c FROM categories").get().c;
  if (catCount === 0) {
    const defaults = [
      ["cat-food", "Food & Dining", "Expense", "#d97706", "Utensils", 8000],
      ["cat-groceries", "Groceries", "Expense", "#059669", "ShoppingBag", 6000],
      ["cat-shopping", "Shopping", "Expense", "#2563eb", "ShoppingCart", 7000],
      ["cat-transport", "Travel & Commute", "Expense", "#0891b2", "Car", 4000],
      ["cat-bills", "Utilities & Bills", "Expense", "#ca8a04", "Zap", 5000],
      ["cat-rent", "Rent & Housing", "Expense", "#4f46e5", "Home", 18000],
      ["cat-subs", "Subscriptions", "Expense", "#db2777", "Repeat", 2000],
      ["cat-health", "Health & Fitness", "Expense", "#0d9488", "HeartPulse", 3000],
      ["cat-salary", "Salary & Freelance", "Income", "#16a34a", "Briefcase", null],
      ["cat-invest", "Interest & Returns", "Income", "#15803d", "TrendingUp", null],
      ["cat-transfer", "Transfers & Refunds", "Both", "#64748b", "ArrowLeftRight", null],
      ["cat-settlement", "Bill Settlement", "Both", "#0284c7", "CreditCard", null],
    ];
    const insertCat = db.prepare(
      "INSERT OR IGNORE INTO categories (id, name, kind, color, icon, monthly_budget) VALUES (?, ?, ?, ?, ?, ?)"
    );
    for (const row of defaults) insertCat.run(...row);
  }

  const pmCount = db.prepare("SELECT COUNT(*) as c FROM payment_methods").get().c;
  if (pmCount === 0) {
    const pms = [
      ["pm-upi", "UPI", "Standard"],
      ["pm-hdfc-cc", "HDFC Credit Card", "CreditCard"],
      ["pm-amazon-pl", "Amazon Pay Later", "PayLater"],
      ["pm-cc-generic", "Credit Card", "CreditCard"],
      ["pm-pl-generic", "Pay Later", "PayLater"],
      ["pm-debit", "Debit Card", "Standard"],
      ["pm-cash", "Cash", "Standard"],
      ["pm-bank", "Bank Transfer", "Standard"],
      ["pm-autodebit", "Auto-Debit", "Standard"],
    ];
    const insertPm = db.prepare(
      "INSERT OR IGNORE INTO payment_methods (id, name, method_group, is_active) VALUES (?, ?, ?, 1)"
    );
    for (const row of pms) insertPm.run(...row);
  }

  ensureAgentApiToken(db);

  return db;
}

export function ensureAgentApiToken(db) {
  const row = db
    .prepare("SELECT value FROM app_settings WHERE key = 'agent_api_token'")
    .get();
  if (row && row.value && String(row.value).trim()) {
    return String(row.value).trim();
  }
  const token = `fl_${crypto.randomBytes(16).toString("hex")}`;
  db.prepare(
    "INSERT INTO app_settings (key, value) VALUES ('agent_api_token', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(token);
  return token;
}

export function getOrGenerateAgentToken(storageFolder = getStorageFolder()) {
  const db = openDb(storageFolder);
  try {
    return ensureAgentApiToken(db);
  } finally {
    db.close();
  }
}

export function evalMathExpression(expr) {
  if (typeof expr === "number") return expr;
  const cleaned = String(expr || "")
    .replace(/[^0-9+\-*/().\s]/g, "")
    .trim();
  if (!cleaned) return 0;
  try {
    const val = Function(`"use strict"; return (${cleaned});`)();
    return typeof val === "number" && Number.isFinite(val)
      ? Math.round(val * 100) / 100
      : 0;
  } catch {
    return Number(cleaned) || 0;
  }
}

export function getLocalIsoNow(includeSeconds = false) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  return includeSeconds
    ? `${y}-${m}-${d}T${hh}:${mm}:${ss}`
    : `${y}-${m}-${d}T${hh}:${mm}`;
}

export function formatLocalDate(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function upsertTransaction(db, input) {
  let categoryId = input.categoryId || null;
  if (!categoryId && input.categoryName) {
    const found = db
      .prepare("SELECT id FROM categories WHERE name = ? COLLATE NOCASE")
      .get(input.categoryName.trim());
    if (found) {
      categoryId = found.id;
    } else {
      categoryId = `cat-${crypto.randomUUID()}`;
      db.prepare(
        "INSERT INTO categories (id, name, kind, color, icon) VALUES (?, ?, 'Both', '#3b82f6', 'Tag')"
      ).run(categoryId, input.categoryName.trim());
    }
  }

  let pmId = input.paymentMethodId || null;
  if (!pmId && input.paymentMethodName) {
    const found = db
      .prepare("SELECT id FROM payment_methods WHERE name = ? COLLATE NOCASE")
      .get(input.paymentMethodName.trim());
    if (found) {
      pmId = found.id;
    } else {
      pmId = `pm-${crypto.randomUUID()}`;
      const lower = input.paymentMethodName.toLowerCase();
      const group =
        lower.includes("credit") ||
        (lower.includes("card") && !lower.includes("debit"))
          ? "CreditCard"
          : lower.includes("pay later") || lower.includes("simpl")
          ? "PayLater"
          : "Standard";
      db.prepare(
        "INSERT INTO payment_methods (id, name, method_group, is_active) VALUES (?, ?, ?, 1)"
      ).run(pmId, input.paymentMethodName.trim(), group);
    }
  }

  const sourceName = (input.sourceName || "General").trim() || "General";
  let sourceRow = db
    .prepare(
      "SELECT id, default_category_id, last_payment_method_id FROM sources WHERE name = ? COLLATE NOCASE"
    )
    .get(sourceName);

  if (!sourceRow) {
    const newSrcId = `src-${crypto.randomUUID()}`;
    db.prepare(
      "INSERT INTO sources (id, name, default_category_id, last_payment_method_id, is_archived) VALUES (?, ?, ?, ?, 0)"
    ).run(newSrcId, sourceName, categoryId || "cat-food", pmId || "pm-upi");
    sourceRow = {
      id: newSrcId,
      default_category_id: categoryId || "cat-food",
      last_payment_method_id: pmId || "pm-upi",
    };
  }

  const finalCatId = categoryId || sourceRow.default_category_id || "cat-food";
  const finalPmId = pmId || sourceRow.last_payment_method_id || "pm-upi";

  db.prepare(
    "UPDATE sources SET default_category_id = ?, last_payment_method_id = ?, is_archived = 0 WHERE id = ?"
  ).run(finalCatId, finalPmId, sourceRow.id);

  let settlesId = input.settlesMethodId || null;
  if (!settlesId && input.settlesMethodName) {
    const found = db
      .prepare("SELECT id FROM payment_methods WHERE name = ? COLLATE NOCASE")
      .get(input.settlesMethodName.trim());
    if (found) settlesId = found.id;
  }

  let subId = input.subscriptionId || null;
  if (input.createSubscription) {
    subId = `sub-${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO subscriptions (id, source_id, category_id, payment_method_id, amount, frequency, custom_interval_days, next_due_date, mode, is_active, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      subId,
      sourceRow.id,
      finalCatId,
      finalPmId,
      Number(input.amount),
      input.createSubscription.frequency || "Monthly",
      input.createSubscription.customIntervalDays || null,
      input.createSubscription.nextDueDate ||
        formatLocalDate(),
      input.createSubscription.mode || "RemindConfirm",
      input.notes || ""
    );
  }

  const txId = input.id || `tx-${crypto.randomUUID()}`;
  const ts = input.timestamp || getLocalIsoNow();
  const numericAmount =
    typeof input.amount === "number"
      ? input.amount
      : evalMathExpression(input.rawExpression || input.amount);

  db.prepare(
    `INSERT INTO transactions (
      id, timestamp, amount, raw_expression, currency, tx_type,
      source_id, category_id, payment_method_id, settles_method_id,
      subscription_id, notes, created_by, pending_delete
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(id) DO UPDATE SET
      timestamp = excluded.timestamp,
      amount = excluded.amount,
      raw_expression = excluded.raw_expression,
      currency = excluded.currency,
      tx_type = excluded.tx_type,
      source_id = excluded.source_id,
      category_id = excluded.category_id,
      payment_method_id = excluded.payment_method_id,
      settles_method_id = excluded.settles_method_id,
      subscription_id = excluded.subscription_id,
      notes = excluded.notes`
  ).run(
    txId,
    ts,
    numericAmount,
    input.rawExpression || null,
    input.currency || "INR",
    input.txType || "Expense",
    sourceRow.id,
    finalCatId,
    finalPmId,
    settlesId,
    subId,
    input.notes || "",
    input.createdBy || "user"
  );

  return txId;
}

export function seedSampleData(db, enable = true) {
  if (!enable) {
    db.prepare(
      "DELETE FROM transactions WHERE id LIKE 'tx-sample-%' OR notes LIKE '%#sample%'"
    ).run();
    db.prepare("DELETE FROM subscriptions WHERE notes LIKE '%#sample%'").run();
    db.prepare("DELETE FROM agent_audit_log WHERE id = 'audit-sample-1'").run();
    db.prepare(
      `DELETE FROM sources WHERE id NOT IN (
         SELECT DISTINCT source_id FROM transactions WHERE source_id IS NOT NULL AND pending_delete = 0
       ) AND id NOT IN (
         SELECT DISTINCT source_id FROM subscriptions WHERE source_id IS NOT NULL
       )`
    ).run();
    db.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('sample_data_loaded', 'false') ON CONFLICT(key) DO UPDATE SET value = 'false'"
    ).run();
    return;
  }

  const now = new Date();
  const daysAgo = (n, hh = "12", mm = "30") => {
    const d = new Date(now);
    d.setDate(d.getDate() - n);
    return `${formatLocalDate(d)}T${hh}:${mm}`;
  };
  const daysFromNowDate = (n) => {
    const d = new Date(now);
    d.setDate(d.getDate() + n);
    return formatLocalDate(d);
  };

  const sampleItems = [
    {
      id: "tx-sample-1",
      timestamp: daysAgo(24, "09", "30"),
      amount: 145000,
      txType: "Income",
      sourceName: "TechCorp Salary",
      categoryId: "cat-salary",
      paymentMethodId: "pm-bank",
      notes: "Monthly salary credit #sample",
      createdBy: "user",
    },
    {
      id: "tx-sample-2",
      timestamp: daysAgo(22, "10", "15"),
      amount: 18000,
      txType: "Expense",
      sourceName: "Apartment Landlord",
      categoryId: "cat-rent",
      paymentMethodId: "pm-upi",
      notes: "Monthly house rent #sample",
      createdBy: "user",
      createSubscription: {
        frequency: "Monthly",
        nextDueDate: daysFromNowDate(8),
        mode: "RemindConfirm",
      },
    },
    {
      id: "tx-sample-3",
      timestamp: daysAgo(15, "20", "45"),
      amount: 580,
      rawExpression: "340 + 120 * 2",
      txType: "Expense",
      sourceName: "Swiggy",
      categoryId: "cat-food",
      paymentMethodId: "pm-upi",
      notes: "Dinner & dessert order #sample",
      createdBy: "user",
    },
    {
      id: "tx-sample-4",
      timestamp: daysAgo(12, "14", "20"),
      amount: 4299,
      txType: "Expense",
      sourceName: "Amazon India",
      categoryId: "cat-shopping",
      paymentMethodId: "pm-amazon-pl",
      notes: "Mechanical keyboard & desk mat #sample",
      createdBy: "user",
    },
    {
      id: "tx-sample-5",
      timestamp: daysAgo(9, "19", "10"),
      amount: 2450,
      rawExpression: "1850 + 600",
      txType: "Expense",
      sourceName: "Zepto Instamart",
      categoryId: "cat-groceries",
      paymentMethodId: "pm-hdfc-cc",
      notes: "Weekly groceries & coffee #sample",
      createdBy: "user",
    },
    {
      id: "tx-sample-6",
      timestamp: daysAgo(7, "11", "00"),
      amount: 649,
      txType: "Expense",
      sourceName: "Netflix",
      categoryId: "cat-subs",
      paymentMethodId: "pm-hdfc-cc",
      notes: "Netflix 4K monthly plan #sample",
      createdBy: "user",
      createSubscription: {
        frequency: "Monthly",
        nextDueDate: daysFromNowDate(23),
        mode: "AutoLog",
      },
    },
    {
      id: "tx-sample-7",
      timestamp: daysAgo(5, "17", "30"),
      amount: 1500,
      txType: "OtherIn",
      sourceName: "Rahul (Trip Split)",
      categoryId: "cat-transfer",
      paymentMethodId: "pm-upi",
      notes: "Fuel reimbursement #sample",
      createdBy: "user",
    },
    {
      id: "tx-sample-8",
      timestamp: daysAgo(3, "16", "00"),
      amount: 2000,
      txType: "BillSettlement",
      sourceName: "Amazon Pay Later Bill",
      categoryId: "cat-settlement",
      paymentMethodId: "pm-upi",
      settlesMethodId: "pm-amazon-pl",
      notes: "Partial settlement of Amazon Pay Later #sample",
      createdBy: "user",
    },
    {
      id: "tx-sample-9",
      timestamp: daysAgo(1, "21", "15"),
      amount: 420,
      rawExpression: "210 * 2",
      txType: "Expense",
      sourceName: "Uber",
      categoryId: "cat-transport",
      paymentMethodId: "pm-upi",
      notes: "Airport drop & metro #sample",
      createdBy: "agent:antigravity",
    },
  ];

  for (const item of sampleItems) {
    upsertTransaction(db, item);
  }

  db.prepare(
    `INSERT OR IGNORE INTO agent_audit_log (id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted)
     VALUES ('audit-sample-1', ?, 'antigravity', 'create', 'Logged ₹420.00 for Uber (Travel & Commute) via UPI', '{"createdIds":["tx-sample-9"]}', 0)`
  ).run(daysAgo(1, "21", "15"));

  db.prepare(
    "INSERT INTO app_settings (key, value) VALUES ('sample_data_loaded', 'true') ON CONFLICT(key) DO UPDATE SET value = 'true'"
  ).run();
}

export function loadSnapshot(db, storageFolder = getStorageFolder()) {
  const currentMonth = formatLocalDate().slice(0, 7);

  const categories = db
    .prepare(
      `SELECT c.id, c.name, c.kind, c.color, c.icon, c.monthly_budget as monthlyBudget,
              COALESCE((
                SELECT SUM(t.amount) FROM transactions t
                WHERE t.category_id = c.id AND t.tx_type = 'Expense' AND t.pending_delete = 0
                  AND substr(t.timestamp, 1, 7) = ?
              ), 0.0) as currentMonthSpent
       FROM categories c ORDER BY c.name ASC`
    )
    .all(currentMonth);

  const paymentMethods = db
    .prepare(
      `SELECT id, name, method_group as methodGroup, is_active FROM payment_methods
       ORDER BY CASE method_group WHEN 'Standard' THEN 1 WHEN 'CreditCard' THEN 2 ELSE 3 END, name ASC`
    )
    .all()
    .map((r) => ({ ...r, isActive: Boolean(r.is_active) }));

  const sources = db
    .prepare(
      `SELECT s.id, s.name, s.default_category_id as defaultCategoryId, c.name as defaultCategoryName,
              s.last_payment_method_id as lastPaymentMethodId, pm.name as lastPaymentMethodName,
              s.is_archived,
              COALESCE((SELECT COUNT(*) FROM transactions t WHERE t.source_id = s.id AND t.pending_delete = 0), 0) as txCount,
              COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.source_id = s.id AND t.tx_type = 'Expense' AND t.pending_delete = 0), 0.0) as totalSpent,
              COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.source_id = s.id AND t.tx_type = 'Income' AND t.pending_delete = 0), 0.0) as totalIncome
       FROM sources s
       LEFT JOIN categories c ON s.default_category_id = c.id
       LEFT JOIN payment_methods pm ON s.last_payment_method_id = pm.id
       ORDER BY s.name ASC`
    )
    .all()
    .map((r) => ({ ...r, isArchived: Boolean(r.is_archived) }));

  const transactions = db
    .prepare(
      `SELECT t.id, t.timestamp, t.amount, t.raw_expression as rawExpression, t.currency, t.tx_type as txType,
              t.source_id as sourceId, COALESCE(s.name, 'General') as sourceName,
              t.category_id as categoryId, COALESCE(c.name, 'Uncategorized') as categoryName, COALESCE(c.color, '#64748b') as categoryColor,
              t.payment_method_id as paymentMethodId, COALESCE(pm.name, 'UPI') as paymentMethodName, COALESCE(pm.method_group, 'Standard') as paymentMethodGroup,
              t.settles_method_id as settlesMethodId, spm.name as settlesMethodName,
              t.subscription_id as subscriptionId, t.notes, t.created_by as createdBy, t.pending_delete
       FROM transactions t
       LEFT JOIN sources s ON t.source_id = s.id
       LEFT JOIN categories c ON t.category_id = c.id
       LEFT JOIN payment_methods pm ON t.payment_method_id = pm.id
       LEFT JOIN payment_methods spm ON t.settles_method_id = spm.id
       ORDER BY t.timestamp DESC, t.rowid DESC`
    )
    .all()
    .map((r) => ({ ...r, pendingDelete: Boolean(r.pending_delete) }));

  // Card & Pay Later Unsettled Dues (chronological running balance, floored at 0 per settlement/refund)
  const cardDues = [];
  for (const pm of paymentMethods) {
    if (pm.methodGroup === "CreditCard" || pm.methodGroup === "PayLater") {
      let totalSpent = 0;
      let totalSettled = 0;
      let totalRefunded = 0;
      let outstandingDue = 0;

      // `transactions` is ordered DESC (timestamp DESC, rowid DESC), so iterating backwards is chronological ASC.
      for (let i = transactions.length - 1; i >= 0; i--) {
        const tx = transactions[i];
        if (tx.pendingDelete) continue;
        const pmMatches = tx.paymentMethodId === pm.id;
        const settlesMatches =
          tx.settlesMethodId === pm.id || (!tx.settlesMethodId && pmMatches);

        if (tx.txType === "Expense" && pmMatches) {
          totalSpent += tx.amount;
          outstandingDue += tx.amount;
        } else if (tx.txType === "BillSettlement" && settlesMatches) {
          totalSettled += tx.amount;
          outstandingDue = Math.max(0, outstandingDue - tx.amount);
        } else if (tx.txType === "OtherIn" && pmMatches) {
          totalRefunded += tx.amount;
          outstandingDue = Math.max(0, outstandingDue - tx.amount);
        }
      }

      cardDues.push({
        paymentMethodId: pm.id,
        paymentMethodName: pm.name,
        methodGroup: pm.methodGroup,
        totalSpent,
        totalSettled,
        totalRefunded,
        outstandingDue: Math.round(outstandingDue * 100) / 100,
      });
    }
  }

  const subscriptions = db
    .prepare(
      `SELECT sub.id, sub.source_id as sourceId, COALESCE(s.name, 'Subscription') as sourceName,
              sub.category_id as categoryId, COALESCE(c.name, 'Subscriptions') as categoryName,
              sub.payment_method_id as paymentMethodId, COALESCE(pm.name, 'UPI') as paymentMethodName,
              sub.amount, sub.frequency, sub.custom_interval_days as customIntervalDays,
              sub.next_due_date as nextDueDate, sub.mode, sub.is_active, sub.notes
       FROM subscriptions sub
       LEFT JOIN sources s ON sub.source_id = s.id
       LEFT JOIN categories c ON sub.category_id = c.id
       LEFT JOIN payment_methods pm ON sub.payment_method_id = pm.id
       ORDER BY sub.next_due_date ASC`
    )
    .all()
    .map((r) => ({ ...r, isActive: Boolean(r.is_active) }));

  const auditLog = db
    .prepare(
      `SELECT id, timestamp, agent_name as agentName, action_type as actionType,
              summary, undo_payload_json as undoPayloadJson, is_reverted
       FROM agent_audit_log ORDER BY timestamp DESC LIMIT 100`
    )
    .all()
    .map((r) => ({ ...r, isReverted: Boolean(r.is_reverted) }));

  const settingsRows = db.prepare("SELECT key, value FROM app_settings").all();
  const sMap = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));

  const settings = {
    storageFolder,
    defaultCurrency: sMap.default_currency || "INR",
    theme: sMap.theme || "dark",
    density: sMap.density || "comfortable",
    overallMonthlyBudget:
      sMap.overall_monthly_budget !== undefined
        ? Number(sMap.overall_monthly_budget)
        : 50000,
    globalHotkey: sMap.global_hotkey || "CommandOrControl+Alt+E",
    agentApiEnabled: sMap.agent_api_enabled !== "false",
    agentApiPort: sMap.agent_api_port ? Number(sMap.agent_api_port) : 7420,
    agentApiToken: sMap.agent_api_token || ensureAgentApiToken(db),
    requireDeleteConfirmation: sMap.require_delete_confirmation !== "false",
    sampleDataLoaded: sMap.sample_data_loaded === "true",
  };

  return {
    transactions,
    sources,
    categories,
    paymentMethods,
    cardDues,
    subscriptions,
    auditLog,
    settings,
  };
}

let mirrorTimeout = null;
export function scheduleMirrorWrite(storageFolder = getStorageFolder()) {
  if (mirrorTimeout) clearTimeout(mirrorTimeout);
  mirrorTimeout = setTimeout(() => {
    try {
      writeMirrorsNow(storageFolder);
    } catch {}
  }, 1500);
}

export function writeMirrorsNow(storageFolder = getStorageFolder()) {
  fs.mkdirSync(storageFolder, { recursive: true });
  const db = openDb(storageFolder);
  try {
    const snap = loadSnapshot(db, storageFolder);
    const jsonTmp = path.join(storageFolder, "expenses_mirror.json.tmp");
    const jsonFinal = path.join(storageFolder, "expenses_mirror.json");
    const jsonContent = JSON.stringify(snap, null, 2);
    fs.writeFileSync(jsonTmp, jsonContent, "utf8");
    try {
      fs.renameSync(jsonTmp, jsonFinal);
    } catch {
      fs.writeFileSync(jsonFinal, jsonContent, "utf8");
      try {
        fs.unlinkSync(jsonTmp);
      } catch {}
    }

    const csvTmp = path.join(storageFolder, "expenses_mirror.csv.tmp");
    const csvFinal = path.join(storageFolder, "expenses_mirror.csv");
    const esc = (v) => {
      const s = String(v ?? "");
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header =
      "ID,Date & Time,Type,Source,Category,Amount,Currency,Expression,Payment Method,Settles Account,Notes,Created By\n";
    const rows = snap.transactions
      .filter((t) => !t.pendingDelete)
      .map((t) =>
        [
          esc(t.id),
          esc(t.timestamp),
          esc(t.txType),
          esc(t.sourceName),
          esc(t.categoryName),
          Number(t.amount).toFixed(2),
          esc(t.currency),
          esc(t.rawExpression || ""),
          esc(t.paymentMethodName),
          esc(t.settlesMethodName || ""),
          esc(t.notes),
          esc(t.createdBy),
        ].join(",")
      )
      .join("\n");
    const csvContent = "\uFEFF" + header + rows + "\n";
    fs.writeFileSync(csvTmp, csvContent, "utf8");
    try {
      fs.renameSync(csvTmp, csvFinal);
    } catch {
      fs.writeFileSync(csvFinal, csvContent, "utf8");
      try {
        fs.unlinkSync(csvTmp);
      } catch {}
    }
  } finally {
    db.close();
  }
}

/**
 * Execute any RPC action against the SQLite WAL database
 */
export function executeSqliteCommand(action, payload = {}) {
  let storageFolder = getStorageFolder();
  const db = openDb(storageFolder);
  try {
    switch (action) {
      case "get_app_snapshot": {
        return loadSnapshot(db, storageFolder);
      }
      case "save_transaction": {
        const input = payload.input || payload;
        upsertTransaction(db, input);
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "batch_save_transactions": {
        const items = payload.items || [];
        const agentName = payload.agentName || null;
        const createdIds = [];
        const descs = [];
        for (const item of items) {
          if (agentName) item.createdBy = `agent:${agentName}`;
          const id = upsertTransaction(db, item);
          createdIds.push(id);
          descs.push(`₹${Number(item.amount).toFixed(2)} (${item.sourceName})`);
        }
        if (agentName) {
          const summary = `[${agentName}] Logged ${createdIds.length} item(s): ${descs.join(", ")}`;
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
        }
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "delete_transaction":
      case "approve_agent_delete": {
        db.prepare("DELETE FROM transactions WHERE id = ?").run(payload.id);
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "batch_delete_transactions": {
        const ids = Array.isArray(payload.ids) ? payload.ids : [];
        const stmt = db.prepare("DELETE FROM transactions WHERE id = ?");
        for (const id of ids) stmt.run(id);
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "batch_update_transactions": {
        const ids = Array.isArray(payload.ids) ? payload.ids : [];
        if (payload.categoryId) {
          const stmt = db.prepare(
            "UPDATE transactions SET category_id = ? WHERE id = ?"
          );
          for (const id of ids) stmt.run(payload.categoryId, id);
        }
        if (payload.paymentMethodId) {
          const stmt = db.prepare(
            "UPDATE transactions SET payment_method_id = ? WHERE id = ?"
          );
          for (const id of ids) stmt.run(payload.paymentMethodId, id);
        }
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "reject_agent_delete": {
        db.prepare(
          "UPDATE transactions SET pending_delete = 0 WHERE id = ?"
        ).run(payload.id);
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "rename_source": {
        db.prepare(
          "UPDATE sources SET name = ?, default_category_id = ?, last_payment_method_id = ? WHERE id = ?"
        ).run(
          payload.newName.trim(),
          payload.defaultCategoryId || null,
          payload.lastPaymentMethodId || null,
          payload.id
        );
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "merge_sources": {
        if (payload.fromId !== payload.intoId) {
          db.prepare(
            "UPDATE transactions SET source_id = ? WHERE source_id = ?"
          ).run(payload.intoId, payload.fromId);
          db.prepare(
            "UPDATE subscriptions SET source_id = ? WHERE source_id = ?"
          ).run(payload.intoId, payload.fromId);
          db.prepare("DELETE FROM sources WHERE id = ?").run(payload.fromId);
        }
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "toggle_archive_source": {
        db.prepare("UPDATE sources SET is_archived = ? WHERE id = ?").run(
          payload.isArchived ? 1 : 0,
          payload.id
        );
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "delete_source": {
        db.prepare("DELETE FROM sources WHERE id = ?").run(payload.id);
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "delete_unused_sources": {
        db.prepare(
          `DELETE FROM sources WHERE id NOT IN (
             SELECT DISTINCT source_id FROM transactions WHERE source_id IS NOT NULL AND pending_delete = 0
           ) AND id NOT IN (
             SELECT DISTINCT source_id FROM subscriptions WHERE source_id IS NOT NULL
           )`
        ).run();
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "save_category": {
        const catId = payload.id || `cat-${crypto.randomUUID()}`;
        db.prepare(
          `INSERT INTO categories (id, name, kind, color, icon, monthly_budget)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             kind = excluded.kind,
             color = excluded.color,
             icon = excluded.icon,
             monthly_budget = excluded.monthly_budget`
        ).run(
          catId,
          payload.name.trim(),
          payload.kind || "Expense",
          payload.color || "#3b82f6",
          payload.icon || "Tag",
          payload.monthlyBudget ?? null
        );
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "delete_category": {
        db.prepare("DELETE FROM categories WHERE id = ?").run(payload.id);
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "delete_payment_method": {
        db.prepare("DELETE FROM payment_methods WHERE id = ?").run(payload.id);
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "save_payment_method": {
        const pmId = payload.id || `pm-${crypto.randomUUID()}`;
        db.prepare(
          `INSERT INTO payment_methods (id, name, method_group, is_active)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             method_group = excluded.method_group,
             is_active = excluded.is_active`
        ).run(
          pmId,
          payload.name.trim(),
          payload.methodGroup || "Standard",
          payload.isActive ? 1 : 0
        );
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "save_subscription": {
        const sub = payload.sub;
        const subId = sub.id || `sub-${crypto.randomUUID()}`;
        let sourceId = sub.sourceId;
        if (!sourceId) {
          const found = db
            .prepare("SELECT id FROM sources WHERE name = ? COLLATE NOCASE")
            .get(sub.sourceName.trim());
          if (found) {
            sourceId = found.id;
          } else {
            sourceId = `src-${crypto.randomUUID()}`;
            db.prepare(
              "INSERT INTO sources (id, name, default_category_id, last_payment_method_id, is_archived) VALUES (?, ?, ?, ?, 0)"
            ).run(
              sourceId,
              sub.sourceName.trim(),
              sub.categoryId,
              sub.paymentMethodId
            );
          }
        }
        db.prepare(
          `INSERT INTO subscriptions (
            id, source_id, category_id, payment_method_id, amount,
            frequency, custom_interval_days, next_due_date, mode, is_active, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            source_id = excluded.source_id,
            category_id = excluded.category_id,
            payment_method_id = excluded.payment_method_id,
            amount = excluded.amount,
            frequency = excluded.frequency,
            custom_interval_days = excluded.custom_interval_days,
            next_due_date = excluded.next_due_date,
            mode = excluded.mode,
            is_active = excluded.is_active,
            notes = excluded.notes`
        ).run(
          subId,
          sourceId,
          sub.categoryId,
          sub.paymentMethodId,
          sub.amount,
          sub.frequency,
          sub.customIntervalDays ?? null,
          sub.nextDueDate,
          sub.mode,
          sub.isActive ? 1 : 0,
          sub.notes || ""
        );
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "delete_subscription": {
        db.prepare("DELETE FROM subscriptions WHERE id = ?").run(payload.id);
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "trigger_subscription_now": {
        const sub = db
          .prepare("SELECT * FROM subscriptions WHERE id = ?")
          .get(payload.id);
        if (sub) {
          db.prepare(
            `INSERT INTO transactions (
              id, timestamp, amount, currency, tx_type, source_id, category_id,
              payment_method_id, subscription_id, notes, created_by, pending_delete
            ) VALUES (?, ?, ?, 'INR', 'Expense', ?, ?, ?, ?, ?, 'subscription', 0)`
          ).run(
            `tx-${crypto.randomUUID()}`,
            getLocalIsoNow(),
            sub.amount,
            sub.source_id,
            sub.category_id,
            sub.payment_method_id,
            sub.id,
            sub.notes || `Recurring subscription (${sub.frequency})`
          );
          const next = new Date(sub.next_due_date);
          const days =
            sub.frequency === "Weekly"
              ? 7
              : sub.frequency === "Quarterly"
              ? 90
              : sub.frequency === "Yearly"
              ? 365
              : sub.frequency === "CustomDays"
              ? Math.max(1, sub.custom_interval_days || 30)
              : 30;
          next.setDate(next.getDate() + days);
          db.prepare(
            "UPDATE subscriptions SET next_due_date = ? WHERE id = ?"
          ).run(formatLocalDate(next), sub.id);
        }
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "update_settings": {
        const s = payload.settings;
        const upsertSetting = db.prepare(
          "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        );
        upsertSetting.run("default_currency", s.defaultCurrency || "INR");
        upsertSetting.run("theme", s.theme || "dark");
        upsertSetting.run("density", s.density || "comfortable");
        if (
          s.overallMonthlyBudget !== null &&
          s.overallMonthlyBudget !== undefined
        ) {
          upsertSetting.run(
            "overall_monthly_budget",
            String(s.overallMonthlyBudget)
          );
        } else {
          db.prepare(
            "DELETE FROM app_settings WHERE key = 'overall_monthly_budget'"
          ).run();
        }
        upsertSetting.run(
          "global_hotkey",
          s.globalHotkey || "CommandOrControl+Alt+E"
        );
        upsertSetting.run(
          "agent_api_enabled",
          s.agentApiEnabled ? "true" : "false"
        );
        upsertSetting.run("agent_api_port", String(s.agentApiPort || 7420));
        upsertSetting.run(
          "require_delete_confirmation",
          s.requireDeleteConfirmation ? "true" : "false"
        );
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "toggle_sample_data": {
        seedSampleData(db, Boolean(payload.enable));
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "revert_agent_audit": {
        const row = db
          .prepare(
            "SELECT undo_payload_json, is_reverted FROM agent_audit_log WHERE id = ?"
          )
          .get(payload.auditId);
        if (row && !row.is_reverted) {
          const undo = JSON.parse(row.undo_payload_json || "{}");
          if (Array.isArray(undo.createdIds)) {
            const del = db.prepare("DELETE FROM transactions WHERE id = ?");
            for (const id of undo.createdIds) del.run(id);
          }
          if (Array.isArray(undo.flaggedDeleteIds)) {
            const unflag = db.prepare(
              "UPDATE transactions SET pending_delete = 0 WHERE id = ?"
            );
            for (const id of undo.flaggedDeleteIds) unflag.run(id);
          }
          db.prepare(
            "UPDATE agent_audit_log SET is_reverted = 1 WHERE id = ?"
          ).run(payload.auditId);
        }
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "migrate_storage_folder": {
        if (mirrorTimeout) {
          clearTimeout(mirrorTimeout);
          mirrorTimeout = null;
        }
        const newFolder = sanitizeFolderPath(payload.newFolderPath);
        fs.mkdirSync(newFolder, { recursive: true });
        try {
          db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
        } catch {}
        db.close();
        const oldDbFile = path.join(storageFolder, "expenses.db");
        const newDbFile = path.join(newFolder, "expenses.db");
        if (
          fs.existsSync(oldDbFile) &&
          path.resolve(oldDbFile).toLowerCase() !==
            path.resolve(newDbFile).toLowerCase()
        ) {
          fs.copyFileSync(oldDbFile, newDbFile);
        }
        setStorageFolder(newFolder);
        writeMirrorsNow(newFolder);
        const newDb = openDb(newFolder);
        try {
          const check = newDb.prepare("PRAGMA integrity_check;").get();
          if (
            check &&
            check.integrity_check &&
            String(check.integrity_check).toLowerCase() !== "ok"
          ) {
            throw new Error(
              `SQLite integrity check failed: ${check.integrity_check}`
            );
          }
          return loadSnapshot(newDb, newFolder);
        } finally {
          newDb.close();
        }
      }
      case "restore_json_backup": {
        const parsed = JSON.parse(payload.backupJson);
        const dbFile = path.join(storageFolder, "expenses.db");
        if (fs.existsSync(dbFile)) {
          fs.copyFileSync(
            dbFile,
            path.join(
              storageFolder,
              `pre_restore_backup_${Date.now()}.db`
            )
          );
        }
        if (payload.mode === "replace") {
          db.exec(
            "DELETE FROM transactions; DELETE FROM subscriptions; DELETE FROM sources;"
          );
        }
        for (const tx of parsed.transactions || []) {
          upsertTransaction(db, tx);
        }
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "export_skill_to_path": {
        const base = payload.targetDir?.trim()
          ? sanitizeFolderPath(payload.targetDir)
          : path.join(storageFolder, "agent-skill");
        fs.mkdirSync(base, { recursive: true });
        const skillPath = path.join(base, "SKILL.md");
        fs.writeFileSync(skillPath, payload.skillMarkdown, "utf8");
        return skillPath;
      }
      case "pick_native_folder":
      case "list_folder_presets":
      case "browse_directory": {
        const home = os.homedir();
        const appData =
          process.env.APPDATA || path.join(home, "AppData", "Roaming");
        const presets = [
          {
            label: "Default AppData Vault",
            path: path.join(appData, "FlowLedger"),
          },
          {
            label: "Project Portable Data Folder",
            path: path.resolve(process.cwd(), "data"),
          },
          {
            label: "Documents / FlowLedger",
            path: path.join(home, "Documents", "FlowLedger"),
          },
          {
            label: "OneDrive / FlowLedger",
            path: path.join(home, "OneDrive", "FlowLedger"),
          },
          {
            label: "Desktop / FlowLedger",
            path: path.join(home, "Desktop", "FlowLedger"),
          },
        ];

        if (action === "list_folder_presets" || action === "pick_native_folder") {
          return presets;
        }

        // Discover available Windows drives (C:\, D:\, etc.)
        const drives = [];
        for (const letter of ["C", "D", "E", "F", "G"]) {
          const root = `${letter}:\\`;
          try {
            if (fs.existsSync(root)) drives.push(root);
          } catch {}
        }

        let targetDir = payload.dirPath
          ? sanitizeFolderPath(payload.dirPath)
          : storageFolder;

        if (payload.createSubfolder && String(payload.createSubfolder).trim()) {
          const safeSub = String(payload.createSubfolder)
            .trim()
            .replace(/[<>:"/\\|?*]/g, "_");
          targetDir = path.join(targetDir, safeSub);
          fs.mkdirSync(targetDir, { recursive: true });
        }

        if (!fs.existsSync(targetDir)) {
          try {
            fs.mkdirSync(targetDir, { recursive: true });
          } catch {
            targetDir = storageFolder;
          }
        }

        const parentDir = path.dirname(targetDir);
        const parentPath =
          parentDir && parentDir !== targetDir ? parentDir : null;

        const directories = [];
        try {
          const entries = fs.readdirSync(targetDir, { withFileTypes: true });
          for (const entry of entries) {
            if (!entry.isDirectory()) continue;
            if (
              entry.name.startsWith("$") ||
              entry.name === "System Volume Information" ||
              entry.name === "node_modules" ||
              entry.name === ".git"
            ) {
              continue;
            }
            directories.push({
              name: entry.name,
              path: path.join(targetDir, entry.name),
            });
          }
          directories.sort((a, b) => a.name.localeCompare(b.name));
        } catch {}

        return {
          currentPath: targetDir,
          parentPath,
          drives,
          directories: directories.slice(0, 80),
          presets,
        };
      }
      default:
        throw new Error(`Unknown action: ${action}`);
    }
  } finally {
    try {
      db.close();
    } catch {}
  }
}

/**
 * Non-blocking modern Windows 10/11 folder picker (Explorer-style IFileOpenDialog + FOS_PICKFOLDERS).
 * Runs agent-bridge/pick-folder.ps1 asynchronously with a TopMost owner so the dialog appears
 * IN FRONT of Chrome/WebView2 and never blocks Vite's Node.js event loop.
 * (The legacy FolderBrowserDialog under Windows PowerShell 5.1 / .NET Framework shows the old
 * XP-era "Browse For Folder" tree — that is why we no longer use it.)
 */
export function openNativeFolderDialogAsync(initialDir = getStorageFolder()) {
  return new Promise((resolve) => {
    const scriptPath = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "pick-folder.ps1"
    );
    const args = [
      "-NoProfile",
      "-STA",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      scriptPath,
      "-Title",
      "Select FlowLedger storage folder",
    ];
    if (initialDir && String(initialDir).trim()) {
      args.push("-InitialDir", String(initialDir).trim());
    }

    execFile(
      "powershell.exe",
      args,
      { timeout: 120000, windowsHide: true, encoding: "utf8" },
      (err, stdout) => {
        if (err) {
          resolve(null);
          return;
        }
        const picked = String(stdout || "").trim();
        resolve(picked || null);
      }
    );
  });
}

/**
 * Controllable AI Agent HTTP Server Manager (Startable & Stoppable from the App)
 * Stored on globalThis so Vite dynamic reloads preserve active server state.
 */
const bridgeGlobal =
  globalThis.__flowledgerBridgeState ||
  (globalThis.__flowledgerBridgeState = {
    server: null,
    port: 7420,
    startedAt: null,
  });

export function getAgentBridgeStatus() {
  const storageFolder = getStorageFolder();
  let token = "";
  try {
    token = getOrGenerateAgentToken(storageFolder);
  } catch {}
  return {
    running: Boolean(bridgeGlobal.server),
    port: bridgeGlobal.port,
    url: `http://127.0.0.1:${bridgeGlobal.port}`,
    startedAt: bridgeGlobal.startedAt,
    storageFolder,
    token,
  };
}

function verifyBearerToken(req, expectedToken) {
  if (!expectedToken) return true;
  const authHeader = String(req.headers["authorization"] || "").trim();
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const provided = authHeader.slice(7).trim();
    if (provided === expectedToken) return true;
  }
  const customHeader = String(req.headers["x-agent-token"] || "").trim();
  if (customHeader && customHeader === expectedToken) return true;
  return false;
}

export function startAgentBridgeServer(port = 7420) {
  if (bridgeGlobal.server) {
    return Promise.resolve(getAgentBridgeStatus());
  }
  bridgeGlobal.port = Number(port) || 7420;

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, DELETE, OPTIONS"
      );
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-Agent-Token, X-Agent-Name"
      );
      res.setHeader("Content-Type", "application/json");

      if (req.method === "OPTIONS") {
        res.writeHead(200);
        res.end("{}");
        return;
      }

      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        try {
          const storageFolder = getStorageFolder();
          const expectedToken = getOrGenerateAgentToken(storageFolder);

          // Enforce Bearer Token Auth on all mutation / POST endpoints
          if (req.method !== "GET" && !verifyBearerToken(req, expectedToken)) {
            res.writeHead(401);
            res.end(
              JSON.stringify({
                ok: false,
                message:
                  "Unauthorized: Valid Authorization: Bearer <token> or X-Agent-Token header is required for local HTTP mutations.",
              })
            );
            return;
          }

          if (
            req.method === "POST" &&
            req.url === "/api/rpc"
          ) {
            const { cmd, args } = JSON.parse(body || "{}");
            const result = executeSqliteCommand(cmd, args || {});
            res.writeHead(200);
            res.end(JSON.stringify({ ok: true, data: result }));
            return;
          }

          const db = openDb(storageFolder);
          try {
            if (
              req.method === "GET" &&
              (req.url === "/api/health" ||
                req.url === "/api/context" ||
                req.url === "/api/snapshot")
            ) {
              const snap = loadSnapshot(db, storageFolder);
              if (req.url === "/api/health" && !verifyBearerToken(req, expectedToken)) {
                res.writeHead(200);
                res.end(
                  JSON.stringify({
                    ok: true,
                    status: {
                      running: true,
                      port: bridgeGlobal.port,
                      url: `http://127.0.0.1:${bridgeGlobal.port}`,
                      startedAt: bridgeGlobal.startedAt,
                      storageFolder,
                    },
                    message: "Bridge healthy (authenticate with Bearer token for mutations)",
                  })
                );
                return;
              }
              res.writeHead(200);
              res.end(
                JSON.stringify({
                  ok: true,
                  status: getAgentBridgeStatus(),
                  message: "Snapshot loaded",
                  data: snap,
                })
              );
              return;
            }

            if (
              req.method === "POST" &&
              (req.url === "/api/agent/log" ||
                req.url === "/api/agent/transactions")
            ) {
              const payload = JSON.parse(body || "{}");
              const agentName = payload.agentName || "antigravity";
              const items = Array.isArray(payload.transactions)
                ? payload.transactions
                : [payload];
              const createdIds = [];
              const descs = [];

              for (const item of items) {
                item.createdBy = `agent:${agentName}`;
                const id = upsertTransaction(db, item);
                createdIds.push(id);
                descs.push(
                  `₹${Number(
                    item.amount || evalMathExpression(item.rawExpression)
                  ).toFixed(2)} (${item.sourceName || "General"})`
                );
              }

              const summary = `[${agentName}] Logged ${
                createdIds.length
              } item(s): ${descs.join(", ")}`;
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

              scheduleMirrorWrite(storageFolder);
              const snap = loadSnapshot(db, storageFolder);
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, message: summary, data: snap }));
              return;
            }

            if (req.method === "POST" && req.url === "/api/agent/delete-request") {
              const payload = JSON.parse(body || "{}");
              const agentName = payload.agentName || "antigravity";
              const ids = payload.transactionIds || [];
              const stmt = db.prepare(
                "UPDATE transactions SET pending_delete = 1 WHERE id = ?"
              );
              for (const id of ids) stmt.run(id);

              const summary = `[${agentName}] Requested deletion of ${ids.length} transaction(s) — awaiting confirmation in desktop app`;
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

              const snap = loadSnapshot(db, storageFolder);
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, message: summary, data: snap }));
              return;
            }

            res.writeHead(404);
            res.end(
              JSON.stringify({
                ok: false,
                message: `Unknown route ${req.method} ${req.url}`,
              })
            );
          } finally {
            db.close();
          }
        } catch (err) {
          res.writeHead(500);
          res.end(
            JSON.stringify({ ok: false, message: String(err.message || err) })
          );
        }
      });
    });

    server.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        bridgeGlobal.startedAt =
          bridgeGlobal.startedAt || new Date().toISOString();
        let token = "";
        try {
          token = getOrGenerateAgentToken(getStorageFolder());
        } catch {}
        resolve({
          running: true,
          port: bridgeGlobal.port,
          url: `http://127.0.0.1:${bridgeGlobal.port}`,
          startedAt: bridgeGlobal.startedAt,
          storageFolder: getStorageFolder(),
          token,
          externalProcess: true,
        });
      } else {
        reject(err);
      }
    });

    server.listen(bridgeGlobal.port, "127.0.0.1", () => {
      bridgeGlobal.server = server;
      bridgeGlobal.startedAt = new Date().toISOString();
      writeMirrorsNow();
      resolve(getAgentBridgeStatus());
    });
  });
}

export function stopAgentBridgeServer() {
  return new Promise((resolve) => {
    if (!bridgeGlobal.server) {
      bridgeGlobal.startedAt = null;
      resolve(getAgentBridgeStatus());
      return;
    }
    const srv = bridgeGlobal.server;
    bridgeGlobal.server = null;
    bridgeGlobal.startedAt = null;
    try {
      srv.closeAllConnections?.();
      srv.close(() => {
        resolve(getAgentBridgeStatus());
      });
      setTimeout(() => resolve(getAgentBridgeStatus()), 150);
    } catch {
      resolve(getAgentBridgeStatus());
    }
  });
}

// Start HTTP Server if invoked directly from CLI (`npm run agent-bridge`)
if (
  process.argv[1] &&
  (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}` ||
    process.argv[1].endsWith("http-bridge.mjs"))
) {
  const port = Number(process.env.FLOWLEDGER_PORT || 7420);
  startAgentBridgeServer(port).then((status) => {
    console.log(`FlowLedger Agent Bridge listening on ${status.url}`);
  });
}
