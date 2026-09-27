# RupeePulse — Repository Audit Report

**Auditor:** Senior Staff-level Mobile / Backend / Native Android Engineer  
**Audit Date:** 2026-09-27  
**Repository:** `kushalsonawane/RupeePulse`  
**Expo SDK:** 54.x · React Native: 0.81.5 · Backend: Node.js/Express on Vercel

---

## 1. Current Architecture (Before Changes)

```
RupeePulse/
├── backend/                        # Express.js + Mongoose on Vercel
│   └── src/
│       ├── server.js               # Entry point, CORS open to all origins
│       ├── config/db.js            # MongoDB Atlas connection
│       ├── controllers/
│       │   ├── authController.js   # JWT auth (30-day tokens, no refresh)
│       │   └── transactionController.js
│       ├── middleware/auth.js      # JWT verify middleware
│       ├── models/
│       │   ├── User.js             # Mongoose user + bcrypt
│       │   └── Transaction.js      # Transaction schema
│       └── routes/
│
└── mobile/                         # React Native + Expo (managed workflow)
    ├── App.js                      # Nav setup + initDB()
    ├── app.json                    # No config plugin, no prebuild
    ├── eas.json
    └── src/
        ├── constants/theme.js
        ├── context/AuthContext.js  # JWT stored in SQLite plaintext
        ├── services/
        │   ├── api.js              # Axios to Vercel prod URL (hardcoded)
        │   └── localDB.js          # expo-sqlite, WAL, 5 tables
        ├── utils/
        │   ├── smsParser.js        # JS-only regex parser — NO native layer
        │   ├── categorize.js
        │   └── predictive.js
        ├── components/
        └── screens/
            ├── auth/
            └── main/
                ├── DashboardScreen.js   ← clipboard ingestion lives here
                ├── TransactionsScreen.js
                ├── AnalyticsScreen.js
                ├── SettingsScreen.js
                ├── FixedExpensesScreen.js
                └── SplitwiseScreen.js
```

---

## 2. CRITICAL DEFECTS — Why Real SMS Detection Currently Fails

### DEFECT 1 — NO NATIVE SMS RECEIVER EXISTS (Root Cause)

**Severity: P0 — BLOCKING**

There is **zero native Android code** in this repository.

- No `android/` directory (`expo prebuild` has never been run)
- No `SmsReceiver.java` or `SmsReceiver.kt`
- No `BroadcastReceiver` registered in `AndroidManifest.xml`
- No Expo config plugin that adds SMS receiver entries
- No native module bridging SMS to JavaScript

**There is no mechanism by which a real bank SMS arriving on the Android device can
ever be detected by this app — open, backgrounded, or closed.**

The `RECEIVE_SMS` / `READ_SMS` permissions declared in `app.json` will appear in the
APK manifest, but since no receiver is registered for
`android.provider.Telephony.SMS_RECEIVED`, the permissions are completely unused.

**This is the single largest failure of the project.**

---

### DEFECT 2 — CLIPBOARD INGESTION IS THE ONLY DETECTION PATH

**Severity: P0 — ARCHITECTURAL VIOLATION**

The sole "automatic" detection is in `DashboardScreen.js`, lines 73-89:

```js
const checkClipboard = useCallback(async () => {
  try {
    const text = await Clipboard.getStringAsync();
    if (!text || text.length < 10) return;
    // parses clipboard text as if it were an SMS
  } catch (_) {}  // SWALLOWED ERROR
}, []);
```

Problems:
1. Not automatic. The user must manually copy the SMS text.
2. Only runs in the foreground (on screen focus and mount).
3. Android 10+ blocks clipboard access in the background — returns empty string.
4. Error silently swallowed.
5. The empty state message says "Copy a bank SMS and pull to refresh" — explicitly
   admitting this is manual.
6. Reads entire clipboard contents including unintended sensitive data.
7. Raw SMS bodies (with OTPs, account numbers, UPI IDs) are stored in SQLite
   and synced to MongoDB — a privacy violation.

**The real production ingestion path:**  
user copies SMS → opens app → app reads clipboard → user confirms.  
This is manual, fragile, and privacy-questionable.

