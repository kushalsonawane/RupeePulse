import * as SQLite from "expo-sqlite";

let db = null;
let isInitialized = false;
let initPromise = null;

/**
 * Thread-safe singleton for opening SQLite database synchronously.
 * Eliminates concurrent openDatabaseAsync race conditions on Android.
 */
export const getDb = () => {
  if (db) return db;
  try {
    db = SQLite.openDatabaseSync("rupeepulse.db");
    return db;
  } catch (err) {
    console.error("Failed to open SQLite database synchronously:", err);
    throw err;
  }
};

/**
 * Migration & table setup runner
 */
const runMigrations = async (database) => {
  try {
    await database.execAsync("PRAGMA journal_mode = WAL;");
  } catch (_) {}

  // 1. Base transactions table
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      local_id TEXT UNIQUE NOT NULL,
      amount REAL NOT NULL,
      type TEXT NOT NULL DEFAULT 'debit',
      merchant TEXT DEFAULT 'Unknown',
      bank TEXT DEFAULT 'Unknown',
      category TEXT DEFAULT 'others',
      raw_sms TEXT DEFAULT '',
      note TEXT DEFAULT '',
      transaction_date TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 2. Safe individual column additions using PRAGMA table_info to avoid failed SQL executions
  const columnsToAdd = [
    { name: "server_id", type: "TEXT DEFAULT ''" },
    { name: "idempotency_key", type: "TEXT" },
    { name: "fingerprint", type: "TEXT" },
    { name: "reference_number", type: "TEXT DEFAULT ''" },
    { name: "account_last4", type: "TEXT DEFAULT ''" },
    { name: "upi_id", type: "TEXT DEFAULT ''" },
    { name: "currency", type: "TEXT DEFAULT 'INR'" },
    { name: "balance_after", type: "REAL" },
    { name: "source", type: "TEXT DEFAULT 'manual'" },
    { name: "sync_state", type: "TEXT DEFAULT 'pending'" },
    { name: "retry_count", type: "INTEGER DEFAULT 0" },
    { name: "last_sync_error", type: "TEXT DEFAULT ''" },
    { name: "user_edited", type: "INTEGER DEFAULT 0" },
    { name: "review_required", type: "INTEGER DEFAULT 0" },
    { name: "confidence", type: "TEXT DEFAULT 'high'" },
    { name: "parser_version", type: "TEXT DEFAULT '2.0.0'" },
  ];

  try {
    const tableInfo = await database.getAllAsync("PRAGMA table_info(transactions);");
    const existingCols = new Set(tableInfo.map((c) => c.name));
    for (const item of columnsToAdd) {
      if (!existingCols.has(item.name)) {
        await database.execAsync(`ALTER TABLE transactions ADD COLUMN ${item.name} ${item.type};`);
      }
    }
  } catch (err) {
    console.log("Column check/migration error:", err);
  }

  // 3. Populate default idempotency_key for any existing legacy rows
  try {
    await database.execAsync(
      "UPDATE transactions SET idempotency_key = local_id WHERE idempotency_key IS NULL OR idempotency_key = '';"
    );
  } catch (_) {}

  // 4. Create indexes now that columns definitely exist
  try {
    await database.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_txn_date ON transactions (transaction_date);
      CREATE INDEX IF NOT EXISTS idx_txn_sync ON transactions (sync_state);
      CREATE INDEX IF NOT EXISTS idx_txn_fingerprint ON transactions (fingerprint);
    `);
  } catch (_) {}

  // 5. Unrecognized SMS table
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS unrecognized_sms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id TEXT UNIQUE,
      sender TEXT,
      body TEXT,
      amount REAL,
      reason TEXT,
      confidence TEXT DEFAULT 'low',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 6. Detection health stats table
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS detection_stats (
      id INTEGER PRIMARY KEY,
      last_received_event TEXT DEFAULT '',
      last_parsed_id TEXT DEFAULT '',
      last_parsed_summary TEXT DEFAULT '',
      ignored_count INTEGER DEFAULT 0,
      duplicate_count INTEGER DEFAULT 0,
      pending_review_count INTEGER DEFAULT 0,
      auto_process_enabled INTEGER DEFAULT 1
    );
    INSERT OR IGNORE INTO detection_stats (id, auto_process_enabled) VALUES (1, 1);
  `);

  // 7. API settings table
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS api_settings (
      id INTEGER PRIMARY KEY,
      active_env TEXT DEFAULT 'production',
      custom_url TEXT DEFAULT '',
      lan_ip TEXT DEFAULT '192.168.1.100',
      lan_port TEXT DEFAULT '5000'
    );
    INSERT OR IGNORE INTO api_settings (id, active_env) VALUES (1, 'production');
  `);

  // 8. User session table
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS user_session (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      name TEXT,
      email TEXT,
      token TEXT,
      budgets TEXT
    );
  `);

  // 9. Fixed expenses table
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS fixed_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      due_date INTEGER NOT NULL,
      last_paid_month TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1
    );
  `);

  // 10. Splits table
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS splits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      friend_name TEXT NOT NULL,
      type TEXT NOT NULL,
      share_amount REAL NOT NULL,
      settled INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 11. Custom rules table
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS custom_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keyword TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL
    );
  `);
};

