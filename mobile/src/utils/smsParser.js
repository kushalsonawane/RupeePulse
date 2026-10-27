/**
 * RupeePulse Financial SMS Parser v3.0
 * Universal multi-provider parsing engine supporting:
 * - All major Indian Public Sector Banks (SBI, PNB, BoB, Canara, Union, BOI, Indian Bank, CBI, IOB, UCO, BoM, PSB)
 * - All major Private Sector Banks (HDFC, ICICI, Axis, Kotak, IndusInd, Yes Bank, IDFC First, Federal, RBL, SIB, KVB, Bandhan, SCB, Citi, HSBC, DBS)
 * - Small Finance & Payments Banks (AU Bank, Equitas, Ujjivan, Paytm, Airtel)
 * - UPI & Neo-banking apps (PhonePe, Google Pay, CRED, Jupiter, Fi Money, OneCard)
 * - Universal dynamic fallback for ANY regional, co-operative, or unlisted bank
 */

export const PARSER_VERSION = "3.0.0";

// Provider Profiles for Indian Banks & Payment Apps
const PROVIDER_PROFILES = [
  // ── Public Sector Banks ──
  {
    id: "sbi",
    name: "State Bank of India",
    senderPattern: /sbi|stateb|sbisms|sbiinb/i,
    bodyPattern: /state\s*bank\s*of\s*india|sbi\b/i,
  },
  {
    id: "pnb",
    name: "Punjab National Bank",
    senderPattern: /pnb|punjab/i,
    bodyPattern: /punjab\s*national|pnb\b/i,
  },
  {
    id: "bob",
    name: "Bank of Baroda",
    senderPattern: /bob|baroda/i,
    bodyPattern: /bank\s*of\s*baroda|bob\b/i,
  },
  {
    id: "canara",
    name: "Canara Bank",
    senderPattern: /canara|cnrbnk|canbnk/i,
    bodyPattern: /canara\s*bank/i,
  },
  {
    id: "union",
    name: "Union Bank of India",
    senderPattern: /union|ubisms/i,
    bodyPattern: /union\s*bank/i,
  },
  {
    id: "boi",
    name: "Bank of India",
    senderPattern: /boisms|bkofin|boi\b/i,
    bodyPattern: /bank\s*of\s*india/i,
  },
  {
    id: "indianbank",
    name: "Indian Bank",
    senderPattern: /indbnk|indianb/i,
    bodyPattern: /indian\s*bank/i,
  },
  {
    id: "cbi",
    name: "Central Bank of India",
    senderPattern: /cbisms|centbk/i,
    bodyPattern: /central\s*bank\s*of\s*india/i,
  },
  {
    id: "iob",
    name: "Indian Overseas Bank",
    senderPattern: /iob|iobsms/i,
    bodyPattern: /indian\s*overseas\s*bank/i,
  },
  {
    id: "uco",
    name: "UCO Bank",
    senderPattern: /uco|ucobank/i,
    bodyPattern: /uco\s*bank/i,
  },
  {
    id: "bom",
    name: "Bank of Maharashtra",
    senderPattern: /bom|mahbank/i,
    bodyPattern: /bank\s*of\s*maharashtra/i,
  },
  {
    id: "psb",
    name: "Punjab & Sind Bank",
    senderPattern: /psb\b|psbank/i,
    bodyPattern: /punjab\s*&\s*sind\s*bank/i,
  },

  // ── Private Sector Banks ──
  {
    id: "hdfc",
    name: "HDFC Bank",
    senderPattern: /hdfc|hdfcbk/i,
    bodyPattern: /hdfc\s*bank/i,
  },
  {
    id: "icici",
    name: "ICICI Bank",
    senderPattern: /icici|icicib/i,
    bodyPattern: /icici\s*bank/i,
  },
  {
    id: "axis",
    name: "Axis Bank",
    senderPattern: /axis|axisbk/i,
    bodyPattern: /axis\s*bank/i,
  },
  {
    id: "kotak",
    name: "Kotak Mahindra Bank",
    senderPattern: /kotak|ktkbnk/i,
    bodyPattern: /kotak\s*bank|kotak\s*mahindra/i,
  },
  {
    id: "indusind",
    name: "IndusInd Bank",
    senderPattern: /indus|indusind/i,
    bodyPattern: /indusind\s*bank/i,
  },
  {
    id: "idfc",
    name: "IDFC FIRST Bank",
    senderPattern: /idfc|idfcfirst/i,
    bodyPattern: /idfc\s*first|idfc\s*bank/i,
  },
  {
    id: "yesbank",
    name: "Yes Bank",
    senderPattern: /yesbnk|yesbank/i,
    bodyPattern: /yes\s*bank/i,
  },
  {
    id: "federal",
    name: "Federal Bank",
    senderPattern: /federal|fedbnk/i,
    bodyPattern: /federal\s*bank/i,
  },
  {
    id: "rbl",
    name: "RBL Bank",
    senderPattern: /rbl|rblbnk/i,
    bodyPattern: /rbl\s*bank/i,
  },
  {
    id: "bandhan",
    name: "Bandhan Bank",
    senderPattern: /bandhan|bdnbnk/i,
    bodyPattern: /bandhan\s*bank/i,
  },
  {
    id: "southindian",
    name: "South Indian Bank",
    senderPattern: /sib\b|southin/i,
    bodyPattern: /south\s*indian\s*bank/i,
  },
  {
    id: "karur",
    name: "Karur Vysya Bank",
    senderPattern: /kvb|kvbank/i,
    bodyPattern: /karur\s*vysya/i,
  },
  {
    id: "karnataka",
    name: "Karnataka Bank",
    senderPattern: /ktkbnk|karnat/i,
    bodyPattern: /karnataka\s*bank/i,
  },
  {
    id: "cityunion",
    name: "City Union Bank",
    senderPattern: /cub\b|cityun/i,
    bodyPattern: /city\s*union\s*bank/i,
  },
  {
    id: "scb",
    name: "Standard Chartered",
    senderPattern: /scb|stanbk|scbank/i,
    bodyPattern: /standard\s*chartered/i,
  },
  {
    id: "citibank",
    name: "Citibank",
    senderPattern: /citi|citibk/i,
    bodyPattern: /citibank/i,
  },
  {
    id: "hsbc",
    name: "HSBC",
    senderPattern: /hsbc/i,
    bodyPattern: /hsbc\s*bank/i,
  },
  {
    id: "dbs",
    name: "DBS Bank",
    senderPattern: /dbs|dbsbnk|digibk/i,
    bodyPattern: /dbs\s*bank|digibank/i,
  },

  // ── Small Finance & Payments Banks ──
  {
    id: "aubank",
    name: "AU Small Finance Bank",
    senderPattern: /aubank|aubnk/i,
    bodyPattern: /au\s*small\s*finance|au\s*bank/i,
  },
  {
    id: "equitas",
    name: "Equitas Small Finance Bank",
    senderPattern: /equitas|eqts/i,
    bodyPattern: /equitas/i,
  },
  {
    id: "ujjivan",
    name: "Ujjivan Small Finance Bank",
    senderPattern: /ujjivan/i,
    bodyPattern: /ujjivan/i,
  },
  {
    id: "paytm",
    name: "Paytm",
    senderPattern: /paytm|pytm/i,
    bodyPattern: /paytm/i,
  },
  {
    id: "airtel",
    name: "Airtel Payments Bank",
    senderPattern: /airtel|airbnk/i,
    bodyPattern: /airtel\s*payments\s*bank/i,
  },

  // ── UPI Apps & Fintechs ──
  {
    id: "phonepe",
    name: "PhonePe",
    senderPattern: /phonepe|phnpe/i,
    bodyPattern: /phonepe/i,
  },
  {
    id: "gpay",
    name: "Google Pay",
    senderPattern: /gpay|google/i,
    bodyPattern: /google\s*pay|gpay/i,
  },
  {
    id: "cred",
    name: "CRED",
    senderPattern: /cred|dreamplug/i,
    bodyPattern: /cred/i,
  },
  {
    id: "jupiter",
    name: "Jupiter",
    senderPattern: /jupiter|jupitr/i,
    bodyPattern: /jupiter/i,
  },
  {
    id: "onecard",
    name: "OneCard",
    senderPattern: /onecard/i,
    bodyPattern: /onecard/i,
  },
  {
    id: "fampay",
    name: "FamPay",
    senderPattern: /fampay|famapp/i,
    bodyPattern: /fampay/i,
  },
  {
    id: "fi",
    name: "Fi Money",
    senderPattern: /fimoney|fi\b/i,
    bodyPattern: /fi\s*money/i,
  },
];