---

### DEFECT 3 — SWALLOWED ERRORS THROUGHOUT

**Severity: P1**

Every async operation uses `catch (_) {}` or `catch (e) { console.log() }`.
If the SQLite database fails to initialize, the app silently shows an empty screen.

Key locations:
- `DashboardScreen.js:88` — clipboard check discarded
- `DashboardScreen.js:100` — sync failure discarded
- `DashboardScreen.js:146` — logClipboardTransaction discarded
- `App.js:141` — DB init failure logged then ignored
- `AnalyticsScreen.js:82` — all analytics load errors discarded
- `SplitwiseScreen.js:29` — split load discarded
- `FixedExpensesScreen.js:27` — expense load discarded

---

### DEFECT 4 — JWT STORED IN PLAINTEXT SQLITE

**Severity: P1**

`localDB.js` stores the JWT token in a SQLite table in plaintext.  
On a rooted device or via ADB the token can be trivially extracted.  
Correct approach: `expo-secure-store`.

---

### DEFECT 5 — HARDCODED FALLBACK JWT SECRET

**Severity: P1**

`authController.js` line 6:
```js
const secret = process.env.JWT_SECRET || "rupeepulse_default_jwt_secret_key_12345";
```

If the environment variable is missing, anyone who knows this string (now public
in the GitHub repo) can forge valid JWTs. The fallback must be removed.

---

### DEFECT 6 — RAW SMS SYNCED TO CLOUD BY DEFAULT

**Severity: P1 — Privacy**

`parseSms()` returns `rawSms: smsBody`. This is stored in SQLite and the sync
endpoint uploads it to MongoDB. Bank SMS messages contain account digits, card
numbers, transaction references, and UPI IDs. Uploading these by default without
explicit consent would fail Play Store policy review for SMS-permission apps.

---

### DEFECT 7 — NO DEDUPLICATION LOGIC

**Severity: P1**