/**
 * Ensure database is initialized before executing any query.
 */
export const ensureDBReady = async () => {
  if (isInitialized && db) return db;
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const database = getDb();
        await runMigrations(database);
        isInitialized = true;
        return database;
      } catch (err) {
        initPromise = null;
        console.error("Critical error initializing database:", err);
        throw err;
      }
    })();
  }
  return initPromise;
};

/**
 * Public initialize call (for App.js)
 */
export const initDB = async () => {
  return await ensureDBReady();
};

/**
 * Generate a unique local ID
 */
export const generateLocalId = () => {
  return `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

/**
 * Check if a transaction with the given fingerprint or reference already exists
 */
export const findDuplicateTransaction = async (fingerprint, referenceNumber) => {
  if (!fingerprint && !referenceNumber) return null;
  const database = await ensureDBReady();

  try {
    if (referenceNumber && referenceNumber.length >= 6) {
      const rowByRef = await database.getFirstAsync(
        "SELECT * FROM transactions WHERE reference_number = ? LIMIT 1",
        [referenceNumber]
      );
      if (rowByRef) return rowByRef;
    }

    if (fingerprint) {
      const rowByFp = await database.getFirstAsync(
        "SELECT * FROM transactions WHERE fingerprint = ? LIMIT 1",
        [fingerprint]
      );
      if (rowByFp) return rowByFp;
    }
  } catch (_) {}

  return null;
};

/**
 * Insert a new transaction into local DB
 */
export const insertTransaction = async (txn) => {
  const database = await ensureDBReady();
  const localId = txn.localId || txn.local_id || generateLocalId();
  const date = txn.transactionDate || txn.transaction_date || new Date().toISOString();
  const idempotencyKey = txn.idempotencyKey || txn.idempotency_key || `key_${localId}`;
  const fingerprint = txn.fingerprint || null;

  // Deduplication check
  if (fingerprint || txn.referenceNumber || txn.reference_number) {
    const duplicate = await findDuplicateTransaction(
      fingerprint,
      txn.referenceNumber || txn.reference_number
    );
    if (duplicate) {
      return { ...duplicate, isDuplicate: true };
    }
  }

  await database.runAsync(
    `INSERT INTO transactions 
     (local_id, server_id, idempotency_key, fingerprint, reference_number,
      account_last4, upi_id, amount, currency, type, merchant, bank, category,
      balance_after, source, raw_sms, note, transaction_date, sync_state,
      retry_count, last_sync_error, user_edited, review_required, confidence, parser_version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      localId,
      txn.serverId || txn.server_id || "",
      idempotencyKey,
      fingerprint,
      txn.referenceNumber || txn.reference_number || "",
      txn.accountLast4 || txn.account_last4 || "",
      txn.upiId || txn.upi_id || "",
      Number(txn.amount),
      txn.currency || "INR",
      txn.type || "debit",
      txn.merchant || "Unknown",
      txn.bank || "Unknown",
      txn.category || "others",
      txn.balanceAfter !== undefined ? txn.balanceAfter : (txn.balance_after !== undefined ? txn.balance_after : null),
      txn.source || "manual",
      txn.rawSms || txn.raw_sms || "",
      txn.note || "",
      date,
      txn.syncState || txn.sync_state || "pending",
      0,
      "",
      txn.userEdited || txn.user_edited ? 1 : 0,
      txn.reviewRequired || txn.review_required ? 1 : 0,
      txn.confidence || "high",
      txn.parserVersion || txn.parser_version || "2.0.0",
    ]
  );

  return {
    ...txn,
    local_id: localId,
    idempotency_key: idempotencyKey,
    transaction_date: date,
    sync_state: "pending",
    isDuplicate: false,
  };
};

