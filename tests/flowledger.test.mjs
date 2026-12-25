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
import {
  extractPlainNoteAndLinks,
  findMarkdownLinkAtSelection,
  isSafeLinkUrl,
  normalizePastedUrl,
  parseInlineMarkdown,
  pasteUrlOntoSelection,
  replaceMarkdownLink,
  unlinkMarkdownLink,
  wrapMarkdownSelection,
} from "../src/utils/markdown.ts";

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
      sourceName: "City Bistro",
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
      sourceName: "City Bistro",
      categoryId: "cat-shopping",
      paymentMethodId: "pm-cash",
      notes: "Edited order",
    });

    const src = db
      .prepare("SELECT default_category_id, last_payment_method_id FROM sources WHERE name = 'City Bistro'")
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
      paymentMethodId: "pm-cc-generic",
    });
    upsertTransaction(db, {
      timestamp: "2026-01-10T10:00",
      amount: 2500,
      txType: "BillSettlement",
      sourceName: "Credit Card Bill",
      paymentMethodId: "pm-upi",
      settlesMethodId: "pm-cc-generic",
    });
    upsertTransaction(db, {
      timestamp: "2026-01-15T10:00",
      amount: 750,
      txType: "Expense",
      sourceName: "Shop B",
      paymentMethodId: "pm-cc-generic",
    });

    const snap1 = loadSnapshot(db, dir);
    const cc = snap1.cardDues.find((d) => d.paymentMethodId === "pm-cc-generic");
    assert.equal(cc.outstandingDue, 750);
    assert.equal(
      snap1.paymentMethods.some(
        (p) => p.id === "pm-hdfc-cc" || p.id === "pm-amazon-pl"
      ),
      false
    );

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
      sourceName: "Streaming Plan",
      categoryId: "cat-subs",
      paymentMethodId: "pm-cc-generic",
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
    for (const blockedCmd of [
      "migrate_storage_folder",
      "switch_storage_folder",
      "create_vault_backup",
      "restore_vault_backup",
      "save_export_file",
    ]) {
      const badRpc = await invokeHandler(handler, {
        method: "POST",
        url: "/api/rpc",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${status.token}`,
        },
        body: JSON.stringify({
          cmd: blockedCmd,
          args: { newFolderPath: dir },
        }),
      });
      assert.equal(badRpc.status, 403, `Expected 403 for ${blockedCmd}`);
    }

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

test("switch_storage_folder never migrates or overwrites: empty folder starts fresh and existing folder loads its own data", () => {
  const vaultA = makeTempVault();
  const vaultEmpty = makeTempVault();
  const vaultB = makeTempVault();
  const prevCfgPath = path.join(
    process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
    "FlowLedger",
    "bootstrap_config.json"
  );
  const prevCfg = fs.existsSync(prevCfgPath)
    ? fs.readFileSync(prevCfgPath, "utf8")
    : null;

  try {
    // Seed Vault B independently with its own transaction
    const dbB = openDb(vaultB);
    try {
      upsertTransaction(dbB, {
        timestamp: "2026-06-10T14:30",
        amount: 9999,
        txType: "Income",
        sourceName: "Vault B Client",
        categoryId: "cat-salary",
        paymentMethodId: "pm-bank",
        notes: "Belongs strictly to Vault B",
      });
    } finally {
      dbB.close();
    }

    // Start in Vault A and add Vault A transaction
    setStorageFolder(vaultA);
    executeSqliteCommand("save_transaction", {
      input: {
        timestamp: "2026-06-01T09:15",
        amount: 250,
        txType: "Expense",
        sourceName: "Vault A Coffee",
        categoryId: "cat-food",
        paymentMethodId: "pm-upi",
        notes: "Belongs strictly to Vault A",
      },
    });

    // Switch to empty folder -> must start completely empty (0 transactions) and keep Vault A intact
    const emptySnap = executeSqliteCommand("switch_storage_folder", {
      newFolderPath: vaultEmpty,
    });
    assert.equal(emptySnap.transactions.length, 0);
    assert.equal(path.resolve(emptySnap.settings.storageFolder), path.resolve(vaultEmpty));

    // Switch to existing Vault B -> must load Vault B's data without overwriting it
    const snapB = executeSqliteCommand("switch_storage_folder", {
      newFolderPath: vaultB,
    });
    assert.equal(snapB.transactions.length, 1);
    assert.equal(snapB.transactions[0].sourceName, "Vault B Client");
    assert.equal(snapB.transactions[0].amount, 9999);

    // Switch back to Vault A -> Vault A still has its original data untouched
    const snapA = executeSqliteCommand("switch_storage_folder", {
      newFolderPath: vaultA,
    });
    assert.equal(snapA.transactions.length, 1);
    assert.equal(snapA.transactions[0].sourceName, "Vault A Coffee");
    assert.equal(snapA.transactions[0].amount, 250);
  } finally {
    if (prevCfg !== null) {
      fs.writeFileSync(prevCfgPath, prevCfg, "utf8");
    }
    fs.rmSync(vaultA, { recursive: true, force: true });
    fs.rmSync(vaultEmpty, { recursive: true, force: true });
    fs.rmSync(vaultB, { recursive: true, force: true });
  }
});

test("create_vault_backup and restore_vault_backup preserve 100% of data across folder, .db, and .json formats", () => {
  const activeVault = makeTempVault();
  const backupRoot = makeTempVault();
  const restoreTarget = makeTempVault();
  const prevCfgPath = path.join(
    process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
    "FlowLedger",
    "bootstrap_config.json"
  );
  const prevCfg = fs.existsSync(prevCfgPath)
    ? fs.readFileSync(prevCfgPath, "utf8")
    : null;

  try {
    setStorageFolder(activeVault);
    executeSqliteCommand("save_category", {
      id: "cat-custom-ai",
      name: "AI Tools",
      kind: "Expense",
      color: "#10b981",
      icon: "Tag",
      monthlyBudget: 3500,
    });
    executeSqliteCommand("save_payment_method", {
      id: "pm-custom-amex",
      name: "Amex Platinum",
      methodGroup: "CreditCard",
      isActive: true,
    });
    executeSqliteCommand("batch_save_transactions", {
      agentName: "antigravity",
      items: [
        {
          id: "tx-full-1",
          timestamp: "2026-07-01T18:45",
          amount: 1800,
          rawExpression: "900 * 2",
          currency: "INR",
          txType: "Expense",
          sourceName: "Claude Pro",
          categoryId: "cat-custom-ai",
          paymentMethodId: "pm-custom-amex",
          notes: "Monthly AI plan",
          createSubscription: {
            frequency: "Monthly",
            nextDueDate: "2099-08-01",
            mode: "RemindConfirm",
          },
        },
        {
          id: "tx-full-2",
          timestamp: "2026-07-02T11:20",
          amount: 500,
          currency: "INR",
          txType: "Expense",
          sourceName: "One-Off Cafe",
          categoryId: "cat-food",
          paymentMethodId: "pm-upi",
          notes: "Will delete source to verify fallback",
        },
      ],
    });
    const currentSnap = executeSqliteCommand("get_app_snapshot", {});
    const cafeSrc = currentSnap.sources.find((s) => s.name === "One-Off Cafe");
    executeSqliteCommand("delete_source", { id: cafeSrc.id });
    executeSqliteCommand("update_settings", {
      settings: {
        ...currentSnap.settings,
        defaultCurrency: "USD",
        overallMonthlyBudget: 42000,
      },
    });

    // 1. Create all 3 backup formats
    const folderBackupPath = executeSqliteCommand("create_vault_backup", {
      format: "folder",
      targetPath: backupRoot,
    });
    assert.ok(fs.existsSync(path.join(folderBackupPath, "expenses.db")));
    assert.ok(fs.existsSync(path.join(folderBackupPath, "expenses_mirror.json")));
    assert.ok(fs.existsSync(path.join(folderBackupPath, "expenses_mirror.csv")));

    const dbBackupPath = executeSqliteCommand("create_vault_backup", {
      format: "db",
      targetPath: path.join(backupRoot, "standalone_backup.db"),
    });
    assert.ok(fs.existsSync(dbBackupPath));

    const jsonBackupPath = executeSqliteCommand("create_vault_backup", {
      format: "json",
      targetPath: path.join(backupRoot, "full_backup.json"),
    });
    assert.ok(fs.existsSync(jsonBackupPath));

    // Switch to a brand-new empty vault to test each restore format cleanly
    executeSqliteCommand("switch_storage_folder", {
      newFolderPath: restoreTarget,
    });
    assert.equal(executeSqliteCommand("get_app_snapshot", {}).transactions.length, 0);

    // 2. Restore from Full Vault Folder (replace)
    const fromFolder = executeSqliteCommand("restore_vault_backup", {
      sourcePath: folderBackupPath,
      sourceKind: "folder",
      mode: "replace",
    });
    assert.equal(fromFolder.transactions.length, 2);
    assert.equal(fromFolder.subscriptions.length, 1);
    assert.equal(fromFolder.auditLog.length, 1);
    assert.equal(fromFolder.settings.defaultCurrency, "USD");
    assert.equal(fromFolder.settings.overallMonthlyBudget, 42000);
    assert.ok(fromFolder.categories.some((c) => c.id === "cat-custom-ai"));
    assert.ok(fromFolder.paymentMethods.some((p) => p.id === "pm-custom-amex"));
    assert.equal(
      fromFolder.transactions.find((t) => t.id === "tx-full-2").sourceName,
      "One-Off Cafe"
    );

    // 3. Add a local transaction, then Merge restore from .db -> keeps local + backup entries
    executeSqliteCommand("save_transaction", {
      input: {
        id: "tx-local-only",
        timestamp: "2026-07-03T15:00",
        amount: 333,
        txType: "Expense",
        sourceName: "Local Only Shop",
        categoryId: "cat-food",
        paymentMethodId: "pm-upi",
      },
    });
    const mergedDb = executeSqliteCommand("restore_vault_backup", {
      sourcePath: dbBackupPath,
      sourceKind: "file",
      mode: "merge",
    });
    assert.equal(mergedDb.transactions.length, 3);
    assert.ok(mergedDb.transactions.some((t) => t.id === "tx-local-only"));
    assert.ok(mergedDb.transactions.some((t) => t.id === "tx-full-1"));

    // 4. Replace restore from .json -> preserves 100% of data including deleted-source fallback without resurrecting deleted source
    const fromJson = executeSqliteCommand("restore_vault_backup", {
      sourcePath: jsonBackupPath,
      sourceKind: "file",
      mode: "replace",
    });
    assert.equal(fromJson.transactions.length, 2);
    assert.equal(fromJson.subscriptions.length, 1);
    assert.equal(fromJson.auditLog.length, 1);
    assert.equal(fromJson.settings.defaultCurrency, "USD");
    assert.equal(fromJson.settings.overallMonthlyBudget, 42000);
    assert.equal(
      fromJson.transactions.find((t) => t.id === "tx-full-2").sourceName,
      "One-Off Cafe"
    );
    assert.ok(!fromJson.sources.some((s) => s.name === "One-Off Cafe"));

    // 5. Verify save_export_file writes allowed extensions and rejects dangerous extensions
    const csvOut = path.join(backupRoot, "report.csv");
    executeSqliteCommand("save_export_file", {
      filePath: csvOut,
      contentBase64: Buffer.from("a,b\n1,2\n", "utf8").toString("base64"),
    });
    assert.equal(fs.readFileSync(csvOut, "utf8"), "a,b\n1,2\n");
    assert.throws(() =>
      executeSqliteCommand("save_export_file", {
        filePath: path.join(backupRoot, "evil.exe"),
        contentBase64: Buffer.from("MZ", "utf8").toString("base64"),
      })
    );
  } finally {
    if (prevCfg !== null) {
      fs.writeFileSync(prevCfgPath, prevCfg, "utf8");
    }
    fs.rmSync(activeVault, { recursive: true, force: true });
    fs.rmSync(backupRoot, { recursive: true, force: true });
    fs.rmSync(restoreTarget, { recursive: true, force: true });
  }
});

test("new vaults seed generic payment methods while existing vaults retain custom/legacy cards untouched", () => {
  const dir = makeTempVault();
  try {
    const db1 = openDb(dir);
    try {
      const snapNew = loadSnapshot(db1, dir);
      const ids = snapNew.paymentMethods.map((p) => p.id);
      assert.ok(ids.includes("pm-upi"));
      assert.ok(ids.includes("pm-cc-generic"));
      assert.ok(ids.includes("pm-pl-generic"));
      assert.ok(!ids.includes("pm-hdfc-cc"));
      assert.ok(!ids.includes("pm-amazon-pl"));

      // Simulate an existing user vault with a custom bank card
      db1
        .prepare(
          "INSERT INTO payment_methods (id, name, method_group, is_active) VALUES ('pm-user-bank', 'My Custom Bank Card', 'CreditCard', 1)"
        )
        .run();
    } finally {
      db1.close();
    }

    // Reopening the vault must never overwrite or drop the user's existing payment methods
    const db2 = openDb(dir);
    try {
      const snapExisting = loadSnapshot(db2, dir);
      assert.ok(
        snapExisting.paymentMethods.some(
          (p) => p.id === "pm-user-bank" && p.name === "My Custom Bank Card"
        )
      );
    } finally {
      db2.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("markdown description helpers support bold toggle, paste-URL-onto-selection, link edit/unlink, and protocol safety", () => {
  // Bold wrap & unwrap toggle
  const wrapped = wrapMarkdownSelection("Dinner receipt", 0, 6, "**", "**", "bold");
  assert.equal(wrapped.nextValue, "**Dinner** receipt");
  const unwrapped = wrapMarkdownSelection(
    wrapped.nextValue,
    wrapped.nextStart,
    wrapped.nextEnd,
    "**",
    "**",
    "bold"
  );
  assert.equal(unwrapped.nextValue, "Dinner receipt");

  // Paste URL onto selected text turns selection into markdown hyperlink
  const pasted = pasteUrlOntoSelection(
    "View invoice here",
    5,
    12,
    "https://example.com/inv/42"
  );
  assert.equal(pasted.handled, true);
  assert.equal(pasted.nextValue, "View [invoice](https://example.com/inv/42) here");

  // Reject unsafe protocols
  assert.equal(isSafeLinkUrl("javascript:alert(1)"), false);
  assert.equal(isSafeLinkUrl("https://example.com"), true);
  assert.equal(normalizePastedUrl("www.example.com/receipt"), "https://www.example.com/receipt");

  // Find, edit, and unlink existing attached link
  const found = findMarkdownLinkAtSelection(pasted.nextValue, 8, 12);
  assert.ok(found);
  assert.equal(found.label, "invoice");
  assert.equal(found.url, "https://example.com/inv/42");

  const edited = replaceMarkdownLink(
    pasted.nextValue,
    found.start,
    found.end,
    "Invoice #42",
    "https://example.com/inv/42?v=2"
  );
  assert.equal(
    edited.nextValue,
    "View [Invoice #42](https://example.com/inv/42?v=2) here"
  );

  const foundEdited = findMarkdownLinkAtSelection(edited.nextValue, 10, 10);
  assert.ok(foundEdited);
  const unlinked = unlinkMarkdownLink(edited.nextValue, foundEdited);
  assert.equal(unlinked.nextValue, "View Invoice #42 here");

  // Parse inline tokens cleanly
  const tokens = parseInlineMarkdown(
    "**Bold** *italic* ~~old~~ `code` [link](https://example.com)"
  );
  assert.deepEqual(
    tokens.map((t) => t.type),
    ["bold", "text", "italic", "text", "strike", "text", "code", "text", "link"]
  );

  // Extract clean plain text and separated attachment links for CSV/XLSX/PDF exports
  const extracted = extractPlainNoteAndLinks(
    "**Dinner** with team · [Receipt PDF](https://example.com/r/1) https://example.com/split"
  );
  assert.equal(extracted.plainText, "Dinner with team · Receipt PDF");
  assert.deepEqual(extracted.links, [
    { label: "Receipt PDF", url: "https://example.com/r/1" },
    { label: "example.com/split", url: "https://example.com/split" },
  ]);
});