`insertTransaction` uses `INSERT OR IGNORE` based on `local_id`, but:
```js
const generateLocalId = () => `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
```

Two calls for the same bank SMS will generate two different `local_id` values and
create two duplicate transactions. There is no fingerprinting by
(sender + amount + reference + account4 + timestamp).

---

### DEFECT 8 — SMS PARSER PRODUCES FALSE POSITIVES

**Severity: P2**

The financial SMS filter:
```js
/debited|credited|paid|received|upi|transaction|payment|balance|account|a\/c/i
```

This matches OTP messages, balance alerts, promotional messages, login alerts,
and phishing warnings. The parser has:
- No confidence scoring
- No OTP rejection
- No promotional filter
- No sender ID validation

It defaults `detectType` to `"debit"` when direction is ambiguous — creating
phantom debit transactions from non-transactional messages.

---

### DEFECT 9 — PARSER OUTPUT SCHEMA MISMATCH

**Severity: P2**

Parser returns: `{ amount, type, bank, merchant, rawSms }`  
DB insert expects: `{ amount, type, merchant, bank, category, rawSms, note, transactionDate }`

`insertTransaction` uses `txn.transactionDate || new Date().toISOString()` — so all
SMS-derived transactions are timestamped at the time of clipboard processing, not at
the actual transaction time. This corrupts monthly grouping.

---

### DEFECT 10 — OPEN CORS IN PRODUCTION

**Severity: P2**

`server.js`: `app.use(cors())` — allows any origin to call the API.

---

### DEFECT 11 — NO RATE LIMITING ON AUTH ENDPOINTS

**Severity: P2**

`/api/auth/login` and `/api/auth/register` accept unlimited requests.

---

### DEFECT 12 — setUser DOES NOT EXIST IN AuthContext

**Severity: P2**

`SettingsScreen.js` line 24:
```js
const { user, logout, setUser } = useAuth();
```

`AuthContext.js` does not export `setUser`. This throws a silent runtime error
when `handleSaveBudgets` calls `setUser(updatedUser)`. Budget saving is broken.

---

### DEFECT 13 — SYNC MARKS ALL TRANSACTIONS AS SYNCED EVEN IF SOME FAIL

**Severity: P2**

```js
await apiSyncTransactions(unsync);
for (const t of unsync) await markAsSynced(t.local_id);
```

If the API call partially succeeds, all transactions are marked synced locally.
Failed transactions are silently lost from the retry queue.

---

### DEFECT 14 — DB INIT FAILURE IS SILENT

**Severity: P2**

`App.js`: `initDB().catch((e) => console.log("DB init error:", e))` — if
SQLite fails to initialize, all subsequent DB calls crash silently.

---

### DEFECT 15 — NO PROGUARD / R8 RULES

**Severity: P3**

Currently not applicable (no native code), but required when the native receiver
is added — R8 will strip receiver classes without explicit keep rules.

---

### DEFECT 16 — TUNNEL HEADER IN PRODUCTION API

**Severity: P3**

`api.js`: `"Bypass-Tunnel-Reminder": "true"` — a development tunnel header
sent to the production Vercel API.

---

### DEFECT 17 — NO REACT ERROR BOUNDARIES

**Severity: P3**

Any unhandled exception in a screen component crashes the entire app to a white
screen with no recovery path.

---

### DEFECT 18 — ONEDRIVE SYNC CONFLICT DUPLICATES

**Severity: P3 — Code Hygiene**

Files named `*-DESKTOP-PSO8IB6.js` existed (OneDrive sync conflicts). Removed
during git cleanup. Root cause: repo stored in OneDrive.

---

### DEFECT 19 — TRANSACTION DATE FIELD NAME INCONSISTENCY

**Severity: P3**

`insertTransaction` stores to column `transaction_date` via camelCase param
`txn.transactionDate`. `AnalyticsScreen.js` reads `t.transaction_date`. The
SQLite driver returns snake_case so reads work, but it is fragile and should be
normalized.

---

### DEFECT 20 — NO TESTS EXIST

**Severity: P2**

Zero test files in the repository. No parser, DB, API, or component tests.

---

## 3. SMS Detection Status by App State

| App State | Works? | Reason |
|-----------|--------|--------|
| Foreground | No | No BroadcastReceiver. Clipboard requires manual copy. |
| Backgrounded | No | No native receiver. Clipboard blocked Android 10+. |
| Swiped away | No | No native receiver. No background service. JS dead. |
| Device restarted | No | No receiver registered. No BOOT_COMPLETED handler. |
| JS bridge not loaded | No | All logic is in JS only. |
| No internet | Partial | SQLite works. But no auto-ingestion anyway. |

**Honest summary: The app cannot detect any bank SMS automatically in any state.**

---

## 4. Files That Need to Change

### New Files Required
- `mobile/android/` — Full prebuild required
- `mobile/android/app/src/main/java/com/rupeepulse/app/SmsReceiver.java`
- `mobile/android/app/src/main/java/com/rupeepulse/app/SmsInboxModule.java`
- `mobile/android/app/src/main/AndroidManifest.xml`
- `mobile/plugins/withSmsReceiver.js` — Expo config plugin
- `mobile/src/utils/smsParser.v2.js` — Provider profiles + confidence scoring
- `mobile/src/services/syncQueue.js` — Outbox with exponential backoff retry
- `mobile/src/screens/main/AutoDetectionScreen.js` — Health center
- `mobile/src/screens/main/DeveloperTestScreen.js` — Dev harness
- `__tests__/parser.test.js`, `__tests__/dedup.test.js`, `__tests__/sync.test.js`
- `backend/__tests__/auth.test.js`, `backend/__tests__/transactions.test.js`
- `REAL_DEVICE_TEST_PLAN.md`

### Files That Must Be Modified

| File | Changes Required |
|------|-----------------|
| `mobile/app.json` | Add config plugin |
| `mobile/App.js` | Remove clipboard code, add error boundary |
| `mobile/src/services/localDB.js` | Add sms_inbox, sync_outbox, idempotency, fingerprint |
| `mobile/src/services/api.js` | Remove tunnel header, env-based URL, 401 interceptor |
| `mobile/src/context/AuthContext.js` | expo-secure-store for JWT, fix exports |
| `mobile/src/utils/smsParser.js` | Full rewrite with provider profiles |
| `mobile/src/screens/main/DashboardScreen.js` | Remove clipboard ingestion |
| `mobile/src/screens/main/SettingsScreen.js` | Fix setUser bug, add SMS status card |
| `backend/src/server.js` | Restrict CORS, add rate limiting |
| `backend/src/controllers/authController.js` | Remove hardcoded fallback secret |
| `backend/src/controllers/transactionController.js` | Fix partial sync, no raw SMS |
| `backend/src/models/Transaction.js` | Add idempotencyKey, source, parserVersion |

---

## 5. Proposed Architecture After Rebuild

```
Incoming SMS
  |
  v
