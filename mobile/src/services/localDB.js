import * as SQLite from "expo-sqlite";

let db = null;

/**
 * Open (or create) the local SQLite database.
 */
const getDb = async () => {
  if (!db) {
    db = await SQLite.openDatabaseAsync("rupeepulse.db");
  }
  return db;
};

/**
 * Initialize the database — creates tables if they don't exist.
 */
export const initDB = async () => {
  const database = await getDb();
  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    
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
      synced INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE TABLE IF NOT EXISTS user_session (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      name TEXT,
      email TEXT,
      token TEXT,
      budgets TEXT
    );
    
    CREATE TABLE IF NOT EXISTS fixed_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      due_date INTEGER NOT NULL,
      last_paid_month TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1
    );
    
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
    
    CREATE TABLE IF NOT EXISTS custom_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keyword TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL
    );
  `);
};

/**
 * Generate a unique local ID for a transaction.
 */
const generateLocalId = () => {
  return `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

/**
 * Insert a new transaction into local DB.
 * @param {object} txn - Transaction data from parseSms + categorize
 * @returns {object} The inserted transaction with local_id
 */
export const insertTransaction = async (txn) => {
  const database = await getDb();
  const localId = txn.localId || generateLocalId();
  const date = txn.transactionDate || new Date().toISOString();

  await database.runAsync(
    `INSERT OR IGNORE INTO transactions 
     (local_id, amount, type, merchant, bank, category, raw_sms, note, transaction_date, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [localId, txn.amount, txn.type, txn.merchant, txn.bank, txn.category, txn.rawSms || "", txn.note || "", date]
  );

  return { ...txn, localId, transactionDate: date };
};

/**
 * Get all transactions, optionally filtered.
 * @param {object} filters - { category, type, month, year, limit, offset }
 */
export const getTransactions = async (filters = {}) => {
  const database = await getDb();
  const { category, type, month, year, limit = 50, offset = 0 } = filters;

  let query = "SELECT * FROM transactions WHERE 1=1";
  const params = [];

  if (category && category !== "all") {
    query += " AND category = ?";
    params.push(category);
  }
  if (type) {
    query += " AND type = ?";
    params.push(type);
  }
  if (month && year) {
    query += " AND strftime('%m', transaction_date) = ? AND strftime('%Y', transaction_date) = ?";
    params.push(String(month).padStart(2, "0"), String(year));
  }

  query += " ORDER BY transaction_date DESC LIMIT ? OFFSET ?";
  params.push(limit, offset);

  return await database.getAllAsync(query, params);
};

/**
 * Get all unsynced transactions (synced = 0).
 */
export const getUnsyncedTransactions = async () => {
  const database = await getDb();
  return await database.getAllAsync(
    "SELECT * FROM transactions WHERE synced = 0 ORDER BY transaction_date DESC"
  );
};

/**
 * Mark transactions as synced by their local IDs.
 */
export const markAsSynced = async (localIds) => {
  if (!localIds || localIds.length === 0) return;
  const database = await getDb();
  const placeholders = localIds.map(() => "?").join(",");
  await database.runAsync(
    `UPDATE transactions SET synced = 1 WHERE local_id IN (${placeholders})`,
    localIds
  );
};

/**
 * Get monthly spending summary grouped by category (debit only).
 */
export const getMonthlySummaryLocal = async (month, year) => {
  const database = await getDb();
  const m = String(month).padStart(2, "0");
  const y = String(year);

  const rows = await database.getAllAsync(
    `SELECT category, SUM(amount) as total, COUNT(*) as count
     FROM transactions
     WHERE type = 'debit'
       AND strftime('%m', transaction_date) = ?
       AND strftime('%Y', transaction_date) = ?
     GROUP BY category`,
    [m, y]
  );

  const summary = {
    food: 0, travel: 0, bills: 0,
    shopping: 0, entertainment: 0, others: 0,
  };
  let totalSpent = 0;

  rows.forEach((row) => {
    summary[row.category] = row.total;
    totalSpent += row.total;
  });

  return { summary, totalSpent };
};

/**
 * Delete a transaction by its local ID.
 */
export const deleteTransaction = async (localId) => {
  const database = await getDb();
  await database.runAsync("DELETE FROM transactions WHERE local_id = ?", [localId]);
};

/**
 * Save user session (token, name, email, budgets) locally.
 */
export const saveUserSession = async (user) => {
  const database = await getDb();
  await database.runAsync("DELETE FROM user_session");
  await database.runAsync(
    "INSERT INTO user_session (user_id, name, email, token, budgets) VALUES (?, ?, ?, ?, ?)",
    [user._id, user.name, user.email, user.token, JSON.stringify(user.budgets)]
  );
};

/**
 * Load saved user session from local DB.
 */
export const loadUserSession = async () => {
  const database = await getDb();
  const row = await database.getFirstAsync("SELECT * FROM user_session LIMIT 1");
  if (!row) return null;
  return {
    _id: row.user_id,
    name: row.name,
    email: row.email,
    token: row.token,
    budgets: JSON.parse(row.budgets || "{}"),
  };
};

/**
 * Clear user session on logout.
 */
export const clearUserSession = async () => {
  const database = await getDb();
  await database.runAsync("DELETE FROM user_session");
};

// ─── Fixed Expenses / EMIs ─────────────────────────────────────────────
export const insertFixedExpense = async (expense) => {
  const database = await getDb();
  await database.runAsync(
    `INSERT INTO fixed_expenses (name, amount, category, due_date, last_paid_month)
     VALUES (?, ?, ?, ?, '')`,
    [expense.name, expense.amount, expense.category, expense.due_date]
  );
};

export const getFixedExpenses = async () => {
  const database = await getDb();
  return await database.getAllAsync("SELECT * FROM fixed_expenses WHERE is_active = 1 ORDER BY due_date ASC");
};

export const markFixedExpensePaid = async (id, monthStr) => {
  const database = await getDb();
  await database.runAsync(
    "UPDATE fixed_expenses SET last_paid_month = ? WHERE id = ?",
    [monthStr, id]
  );
};

export const deleteFixedExpense = async (id) => {
  const database = await getDb();
  await database.runAsync("UPDATE fixed_expenses SET is_active = 0 WHERE id = ?", [id]);
};

// ─── Splitwise ─────────────────────────────────────────────────────────
export const insertSplit = async (split) => {
  const database = await getDb();
  await database.runAsync(
    `INSERT INTO splits (description, amount, friend_name, type, share_amount, settled)
     VALUES (?, ?, ?, ?, ?, 0)`,
    [split.description, split.amount, split.friend_name, split.type, split.share_amount]
  );
};

export const getSplits = async () => {
  const database = await getDb();
  return await database.getAllAsync("SELECT * FROM splits ORDER BY created_at DESC");
};

export const settleSplit = async (id) => {
  const database = await getDb();
  await database.runAsync("UPDATE splits SET settled = 1 WHERE id = ?", [id]);
};

// ─── Custom Rules ──────────────────────────────────────────────────────
export const insertCustomRule = async (keyword, category) => {
  const database = await getDb();
  await database.runAsync(
    "INSERT OR REPLACE INTO custom_rules (keyword, category) VALUES (?, ?)",
    [keyword.toLowerCase(), category]
  );
};

export const getCustomRules = async () => {
  const database = await getDb();
  return await database.getAllAsync("SELECT * FROM custom_rules ORDER BY keyword ASC");
};

export const deleteCustomRule = async (id) => {
  const database = await getDb();
  await database.runAsync("DELETE FROM custom_rules WHERE id = ?", [id]);
};

