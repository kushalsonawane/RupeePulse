import * as Network from "expo-network";
import {
  getUnsyncedTransactions,
  markTransactionsSynced,
  recordSyncFailure,
  getSyncCounts,
} from "./localDB";
import { apiSyncTransactions } from "./api";

let isSyncing = false;
let syncListeners = [];
let syncState = {
  status: "idle", // "idle" | "syncing" | "synced" | "offline" | "error"
  pendingCount: 0,
  failedCount: 0,
  lastSyncTimestamp: null,
  lastSyncError: null,
};

const notifyListeners = () => {
  syncListeners.forEach((fn) => {
    try {
      fn(syncState);
    } catch (_) {}
  });
};

export const subscribeToSyncState = (callback) => {
  syncListeners.push(callback);
  callback(syncState);
  return () => {
    syncListeners = syncListeners.filter((cb) => cb !== callback);
  };
};

export const getSyncState = () => ({ ...syncState });

/**
 * Execute the sync queue against the backend
 */
export const syncNow = async () => {
  if (isSyncing) return syncState;
  isSyncing = true;

  try {
    const netState = await Network.getNetworkStateAsync();
    if (!netState.isConnected || !netState.isInternetReachable) {
      const counts = await getSyncCounts();
      syncState = {
        ...syncState,
        status: "offline",
        pendingCount: counts.pending,
        failedCount: counts.failed,
      };
      notifyListeners();
      isSyncing = false;
      return syncState;
    }

    syncState = { ...syncState, status: "syncing" };
    notifyListeners();

    const unsynced = await getUnsyncedTransactions(100);
    if (!unsynced || unsynced.length === 0) {
      syncState = {
        ...syncState,
        status: "synced",
        pendingCount: 0,
        failedCount: 0,
        lastSyncTimestamp: Date.now(),
        lastSyncError: null,
      };
      notifyListeners();
      isSyncing = false;
      return syncState;
    }

    // Prepare payload without uploading raw SMS text (privacy protection)
    const payload = unsynced.map((t) => ({
      localId: t.local_id,
      idempotencyKey: t.idempotency_key,
      fingerprint: t.fingerprint || "",
      amount: t.amount,
      currency: t.currency || "INR",
      type: t.type,
      merchant: t.merchant,
      bank: t.bank,
      category: t.category,
      accountLast4: t.account_last4 || "",
      upiId: t.upi_id || "",
      referenceNumber: t.reference_number || "",
      balanceAfter: t.balance_after,
      source: t.source || "manual",
      note: t.note || "",
      transactionDate: t.transaction_date,
      confidence: t.confidence || "high",
      isEdited: Boolean(t.user_edited),
      reviewRequired: Boolean(t.review_required),
    }));

    const response = await apiSyncTransactions(payload);
    const { items = [] } = response.data || {};

    if (items.length > 0) {
      await markTransactionsSynced(items);
    }

    const counts = await getSyncCounts();
    syncState = {
      ...syncState,
      status: "synced",
      pendingCount: counts.pending,
      failedCount: counts.failed,
      lastSyncTimestamp: Date.now(),
      lastSyncError: null,
    };
    notifyListeners();

  } catch (error) {
    console.log("Sync Queue Error:", error?.message);
    const errMsg = error?.response?.data?.message || error?.message || "Sync failed";

    // Mark current batch with failure and increment retry count
    try {
      const unsynced = await getUnsyncedTransactions(100);
      for (const t of unsynced) {
        await recordSyncFailure(t.local_id, errMsg);
      }
      const counts = await getSyncCounts();
      syncState = {
        ...syncState,
        status: "error",
        pendingCount: counts.pending,
        failedCount: counts.failed,
        lastSyncError: errMsg,
      };
    } catch (_) {
      syncState = { ...syncState, status: "error", lastSyncError: errMsg };
    }
    notifyListeners();
  } finally {
    isSyncing = false;
  }

  return syncState;
};
