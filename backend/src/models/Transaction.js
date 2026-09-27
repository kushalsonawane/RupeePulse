const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    // Local unique identifier on client
    localId: {
      type: String,
      required: true,
    },
    // Idempotency key for preventing duplicate inserts
    idempotencyKey: {
      type: String,
      required: true,
    },
    // Deterministic hash fingerprint for deduplication
    fingerprint: {
      type: String,
      default: "",
    },
    // Financial details
    amount: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: "INR",
    },
    type: {
      type: String,
      enum: [
        "debit",
        "credit",
        "refund",
        "reversal",
        "cash_withdrawal",
        "bill_payment",
        "transfer",
      ],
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
    category: {
      type: String,
      enum: ["food", "travel", "bills", "shopping", "entertainment", "others"],
      default: "others",
    },
    accountLast4: {
      type: String,
      default: "",
      trim: true,
    },
    upiId: {
      type: String,
      default: "",
      trim: true,
    },
    referenceNumber: {
      type: String,
      default: "",
      trim: true,
    },
    balanceAfter: {
      type: Number,
      default: null,
    },
    // Origin tracking: sms, manual, bill, split
    source: {
      type: String,
      enum: ["sms", "manual", "bill", "split", "import"],
      default: "manual",
    },
    // Raw SMS text (omitted or empty by default to prevent privacy leaks)
    rawSms: {
      type: String,
      default: "",
    },
    note: {
      type: String,
      default: "",
    },
    transactionDate: {
      type: Date,
      default: Date.now,
    },
    confidence: {
      type: String,
      enum: ["high", "medium", "low"],
      default: "high",
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
    reviewRequired: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Compound unique indexes per user
transactionSchema.index({ userId: 1, localId: 1 }, { unique: true });
transactionSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
transactionSchema.index({ userId: 1, transactionDate: -1 });

module.exports = mongoose.model("Transaction", transactionSchema);
