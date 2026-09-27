import { NativeModules, NativeEventEmitter, Platform } from "react-native";
import { parseSms } from "../utils/smsParser";
import { categorize } from "../utils/categorize";
import {
  insertTransaction,
  insertUnrecognizedSms,
  getCustomRules,
  getDetectionStats,
  updateDetectionStats,
  incrementDetectionStat,
} from "./localDB";
import { syncNow } from "./syncQueue";

const { SmsReceiverModule } = NativeModules;
let smsEmitter = null;
let isProcessingInbox = false;
let smsChangeListeners = [];

export const subscribeToSmsUpdates = (callback) => {
  smsChangeListeners.push(callback);
  return () => {
    smsChangeListeners = smsChangeListeners.filter((cb) => cb !== callback);
  };
};

const notifySmsChange = () => {
  smsChangeListeners.forEach((fn) => {
    try {
      fn();
    } catch (_) {}
  });
};

/**
 * Process a single raw SMS message through parser, validation, and storage
 */
export const processIncomingMessage = async (msg) => {
  const { messageId, sender = "", body = "", timestamp = Date.now() } = msg;

  if (!body) {
    if (SmsReceiverModule?.markMessageStatus) {
      await SmsReceiverModule.markMessageStatus(messageId, "ignored", "EMPTY");
    }
    return null;
  }

  // Record last received event
  await updateDetectionStats({
    last_received_event: new Date(Number(timestamp)).toISOString(),
  });

  // 1. Run parser
  const parsed = parseSms(body, sender, Number(timestamp));

  // 2. Handle rejected messages
  if (!parsed.isValid) {
    if (SmsReceiverModule?.markMessageStatus) {
      await SmsReceiverModule.markMessageStatus(messageId, "ignored", parsed.rejectionReason || "REJECTED");
    }
    await incrementDetectionStat("ignored_count", 1);
    return { status: "ignored", reason: parsed.rejectionReason };
  }

  // 3. Auto-categorize
  const customRules = await getCustomRules();
  const category = categorize(parsed.merchant, parsed.rawSms, customRules);

  // 4. Handle Low Confidence (store in unrecognized for review)
  if (parsed.confidence === "low") {
    await insertUnrecognizedSms({
      messageId,
      sender,
      body,
      amount: parsed.amount,
      reason: "LOW_CONFIDENCE",
      confidence: "low",
    });
    if (SmsReceiverModule?.markMessageStatus) {
      await SmsReceiverModule.markMessageStatus(messageId, "review", "LOW_CONFIDENCE");
    }
    await incrementDetectionStat("pending_review_count", 1);
    notifySmsChange();
    return { status: "review", confidence: "low" };
  }

  // 5. High or Medium Confidence: insert into local transactions database
  const isReviewRequired = parsed.confidence === "medium";
  const inserted = await insertTransaction({
    localId: `sms_${messageId}`,
    amount: parsed.amount,
    currency: parsed.currency || "INR",
    type: parsed.type,
    merchant: parsed.merchant,
    bank: parsed.bank,
    category,
    accountLast4: parsed.accountLast4,
    upiId: parsed.upiId,
    referenceNumber: parsed.referenceNumber,
    balanceAfter: parsed.balanceAfter,
    source: "sms",
    rawSms: parsed.rawSms,
    note: `Auto-detected via SMS (${parsed.bank})`,
    transactionDate: parsed.transactionDate,
    confidence: parsed.confidence,
    fingerprint: parsed.fingerprint,
    reviewRequired: isReviewRequired,
    syncState: "pending",
  });

  if (inserted.isDuplicate) {
    if (SmsReceiverModule?.markMessageStatus) {
      await SmsReceiverModule.markMessageStatus(messageId, "duplicate", "DUPLICATE");
    }
    await incrementDetectionStat("duplicate_count", 1);
    return { status: "duplicate" };
  }

  // Mark in native durable inbox as processed
  if (SmsReceiverModule?.markMessageStatus) {
    await SmsReceiverModule.markMessageStatus(
      messageId,
      isReviewRequired ? "review" : "processed",
      `₹${parsed.amount} to ${parsed.merchant}`
    );
  }

  const summary = `₹${parsed.amount} • ${parsed.merchant} (${parsed.bank})`;
  await updateDetectionStats({
    last_parsed_id: inserted.local_id,
    last_parsed_summary: summary,
  });

  if (isReviewRequired) {
    await incrementDetectionStat("pending_review_count", 1);
  }

  notifySmsChange();

  // Trigger sync queue in background
  syncNow().catch(() => {});

  return { status: "success", transaction: inserted };
};