/**
 * Update an existing transaction (preserves user edits)
 */
export const updateTransaction = async (localId, updates) => {
  const database = await ensureDBReady();
  const fields = [];
  const values = [];

  if (updates.amount !== undefined) {
    fields.push("amount = ?");
    values.push(Number(updates.amount));
  }
  if (updates.type !== undefined) {
    fields.push("type = ?");
    values.push(updates.type);
  }
  if (updates.merchant !== undefined) {
    fields.push("merchant = ?");
    values.push(updates.merchant);
  }
  if (updates.bank !== undefined) {
    fields.push("bank = ?");
    values.push(updates.bank);
  }
  if (updates.category !== undefined) {
    fields.push("category = ?");
    values.push(updates.category);
  }
  if (updates.note !== undefined) {
    fields.push("note = ?");
    values.push(updates.note);
  }
  if (updates.transactionDate !== undefined || updates.transaction_date !== undefined) {
    fields.push("transaction_date = ?");
    values.push(updates.transactionDate || updates.transaction_date);
  }

  fields.push("user_edited = 1");
  fields.push("review_required = 0");
  fields.push("sync_state = 'pending'");

  values.push(localId);

  await database.runAsync(
    `UPDATE transactions SET ${fields.join(", ")} WHERE local_id = ?`,
    values
  );
};

/**
 * Delete transaction locally
 */
export const deleteTransaction = async (localId) => {
  const database = await ensureDBReady();
  await database.runAsync("DELETE FROM transactions WHERE local_id = ?", [localId]);
};

/**
 * Get all transactions with flexible filtering
 */
export const getTransactions = async (filters = {}) => {
  const database = await ensureDBReady();
  const {
    category,
    type,
    source,
    reviewRequired,
    search,
    month,
    year,
    limit = 100,
    offset = 0,
  } = filters;

  let query = "SELECT * FROM transactions WHERE 1=1";
  const params = [];

  if (category && category !== "all") {
    query += " AND category = ?";
    params.push(category);
  }
  if (type && type !== "all") {
    query += " AND type = ?";
    params.push(type);
  }
  if (source && source !== "all") {
    query += " AND source = ?";
    params.push(source);
  }
  if (reviewRequired !== undefined) {
    query += " AND review_required = ?";
    params.push(reviewRequired ? 1 : 0);
  }
  if (search && search.trim()) {
    const s = `%${search.trim().toLowerCase()}%`;
    query += " AND (LOWER(merchant) LIKE ? OR LOWER(bank) LIKE ? OR LOWER(note) LIKE ? OR reference_number LIKE ?)";
    params.push(s, s, s, s);
  }
  if (month && year) {
    query += " AND strftime('%m', transaction_date) = ? AND strftime('%Y', transaction_date) = ?";
    params.push(String(month).padStart(2, "0"), String(year));
  }

  query += " ORDER BY transaction_date DESC, id DESC LIMIT ? OFFSET ?";
  params.push(limit, offset);

  try {
    return await database.getAllAsync(query, params);
  } catch (err) {
    console.log("getTransactions query error:", err);
    return [];
  }
};

