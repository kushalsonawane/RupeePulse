const Transaction = require("../models/Transaction");

// @route   POST /api/transactions/sync
// @desc    Bulk sync transactions from local SQLite DB to MongoDB cloud
// @access  Private
const syncTransactions = async (req, res) => {
  try {
    const { transactions } = req.body;

    if (!transactions || !Array.isArray(transactions) || transactions.length === 0) {
      return res.status(400).json({ message: "No transactions provided" });
    }

    const userId = req.user._id;
    let synced = 0;
    let skipped = 0;

    for (const txn of transactions) {
      try {
        // Use upsert to avoid duplicates (localId is unique per device)
        await Transaction.findOneAndUpdate(
          { localId: txn.localId, userId },
          {
            userId,
            amount: txn.amount,
            type: txn.type,
            merchant: txn.merchant,
            bank: txn.bank,
            category: txn.category,
            rawSms: txn.rawSms,
            localId: txn.localId,
            transactionDate: txn.transactionDate,
            note: txn.note || "",
          },
          { upsert: true, new: true }
        );
        synced++;
      } catch (err) {
        // Skip duplicate key errors gracefully
        skipped++;
      }
    }

    res.json({
      message: "Sync complete",
      synced,
      skipped,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Sync failed on server" });
  }
};

// @route   GET /api/transactions
// @desc    Get all transactions for logged in user (with filters)
// @access  Private
const getTransactions = async (req, res) => {
  try {
    const { category, type, month, year, limit = 50, page = 1 } = req.query;

    const query = { userId: req.user._id };

    if (category) query.category = category;
    if (type) query.type = type;

    // Filter by month/year if provided
    if (month && year) {
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0, 23, 59, 59);
      query.transactionDate = { $gte: startDate, $lte: endDate };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const transactions = await Transaction.find(query)
      .sort({ transactionDate: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Transaction.countDocuments(query);

    res.json({
      transactions,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch transactions" });
  }
};

// @route   GET /api/transactions/summary
// @desc    Get monthly spending summary grouped by category
// @access  Private
const getMonthlySummary = async (req, res) => {
  try {
    const { month, year } = req.query;
    const now = new Date();
    const targetMonth = parseInt(month) || now.getMonth() + 1;
    const targetYear = parseInt(year) || now.getFullYear();

    const startDate = new Date(targetYear, targetMonth - 1, 1);
    const endDate = new Date(targetYear, targetMonth, 0, 23, 59, 59);

    const summary = await Transaction.aggregate([
      {
        $match: {
          userId: req.user._id,
          type: "debit",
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
    ]);

    // Format into a clean object
    const result = {
      food: 0, travel: 0, bills: 0,
      shopping: 0, entertainment: 0, others: 0,
    };
    summary.forEach((item) => {
      result[item._id] = item.total;
    });

    const totalSpent = Object.values(result).reduce((a, b) => a + b, 0);

    res.json({ summary: result, totalSpent, month: targetMonth, year: targetYear });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to generate summary" });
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
    res.json({ message: "Transaction deleted" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete transaction" });
  }
};

module.exports = {
  syncTransactions,
  getTransactions,
  getMonthlySummary,
  deleteTransaction,
};