// Rejection Regexes
const OTP_REGEX = /\b(?:otp|one time password|verification code|secret code|use code \d+|security code|authorization code)\b/i;
const PROMO_REGEX = /\b(?:pre-approved|apply now|avail loan|click here to|congratulations you won|use code [A-Z0-9]+ to get|flat \d+% off|special offer|hurry limited|gift voucher)\b/i;
const LOGIN_REGEX = /\b(?:logged into|new login detected|password changed|profile updated|mpin changed|security alert for your account)\b/i;
const KYC_REGEX = /\b(?:update your pan|kyc (?:is pending|expired|mandatory|update)|link aadhaar|account will be blocked|mandate expired)\b/i;
const BALANCE_ONLY_REGEX = /^(?:dear\s+customer,?\s*)?(?:avail(?:able)?|avbl|clear|total)?\s*bal(?:ance)?\s*(?:in\s+a\/c|for\s+a\/c)?\s*(?:is\s*)?(?:rs\.?|inr|₹|\u20B9)/i;
const FAILED_REGEX = /\b(?:transaction (?:failed|declined|unsuccessful)|could not be processed|rejected by bank|txn failed|limit exceeded|insufficient funds)\b/i;

/**
 * Check if SMS should be rejected
 */
export const checkRejection = (text) => {
  if (!text || typeof text !== "string") {
    return { reject: true, reason: "EMPTY_TEXT" };
  }

  const clean = text.trim();

  // OTP check
  if (OTP_REGEX.test(clean)) {
    return { reject: true, reason: "OTP" };
  }

  // Login alerts
  if (LOGIN_REGEX.test(clean)) {
    return { reject: true, reason: "LOGIN_ALERT" };
  }

  // KYC notices
  if (KYC_REGEX.test(clean)) {
    return { reject: true, reason: "KYC" };
  }

  // Balance-only notification
  const hasTxnVerb = /\b(?:debited|credited|spent|paid|withdrawn|transferred|sent|refunded|deposited|payment of|deducted)\b/i.test(clean);
  if (!hasTxnVerb && (BALANCE_ONLY_REGEX.test(clean) || /\b(?:balance enquiry|enquiry for your a\/c)\b/i.test(clean))) {
    return { reject: true, reason: "BALANCE_ONLY" };
  }

  // Failed transactions (unless explicitly a reversal or refund)
  const isRefundOrReversal = /\b(?:refund|reversed|reversal)\b/i.test(clean);
  if (FAILED_REGEX.test(clean) && !isRefundOrReversal) {
    return { reject: true, reason: "FAILED_TRANSACTION" };
  }

  // Marketing & Promotions
  if (PROMO_REGEX.test(clean) && !hasTxnVerb) {
    return { reject: true, reason: "PROMOTION" };
  }

  return { reject: false, reason: null };
};

