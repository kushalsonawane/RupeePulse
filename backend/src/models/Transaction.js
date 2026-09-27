const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    // Core parsed fields from SMS
    amount: {
      type: Number,
      required: true,
    },
    type: {
      type: String,
      enum: ["debit", "credit"],
      required: true,
    },
    merchant: {
      type: String,
      default: "Unknown",
      trim: true,
    },
    bank: {
      type: String,
      default: "Unknown",
      trim: true,
    },
    // Auto-categorized
    category: {
      type: String,
      enum: ["food", "travel", "bills", "shopping", "entertainment", "others"],
      default: "others",
    },
    // Original raw SMS text for reference
    rawSms: {
      type: String,
      default: "",
    },
    // Local device SQLite ID for deduplication during sync
    localId: {
      type: String,
      required: true,
      unique: true,
    },
    // Date of the transaction (from SMS or local time)
    transactionDate: {
      type: Date,
      default: Date.now,
    },
    note: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Transaction", transactionSchema);
