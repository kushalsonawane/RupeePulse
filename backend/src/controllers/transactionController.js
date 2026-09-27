const Transaction = require("../models/Transaction");

// @route   POST /api/transactions/sync
// @desc    Bulk idempotent sync transactions from local SQLite DB to MongoDB cloud
// @access  Private
const syncTransactions = async (req, res) => {
  try {
    const { transactions } = req.body;

    if (!transactions || !Array.isArray(transactions)) {
      return res.status(400).json({ message: "Invalid payload: transactions must be an array" });
    }

    if (transactions.length === 0) {
      return res.json({ message: "No transactions to sync", synced: 0, skipped: 0, items: [] });
    }

    const userId = req.user._id;
    let synced = 0;
    let skipped = 0;
    const items = [];

    for (const txn of transactions) {
      if (!txn.localId && !txn.local_id) {
        skipped++;
        continue;
      }

      const localId = txn.localId || txn.local_id;
      const idempotencyKey = txn.idempotencyKey || txn.idempotency_key || `key_${localId}`;
      const amount = Number(txn.amount);

      if (isNaN(amount) || amount <= 0) {
        skipped++;
        continue;
      }

      try {
        // Find if already exists by localId or idempotencyKey
        let existing = await Transaction.findOne({
          userId,
          $or: [{ localId }, { idempotencyKey }],
        });

        if (existing) {
          // If transaction was edited by user in cloud or client, don't overwrite user fields with raw parser data
          if (!existing.isEdited || txn.isEdited || txn.user_edited) {
            existing.amount = amount;
            existing.type = txn.type || existing.type;
            existing.merchant = txn.merchant || existing.merchant;
            existing.bank = txn.bank || existing.bank;
            existing.category = txn.category || existing.category;
            existing.accountLast4 = txn.accountLast4 || txn.account_last4 || existing.accountLast4;
            existing.referenceNumber = txn.referenceNumber || txn.reference_number || existing.referenceNumber;
            existing.note = txn.note !== undefined ? txn.note : existing.note;
            existing.isEdited = Boolean(txn.isEdited || txn.user_edited || existing.isEdited);
            if (txn.transactionDate || txn.transaction_date) {
              existing.transactionDate = new Date(txn.transactionDate || txn.transaction_date);
            }
            await existing.save();
          }

          items.push({
            localId,
            serverId: existing._id,
            status: "synced",
          });
          synced++;
        } else {
          // Create new record
          const newTxn = await Transaction.create({
            userId,
            localId,
            idempotencyKey,
            fingerprint: txn.fingerprint || "",
            amount,
            currency: txn.currency || "INR",
            type: txn.type || "debit",
            merchant: txn.merchant || "Unknown",
            bank: txn.bank || "Unknown",
            category: txn.category || "others",
            accountLast4: txn.accountLast4 || txn.account_last4 || "",
            upiId: txn.upiId || txn.upi_id || "",
            referenceNumber: txn.referenceNumber || txn.reference_number || "",
            balanceAfter: txn.balanceAfter || txn.balance_after || null,
            source: txn.source || "manual",
            rawSms: "", // Do not store raw SMS on server to preserve user privacy
            note: txn.note || "",
            transactionDate: txn.transactionDate || txn.transaction_date || new Date(),
            confidence: txn.confidence || "high",
            isEdited: Boolean(txn.isEdited || txn.user_edited),
            reviewRequired: Boolean(txn.reviewRequired || txn.review_required),
          });

          items.push({
            localId,
            serverId: newTxn._id,
            status: "created",
          });
          synced++;
        }
      } catch (err) {
        console.error("Sync item error for localId:", localId, err.message);
        skipped++;
      }
    }

    res.json({
      message: "Sync complete",
      synced,
      skipped,
      items,
    });
  } catch (error) {
    console.error("Sync Transactions Error:", error);
    res.status(500).json({ message: "Sync failed on server", error: error.message });
  }
};

