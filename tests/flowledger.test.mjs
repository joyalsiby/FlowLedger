import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  advanceDueDate,
  createBridgeRequestHandler,
  currencySymbol,
  evalMathExpression,
  executeSqliteCommand,
  getAgentBridgeStatus,
  loadSnapshot,
  openDb,
  processDueAutoSubscriptions,
  sanitizeCsvCell,
  setStorageFolder,
  upsertTransaction,
  verifyBearerToken,
  writeMirrorsNow,
} from "../agent-bridge/http-bridge.mjs";

function invokeHandler(handler, { method = "GET", url = "/", headers = {}, body = "" }) {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
    );
    req.destroy = () => {};

    const resHeaders = {};
    let statusCode = 200;
    let bodyText = "";
    const res = {
      setHeader(k, v) {
        resHeaders[k.toLowerCase()] = v;
      },
      writeHead(code) {
        statusCode = code;
      },
      end(chunk = "") {
        bodyText += String(chunk);
        resolve({
          status: statusCode,
          headers: resHeaders,
          text: bodyText,
          json: () => (bodyText ? JSON.parse(bodyText) : null),
        });
      },
    };

    handler(req, res);
    if (body) req.emit("data", Buffer.from(body, "utf8"));
    req.emit("end");
  });
}

function makeTempVault() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "flowledger-test-"));
}

test("evalMathExpression evaluates arithmetic safely and rejects code injection", () => {
  assert.equal(evalMathExpression("250 + 120 * 2"), 490);
  assert.equal(evalMathExpression("(450 + 180) * 1.05"), 661.5);
  assert.equal(evalMathExpression("1500 / 3"), 500);
  assert.equal(evalMathExpression("-10 + 35.5"), 25.5);
  assert.equal(evalMathExpression("₹1,250.50 + 49.50"), 1300);
  assert.equal(evalMathExpression("10 / 0"), 0);
  assert.equal(evalMathExpression("process.exit(1)"), 0);
  assert.equal(evalMathExpression("(() => 999)()"), 0);
  assert.equal(evalMathExpression("1 + (2"), 0);
});

test("advanceDueDate uses calendar-aware local month math", () => {
  assert.equal(advanceDueDate("2026-01-31", "Monthly"), "2026-02-28");
  assert.equal(advanceDueDate("2024-01-31", "Monthly"), "2024-02-29");
  assert.equal(advanceDueDate("2026-01-31", "Quarterly"), "2026-04-30");
  assert.equal(advanceDueDate("2024-02-29", "Yearly"), "2025-02-28");
  assert.equal(advanceDueDate("2026-05-10", "Weekly"), "2026-05-17");
  assert.equal(advanceDueDate("2026-05-10", "CustomDays", 15), "2026-05-25");
});