/**
 * Get unsynced transactions for sync queue
 */
export const getUnsyncedTransactions = async (limit = 50) => {
  const database = await ensureDBReady();
  try {
    return await database.getAllAsync(
      "SELECT * FROM transactions WHERE sync_state != 'synced' ORDER BY transaction_date ASC LIMIT ?",
      [limit]
    );
  } catch (err) {
    console.log("getUnsyncedTransactions error:", err);
    return [];
  }
};

/**
 * Get pending and failed sync counts
 */
export const getSyncCounts = async () => {
  const database = await ensureDBReady();
  const counts = { synced: 0, pending: 0, failed: 0 };
  try {
    const rows = await database.getAllAsync(
      "SELECT sync_state, COUNT(*) as count FROM transactions GROUP BY sync_state"
    );
    rows.forEach((r) => {
      if (counts[r.sync_state] !== undefined) {
        counts[r.sync_state] = r.count;
      }
    });
  } catch (err) {
    console.log("getSyncCounts error:", err);
  }
  return counts;
};

/**
 * Mark transactions as synced with their cloud server IDs
 */
export const markTransactionsSynced = async (syncedItems) => {
  if (!syncedItems || syncedItems.length === 0) return;
  const database = await ensureDBReady();

  for (const item of syncedItems) {
    try {
      await database.runAsync(
        "UPDATE transactions SET sync_state = 'synced', server_id = ?, last_sync_error = '', retry_count = 0 WHERE local_id = ?",
        [item.serverId || "", item.localId]
      );
    } catch (_) {}
  }
};

/**
 * Record a sync failure on a transaction
 */
export const recordSyncFailure = async (localId, errorMsg) => {
  const database = await ensureDBReady();
  try {
    await database.runAsync(
      "UPDATE transactions SET sync_state = 'failed', retry_count = retry_count + 1, last_sync_error = ? WHERE local_id = ?",
      [errorMsg || "Network error", localId]
    );
  } catch (_) {}
};

/**
 * Monthly spending summary
 */
export const getMonthlySummaryLocal = async (month, year) => {
  const database = await ensureDBReady();
  const m = String(month).padStart(2, "0");
  const y = String(year);

  const summary = {
    food: 0, travel: 0, bills: 0,
    shopping: 0, entertainment: 0, others: 0,
  };
  let totalSpent = 0;
  let totalIncome = 0;

  try {
    const debitRows = await database.getAllAsync(
      `SELECT category, SUM(amount) as total, COUNT(*) as count
       FROM transactions
       WHERE type IN ('debit', 'cash_withdrawal', 'bill_payment')
         AND strftime('%m', transaction_date) = ?
         AND strftime('%Y', transaction_date) = ?
       GROUP BY category`,
      [m, y]
    );

    const incomeRow = await database.getFirstAsync(
      `SELECT SUM(amount) as total
       FROM transactions
       WHERE type IN ('credit', 'refund')
         AND strftime('%m', transaction_date) = ?
         AND strftime('%Y', transaction_date) = ?`,
      [m, y]
    );

    debitRows.forEach((row) => {
      if (summary[row.category] !== undefined) {
        summary[row.category] = row.total;
      } else {
        summary.others += row.total;
      }
      totalSpent += row.total;
    });

    totalIncome = incomeRow?.total || 0;
  } catch (err) {
    console.log("getMonthlySummaryLocal error:", err);
  }

  return {
    summary,
    totalSpent,
    totalIncome,
    netBalance: totalIncome - totalSpent,
  };
};

/**
 * Total balance calculation (sum of credits minus sum of debits)
 */
export const getTotalBalanceLocal = async () => {
  const database = await ensureDBReady();
  try {
    const row = await database.getFirstAsync(`
      SELECT
        SUM(CASE WHEN type IN ('credit', 'refund') THEN amount ELSE 0 END) as credits,
        SUM(CASE WHEN type IN ('debit', 'cash_withdrawal', 'bill_payment') THEN amount ELSE 0 END) as debits
      FROM transactions
    `);

    const credits = row?.credits || 0;
    const debits = row?.debits || 0;
    return credits - debits;
  } catch (err) {
    console.log("getTotalBalanceLocal error:", err);
    return 0;
  }
};