/**
 * Extract Amount and Currency
 */
export const extractAmount = (text) => {
  const patterns = [
    // Rs. 500.00 / INR 500 / ₹500
    /(?:rs\.?|inr|₹|\u20B9)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
    // debited by 500 / paid of 500 / payment of INR 500
    /(?:debited|credited|spent|paid|payment of|received|sent|transfer|deducted|withdrawn)\s+(?:of|by|with|for)?\s*(?:rs\.?|inr|₹|\u20B9)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
    // 500.00 Rs / INR
    /([0-9,]+(?:\.[0-9]{1,2})?)\s*(?:rs\.?|inr|₹|\u20B9)/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const cleaned = match[1].replace(/,/g, "").trim();
      const num = parseFloat(cleaned);
      if (!isNaN(num) && num > 0) {
        return { amount: num, currency: "INR" };
      }
    }
  }

  return { amount: null, currency: "INR" };
};

/**
 * Extract transaction type & direction
 */
export const extractType = (text) => {
  const lower = text.toLowerCase();

  // Refund
  if (/\b(?:refunded|refund of|refund received|cashback of|cashback received)\b/i.test(lower)) {
    return "refund";
  }

  // Reversal
  if (/\b(?:reversed|reversal of|txn reversed)\b/i.test(lower)) {
    return "reversal";
  }

  // Cash withdrawal
  if (/\b(?:atm cash withdrawal|withdrawn at atm|cash wdl|atm txn|cash withdrawal)\b/i.test(lower)) {
    return "cash_withdrawal";
  }

  // Bill payment
  if (/\b(?:bill payment|auto debit for bill|towards credit card bill|towards electricity bill|broadband bill)\b/i.test(lower)) {
    return "bill_payment";
  }

  // General Credit
  if (/\b(?:credited|received|deposited|added to|received in|salary credited|salary deposited)\b/i.test(lower)) {
    return "credit";
  }

  // General Debit (covers all debit verb forms across Indian banks)
  if (/\b(?:debited|spent|paid|payment of|payment to|payment for|sent|withdrawn|deducted|transferred|transfer of|transfer to|purchase of|purchase at|auto-debit|autodebit|charged)\b/i.test(lower)) {
    return "debit";
  }

  return null;
};