test("sanitizeCsvCell neutralizes spreadsheet formula injection", () => {
  assert.equal(sanitizeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(sanitizeCsvCell("+SUM(A1:A2)"), "'+SUM(A1:A2)");
  assert.equal(sanitizeCsvCell("-2+3"), "'-2+3");
  assert.equal(sanitizeCsvCell("@SUM(1,2)"), `"'@SUM(1,2)"`);
  assert.equal(sanitizeCsvCell('Normal, "quoted"'), '"Normal, ""quoted"""');
});

test("currencySymbol maps all supported currencies", () => {
  assert.equal(currencySymbol("INR"), "₹");
  assert.equal(currencySymbol("USD"), "$");
  assert.equal(currencySymbol("EUR"), "€");
  assert.equal(currencySymbol("GBP"), "£");
  assert.equal(currencySymbol("AED"), "AED ");
});

test("SQLite schema creates all 7 indexes, user_version=1, and fallback columns", () => {
  const dir = makeTempVault();
  const db = openDb(dir);
  try {
    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='transactions'")
      .all()
      .map((r) => r.name);
    for (const expected of [
      "idx_tx_timestamp",
      "idx_tx_type",
      "idx_tx_source",
      "idx_tx_category",
      "idx_tx_payment",
      "idx_tx_settles",
      "idx_tx_pending",
    ]) {
      assert.ok(indexes.includes(expected), `Missing index ${expected}`);
    }

    const uv = db.prepare("PRAGMA user_version;").get();
    assert.equal(uv.user_version, 1);

    const cols = db
      .prepare("PRAGMA table_info(transactions)")
      .all()
      .map((c) => c.name);
    assert.ok(cols.includes("source_fallback"));
    assert.ok(cols.includes("pm_fallback"));
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("FK-safe upsert survives deleted default cat-food/pm-upi and preserves defaults on edit", () => {
  const dir = makeTempVault();
  const db = openDb(dir);
  try {
    db.prepare("DELETE FROM categories WHERE id = 'cat-food'").run();
    db.prepare("DELETE FROM payment_methods WHERE id = 'pm-upi'").run();

    const tx1 = upsertTransaction(db, {
      timestamp: "2026-05-01T10:00",
      amount: 500,
      txType: "Expense",
      sourceName: "Swiggy",
      categoryId: "cat-groceries",
      paymentMethodId: "pm-debit",
      notes: "Order 1",
    });

    // Editing an older transaction with a one-off category should NOT overwrite Source defaults
    upsertTransaction(db, {
      id: tx1,
      timestamp: "2026-05-01T10:00",
      amount: 500,
      txType: "Expense",
      sourceName: "Swiggy",
      categoryId: "cat-shopping",
      paymentMethodId: "pm-cash",
      notes: "Edited order",
    });

    const src = db
      .prepare("SELECT default_category_id, last_payment_method_id FROM sources WHERE name = 'Swiggy'")
      .get();
    assert.equal(src.default_category_id, "cat-groceries");
    assert.equal(src.last_payment_method_id, "pm-debit");

    // New transaction with no category/pm should still succeed without FK violation
    const tx2 = upsertTransaction(db, {
      timestamp: "2026-05-02T11:00",
      amount: 200,
      txType: "Expense",
      sourceName: "Fresh Merchant",
    });
    assert.ok(tx2.startsWith("tx-"));
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("cardDues chronological floor-at-0 and AutoLog subscription catch-up", () => {
  const dir = makeTempVault();
  const db = openDb(dir);
  try {
    // 1. Over-settlement early should floor at 0 and NOT offset future spend
    upsertTransaction(db, {
      timestamp: "2026-01-05T10:00",
      amount: 1000,
      txType: "Expense",
      sourceName: "Shop A",
      paymentMethodId: "pm-hdfc-cc",
    });
    upsertTransaction(db, {
      timestamp: "2026-01-10T10:00",
      amount: 2500,
      txType: "BillSettlement",
      sourceName: "HDFC Bill",
      paymentMethodId: "pm-upi",
      settlesMethodId: "pm-hdfc-cc",
    });
    upsertTransaction(db, {
      timestamp: "2026-01-15T10:00",
      amount: 750,
      txType: "Expense",
      sourceName: "Shop B",
      paymentMethodId: "pm-hdfc-cc",
    });

    const snap1 = loadSnapshot(db, dir);
    const hdfc = snap1.cardDues.find((d) => d.paymentMethodId === "pm-hdfc-cc");
    assert.equal(hdfc.outstandingDue, 750);

    // 2. AutoLog subscription due yesterday logs automatically and advances next_due_date
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;

    db.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('default_currency', 'USD') ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run();
    upsertTransaction(db, {
      timestamp: "2026-01-01T10:00",
      amount: 15,
      txType: "Expense",
      sourceName: "Spotify",
      categoryId: "cat-subs",
      paymentMethodId: "pm-hdfc-cc",
      createSubscription: {
        frequency: "Monthly",
        nextDueDate: yesterday,
        mode: "AutoLog",
      },
    });

    const logged = processDueAutoSubscriptions(db);
    assert.equal(logged, 1);
    const autoTx = db
      .prepare("SELECT currency, amount FROM transactions WHERE created_by = 'subscription'")
      .get();
    assert.equal(autoTx.currency, "USD");
    assert.equal(autoTx.amount, 15);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("delete_source/delete_payment_method preserve names, mirrors strip token, and full JSON restore round-trips", () => {
  const dir = makeTempVault();
  const prevCfgPath = path.join(
    process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
    "FlowLedger",
    "bootstrap_config.json"
  );
  const prevCfg = fs.existsSync(prevCfgPath)
    ? fs.readFileSync(prevCfgPath, "utf8")
    : null;

  try {
    setStorageFolder(dir);
    let snap = executeSqliteCommand("save_transaction", {
      input: {
        timestamp: "2026-05-01T12:00",
        amount: 420,
        txType: "Expense",
        sourceName: "Local Bakery",
        categoryId: "cat-food",
        paymentMethodId: "pm-cash",
        notes: "=EVIL()",
        createSubscription: {
          frequency: "Monthly",
          nextDueDate: "2099-06-01",
          mode: "RemindConfirm",
        },
      },
    });

    // Write mirrors and verify token is stripped + CSV formula escaped
    writeMirrorsNow(dir);
    const mirrorJson = JSON.parse(
      fs.readFileSync(path.join(dir, "expenses_mirror.json"), "utf8")
    );
    assert.equal(mirrorJson.settings.agentApiToken, "");
    const mirrorCsv = fs.readFileSync(path.join(dir, "expenses_mirror.csv"), "utf8");
    assert.ok(mirrorCsv.includes("'=EVIL()"));

    // Save backup JSON before deleting source & payment method
    const backupJson = JSON.stringify(snap);

    const bakerySrc = snap.sources.find((s) => s.name === "Local Bakery");
    snap = executeSqliteCommand("delete_source", { id: bakerySrc.id });
    assert.equal(snap.transactions[0].sourceName, "Local Bakery");

    snap = executeSqliteCommand("delete_payment_method", { id: "pm-cash" });
    assert.equal(snap.transactions[0].paymentMethodName, "Cash");

    // Full Replace restore brings back source, payment method, and subscription
    const restored = executeSqliteCommand("restore_json_backup", {
      backupJson,
      mode: "replace",
    });
    assert.equal(restored.transactions.length, 1);
    assert.equal(restored.subscriptions.length, 1);
    assert.ok(restored.sources.some((s) => s.name === "Local Bakery"));
    assert.ok(restored.paymentMethods.some((p) => p.id === "pm-cash"));
  } finally {
    if (prevCfg !== null) {
      fs.writeFileSync(prevCfgPath, prevCfg, "utf8");
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("HTTP Agent Bridge enforces Bearer auth, fail-closed token, strict CORS, and safe RPC allowlist", async () => {
  assert.equal(verifyBearerToken({ headers: {} }, ""), false);
  assert.equal(
    verifyBearerToken({ headers: { authorization: "Bearer fl_abc" } }, "fl_abc"),
    true
  );
  assert.equal(
    verifyBearerToken({ headers: { authorization: "Bearer wrong" } }, "fl_abc"),
    false
  );

  const dir = makeTempVault();
  const prevCfgPath = path.join(
    process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
    "FlowLedger",
    "bootstrap_config.json"
  );
  const prevCfg = fs.existsSync(prevCfgPath)
    ? fs.readFileSync(prevCfgPath, "utf8")
    : null;

  const handler = createBridgeRequestHandler();
  try {
    setStorageFolder(dir);
    const status = getAgentBridgeStatus();
    assert.ok(status.token.startsWith("fl_"));
    assert.ok(status.mcpServerPath.endsWith("mcp-server.mjs"));

    // 1. Unauthenticated /api/health returns minimal info only (no token, no storageFolder)
    const healthRes = await invokeHandler(handler, {
      method: "GET",
      url: "/api/health",
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers["access-control-allow-origin"], undefined);
    assert.equal(healthRes.headers["vary"], "Origin");
    const healthJson = healthRes.json();
    assert.equal(healthJson.status.token, undefined);
    assert.equal(healthJson.status.storageFolder, undefined);

    // 1b. Cross-origin preflight is rejected with 403
    const badOpt = await invokeHandler(handler, {
      method: "OPTIONS",
      url: "/api/agent/log",
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(badOpt.status, 403);

    // 2. Unauthenticated /api/context is rejected with 401
    const unauthCtx = await invokeHandler(handler, {
      method: "GET",
      url: "/api/context",
    });
    assert.equal(unauthCtx.status, 401);

    // 3. Authenticated /api/context succeeds and strips agentApiToken
    const authCtx = await invokeHandler(handler, {
      method: "GET",
      url: "/api/context",
      headers: {
        Origin: "http://localhost:1420",
        Authorization: `Bearer ${status.token}`,
      },
    });
    assert.equal(authCtx.status, 200);
    assert.equal(
      authCtx.headers["access-control-allow-origin"],
      "http://localhost:1420"
    );
    const authJson = authCtx.json();
    assert.equal(authJson.data.settings.agentApiToken, "");

    // 4. Dangerous RPC commands are blocked over external HTTP (403)
    const badRpc = await invokeHandler(handler, {
      method: "POST",
      url: "/api/rpc",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${status.token}`,
      },
      body: JSON.stringify({
        cmd: "migrate_storage_folder",
        args: { newFolderPath: dir },
      }),
    });
    assert.equal(badRpc.status, 403);

    // 5. Authenticated /api/agent/log logs transaction with currency-aware audit summary
    const logRes = await invokeHandler(handler, {
      method: "POST",
      url: "/api/agent/log",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${status.token}`,
      },
      body: JSON.stringify({
        agentName: "test-bot",
        transactions: [
          {
            amount: 12.5,
            currency: "USD",
            txType: "Expense",
            sourceName: "Cloud Host",
            paymentMethodName: "UPI",
          },
        ],
      }),
    });
    assert.equal(logRes.status, 200);
    const logJson = logRes.json();
    assert.ok(logJson.message.includes("$12.50"));
  } finally {
    if (prevCfg !== null) {
      fs.writeFileSync(prevCfgPath, prevCfg, "utf8");
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