// ─── Unrecognized SMS Storage ───────────────────────────────────────────
export const insertUnrecognizedSms = async (msg) => {
  const database = await ensureDBReady();
  await database.runAsync(
    `INSERT OR IGNORE INTO unrecognized_sms (message_id, sender, body, amount, reason, confidence)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      msg.messageId,
      msg.sender,
      msg.body,
      msg.amount || null,
      msg.reason || "LOW_CONFIDENCE",
      msg.confidence || "low",
    ]
  );
};

export const getUnrecognizedMessages = async () => {
  const database = await ensureDBReady();
  try {
    return await database.getAllAsync("SELECT * FROM unrecognized_sms ORDER BY id DESC LIMIT 50");
  } catch (err) {
    console.log("getUnrecognizedMessages error:", err);
    return [];
  }
};

export const deleteUnrecognizedMessage = async (id) => {
  const database = await ensureDBReady();
  try {
    await database.runAsync("DELETE FROM unrecognized_sms WHERE id = ?", [id]);
  } catch (_) {}
};

// ─── Detection Stats & Health ──────────────────────────────────────────
export const getDetectionStats = async () => {
  const database = await ensureDBReady();
  try {
    const row = await database.getFirstAsync("SELECT * FROM detection_stats WHERE id = 1");
    if (row) return row;
  } catch (_) {}

  return {
    last_received_event: "",
    last_parsed_id: "",
    last_parsed_summary: "",
    ignored_count: 0,
    duplicate_count: 0,
    pending_review_count: 0,
    auto_process_enabled: 1,
  };
};

export const updateDetectionStats = async (updates) => {
  const database = await ensureDBReady();
  const fields = [];
  const values = [];

  for (const [k, v] of Object.entries(updates)) {
    fields.push(`${k} = ?`);
    values.push(v);
  }

  if (fields.length > 0) {
    values.push(1);
    await database.runAsync(
      `UPDATE detection_stats SET ${fields.join(", ")} WHERE id = ?`,
      values
    );
  }
};

export const incrementDetectionStat = async (statName, delta = 1) => {
  const database = await ensureDBReady();
  try {
    await database.runAsync(
      `UPDATE detection_stats SET ${statName} = ${statName} + ? WHERE id = 1`,
      [delta]
    );
  } catch (_) {}
};

// ─── API Settings (Environment & Base URL) ─────────────────────────────
export const getApiSettings = async () => {
  const database = await ensureDBReady();
  try {
    const row = await database.getFirstAsync("SELECT * FROM api_settings WHERE id = 1");
    if (row) return row;
  } catch (_) {}

  return {
    active_env: "production",
    custom_url: "",
    lan_ip: "192.168.1.100",
    lan_port: "5000",
  };
};

export const saveApiSettings = async (settings) => {
  const database = await ensureDBReady();
  await database.runAsync(
    `UPDATE api_settings SET
      active_env = ?,
      custom_url = ?,
      lan_ip = ?,
      lan_port = ?
     WHERE id = 1`,
    [
      settings.active_env || "production",
      settings.custom_url || "",
      settings.lan_ip || "192.168.1.100",
      settings.lan_port || "5000",
    ]
  );
};

// ─── User Session ──────────────────────────────────────────────────────
export const saveUserSession = async (user) => {
  const database = await ensureDBReady();
  await database.runAsync("DELETE FROM user_session");
  await database.runAsync(
    "INSERT INTO user_session (user_id, name, email, token, budgets) VALUES (?, ?, ?, ?, ?)",
    [user._id, user.name, user.email, user.token, JSON.stringify(user.budgets || {})]
  );
};

export const loadUserSession = async () => {
  const database = await ensureDBReady();
  try {
    const row = await database.getFirstAsync("SELECT * FROM user_session LIMIT 1");
    if (!row) return null;
    return {
      _id: row.user_id,
      name: row.name,
      email: row.email,
      token: row.token,
      budgets: JSON.parse(row.budgets || "{}"),
    };
  } catch (_) {
    return null;
  }
};

export const clearUserSession = async () => {
  const database = await ensureDBReady();
  try {
    await database.runAsync("DELETE FROM user_session");
  } catch (_) {}
};

// Wipes all local user data on logout so a new login starts fresh
export const clearAllLocalData = async () => {
  const database = await ensureDBReady();
  try {
    await database.execAsync(`
      DELETE FROM user_session;
      DELETE FROM transactions;
      DELETE FROM unrecognized_sms;
      DELETE FROM detection_stats;
      DELETE FROM fixed_expenses;
      DELETE FROM splits;
      INSERT OR IGNORE INTO detection_stats (id, auto_process_enabled) VALUES (1, 1);
    `);
  } catch (e) {
    console.log("clearAllLocalData error:", e);
  }
};


// ─── Fixed Expenses / EMIs ─────────────────────────────────────────────
export const insertFixedExpense = async (expense) => {
  const database = await ensureDBReady();
  await database.runAsync(
    `INSERT INTO fixed_expenses (name, amount, category, due_date, last_paid_month)
     VALUES (?, ?, ?, ?, '')`,
    [expense.name, expense.amount, expense.category, expense.due_date]
  );
};

export const getFixedExpenses = async () => {
  const database = await ensureDBReady();
  try {
    return await database.getAllAsync("SELECT * FROM fixed_expenses WHERE is_active = 1 ORDER BY due_date ASC");
  } catch (err) {
    console.log("getFixedExpenses error:", err);
    return [];
  }
};

export const markFixedExpensePaid = async (id, monthStr) => {
  const database = await ensureDBReady();
  try {
    await database.runAsync(
      "UPDATE fixed_expenses SET last_paid_month = ? WHERE id = ?",
      [monthStr, id]
    );
  } catch (_) {}
};

export const deleteFixedExpense = async (id) => {
  const database = await ensureDBReady();
  try {
    await database.runAsync("UPDATE fixed_expenses SET is_active = 0 WHERE id = ?", [id]);
  } catch (_) {}
};

// ─── Splitwise ─────────────────────────────────────────────────────────
export const insertSplit = async (split) => {
  const database = await ensureDBReady();
  await database.runAsync(
    `INSERT INTO splits (description, amount, friend_name, type, share_amount, settled)
     VALUES (?, ?, ?, ?, ?, 0)`,
    [split.description, split.amount, split.friend_name, split.type, split.share_amount]
  );
};

export const getSplits = async () => {
  const database = await ensureDBReady();
  try {
    return await database.getAllAsync("SELECT * FROM splits ORDER BY created_at DESC");
  } catch (err) {
    console.log("getSplits error:", err);
    return [];
  }
};

export const settleSplit = async (id) => {
  const database = await ensureDBReady();
  try {
    await database.runAsync("UPDATE splits SET settled = 1 WHERE id = ?", [id]);
  } catch (_) {}
};

// ─── Custom Rules ──────────────────────────────────────────────────────
export const insertCustomRule = async (keyword, category) => {
  const database = await ensureDBReady();
  await database.runAsync(
    "INSERT OR REPLACE INTO custom_rules (keyword, category) VALUES (?, ?)",
    [keyword.toLowerCase().trim(), category]
  );
};

export const getCustomRules = async () => {
  const database = await ensureDBReady();
  try {
    return await database.getAllAsync("SELECT * FROM custom_rules ORDER BY keyword ASC");
  } catch (err) {
    console.log("getCustomRules error:", err);
    return [];
  }
};

export const deleteCustomRule = async (id) => {
  const database = await ensureDBReady();
  try {
    await database.runAsync("DELETE FROM custom_rules WHERE id = ?", [id]);
  } catch (_) {}
};