// @route   GET /api/transactions
// @desc    Get all transactions for logged-in user with filters, search, and pagination
// @access  Private
const getTransactions = async (req, res) => {
  try {
    const {
      category,
      type,
      source,
      search,
      month,
      year,
      limit = 50,
      page = 1,
    } = req.query;

    const query = { userId: req.user._id };

    if (category && category !== "all") query.category = category;
    if (type && type !== "all") query.type = type;
    if (source && source !== "all") query.source = source;

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), "i");
      query.$or = [
        { merchant: regex },
        { bank: regex },
        { note: regex },
        { referenceNumber: regex },
      ];
    }

    // Filter by month/year if provided
    if (month && year) {
      const m = parseInt(month, 10);
      const y = parseInt(year, 10);
      const startDate = new Date(y, m - 1, 1);
      const endDate = new Date(y, m, 0, 23, 59, 59);
      query.transactionDate = { $gte: startDate, $lte: endDate };
    }

    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * pageSize;

    const [transactions, total] = await Promise.all([
      Transaction.find(query)
        .sort({ transactionDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(pageSize),
      Transaction.countDocuments(query),
    ]);

    res.json({
      transactions,
      total,
      page: currentPage,
      pages: Math.ceil(total / pageSize),
    });
  } catch (error) {
    console.error("Get Transactions Error:", error);
    res.status(500).json({ message: "Failed to fetch transactions" });
  }
};

// @route   PUT /api/transactions/:id
// @desc    Update an existing transaction
// @access  Private
const updateTransaction = async (req, res) => {
  try {
    const { amount, type, merchant, bank, category, note, transactionDate } = req.body;

    const txn = await Transaction.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!txn) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    if (amount !== undefined) {
      const amt = Number(amount);
      if (isNaN(amt) || amt <= 0) {
        return res.status(400).json({ message: "Amount must be a positive number" });
      }
      txn.amount = amt;
    }

    if (type) txn.type = type;
    if (merchant) txn.merchant = merchant.trim();
    if (bank) txn.bank = bank.trim();
    if (category) txn.category = category;
    if (note !== undefined) txn.note = note.trim();
    if (transactionDate) txn.transactionDate = new Date(transactionDate);

    txn.isEdited = true;
    txn.reviewRequired = false;

    await txn.save();

    res.json({ message: "Transaction updated", transaction: txn });
  } catch (error) {
    console.error("Update Transaction Error:", error);
    res.status(500).json({ message: "Failed to update transaction" });
  }
};

// @route   DELETE /api/transactions/:id
// @desc    Delete a transaction
// @access  Private
const deleteTransaction = async (req, res) => {
  try {
    const txn = await Transaction.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!txn) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    await txn.deleteOne();
    res.json({ message: "Transaction deleted", id: req.params.id });
  } catch (error) {
    console.error("Delete Transaction Error:", error);
    res.status(500).json({ message: "Failed to delete transaction" });
  }
};

// @route   GET /api/transactions/summary
// @desc    Get monthly spending summary grouped by category
// @access  Private
const getMonthlySummary = async (req, res) => {
  try {
    const { month, year } = req.query;
    const now = new Date();
    const targetMonth = parseInt(month, 10) || now.getMonth() + 1;
    const targetYear = parseInt(year, 10) || now.getFullYear();

    const startDate = new Date(targetYear, targetMonth - 1, 1);
    const endDate = new Date(targetYear, targetMonth, 0, 23, 59, 59);

    const [debitSummary, totals] = await Promise.all([
      Transaction.aggregate([
        {
          $match: {
            userId: req.user._id,
            type: { $in: ["debit", "cash_withdrawal", "bill_payment"] },
            transactionDate: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: "$category",
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]),
      Transaction.aggregate([
        {
          $match: {
            userId: req.user._id,
            transactionDate: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: "$type",
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const result = {
      food: 0,
      travel: 0,
      bills: 0,
      shopping: 0,
      entertainment: 0,
      others: 0,
    };

    debitSummary.forEach((item) => {
      if (result[item._id] !== undefined) {
        result[item._id] = item.total;
      } else {
        result.others += item.total;
      }
    });

    let totalSpent = 0;
    let totalIncome = 0;

    totals.forEach((item) => {
      if (["debit", "cash_withdrawal", "bill_payment"].includes(item._id)) {
        totalSpent += item.total;
      } else if (["credit", "refund"].includes(item._id)) {
        totalIncome += item.total;
      }
    });

    res.json({
      summary: result,
      totalSpent,
      totalIncome,
      netBalance: totalIncome - totalSpent,
      month: targetMonth,
      year: targetYear,
    });
  } catch (error) {
    console.error("Monthly Summary Error:", error);
    res.status(500).json({ message: "Failed to generate summary" });
  }
};

module.exports = {
  syncTransactions,
  getTransactions,
  updateTransaction,
  deleteTransaction,
  getMonthlySummary,
};