/**
 * Extract Account or Card last 4 digits
 */
export const extractAccountLast4 = (text) => {
  const patterns = [
    // A/c ending 1234, A/c no. XX1234, Account ...1234
    /(?:a\/c|acct|account)\s*(?:no\.?)?\s*(?:ending\s+(?:with\s+)?)?(?:[x*.]+|ending\s+)?([0-9]{3,4})\b/i,
    // Card ending 1234, Debit card XX1234
    /(?:card|debit card|credit card)\s*(?:no\.?)?\s*(?:ending\s+(?:with\s+)?)?(?:[x*.]+|ending\s+)?([0-9]{4})\b/i,
    // Standalone masked digits: **1234, XX1234, ...1234
    /(?:[x*]{2,}|\.{2,})([0-9]{3,4})\b/i,
  ];

  for (const pat of patterns) {
    const match = text.match(pat);
    if (match && match[1]) {
      return match[1].padStart(4, "0");
    }
  }
  return "";
};

/**
 * Extract UPI ID
 */
export const extractUpiId = (text) => {
  const match = text.match(/\b([a-zA-Z0-9.\-_]{2,64}@[a-zA-Z]{2,32})\b/);
  return match ? match[1] : "";
};

/**
 * Extract Transaction Reference (UTR / RRN / Txn ID)
 */