/**
 * Drain pending inbox from native SQLite storage
 */
export const drainPendingInbox = async () => {
  if (Platform.OS !== "android" || !SmsReceiverModule?.getPendingMessages) {
    return;
  }
  if (isProcessingInbox) return;
  isProcessingInbox = true;

  try {
    const pending = await SmsReceiverModule.getPendingMessages();
    if (Array.isArray(pending) && pending.length > 0) {
      for (const msg of pending) {
        await processIncomingMessage(msg);
      }
    }
  } catch (e) {
    console.log("Error draining native SMS inbox:", e);
  } finally {
    isProcessingInbox = false;
  }
};

/**
 * Initialize native SMS receiver event listener and drain inbox
 */
export const initSmsService = () => {
  if (Platform.OS !== "android" || !SmsReceiverModule) {
    return () => {};
  }

  // 1. Drain any pending messages from durable native inbox
  drainPendingInbox();

  // 2. Set up listener for real-time messages
  if (!smsEmitter) {
    smsEmitter = new NativeEventEmitter(SmsReceiverModule);
  }

  const subscription = smsEmitter.addListener("onSmsReceived", async (msg) => {
    try {
      await processIncomingMessage(msg);
    } catch (e) {
      console.log("Error processing real-time SMS event:", e);
    }
  });

  return () => {
    subscription.remove();
  };
};

/**
 * Get combined health status for Automatic Detection
 */
export const getAutomaticDetectionHealth = async () => {
  let nativeHealth = {
    isReceiverRegistered: false,
    autoProcessEnabled: true,
    receiveSmsPermission: false,
    readSmsPermission: false,
    permissionsGranted: false,
    totalReceived: 0,
    lastReceivedTimestamp: 0,
  };

  if (Platform.OS === "android" && SmsReceiverModule?.getHealthStatus) {
    try {
      nativeHealth = await SmsReceiverModule.getHealthStatus();
    } catch (_) {}
  }

  const dbStats = await getDetectionStats();

  return {
    ...nativeHealth,
    lastReceivedEvent: dbStats.last_received_event,
    lastParsedId: dbStats.last_parsed_id,
    lastParsedSummary: dbStats.last_parsed_summary,
    ignoredCount: dbStats.ignored_count,
    duplicateCount: dbStats.duplicate_count,
    pendingReviewCount: dbStats.pending_review_count,
    autoProcessEnabled: nativeHealth.autoProcessEnabled,
  };
};

/**
 * Toggle automatic detection setting
 */
export const setAutomaticDetection = async (enabled) => {
  if (Platform.OS === "android" && SmsReceiverModule?.setAutomaticDetectionEnabled) {
    await SmsReceiverModule.setAutomaticDetectionEnabled(enabled);
  }
  await updateDetectionStats({ auto_process_enabled: enabled ? 1 : 0 });
};

/**
 * Open Android system app settings
 */
export const openAndroidSettings = async () => {
  if (Platform.OS === "android" && SmsReceiverModule?.openAppSettings) {
    await SmsReceiverModule.openAppSettings();
  }
};

/**
 * Check SMS permissions
 */
export const checkSmsPermissions = async () => {
  if (Platform.OS === "android" && SmsReceiverModule?.checkPermissions) {
    return await SmsReceiverModule.checkPermissions();
  }
  return { granted: false, receiveSms: false, readSms: false };
};