[Android BroadcastReceiver — SmsReceiver.java]
  Pure Java. No React Native dependency.
  Reads PDUs, concatenates multipart messages.
  Captures: sender, body, timestamp, simSlot.
  Persists immediately to native SQLite inbox.
  Returns quickly. No network calls. No JS required.
  |
  v
[Native SQLite Inbox — sms_inbox table]
  status: pending | processing | accepted | rejected | duplicate
  |
  v
[Expo Module Bridge — SmsInboxModule]
  Exposes: getInboxMessages(), markProcessed(), clearInbox()
  Called when app comes to foreground or on AppState change
  |
  v
[JS Parser — smsParser.v2.js]
  Provider profiles: HDFC, SBI, ICICI, Axis, Kotak, PNB,
    Bank of Baroda, IDFC, Yes Bank, IndusInd, Paytm, PhonePe,
    Google Pay, CRED, generic fallback
  Confidence scoring (0.0-1.0)
  OTP rejection, promotional rejection, false positive filter
  Returns: { eventId, transactionType, amount, merchant,
             normalizedMerchant, confidence, requiresReview,
             rawMessageHash, parserVersion, ... }
  |
  v
[Deduplication Layer]
  fingerprint = hash(sender + amount + ref + account4 + normalizedTimestamp)
  Check against local DB fingerprint index
  Reject if duplicate
  |
  v
[Local Transaction DB — expo-sqlite]
  confidence < 0.70 -> review_inbox (not main transactions)
  confidence 0.70-0.89 -> transaction with requiresReview=true
  confidence >= 0.90 -> confirmed transaction
  Immediately available to UI
  |
  v
[UI Update — React state / event]
  No server round-trip needed
  |
  v
[Sync Outbox]
  Queue unsynced transactions
  Network check via expo-network
  Batch upload (max 50 per batch)
  Idempotency keys per transaction
  Exponential backoff: 1s, 2s, 4s, 8s, 16s (max 5 retries)
  On partial failure: retry only failed items
  |
  v
[Backend — Node.js / Express / MongoDB]
  Idempotent upsert by idempotencyKey
  Server-side validation of all fields
  No raw SMS stored by default
  Rate-limited auth endpoints
  Proper CORS to known origins only