export const extractReference = (text) => {
  const patterns = [
    // Standard label formats: UPI Ref: 12345678, Ref No: 12345678, UTR: 123456
    /(?:upi\s*ref(?:\s*no\.?|\s*id)?|ref(?:\s*no\.?|\s*id)?|utr(?:\s*no\.?)?|rrn|txn\s*(?:id|ref)?)\s*[:\-#]?\s*([A-Za-z0-9]{6,24})/i,
    // Slash format: UPI/427199887766/Payee or IMPS/426912345678/...
    /(?:upi|imps|neft|rtgs)\/([0-9]{6,24})/i,
    // Info format: info: upi*12345678*...
    /info[:\s\-]+(?:upi[*\/]|imps[*\/])([0-9a-zA-Z]{6,24})/i,
  ];

  for (const pat of patterns) {
    const match = text.match(pat);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return "";
};

/**
 * Extract Balance After Transaction
 */
export const extractBalanceAfter = (text) => {
  const match = text.match(/(?:bal(?:ance)?|avl\s*bal|avbl\s*bal|avail(?:able)?\s*bal(?:ance)?)\s*(?:is|:)?\s*(?:rs\.?|inr|₹|\u20B9)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
  if (match && match[1]) {
    const num = parseFloat(match[1].replace(/,/g, ""));
    return isNaN(num) ? null : num;
  }
  return null;
};

/**
 * Detect Provider / Bank Name
 * 1. Matches against registered provider profiles (covers all 35+ top Indian banks)
 * 2. Dynamic regex extraction for unlisted banks (e.g. "Bank of Maharashtra", "Federal Bank")
 * 3. Dynamic TRAI sender ID deduction (e.g. "XX-DBSBNK", "XX-AUBANK")
 * 4. Fallback to "Bank"
 */
export const detectProvider = (text, sender = "") => {
  const combined = `${sender} ${text}`;

  // 1. Check known profiles
  for (const profile of PROVIDER_PROFILES) {
    if (profile.senderPattern.test(sender) || profile.bodyPattern.test(combined)) {
      return profile.name;
    }
  }

  // 2. Dynamic bank name extraction from body
  // e.g. "Bank of Maharashtra", "Bank of America"
  const bankOfMatch = text.match(/\b(Bank\s+of\s+[A-Za-z]+)\b/i);
  if (bankOfMatch && bankOfMatch[1]) {
    const b = bankOfMatch[1].trim();
    if (!/bank of india|bank of baroda/i.test(b)) {
      return b.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
    }
  }

  // e.g. "Saraswat Bank", "Dhanlaxmi Bank", "Cosmos Bank"
  const namedBankMatch = text.match(/\b([A-Za-z]+(?:\s+[A-Za-z]+)?)\s+(?:Small\s+Finance\s+)?Bank\b/i);
  if (namedBankMatch && namedBankMatch[1]) {
    const candidate = namedBankMatch[1].trim();
    const excluded = /^(?:your|the|any|from|to|in|our|this|my|each)$/i;
    if (!excluded.test(candidate) && candidate.length >= 3 && candidate.length <= 25) {
      return `${candidate} Bank`;
    }
  }

  // 3. Dynamic deduction from Indian TRAI 6-letter sender ID (e.g. "XX-AUBANK", "AD-DBSBNK")
  const senderMatch = sender.match(/[A-Z]{2}-([A-Z]{3,8})/i);
  if (senderMatch && senderMatch[1]) {
    const tag = senderMatch[1].toUpperCase();
    if (tag.endsWith("BNK") || tag.endsWith("BANK")) {
      const prefix = tag.replace(/B(AN)?K$/, "");
      if (prefix.length >= 2) {
        return `${prefix} Bank`;
      }
    }
  }

  return "Bank";
};

/**
 * Extract Merchant or Payee
 */
export const extractMerchant = (text) => {
  const patterns = [
    // Payment of Rs. 899.00 to NETFLIX / paid to Swiggy
    /(?:payment\s+of\s+(?:rs\.?|inr|₹)?\s*[0-9,.]+\s+to|paid\s+to|payment\s+to|sent\s+to|transfer\s+to|transferred\s+to|trf\s+to)\s+([A-Za-z0-9 .@\-_&']+?)(?:\s+(?:from|on|via|for|ref|using|upi|through|in|at|\.)|\.|$)/i,
    // Slash format: UPI/427199887766/ChaiPoint or IMPS/426912345678/Merchant
    /(?:upi|imps)\/[0-9]+\/([A-Za-z0-9 .@\-_&']+?)(?:\s+(?:on|via|ref|bal|avl|\.)|\.|$)/i,
    // at Starbucks / at merchant
    /(?:at\s+merchant|at|spent\s+on)\s+([A-Za-z0-9 .@\-_&']+?)(?:\s+(?:on|via|for|ref|using|from|upi|through|\.)|\.|$)/i,
    // towards Swiggy / towards Zomato
    /towards\s+(?:upi\/[0-9]+\/|vpa\s+)?([A-Za-z0-9 .@\-_&']+?)(?:\s+(?:on|via|for|ref|using|\.|\bavl\b|\bbal\b)|$)/i,
    // Info: UPI*SWIGGY*swiggy@axis
    /info[:\s\-]+upi[*\/](?:[0-9a-zA-Z]+[*\/])?([A-Za-z0-9 .@\-_&']+?)[*\/]/i,
    // For credits: transfer from SALARY / received from Ramesh
    /(?:transfer\s+from|transferred\s+from|received\s+from)\s+([A-Za-z0-9 .@\-_&']+?)(?:\s+(?:on|via|using|for|\.)|\.|$)/i,
    // to VPA handle
    /(?:to\s+vpa|to)\s+([A-Za-z0-9._\-]+@[A-Za-z0-9.\-_]+)/i,
  ];

  for (const pat of patterns) {
    const match = text.match(pat);
    if (match && match[1]) {
      let m = match[1].trim();

      // Skip invalid matches like amounts or currency words
      if (/^(?:rs\.?|inr|₹|\u20B9|[0-9,.]+)$/i.test(m)) {
        continue;
      }

      // Clean prefix noise
      m = m.replace(/^(?:vpa|upi)\s+/i, "");
      // Clean trailing noise
      m = m.replace(/\s+(?:on|via|using|for|at|ref|upi|in|avl|bal).*$/i, "");
      m = m.replace(/[^A-Za-z0-9 .@\-_&']/g, "").trim();

      // If it's a UPI handle like swiggy@axis, format cleanly
      if (m.includes("@")) {
        const handle = m.split("@")[0].replace(/[._0-9]+$/, "");
        if (handle.length >= 2) {
          m = handle.charAt(0).toUpperCase() + handle.slice(1);
        }
      }

      m = m.replace(/[.,;:!?]+$/, "").trim();

      // Exclude generic bank words mistakenly captured
      if (/^(?:bank|account|a\/c|upi|vpa|atm|card|rs|inr)$/i.test(m)) {
        continue;
      }

      if (m.length >= 2 && m.length < 50) {
        return m;
      }
    }
  }

  return "Unknown";
};

/**
 * Generate a deterministic fingerprint for deduplication
 */
export const generateFingerprint = (data) => {
  const { bank = "", accountLast4 = "", amount = 0, referenceNumber = "", type = "", timestamp = 0 } = data;

  if (referenceNumber && referenceNumber.length >= 6) {
    return `${bank}_REF_${referenceNumber}_${amount}_${type}`.toUpperCase().replace(/\s+/g, "_");
  }

  // Group timestamp to 10-minute window for approximate deduplication
  const timeWindow = Math.floor(Number(timestamp || Date.now()) / (10 * 60 * 1000));
  return `${bank}_A${accountLast4}_${amount}_${type}_W${timeWindow}`.toUpperCase().replace(/\s+/g, "_");
};

/**
 * Main parseSms function
 * @param {string} smsBody - The full SMS text
 * @param {string} sender - SMS originating address (e.g. "HDFCBK")
 * @param {number} timestamp - Unix timestamp in ms
 * @returns {object} Parsed transaction object or invalid status
 */
export const parseSms = (smsBody, sender = "", timestamp = Date.now()) => {
  if (!smsBody || typeof smsBody !== "string") {
    return {
      isValid: false,
      rejectionReason: "EMPTY_BODY",
      confidence: "low",
      confidenceScore: 0,
      parserVersion: PARSER_VERSION,
    };
  }

  // 1. Rejection rules check
  const rejection = checkRejection(smsBody);
  if (rejection.reject) {
    return {
      isValid: false,
      rejectionReason: rejection.reason,
      confidence: "low",
      confidenceScore: 0,
      rawSms: smsBody,
      sender,
      parserVersion: PARSER_VERSION,
    };
  }

  // 2. Extract core fields
  const { amount, currency } = extractAmount(smsBody);
  if (!amount || amount <= 0) {
    return {
      isValid: false,
      rejectionReason: "NO_AMOUNT",
      confidence: "low",
      confidenceScore: 10,
      rawSms: smsBody,
      sender,
      parserVersion: PARSER_VERSION,
    };
  }

  const type = extractType(smsBody);
  if (!type) {
    return {
      isValid: false,
      rejectionReason: "NO_DIRECTION",
      confidence: "low",
      confidenceScore: 20,
      amount,
      rawSms: smsBody,
      sender,
      parserVersion: PARSER_VERSION,
    };
  }

  const bank = detectProvider(smsBody, sender);
  const merchant = extractMerchant(smsBody);
  const accountLast4 = extractAccountLast4(smsBody);
  const upiId = extractUpiId(smsBody);
  const referenceNumber = extractReference(smsBody);
  const balanceAfter = extractBalanceAfter(smsBody);

  // 3. Confidence scoring
  let score = 40; // Base score for having valid amount and type

  if (bank && bank !== "Bank") score += 20;
  if (accountLast4) score += 15;
  if (referenceNumber) score += 15;
  if (merchant && merchant !== "Unknown") score += 15;
  if (balanceAfter !== null) score += 10;

  const confidence = score >= 80 ? "high" : score >= 50 ? "medium" : "low";

  const result = {
    isValid: true,
    rejectionReason: null,
    confidence,
    confidenceScore: score,
    amount,
    currency,
    type,
    merchant,
    bank,
    accountLast4,
    upiId,
    referenceNumber,
    balanceAfter,
    transactionTimestamp: timestamp,
    transactionDate: new Date(timestamp).toISOString(),
    rawSms: smsBody,
    sender,
    parserVersion: PARSER_VERSION,
  };

  result.fingerprint = generateFingerprint(result);

  return result;
};