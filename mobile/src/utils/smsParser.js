/**
 * SMS Parser — Extracts Amount, Merchant, Bank, and Type from Indian bank SMS alerts.
 * Supports HDFC, SBI, ICICI, Axis, Paytm, PhonePe, GPay, and most UPI/bank formats.
 */

// Known bank name patterns in SMS sender IDs and message bodies
const BANK_PATTERNS = [
  { pattern: /hdfc/i, name: "HDFC Bank" },
  { pattern: /sbi/i, name: "SBI" },
  { pattern: /icici/i, name: "ICICI Bank" },
  { pattern: /axis/i, name: "Axis Bank" },
  { pattern: /kotak/i, name: "Kotak Bank" },
  { pattern: /paytm/i, name: "Paytm" },
  { pattern: /phonepe/i, name: "PhonePe" },
  { pattern: /gpay|google pay/i, name: "Google Pay" },
  { pattern: /yes\s?bank/i, name: "Yes Bank" },
  { pattern: /pnb/i, name: "PNB" },
  { pattern: /bob|bank of baroda/i, name: "Bank of Baroda" },
  { pattern: /indusind/i, name: "IndusInd Bank" },
  { pattern: /idfc/i, name: "IDFC Bank" },
  { pattern: /canara/i, name: "Canara Bank" },
  { pattern: /union bank/i, name: "Union Bank" },
];

// Amount extraction — covers ₹, Rs., INR, Rs followed by numbers
const AMOUNT_PATTERNS = [
  /(?:rs\.?|inr|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
  /(?:debited|credited|spent|paid|received)\s+(?:rs\.?|inr|₹)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
  /([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:rs\.?|inr|₹)/i,
];

// Merchant / payee name extraction
const MERCHANT_PATTERNS = [
  /(?:at|to|from|merchant[:\s]+|payee[:\s]+|vpa[:\s]+)\s*([A-Za-z0-9 .@\-_&]+?)(?:\s+(?:on|via|for|ref|using|from|upi|net banking|debit card)|\.|$)/i,
  /upi[:\-]\s*([A-Za-z0-9 .@\-_&]+?)(?:\s+on|\.|$)/i,
  /(?:credited by|received from)\s+([A-Za-z0-9 .@\-_&]+?)(?:\s+(?:on|via|using)|\.|$)/i,
];

/**
 * Clean up an extracted amount string like "1,500.00" → 1500.00
 */
const parseAmount = (str) => {
  if (!str) return null;
  const cleaned = str.replace(/,/g, "").trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
};

/**
 * Detect if the SMS represents a debit or credit transaction
 */
const detectType = (sms) => {
  const lower = sms.toLowerCase();
  const creditKeywords = [
    "credited", "received", "credit", "deposited", "added", "refund",
  ];
  const debitKeywords = [
    "debited", "paid", "spent", "debit", "purchase", "payment of",
    "withdrawn", "deducted",
  ];

  for (const kw of creditKeywords) {
    if (lower.includes(kw)) return "credit";
  }
  for (const kw of debitKeywords) {
    if (lower.includes(kw)) return "debit";
  }
  return "debit"; // Default to debit (most common)
};

/**
 * Detect the bank from the SMS body or sender ID
 */
const detectBank = (sms, sender = "") => {
  const combined = `${sender} ${sms}`;
  for (const { pattern, name } of BANK_PATTERNS) {
    if (pattern.test(combined)) return name;
  }
  return "Unknown";
};

/**
 * Extract merchant name from SMS
 */
const extractMerchant = (sms) => {
  for (const pattern of MERCHANT_PATTERNS) {
    const match = sms.match(pattern);
    if (match && match[1]) {
      let merchant = match[1].trim();
      // Remove trailing garbage
      merchant = merchant.replace(/\s+/g, " ").replace(/[^A-Za-z0-9 .@\-_&]/g, "").trim();
      if (merchant.length > 2 && merchant.length < 50) {
        return merchant;
      }
    }
  }
  return "Unknown";
};

/**
 * Main parser function.
 * @param {string} smsBody - The raw SMS text
 * @param {string} sender - The SMS sender ID (optional, e.g. "HDFCBK")
 * @returns {object|null} Parsed transaction or null if not a bank SMS
 */
export const parseSms = (smsBody, sender = "") => {
  if (!smsBody || typeof smsBody !== "string") return null;

  // Only process bank/UPI related SMS
  const lowerBody = smsBody.toLowerCase();
  const isFinancialSms =
    /debited|credited|paid|received|upi|transaction|payment|balance|account|a\/c/i.test(
      lowerBody
    );

  if (!isFinancialSms) return null;

  // Extract amount
  let amount = null;
  for (const pattern of AMOUNT_PATTERNS) {
    const match = smsBody.match(pattern);
    if (match && match[1]) {
      amount = parseAmount(match[1]);
      if (amount && amount > 0) break;
    }
  }

  if (!amount || amount <= 0) return null; // Can't log without amount

  const type = detectType(smsBody);
  const bank = detectBank(smsBody, sender);
  const merchant = extractMerchant(smsBody);

  return {
    amount,
    type,
    bank,
    merchant,
    rawSms: smsBody,
  };
};