```

---

## 6. Test Plan

### Parser Unit Tests (automated)
- [ ] HDFC debit SMS → type:debit, correct amount, correct merchant
- [ ] SBI credit SMS → type:credit
- [ ] ICICI UPI debit → type:debit, source:UPI
- [ ] OTP message → null (rejected)
- [ ] Promotional message → null (rejected)
- [ ] Balance-only message → null (rejected)
- [ ] Ambiguous message → confidence < 0.70
- [ ] Multipart SMS concatenation
- [ ] Amount with commas (Rs.1,50,000.00)
- [ ] Amount with Indian number format
- [ ] All provider profiles parse correctly
- [ ] Duplicate fingerprint detection

### Database Tests (automated)
- [ ] insertTransaction idempotent on duplicate fingerprint
- [ ] getUnsyncedTransactions returns only unsynced
- [ ] markAsSynced works for batch
- [ ] SMS inbox table persists across app restart

### Sync Tests (automated with mock API)
- [ ] Partial server failure marks only successful as synced
- [ ] Network unavailable -> queued for later
- [ ] Retry with exponential backoff
- [ ] 401 response triggers logout
- [ ] Idempotency: same transaction sent twice does not duplicate on server

### Backend Tests (automated)
- [ ] Register with invalid email -> 400
- [ ] Login with wrong password -> 401
- [ ] Sync with no auth -> 401
- [ ] Rate limit triggers on repeated login attempts
- [ ] Duplicate localId -> safe upsert (no 500)
- [ ] Missing required fields -> 400

### Physical Device Tests (see REAL_DEVICE_TEST_PLAN.md)
- [ ] Custom development build installs correctly
- [ ] SMS permission onboarding flow works
- [ ] Native receiver survives app backgrounded
- [ ] Native receiver survives app swipe-kill
- [ ] Native receiver survives device reboot
- [ ] Real bank SMS triggers transaction (requires live bank transaction)
- [ ] Developer test harness creates correct transaction from fixture
- [ ] Offline mode queues correctly
- [ ] Sync happens automatically on reconnect

---

## 7. Known Android and Play Store Limitations (Honest)

### Android Restrictions
1. RECEIVE_SMS is a dangerous permission — users must explicitly grant it.
   On Android 13+ the exact permission name is shown. Many users decline.
2. Android 10+ restricts SMS access for non-default SMS apps.
3. OEM battery optimization (Samsung, Xiaomi, OnePlus, Oppo, Realme, Vivo)
   can terminate background receivers. Users may need to manually disable
   battery optimization for RupeePulse.
4. OEM Force Stop prevents receiver delivery even on foreground.
5. Android 14+: receivers must be exported with android:exported="true".
6. Multipart SMS must be reassembled manually from PDU parts.

### Play Store Policy
1. SMS permissions require policy declaration in Play Console.
   Google requires: privacy policy URL, explanation of use, declaration
   that OTPs are not used for financial actions. Manual review may be triggered.
2. RECEIVE_SMS without being the default SMS app is accepted for financial
   tracking apps, but Google can request review at any time.
3. The app must not claim to handle all SMS types.

### What Cannot Be Guaranteed
- Every bank's SMS format is supported (new banks and formats need parser updates)
- OEM devices will not kill the receiver
- SMS delivery at all (network, DND, SIM issues)
- The user grants the RECEIVE_SMS permission
- A physical transaction generates an SMS (many banks use push notifications)

---

## 8. Execution Sequence for Rebuild

1. Run `expo prebuild` to generate `android/`
2. Write `SmsReceiver.java` — pure Java BroadcastReceiver
3. Write `SmsInboxModule.java` — Expo native module bridge
4. Write config plugin `withSmsReceiver.js`
5. Register receiver in `AndroidManifest.xml` via plugin
6. Rewrite `smsParser.js` with provider profiles and confidence scoring
7. Rewrite `localDB.js` to add inbox, outbox, idempotency, fingerprint tables
8. Fix `AuthContext.js` to use `expo-secure-store`
9. Fix `SettingsScreen.js` setUser bug, add SMS status card
10. Rewrite sync with per-item failure tracking
11. Add rate limiting and CORS to backend
12. Harden backend auth (remove fallback secret, add email validation)
13. Redesign UI (dashboard, transactions, insights, new navigation)
14. Add Developer Test Harness screen
15. Add Automatic Detection Health screen
16. Write parser unit tests
17. Write sync tests
18. Write backend tests
19. Build development APK and install on physical device
20. Run REAL_DEVICE_TEST_PLAN.md
21. Build preview APK for QA

---

## 9. Immediate Safe Wins (No Breaking Changes Required)

1. Fix SettingsScreen.js setUser crash -> use updateUserBudgets
2. Remove Bypass-Tunnel-Reminder header from api.js
3. Remove raw SMS from sync payload by default
4. Fix sync to mark only successfully synced transactions
5. Add error boundaries to the navigation root
6. Fix DB init error handling in App.js
7. Restrict CORS in backend to known origins
8. Add rate limiting to auth endpoints
9. Remove hardcoded JWT fallback secret
10. Label clipboard detection as "Developer Testing Tool"

---

*Audit created by direct inspection of every file in the repository.
No assumptions made about intended behavior — only actual behavior documented.*
