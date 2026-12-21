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
        source_fallback TEXT,
        pm_fallback TEXT,
        FOREIGN KEY(source_id) REFERENCES sources(id) ON DELETE SET NULL,
        FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE SET NULL,
        FOREIGN KEY(payment_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL,
        FOREIGN KEY(settles_method_id) REFERENCES payment_methods(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tx_timestamp ON transactions(timestamp DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(tx_type);
    CREATE INDEX IF NOT EXISTS idx_tx_source ON transactions(source_id);
    CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions(category_id);
    CREATE INDEX IF NOT EXISTS idx_tx_payment ON transactions(payment_method_id);
    CREATE INDEX IF NOT EXISTS idx_tx_settles ON transactions(settles_method_id);
    CREATE INDEX IF NOT EXISTS idx_tx_pending ON transactions(pending_delete);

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

  // Schema v1 migration: preserve original source/payment names if a source or instrument is later deleted
  const txCols = new Set(
    db.prepare("PRAGMA table_info(transactions)").all().map((c) => c.name)
  );
  if (!txCols.has("source_fallback")) {
    db.exec("ALTER TABLE transactions ADD COLUMN source_fallback TEXT;");
  }
  if (!txCols.has("pm_fallback")) {
    db.exec("ALTER TABLE transactions ADD COLUMN pm_fallback TEXT;");
  }
  db.exec("PRAGMA user_version = 1;");

  const catCount = db.prepare("SELECT COUNT(*) as c FROM categories").get().c;
  if (catCount === 0) {
    const defaults = [
      ["cat-food", "Food & Dining", "Expense", "#f97316", "Utensils", 8000],
      ["cat-groceries", "Groceries", "Expense", "#10b981", "ShoppingBag", 6000],
      ["cat-shopping", "Shopping", "Expense", "#8b5cf6", "ShoppingCart", 7000],
      ["cat-transport", "Travel & Commute", "Expense", "#06b6d4", "Car", 4000],
      ["cat-bills", "Utilities & Bills", "Expense", "#eab308", "Zap", 5000],
      ["cat-rent", "Rent & Housing", "Expense", "#6366f1", "Home", 18000],
      ["cat-subs", "Subscriptions", "Expense", "#ec4899", "Repeat", 2000],
      ["cat-health", "Health & Fitness", "Expense", "#14b8a6", "HeartPulse", 3000],
      ["cat-salary", "Salary & Freelance", "Income", "#22c55e", "Briefcase", null],
      ["cat-invest", "Interest & Returns", "Income", "#16a34a", "TrendingUp", null],
      ["cat-transfer", "Transfers & Refunds", "Both", "#64748b", "ArrowLeftRight", null],
      ["cat-settlement", "Bill Settlement", "Both", "#3b82f6", "CreditCard", null],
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
      ["pm-autodebit", "Subscription / Auto-Debit", "Standard"],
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

export function currencySymbol(code) {
  switch (String(code || "INR").trim().toUpperCase()) {
    case "USD":
      return "$";
    case "EUR":
      return "€";
    case "GBP":
      return "£";
    case "AED":
      return "AED ";
    default:
      return "₹";
  }
}

function getDefaultCurrency(db) {
  const row = db
    .prepare("SELECT value FROM app_settings WHERE key = 'default_currency'")
    .get();
  return row && row.value ? String(row.value).trim() || "INR" : "INR";
}

function withTransaction(db, fn) {
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn();
    db.exec("COMMIT;");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {}
    throw err;
  }
}

/**
 * Safe deterministic recursive-descent math evaluator (no eval / Function).
 * Supports +, -, *, /, unary +/-, parentheses, and decimals.
 */
export function evalMathExpression(expr) {
  if (typeof expr === "number") {
    return Number.isFinite(expr) ? Math.round(expr * 100) / 100 : 0;
  }
  const input = String(expr || "")
    .replace(/,/g, "")
    .replace(/[₹$€£]/g, "")
    .trim();
  if (!input) return 0;

  // Tokenize safely; reject any non-arithmetic character
  const tokens = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      i++;
      continue;
    }
    if ((ch >= "0" && ch <= "9") || ch === ".") {
      let numStr = "";
      let dotCount = 0;
      while (
        i < input.length &&
        ((input[i] >= "0" && input[i] <= "9") || input[i] === ".")
      ) {
        if (input[i] === ".") dotCount++;
        if (dotCount > 1) return 0;
        numStr += input[i++];
      }
      if (numStr === ".") return 0;
      const n = Number(numStr);
      if (!Number.isFinite(n)) return 0;
      tokens.push({ type: "num", value: n });
      continue;
    }
    if (
      ch === "+" ||
      ch === "-" ||
      ch === "*" ||
      ch === "/" ||
      ch === "(" ||
      ch === ")"
    ) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    return 0;
  }
  if (tokens.length === 0) return 0;

  let pos = 0;
  let depth = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression() {
    let left = parseTerm();
    while (
      peek() &&
      peek().type === "op" &&
      (peek().value === "+" || peek().value === "-")
    ) {
      const op = consume().value;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseUnary();
    while (
      peek() &&
      peek().type === "op" &&
      (peek().value === "*" || peek().value === "/")
    ) {
      const op = consume().value;
      const right = parseUnary();
      if (op === "/") {
        if (right === 0) throw new Error("Division by zero");
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parseUnary() {
    if (
      peek() &&
      peek().type === "op" &&
      (peek().value === "+" || peek().value === "-")
    ) {
      const op = consume().value;
      const v = parseUnary();
      return op === "-" ? -v : v;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end");
    if (tok.type === "num") {
      consume();
      return tok.value;
    }
    if (tok.type === "op" && tok.value === "(") {
      if (++depth > 64) throw new Error("Nesting too deep");
      consume();
      const val = parseExpression();
      const close = consume();
      if (!close || close.type !== "op" || close.value !== ")") {
        throw new Error("Missing closing parenthesis");
      }
      depth--;
      return val;
    }
    throw new Error("Unexpected token");
  }

  try {
    const result = parseExpression();
    if (pos !== tokens.length || !Number.isFinite(result)) return 0;
    return Math.round(result * 100) / 100;
  } catch {
    return 0;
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

function parseLocalDate(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || "").trim());
  if (!m) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function addCalendarMonths(dateObj, months) {
  const y = dateObj.getFullYear();
  const m = dateObj.getMonth();
  const d = dateObj.getDate();
  const totalMonths = y * 12 + m + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(d, maxDay));
}

export function advanceDueDate(currentIso, frequency, customIntervalDays = null) {
  const base = parseLocalDate(currentIso);
  switch (frequency) {
    case "Weekly": {
      const next = new Date(base);
      next.setDate(next.getDate() + 7);
      return formatLocalDate(next);
    }
    case "Monthly":
      return formatLocalDate(addCalendarMonths(base, 1));
    case "Quarterly":
      return formatLocalDate(addCalendarMonths(base, 3));
    case "Yearly":
      return formatLocalDate(addCalendarMonths(base, 12));
    case "CustomDays": {
      const step = Math.max(1, Number(customIntervalDays) || 30);
      const next = new Date(base);
      next.setDate(next.getDate() + step);
      return formatLocalDate(next);
    }
    default:
      return formatLocalDate(addCalendarMonths(base, 1));
  }
}

function categoryExists(db, id) {
  if (!id) return false;
  return Boolean(db.prepare("SELECT 1 FROM categories WHERE id = ?").get(id));
}

function paymentMethodExists(db, id) {
  if (!id) return false;
  return Boolean(
    db.prepare("SELECT 1 FROM payment_methods WHERE id = ?").get(id)
  );
}

function fallbackCategoryId(db) {
  if (categoryExists(db, "cat-food")) return "cat-food";
  const row = db
    .prepare("SELECT id FROM categories ORDER BY name ASC LIMIT 1")
    .get();
  return row ? row.id : null;
}

function fallbackPmId(db) {
  if (paymentMethodExists(db, "pm-upi")) return "pm-upi";
  const row = db
    .prepare("SELECT id FROM payment_methods ORDER BY name ASC LIMIT 1")
    .get();
  return row ? row.id : null;
}

export function processDueAutoSubscriptions(db) {
  const today = formatLocalDate();
  const dueSubs = db
    .prepare(
      `SELECT id, source_id, category_id, payment_method_id, amount, frequency, custom_interval_days, next_due_date, notes
       FROM subscriptions
       WHERE is_active = 1 AND mode = 'AutoLog' AND next_due_date <= ?`
    )
    .all(today);

  if (dueSubs.length === 0) return 0;

  const currency = getDefaultCurrency(db);
  let logged = 0;

  withTransaction(db, () => {
    const insertTx = db.prepare(
      `INSERT INTO transactions (
        id, timestamp, amount, currency, tx_type, source_id, category_id,
        payment_method_id, subscription_id, notes, created_by, pending_delete
      ) VALUES (?, ?, ?, ?, 'Expense', ?, ?, ?, ?, ?, 'subscription', 0)`
    );
    const updateSub = db.prepare(
      "UPDATE subscriptions SET next_due_date = ? WHERE id = ?"
    );

    for (const sub of dueSubs) {
      let due = sub.next_due_date;
      let cycles = 0;
      while (due <= today && cycles < 60) {
        const ts = `${due}T09:00`;
        const notes =
          sub.notes && String(sub.notes).trim()
            ? sub.notes
            : `Auto-logged recurring subscription (${sub.frequency})`;
        insertTx.run(
          `tx-${crypto.randomUUID()}`,
          ts,
          sub.amount,
          currency,
          sub.source_id,
          sub.category_id,
          sub.payment_method_id,
          sub.id,
          notes
        );
        due = advanceDueDate(due, sub.frequency, sub.custom_interval_days);
        cycles++;
        logged++;
      }
      if (cycles > 0) {
        updateSub.run(due, sub.id);
      }
    }
  });

  return logged;
}

export function upsertTransaction(db, input) {
  let categoryId =
    input.categoryId && categoryExists(db, input.categoryId)
      ? input.categoryId
      : null;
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

  let pmId =
    input.paymentMethodId && paymentMethodExists(db, input.paymentMethodId)
      ? input.paymentMethodId
      : null;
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

  const defaultCatFallback = fallbackCategoryId(db);
  const defaultPmFallback = fallbackPmId(db);

  if (!sourceRow) {
    const newSrcId = `src-${crypto.randomUUID()}`;
    const initCat = categoryId || defaultCatFallback;
    const initPm = pmId || defaultPmFallback;
    db.prepare(
      "INSERT INTO sources (id, name, default_category_id, last_payment_method_id, is_archived) VALUES (?, ?, ?, ?, 0)"
    ).run(newSrcId, sourceName, initCat, initPm);
    sourceRow = {
      id: newSrcId,
      default_category_id: initCat,
      last_payment_method_id: initPm,
    };
  }

  const finalCatId =
    categoryId ||
    (categoryExists(db, sourceRow.default_category_id)
      ? sourceRow.default_category_id
      : null) ||
    defaultCatFallback;
  const finalPmId =
    pmId ||
    (paymentMethodExists(db, sourceRow.last_payment_method_id)
      ? sourceRow.last_payment_method_id
      : null) ||
    defaultPmFallback;

  const isUpdate = Boolean(
    input.id &&
      db.prepare("SELECT 1 FROM transactions WHERE id = ?").get(input.id)
  );
  if (!isUpdate) {
    db.prepare(
      "UPDATE sources SET default_category_id = ?, last_payment_method_id = ?, is_archived = 0 WHERE id = ?"
    ).run(finalCatId, finalPmId, sourceRow.id);
  }

  let settlesId =
    input.settlesMethodId && paymentMethodExists(db, input.settlesMethodId)
      ? input.settlesMethodId
      : null;
  if (!settlesId && input.settlesMethodName) {
    const found = db
      .prepare("SELECT id FROM payment_methods WHERE name = ? COLLATE NOCASE")
      .get(input.settlesMethodName.trim());
    if (found) settlesId = found.id;
  }

  const numericAmount =
    typeof input.amount === "number"
      ? input.amount
      : evalMathExpression(input.rawExpression || input.amount);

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
      Number(numericAmount),
      input.createSubscription.frequency || "Monthly",
      input.createSubscription.customIntervalDays || null,
      input.createSubscription.nextDueDate || formatLocalDate(),
      input.createSubscription.mode || "RemindConfirm",
      input.notes || ""
    );
  }

  const txId = input.id || `tx-${crypto.randomUUID()}`;
  const ts = input.timestamp || getLocalIsoNow();

  db.prepare(
    `INSERT INTO transactions (
      id, timestamp, amount, raw_expression, currency, tx_type,
      source_id, category_id, payment_method_id, settles_method_id,
      subscription_id, notes, created_by, pending_delete, source_fallback, pm_fallback
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL)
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
      notes = excluded.notes,
      source_fallback = NULL,
      pm_fallback = NULL`
  ).run(
    txId,
    ts,
    numericAmount,
    input.rawExpression || null,
    input.currency || getDefaultCurrency(db),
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
         SELECT DISTINCT source_id FROM transactions WHERE source_id IS NOT NULL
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

export function loadSnapshot(
  db,
  storageFolder = getStorageFolder(),
  options = {}
) {
  const includeAllAudit = Boolean(options?.includeAllAudit);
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
              t.source_id as sourceId, COALESCE(s.name, t.source_fallback, 'General') as sourceName,
              t.category_id as categoryId, COALESCE(c.name, 'Uncategorized') as categoryName, COALESCE(c.color, '#64748b') as categoryColor,
              t.payment_method_id as paymentMethodId, COALESCE(pm.name, t.pm_fallback, 'Removed Instrument') as paymentMethodName, COALESCE(pm.method_group, 'Standard') as paymentMethodGroup,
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
        totalSpent: Math.round(totalSpent * 100) / 100,
        totalSettled: Math.round(totalSettled * 100) / 100,
        totalRefunded: Math.round(totalRefunded * 100) / 100,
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
      includeAllAudit
        ? `SELECT id, timestamp, agent_name as agentName, action_type as actionType,
                  summary, undo_payload_json as undoPayloadJson, is_reverted
           FROM agent_audit_log ORDER BY timestamp DESC`
        : `SELECT id, timestamp, agent_name as agentName, action_type as actionType,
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
        : null,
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
    mirrorTimeout = null;
    try {
      writeMirrorsNow(storageFolder);
    } catch {}
  }, 1500);
  if (typeof mirrorTimeout.unref === "function") {
    mirrorTimeout.unref();
  }
}

function atomicWriteFile(tmpPath, finalPath, content) {
  fs.writeFileSync(tmpPath, content, "utf8");
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      fs.renameSync(tmpPath, finalPath);
      return;
    } catch {
      // Cloud sync (OneDrive/Dropbox) or antivirus may momentarily hold a handle on Windows
    }
  }
  fs.writeFileSync(finalPath, content, "utf8");
  try {
    fs.unlinkSync(tmpPath);
  } catch {}
}

export function sanitizeCsvCell(value) {
  let s = String(value ?? "");
  // Prevent CSV / Excel formula injection (DDE / spreadsheet macro formulas)
  const trimmedStart = s.trimStart();
  if (
    trimmedStart.startsWith("=") ||
    trimmedStart.startsWith("+") ||
    trimmedStart.startsWith("-") ||
    trimmedStart.startsWith("@") ||
    s.startsWith("\t") ||
    s.startsWith("\r")
  ) {
    s = `'${s}`;
  }
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function writeMirrorsFromDbToDir(
  db,
  storageFolder,
  outputDir = storageFolder
) {
  fs.mkdirSync(outputDir, { recursive: true });
  const snap = loadSnapshot(db, storageFolder, { includeAllAudit: true });
  // Never write the live API bearer token into plaintext mirror files
  const sanitizedSnap = {
    ...snap,
    settings: {
      ...snap.settings,
      agentApiToken: "",
    },
  };
  const jsonTmp = path.join(outputDir, "expenses_mirror.json.tmp");
  const jsonFinal = path.join(outputDir, "expenses_mirror.json");
  const jsonContent = JSON.stringify(sanitizedSnap, null, 2);
  atomicWriteFile(jsonTmp, jsonFinal, jsonContent);

  const csvTmp = path.join(outputDir, "expenses_mirror.csv.tmp");
  const csvFinal = path.join(outputDir, "expenses_mirror.csv");
  const esc = sanitizeCsvCell;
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
  atomicWriteFile(csvTmp, csvFinal, csvContent);
}

export function writeMirrorsNow(storageFolder = getStorageFolder()) {
  fs.mkdirSync(storageFolder, { recursive: true });
  const db = openDb(storageFolder);
  try {
    writeMirrorsFromDbToDir(db, storageFolder, storageFolder);
  } finally {
    db.close();
  }
}

function isSqliteFile(filePath) {
  try {
    const fd = fs.openSync(filePath, "r");
    try {
      const buf = Buffer.alloc(16);
      const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
      return bytesRead === 16 && buf.toString("ascii") === "SQLite format 3\0";
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
}

function formatBackupStamp(d = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(
    d.getHours()
  )}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function createSafetyBackup(db, storageFolder) {
  try {
    db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
  } catch {}
  const safetyPath = path.join(
    storageFolder,
    `pre_restore_backup_${Date.now()}.db`
  );
  try {
    db.prepare("VACUUM INTO ?").run(safetyPath);
    return;
  } catch {}
  const dbFile = path.join(storageFolder, "expenses.db");
  if (fs.existsSync(dbFile)) {
    fs.copyFileSync(dbFile, safetyPath);
  }
}

function validateSqliteBackupDb(tempDbPath) {
  const testDb = new DatabaseSync(tempDbPath);
  try {
    const check = testDb.prepare("PRAGMA integrity_check;").get();
    if (
      check &&
      check.integrity_check &&
      String(check.integrity_check).toLowerCase() !== "ok"
    ) {
      throw new Error(
        `SQLite backup integrity check failed: ${check.integrity_check}`
      );
    }
    for (const required of ["transactions", "categories", "payment_methods"]) {
      const row = testDb
        .prepare(
          "SELECT COUNT(*) as c FROM sqlite_master WHERE type = 'table' AND name = ?"
        )
        .get(required);
      if (!row || row.c === 0) {
        throw new Error(
          `Selected SQLite database is not a valid FlowLedger vault (missing '${required}' table).`
        );
      }
    }
  } finally {
    testDb.close();
  }
}

export function restoreSnapshotIntoDb(db, parsed, mode = "merge") {
  withTransaction(db, () => {
    const isReplace = mode === "replace";
    if (isReplace) {
      db.exec(
        "DELETE FROM transactions; DELETE FROM subscriptions; DELETE FROM sources; DELETE FROM agent_audit_log;"
      );
      if (Array.isArray(parsed.categories) && parsed.categories.length > 0) {
        db.exec("DELETE FROM categories;");
      }
      if (
        Array.isArray(parsed.paymentMethods) &&
        parsed.paymentMethods.length > 0
      ) {
        db.exec("DELETE FROM payment_methods;");
      }
    }

    if (Array.isArray(parsed.categories)) {
      const insCat = db.prepare(
        `INSERT INTO categories (id, name, kind, color, icon, monthly_budget)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name, kind = excluded.kind, color = excluded.color,
           icon = excluded.icon, monthly_budget = excluded.monthly_budget`
      );
      for (const c of parsed.categories) {
        if (!c?.id || !c?.name) continue;
        try {
          insCat.run(
            c.id,
            c.name,
            c.kind || "Expense",
            c.color || "#3b82f6",
            c.icon || "Tag",
            c.monthlyBudget ?? null
          );
        } catch {}
      }
    }

    if (Array.isArray(parsed.paymentMethods)) {
      const insPm = db.prepare(
        `INSERT INTO payment_methods (id, name, method_group, is_active)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name, method_group = excluded.method_group, is_active = excluded.is_active`
      );
      for (const pm of parsed.paymentMethods) {
        if (!pm?.id || !pm?.name) continue;
        try {
          insPm.run(
            pm.id,
            pm.name,
            pm.methodGroup || "Standard",
            pm.isActive === false ? 0 : 1
          );
        } catch {}
      }
    }

    if (Array.isArray(parsed.sources)) {
      const insSrc = db.prepare(
        `INSERT INTO sources (id, name, default_category_id, last_payment_method_id, is_archived)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name, default_category_id = excluded.default_category_id,
           last_payment_method_id = excluded.last_payment_method_id, is_archived = excluded.is_archived`
      );
      for (const s of parsed.sources) {
        if (!s?.id || !s?.name) continue;
        try {
          insSrc.run(
            s.id,
            s.name,
            categoryExists(db, s.defaultCategoryId)
              ? s.defaultCategoryId
              : null,
            paymentMethodExists(db, s.lastPaymentMethodId)
              ? s.lastPaymentMethodId
              : null,
            s.isArchived ? 1 : 0
          );
        } catch {}
      }
    }

    if (Array.isArray(parsed.subscriptions)) {
      const insSub = db.prepare(
        `INSERT INTO subscriptions (
          id, source_id, category_id, payment_method_id, amount,
          frequency, custom_interval_days, next_due_date, mode, is_active, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          source_id = excluded.source_id, category_id = excluded.category_id,
          payment_method_id = excluded.payment_method_id, amount = excluded.amount,
          frequency = excluded.frequency, custom_interval_days = excluded.custom_interval_days,
          next_due_date = excluded.next_due_date, mode = excluded.mode,
          is_active = excluded.is_active, notes = excluded.notes`
      );
      for (const sub of parsed.subscriptions) {
        if (!sub?.id) continue;
        const srcId =
          sub.sourceId &&
          db.prepare("SELECT 1 FROM sources WHERE id = ?").get(sub.sourceId)
            ? sub.sourceId
            : null;
        insSub.run(
          sub.id,
          srcId,
          categoryExists(db, sub.categoryId) ? sub.categoryId : null,
          paymentMethodExists(db, sub.paymentMethodId)
            ? sub.paymentMethodId
            : null,
          Number(sub.amount) || 0,
          sub.frequency || "Monthly",
          sub.customIntervalDays ?? null,
          sub.nextDueDate || formatLocalDate(),
          sub.mode || "RemindConfirm",
          sub.isActive === false ? 0 : 1,
          sub.notes || ""
        );
      }
    }

    const hasFullSources =
      (Array.isArray(parsed.sources) && parsed.sources.length > 0) || isReplace;
    const findSrcById = db.prepare("SELECT id FROM sources WHERE id = ?");
    const findSrcByName = db.prepare(
      "SELECT id FROM sources WHERE name = ? COLLATE NOCASE"
    );
    const findCatByName = db.prepare(
      "SELECT id FROM categories WHERE name = ? COLLATE NOCASE"
    );
    const findPmByName = db.prepare(
      "SELECT id FROM payment_methods WHERE name = ? COLLATE NOCASE"
    );
    const insTx = db.prepare(
      `INSERT INTO transactions (
        id, timestamp, amount, raw_expression, currency, tx_type,
        source_id, category_id, payment_method_id, settles_method_id,
        subscription_id, notes, created_by, pending_delete, source_fallback, pm_fallback
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        notes = excluded.notes,
        created_by = excluded.created_by,
        pending_delete = excluded.pending_delete,
        source_fallback = excluded.source_fallback,
        pm_fallback = excluded.pm_fallback`
    );

    for (const tx of parsed.transactions || []) {
      if (hasFullSources && tx?.id) {
        let resolvedSrcId = null;
        if (tx.sourceId && findSrcById.get(tx.sourceId)) {
          resolvedSrcId = tx.sourceId;
        } else if (tx.sourceName && String(tx.sourceName).trim()) {
          const matched = findSrcByName.get(String(tx.sourceName).trim());
          if (matched) resolvedSrcId = matched.id;
        }
        const sourceFallback =
          !resolvedSrcId && tx.sourceName && String(tx.sourceName).trim()
            ? String(tx.sourceName).trim()
            : null;

        let resolvedCatId = null;
        if (tx.categoryId && categoryExists(db, tx.categoryId)) {
          resolvedCatId = tx.categoryId;
        } else if (tx.categoryName && String(tx.categoryName).trim()) {
          const matched = findCatByName.get(String(tx.categoryName).trim());
          if (matched) resolvedCatId = matched.id;
        }

        let resolvedPmId = null;
        if (tx.paymentMethodId && paymentMethodExists(db, tx.paymentMethodId)) {
          resolvedPmId = tx.paymentMethodId;
        } else if (tx.paymentMethodName && String(tx.paymentMethodName).trim()) {
          const matched = findPmByName.get(String(tx.paymentMethodName).trim());
          if (matched) resolvedPmId = matched.id;
        }
        const pmFallback =
          !resolvedPmId &&
          tx.paymentMethodName &&
          String(tx.paymentMethodName).trim()
            ? String(tx.paymentMethodName).trim()
            : null;

        let resolvedSettlesId = null;
        if (tx.settlesMethodId && paymentMethodExists(db, tx.settlesMethodId)) {
          resolvedSettlesId = tx.settlesMethodId;
        } else if (tx.settlesMethodName && String(tx.settlesMethodName).trim()) {
          const matched = findPmByName.get(String(tx.settlesMethodName).trim());
          if (matched) resolvedSettlesId = matched.id;
        }

        insTx.run(
          tx.id,
          tx.timestamp || getLocalIsoNow(),
          Number(tx.amount) || 0,
          tx.rawExpression || null,
          tx.currency || "INR",
          tx.txType || "Expense",
          resolvedSrcId,
          resolvedCatId,
          resolvedPmId,
          resolvedSettlesId,
          tx.subscriptionId || null,
          tx.notes || "",
          tx.createdBy || "user",
          tx.pendingDelete ? 1 : 0,
          sourceFallback,
          pmFallback
        );
      } else {
        upsertTransaction(db, tx);
        if (tx.pendingDelete && tx.id) {
          db.prepare("UPDATE transactions SET pending_delete = 1 WHERE id = ?").run(
            tx.id
          );
        }
      }
    }

    if (Array.isArray(parsed.sources)) {
      const reArchive = db.prepare(
        "UPDATE sources SET is_archived = 1 WHERE id = ?"
      );
      for (const s of parsed.sources) {
        if (s?.id && s.isArchived) reArchive.run(s.id);
      }
    }

    if (Array.isArray(parsed.auditLog)) {
      const insAudit = db.prepare(
        `INSERT INTO agent_audit_log (
          id, timestamp, agent_name, action_type, summary, undo_payload_json, is_reverted
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          timestamp = excluded.timestamp,
          agent_name = excluded.agent_name,
          action_type = excluded.action_type,
          summary = excluded.summary,
          undo_payload_json = excluded.undo_payload_json,
          is_reverted = excluded.is_reverted`
      );
      for (const entry of parsed.auditLog) {
        if (!entry?.id) continue;
        insAudit.run(
          entry.id,
          entry.timestamp || getLocalIsoNow(true),
          entry.agentName || "agent",
          entry.actionType || "create",
          entry.summary || "",
          entry.undoPayloadJson || "{}",
          entry.isReverted ? 1 : 0
        );
      }
    }

    if (isReplace && parsed.settings && typeof parsed.settings === "object") {
      const s = parsed.settings;
      const upsertSetting = db.prepare(
        "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      );
      if (s.defaultCurrency)
        upsertSetting.run("default_currency", String(s.defaultCurrency));
      if (s.theme) upsertSetting.run("theme", String(s.theme));
      if (s.density) upsertSetting.run("density", String(s.density));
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
      if (s.globalHotkey)
        upsertSetting.run("global_hotkey", String(s.globalHotkey));
      if (typeof s.agentApiEnabled === "boolean") {
        upsertSetting.run(
          "agent_api_enabled",
          s.agentApiEnabled ? "true" : "false"
        );
      }
      if (s.agentApiPort) {
        upsertSetting.run("agent_api_port", String(s.agentApiPort));
      }
      if (typeof s.requireDeleteConfirmation === "boolean") {
        upsertSetting.run(
          "require_delete_confirmation",
          s.requireDeleteConfirmation ? "true" : "false"
        );
      }
      if (typeof s.sampleDataLoaded === "boolean") {
        upsertSetting.run(
          "sample_data_loaded",
          s.sampleDataLoaded ? "true" : "false"
        );
      }
    }
  });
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
        if (processDueAutoSubscriptions(db) > 0) {
          scheduleMirrorWrite(storageFolder);
        }
        return loadSnapshot(db, storageFolder);
      }
      case "save_transaction": {
        const input = payload.input || payload;
        withTransaction(db, () => {
          upsertTransaction(db, input);
        });
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "batch_save_transactions": {
        const items = payload.items || [];
        const agentName = payload.agentName || null;
        const defaultCur = getDefaultCurrency(db);
        withTransaction(db, () => {
          const createdIds = [];
          const descs = [];
          for (const rawItem of items) {
            const item = { ...rawItem };
            if (agentName) item.createdBy = `agent:${agentName}`;
            const id = upsertTransaction(db, item);
            createdIds.push(id);
            const sym = currencySymbol(item.currency || defaultCur);
            const amt =
              typeof item.amount === "number"
                ? item.amount
                : evalMathExpression(item.rawExpression || item.amount);
            descs.push(`${sym}${Number(amt).toFixed(2)} (${item.sourceName || "General"})`);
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
        });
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
        withTransaction(db, () => {
          const stmt = db.prepare("DELETE FROM transactions WHERE id = ?");
          for (const id of ids) stmt.run(id);
        });
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "batch_update_transactions": {
        const ids = Array.isArray(payload.ids) ? payload.ids : [];
        withTransaction(db, () => {
          if (payload.categoryId) {
            const stmt = db.prepare(
              "UPDATE transactions SET category_id = ? WHERE id = ?"
            );
            for (const id of ids) stmt.run(payload.categoryId, id);
          }
          if (payload.paymentMethodId) {
            const stmt = db.prepare(
              "UPDATE transactions SET payment_method_id = ?, pm_fallback = NULL WHERE id = ?"
            );
            for (const id of ids) stmt.run(payload.paymentMethodId, id);
          }
        });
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
          withTransaction(db, () => {
            db.prepare(
              "UPDATE transactions SET source_id = ?, source_fallback = NULL WHERE source_id = ?"
            ).run(payload.intoId, payload.fromId);
            db.prepare(
              "UPDATE subscriptions SET source_id = ? WHERE source_id = ?"
            ).run(payload.intoId, payload.fromId);
            db.prepare("DELETE FROM sources WHERE id = ?").run(payload.fromId);
          });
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
        withTransaction(db, () => {
          const src = db
            .prepare("SELECT name FROM sources WHERE id = ?")
            .get(payload.id);
          if (src && src.name) {
            db.prepare(
              "UPDATE transactions SET source_fallback = ? WHERE source_id = ?"
            ).run(src.name, payload.id);
          }
          db.prepare("DELETE FROM sources WHERE id = ?").run(payload.id);
        });
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "delete_unused_sources": {
        db.prepare(
          `DELETE FROM sources WHERE id NOT IN (
             SELECT DISTINCT source_id FROM transactions WHERE source_id IS NOT NULL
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
        withTransaction(db, () => {
          const pm = db
            .prepare("SELECT name FROM payment_methods WHERE id = ?")
            .get(payload.id);
          if (pm && pm.name) {
            db.prepare(
              "UPDATE transactions SET pm_fallback = ? WHERE payment_method_id = ?"
            ).run(pm.name, payload.id);
          }
          db.prepare("DELETE FROM payment_methods WHERE id = ?").run(payload.id);
        });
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
          const currency = getDefaultCurrency(db);
          withTransaction(db, () => {
            db.prepare(
              `INSERT INTO transactions (
                id, timestamp, amount, currency, tx_type, source_id, category_id,
                payment_method_id, subscription_id, notes, created_by, pending_delete
              ) VALUES (?, ?, ?, ?, 'Expense', ?, ?, ?, ?, ?, 'subscription', 0)`
            ).run(
              `tx-${crypto.randomUUID()}`,
              getLocalIsoNow(),
              sub.amount,
              currency,
              sub.source_id,
              sub.category_id,
              sub.payment_method_id,
              sub.id,
              sub.notes || `Recurring subscription (${sub.frequency})`
            );
            const nextDue = advanceDueDate(
              sub.next_due_date,
              sub.frequency,
              sub.custom_interval_days
            );
            db.prepare(
              "UPDATE subscriptions SET next_due_date = ? WHERE id = ?"
            ).run(nextDue, sub.id);
          });
        }
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "update_settings": {
        const s = payload.settings;
        withTransaction(db, () => {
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
        });
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "toggle_sample_data": {
        withTransaction(db, () => {
          seedSampleData(db, Boolean(payload.enable));
        });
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
          withTransaction(db, () => {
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
          });
        }
        scheduleMirrorWrite(storageFolder);
        return loadSnapshot(db, storageFolder);
      }
      case "switch_storage_folder":
      case "migrate_storage_folder": {
        if (mirrorTimeout) {
          clearTimeout(mirrorTimeout);
          mirrorTimeout = null;
        }
        const newFolder = sanitizeFolderPath(payload.newFolderPath);
        if (
          path.resolve(newFolder).toLowerCase() ===
          path.resolve(storageFolder).toLowerCase()
        ) {
          processDueAutoSubscriptions(db);
          return loadSnapshot(db, storageFolder);
        }

        // 1. Cleanly flush mirrors & WAL on the previous folder so all prior data stays intact there
        try {
          writeMirrorsFromDbToDir(db, storageFolder, storageFolder);
        } catch {}
        try {
          db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
        } catch {}
        db.close();

        // 2. Open existing vault in newFolder or initialize a fresh empty vault (NEVER copy/overwrite)
        fs.mkdirSync(newFolder, { recursive: true });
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
          setStorageFolder(newFolder);
          processDueAutoSubscriptions(newDb);
          writeMirrorsFromDbToDir(newDb, newFolder, newFolder);
          return loadSnapshot(newDb, newFolder);
        } finally {
          newDb.close();
        }
      }
      case "save_export_file": {
        const dest = String(payload.filePath || "")
          .trim()
          .replace(/^["']+|["']+$/g, "")
          .trim();
        if (!dest) throw new Error("Export file path cannot be empty.");
        const ext = path.extname(dest).toLowerCase();
        if (![".csv", ".xlsx", ".pdf", ".json", ".db"].includes(ext)) {
          throw new Error(`Unsupported export file extension '${ext}'.`);
        }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        const buf = Buffer.from(String(payload.contentBase64 || ""), "base64");
        fs.writeFileSync(dest, buf);
        return dest;
      }
      case "create_vault_backup": {
        const format = String(payload.format || "folder").trim();
        const rawTarget = String(payload.targetPath || "")
          .trim()
          .replace(/^["']+|["']+$/g, "")
          .trim();
        if (!rawTarget) {
          throw new Error("Backup destination path cannot be empty.");
        }
        try {
          db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
        } catch {}

        if (format === "folder") {
          const parent = path.resolve(rawTarget);
          fs.mkdirSync(parent, { recursive: true });
          const backupDir = path.join(
            parent,
            `FlowLedger-Backup-${formatBackupStamp()}`
          );
          fs.mkdirSync(backupDir, { recursive: true });
          const dbDest = path.join(backupDir, "expenses.db");
          if (fs.existsSync(dbDest)) fs.unlinkSync(dbDest);
          db.prepare("VACUUM INTO ?").run(dbDest);
          writeMirrorsFromDbToDir(db, storageFolder, backupDir);
          return backupDir;
        }
        if (format === "db") {
          let dest = path.resolve(rawTarget);
          if (path.extname(dest).toLowerCase() !== ".db") {
            dest = `${dest}.db`;
          }
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          for (const f of [dest, `${dest}-wal`, `${dest}-shm`]) {
            if (fs.existsSync(f)) {
              try {
                fs.unlinkSync(f);
              } catch {}
            }
          }
          db.prepare("VACUUM INTO ?").run(dest);
          return dest;
        }
        if (format === "json") {
          let dest = path.resolve(rawTarget);
          if (path.extname(dest).toLowerCase() !== ".json") {
            dest = `${dest}.json`;
          }
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          const snap = loadSnapshot(db, storageFolder, {
            includeAllAudit: true,
          });
          const sanitized = {
            ...snap,
            settings: { ...snap.settings, agentApiToken: "" },
          };
          fs.writeFileSync(dest, JSON.stringify(sanitized, null, 2), "utf8");
          return dest;
        }
        throw new Error(`Unsupported backup format '${format}'.`);
      }
      case "restore_vault_backup": {
        if (mirrorTimeout) {
          clearTimeout(mirrorTimeout);
          mirrorTimeout = null;
        }
        const rawSrc = String(payload.sourcePath || "")
          .trim()
          .replace(/^["']+|["']+$/g, "")
          .trim();
        const sourceKind = String(payload.sourceKind || "file").trim();
        const mode = payload.mode === "replace" ? "replace" : "merge";
        if (!rawSrc || !fs.existsSync(rawSrc)) {
          throw new Error(`Backup source '${rawSrc}' was not found.`);
        }

        let resolvedFile = path.resolve(rawSrc);
        if (sourceKind === "folder" || fs.statSync(resolvedFile).isDirectory()) {
          const dbCandidate = path.join(resolvedFile, "expenses.db");
          const mirrorJson = path.join(resolvedFile, "expenses_mirror.json");
          if (fs.existsSync(dbCandidate) && fs.statSync(dbCandidate).isFile()) {
            resolvedFile = dbCandidate;
          } else if (
            fs.existsSync(mirrorJson) &&
            fs.statSync(mirrorJson).isFile()
          ) {
            resolvedFile = mirrorJson;
          } else {
            const entries = fs.readdirSync(resolvedFile);
            const firstDb = entries.find((e) => e.toLowerCase().endsWith(".db"));
            const firstJson = entries.find((e) =>
              e.toLowerCase().endsWith(".json")
            );
            if (firstDb) {
              resolvedFile = path.join(resolvedFile, firstDb);
            } else if (firstJson) {
              resolvedFile = path.join(resolvedFile, firstJson);
            } else {
              throw new Error(
                "Selected folder does not contain expenses.db or expenses_mirror.json."
              );
            }
          }
        }

        const isDb =
          path.extname(resolvedFile).toLowerCase() === ".db" ||
          isSqliteFile(resolvedFile);

        if (isDb) {
          const tmpDb = path.join(
            os.tmpdir(),
            `flowledger_restore_${crypto.randomUUID()}.db`
          );
          fs.copyFileSync(resolvedFile, tmpDb);
          try {
            validateSqliteBackupDb(tmpDb);
            createSafetyBackup(db, storageFolder);

            if (mode === "replace") {
              const tokenRow = db
                .prepare(
                  "SELECT value FROM app_settings WHERE key = 'agent_api_token'"
                )
                .get();
              const existingToken =
                tokenRow && tokenRow.value && String(tokenRow.value).trim()
                  ? String(tokenRow.value).trim()
                  : null;
              db.close();

              const staged = path.join(
                storageFolder,
                `expenses_restore_stage_${crypto.randomUUID()}.db`
              );
              const srcDb = new DatabaseSync(tmpDb);
              try {
                srcDb.prepare("VACUUM INTO ?").run(staged);
              } finally {
                srcDb.close();
              }

              const liveDbPath = path.join(storageFolder, "expenses.db");
              for (const sidecar of ["expenses.db-wal", "expenses.db-shm"]) {
                const p = path.join(storageFolder, sidecar);
                if (fs.existsSync(p)) {
                  try {
                    fs.unlinkSync(p);
                  } catch {}
                }
              }
              try {
                fs.renameSync(staged, liveDbPath);
              } catch {
                fs.copyFileSync(staged, liveDbPath);
                try {
                  fs.unlinkSync(staged);
                } catch {}
              }

              const freshDb = openDb(storageFolder);
              try {
                if (existingToken) {
                  freshDb
                    .prepare(
                      "INSERT INTO app_settings (key, value) VALUES ('agent_api_token', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
                    )
                    .run(existingToken);
                }
                writeMirrorsFromDbToDir(freshDb, storageFolder, storageFolder);
                return loadSnapshot(freshDb, storageFolder);
              } finally {
                freshDb.close();
              }
            } else {
              // Merge mode: read complete 7-table snapshot from temp backup DB and merge atomically
              const srcDir = path.dirname(tmpDb);
              const srcDb = new DatabaseSync(tmpDb);
              let backupSnap;
              try {
                const cols = new Set(
                  srcDb
                    .prepare("PRAGMA table_info(transactions)")
                    .all()
                    .map((c) => c.name)
                );
                if (!cols.has("source_fallback")) {
                  srcDb.exec("ALTER TABLE transactions ADD COLUMN source_fallback TEXT;");
                }
                if (!cols.has("pm_fallback")) {
                  srcDb.exec("ALTER TABLE transactions ADD COLUMN pm_fallback TEXT;");
                }
                backupSnap = loadSnapshot(srcDb, srcDir, {
                  includeAllAudit: true,
                });
              } finally {
                srcDb.close();
              }
              restoreSnapshotIntoDb(db, backupSnap, "merge");
              writeMirrorsFromDbToDir(db, storageFolder, storageFolder);
              return loadSnapshot(db, storageFolder);
            }
          } finally {
            for (const f of [tmpDb, `${tmpDb}-wal`, `${tmpDb}-shm`]) {
              if (fs.existsSync(f)) {
                try {
                  fs.unlinkSync(f);
                } catch {}
              }
            }
          }
        } else {
          const parsed = JSON.parse(fs.readFileSync(resolvedFile, "utf8"));
          if (!parsed || typeof parsed !== "object") {
            throw new Error("Invalid backup JSON structure");
          }
          createSafetyBackup(db, storageFolder);
          restoreSnapshotIntoDb(db, parsed, mode);
          writeMirrorsFromDbToDir(db, storageFolder, storageFolder);
          return loadSnapshot(db, storageFolder);
        }
      }
      case "restore_json_backup": {
        const parsed = JSON.parse(payload.backupJson);
        if (!parsed || typeof parsed !== "object") {
          throw new Error("Invalid backup JSON structure");
        }
        createSafetyBackup(db, storageFolder);
        restoreSnapshotIntoDb(db, parsed, payload.mode === "replace" ? "replace" : "merge");
        writeMirrorsFromDbToDir(db, storageFolder, storageFolder);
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
function runNativeDialogPs1({
  mode = "folder",
  title = "",
  initialDir = "",
  defaultFileName = "",
  filter = "",
  defaultExt = "",
} = {}) {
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
      "-Mode",
      mode,
    ];
    if (title && String(title).trim()) {
      args.push("-Title", String(title).trim());
    }
    if (initialDir && String(initialDir).trim()) {
      args.push("-InitialDir", String(initialDir).trim());
    }
    if (defaultFileName && String(defaultFileName).trim()) {
      args.push("-DefaultFileName", String(defaultFileName).trim());
    }
    if (filter && String(filter).trim()) {
      args.push("-Filter", String(filter).trim());
    }
    if (defaultExt && String(defaultExt).trim()) {
      args.push("-DefaultExt", String(defaultExt).trim());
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

export function openNativeFolderDialogAsync(
  initialDir = getStorageFolder(),
  title = "Select FlowLedger Storage Folder"
) {
  return runNativeDialogPs1({ mode: "folder", title, initialDir });
}

export function openNativeSaveFileDialogAsync({
  title = "Save FlowLedger File",
  initialDir = getStorageFolder(),
  defaultFileName = "",
  filter = "All Files (*.*)|*.*",
  defaultExt = "",
} = {}) {
  return runNativeDialogPs1({
    mode: "save",
    title,
    initialDir,
    defaultFileName,
    filter,
    defaultExt,
  });
}

export function openNativeOpenFileDialogAsync({
  title = "Open FlowLedger Backup",
  initialDir = getStorageFolder(),
  filter = "FlowLedger Backups (*.db;*.json)|*.db;*.json|All Files (*.*)|*.*",
} = {}) {
  return runNativeDialogPs1({
    mode: "open",
    title,
    initialDir,
    filter,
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

const ALLOWED_CORS_ORIGINS = new Set([
  "http://localhost:1420",
  "http://127.0.0.1:1420",
  "http://tauri.localhost",
  "https://tauri.localhost",
  "tauri://localhost",
]);

const ALLOWED_EXTERNAL_RPC_COMMANDS = new Set([
  "get_app_snapshot",
  "save_transaction",
  "batch_save_transactions",
  "delete_transaction",
  "batch_delete_transactions",
  "batch_update_transactions",
  "approve_agent_delete",
  "reject_agent_delete",
  "rename_source",
  "merge_sources",
  "toggle_archive_source",
  "delete_source",
  "delete_unused_sources",
  "save_category",
  "delete_category",
  "save_payment_method",
  "delete_payment_method",
  "save_subscription",
  "delete_subscription",
  "trigger_subscription_now",
  "update_settings",
  "toggle_sample_data",
  "revert_agent_audit",
]);

const MAX_HTTP_BODY_BYTES = 5 * 1024 * 1024; // 5 MiB

function getMcpServerScriptPath() {
  return path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    "mcp-server.mjs"
  );
}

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
    mcpServerPath: getMcpServerScriptPath(),
  };
}

function constantTimeEqual(a, b) {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyBearerToken(req, expectedToken) {
  // Fail closed if expectedToken is missing or empty
  if (!expectedToken || !String(expectedToken).trim()) return false;
  const authHeader = String(req.headers["authorization"] || "").trim();
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const provided = authHeader.slice(7).trim();
    if (provided && constantTimeEqual(provided, expectedToken)) return true;
  }
  const customHeader = String(req.headers["x-agent-token"] || "").trim();
  if (customHeader && constantTimeEqual(customHeader, expectedToken)) return true;
  return false;
}

function sanitizeSnapshotForHttp(snap) {
  return {
    ...snap,
    settings: {
      ...snap.settings,
      agentApiToken: "",
    },
  };
}

export function createBridgeRequestHandler() {
  return (req, res) => {
      const origin = String(req.headers["origin"] || "").trim();
      res.setHeader("Vary", "Origin");
      if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
      }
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
        if (origin && !ALLOWED_CORS_ORIGINS.has(origin)) {
          res.writeHead(403);
          res.end(JSON.stringify({ ok: false, message: "Origin not allowed" }));
          return;
        }
        res.writeHead(204);
        res.end();
        return;
      }

      const chunks = [];
      let totalBytes = 0;
      let aborted = false;
      req.on("data", (chunk) => {
        if (aborted) return;
        totalBytes += chunk.length;
        if (totalBytes > MAX_HTTP_BODY_BYTES) {
          aborted = true;
          res.writeHead(413);
          res.end(
            JSON.stringify({
              ok: false,
              message: "Payload too large (maximum 5 MB).",
            })
          );
          req.destroy?.();
          return;
        }
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      req.on("end", () => {
        if (aborted) return;
        const body = Buffer.concat(chunks).toString("utf8");
        try {
          const storageFolder = getStorageFolder();
          const expectedToken = getOrGenerateAgentToken(storageFolder);
          const isAuthed = verifyBearerToken(req, expectedToken);

          // Minimal unauthenticated health probe (no token, no storage path, no financial data)
          if (req.method === "GET" && req.url === "/api/health" && !isAuthed) {
            res.writeHead(200);
            res.end(
              JSON.stringify({
                ok: true,
                status: {
                  running: true,
                  port: bridgeGlobal.port,
                  url: `http://127.0.0.1:${bridgeGlobal.port}`,
                },
                message:
                  "Bridge healthy (authenticate with Bearer token for data & mutations)",
              })
            );
            return;
          }

          // Require Bearer Token Auth on ALL data reads and ALL mutations
          if (!isAuthed) {
            res.writeHead(401);
            res.end(
              JSON.stringify({
                ok: false,
                message:
                  "Unauthorized: Valid Authorization: Bearer <token> or X-Agent-Token header is required.",
              })
            );
            return;
          }

          if (req.method === "POST" && req.url === "/api/agent/notify") {
            res.writeHead(200);
            res.end(JSON.stringify({ ok: true, message: "Notified" }));
            return;
          }

          if (req.method === "POST" && req.url === "/api/rpc") {
            const { cmd, args } = JSON.parse(body || "{}");
            if (!ALLOWED_EXTERNAL_RPC_COMMANDS.has(cmd)) {
              res.writeHead(403);
              res.end(
                JSON.stringify({
                  ok: false,
                  message: `RPC command '${String(cmd)}' is not permitted over the external HTTP bridge.`,
                })
              );
              return;
            }
            const result = executeSqliteCommand(cmd, args || {});
            const safeResult =
              result && typeof result === "object" && result.settings
                ? sanitizeSnapshotForHttp(result)
                : result;
            res.writeHead(200);
            res.end(JSON.stringify({ ok: true, data: safeResult }));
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
              if (processDueAutoSubscriptions(db) > 0) {
                scheduleMirrorWrite(storageFolder);
              }
              const snap = sanitizeSnapshotForHttp(
                loadSnapshot(db, storageFolder)
              );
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
              const defaultCur = getDefaultCurrency(db);
              let summary = "";

              withTransaction(db, () => {
                const createdIds = [];
                const descs = [];

                for (const rawItem of items) {
                  const item = { ...rawItem, createdBy: `agent:${agentName}` };
                  const id = upsertTransaction(db, item);
                  createdIds.push(id);
                  const sym = currencySymbol(item.currency || defaultCur);
                  const amt =
                    typeof item.amount === "number"
                      ? item.amount
                      : evalMathExpression(item.rawExpression || item.amount);
                  descs.push(
                    `${sym}${Number(amt).toFixed(2)} (${
                      item.sourceName || "General"
                    })`
                  );
                }

                summary = `[${agentName}] Logged ${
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
              });

              scheduleMirrorWrite(storageFolder);
              const snap = sanitizeSnapshotForHttp(
                loadSnapshot(db, storageFolder)
              );
              res.writeHead(200);
              res.end(JSON.stringify({ ok: true, message: summary, data: snap }));
              return;
            }

            if (req.method === "POST" && req.url === "/api/agent/delete-request") {
              const payload = JSON.parse(body || "{}");
              const agentName = payload.agentName || "antigravity";
              const ids = Array.isArray(payload.transactionIds)
                ? payload.transactionIds
                : [];
              let summary = "";

              withTransaction(db, () => {
                const stmt = db.prepare(
                  "UPDATE transactions SET pending_delete = 1 WHERE id = ?"
                );
                for (const id of ids) stmt.run(id);

                summary = `[${agentName}] Requested deletion of ${ids.length} transaction(s) — awaiting confirmation in desktop app`;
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
              });

              scheduleMirrorWrite(storageFolder);
              const snap = sanitizeSnapshotForHttp(
                loadSnapshot(db, storageFolder)
              );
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
  };
}

export function startAgentBridgeServer(port = 7420) {
  if (bridgeGlobal.server) {
    return Promise.resolve(getAgentBridgeStatus());
  }
  bridgeGlobal.port = Number(port) || 7420;

  return new Promise((resolve, reject) => {
    const server = http.createServer(createBridgeRequestHandler());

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
          mcpServerPath: getMcpServerScriptPath(),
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
