# PROJECT BRIEF & TECHNICAL SPECIFICATION: RupeePulse 💳⚡

> **Note for Claude / Report Generator**: Use this comprehensive document as the foundational source material to generate a complete, formal project report, engineering paper, or thesis documentation for **RupeePulse**.

---

## 1. Executive Summary & Problem Statement

- **Project Name**: RupeePulse 💳⚡
- **Tagline**: Automated UPI & Bank SMS Expense Tracker & Financial Intelligence System
- **Target Audience / Ecosystem**: Indian digital payments landscape (UPI via Google Pay, PhonePe, Paytm, CRED, Net Banking, and Credit/Debit cards).
- **Core Problem**:
  - The rapid adoption of Unified Payments Interface (UPI) in India has led to dozens of daily micro-transactions (groceries, chai, cab rides, food delivery).
  - Manual expense logging requires significant discipline and is quickly abandoned by over 80% of users.
  - Conventional automated expense trackers often compromise user privacy by uploading entire raw SMS threads to remote cloud servers or scraping user banking credentials.
- **Proposed Solution**:
  - **RupeePulse** is a privacy-preserving, offline-first personal financial management application.
  - An on-device native Android engine intercepts and decodes transactional SMS messages in real time.
  - Raw personal SMS text never leaves the user's handset. Only sanitized financial transaction objects (amount, payee, timestamp, category) are stored locally in an embedded SQLite database and synchronized with an encrypted cloud backend.

---

## 2. High-Level Architecture & System Design

RupeePulse is designed around an **Offline-First Edge Computing & Hybrid Client-Server Architecture**:

```
┌────────────────────────────────────────────────────────────────────────┐
│                          Android Client Device                         │
│                                                                        │
│  ┌─────────────────────────┐            ┌───────────────────────────┐  │
│  │  Telephony SMS Intent   │            │   Historical Inbox Scan   │  │
│  │  (SMS_RECEIVED Action)  │            │   (SmsInboxDbHelper.kt)   │  │
│  └────────────┬────────────┘            └─────────────┬─────────────┘  │
│               │                                       │                │
│               ▼                                       ▼                │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │            Kotlin Native Layer (SmsReceiverModule.kt)            │  │
│  └──────────────────────────────────┬───────────────────────────────┘  │
│                                     │ (JSI / Native Event Bridge)      │
│                                     ▼                                  │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │         React Native 0.86 JavaScript Runtime (Hermes Engine)     │  │
│  │  • Regex Financial Entity Extractor (smsParser.js)               │  │
│  │  • Rule-Based Merchant Classifier (categorize.js)                │  │
│  │  • Predictive Spending & Runway Forecaster (predictive.js)       │  │
│  └──────────────────┬───────────────────────────────┬───────────────┘  │
│                     │                               │                  │
│                     ▼                               ▼                  │
│  ┌──────────────────────────────────────┐  ┌────────────────────────┐  │
│  │ Embedded Relational Database         │  │ Presentation Layer     │  │
│  │ (expo-sqlite & Local Storage)        │  │ (React Navigation v6,  │  │
│  │ - Multi-user isolated data partition │  │  React Native SVG)     │  │
│  └──────────────────┬───────────────────┘  └────────────────────────┘  │
└─────────────────────┼──────────────────────────────────────────────────┘
                      │ Secure HTTPS REST API (JWT Authenticated)
                      ▼
┌────────────────────────────────────────────────────────────────────────┐
│                           Cloud Backend                                │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ Express.js REST API Server (Node.js LTS Runtime)                 │  │
│  │  • Token Authentication & Validation Middleware                  │  │
│  │  • Password Encryption via Salted Hashing (bcryptjs)             │  │
│  │  • Transaction Ledger & Aggregation Controllers                  │  │
│  └──────────────────────────────────┬───────────────────────────────┘  │
│                                     │ Mongoose ODM Layer               │
│                                     ▼                                  │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ MongoDB Atlas Cloud Database                                     │  │
│  │  • Users Collection (Profile, Budget Targets, Credentials)       │  │
│  │  • Transactions Collection (Indexed by User, Date, & Category)   │  │
│  └──────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Technology Stack Matrix

| Tier / Subsystem | Technology | Purpose & Implementation Details |
|---|---|---|
| **Mobile Runtime** | React Native `0.86.3` / Expo SDK `57.0.0` | Modern React framework running the **New React Architecture** (Fabric / TurboModules enabled) with the **Hermes** JavaScript engine for high-performance mobile execution. |
| **Android Native Bridge** | Kotlin `1.9+`, Android NDK `27`, CMake `3.22` | Custom native modules (`SmsBroadcastReceiver`, `SmsReceiverModule`, `SmsInboxDbHelper`) providing low-level access to Android Telephony and Content Resolvers. |
| **Local Storage** | `expo-sqlite` & `@react-native-async-storage` | Embedded SQLite engine providing full offline CRUD capabilities, instant queries, and local ledger synchronization. |
| **Navigation** | `@react-navigation/native` v6 | Native-stack and animated bottom tab navigator managing authenticated flows and nested screens. |
| **Data Visualization** | `react-native-svg` | Custom interactive SVG donut charts, budget rings, and spending trend curves. |
| **Backend Framework** | Node.js v20+ with Express.js | Scalable REST API with modular controllers, request validation, and centralized error handling. |
| **Database & ODM** | MongoDB Atlas with Mongoose `8.x` | NoSQL document database utilizing composite indexes on `(userId, date)` for high-throughput aggregation queries. |
| **Security & Cryptography** | `jsonwebtoken` (JWT), `bcryptjs` | Stateless session management with HMAC-SHA256 signatures; salted hashing with 10 salt rounds for stored credentials. |
| **Cloud Build / Packaging** | Expo Application Services (EAS CLI) | Headless Gradle release pipeline generating standalone production Android APKs (`app-release.apk`). |

---

## 4. In-Depth Component & Functional Breakdown

### 4.1 Native SMS Interception & Processing Pipeline
1. **Real-Time SMS Interception (`SmsBroadcastReceiver.kt`)**:
   - Listens to Android system broadcast `android.provider.Telephony.SMS_RECEIVED`.
   - Extracts SMS Protocol Data Units (PDUs), decodes sender address and message body, and triggers an asynchronous native event to the React Native JavaScript runtime.
2. **Historical Inbox Synchronization (`SmsInboxDbHelper.kt`)**:
   - Queries `content://sms/inbox` using Android `ContentResolver`.
   - Batch-retrieves historical messages from Indian banking alphanumeric sender headers (e.g., `AD-HDFCBK`, `VK-SBIINB`, `BP-ICICIB`, `AX-AXISBK`, `PAYTM`, `CP-KOTAKB`).
3. **Regex Heuristic Parser (`smsParser.js`)**:
   - Enforces strict multi-token filtering to discard non-transactional messages (OTPs, balance check requests, promotional spam).
   - Pattern matches and extracts:
     - **Transaction Type**: `debit`, `credit`, or `refund`.
     - **Denomination**: Currency formatted amounts in INR (`Rs.`, `INR`, `₹`).
     - **Payee / Merchant / VPA**: Clean entity name extracted from UPI identifiers (e.g., `swiggy@icici`, `merchant-upi@okaxis`) or narration texts (`sent to [Merchant]`, `debited for [Payee]`).
     - **Account Identifiers**: Masked bank account or card endings (e.g., `A/c XX4092`, `Card ending 8812`).
     - **Reference Codes**: UTR, RRN, or UPI Transaction IDs.
4. **Intelligent Merchant Categorization (`categorize.js`)**:
   - Rules engine categorizing transactions into primary life buckets:
     - *Food & Dining*: Swiggy, Zomato, Blinkit, Zepto, Starbucks, McDonald's, local bakeries.
     - *Transportation*: Uber, Ola, Rapido, Indian Railways (IRCTC), Metro, Fuel stations (HPCL, BPCL, IOCL).
     - *Shopping & E-Commerce*: Amazon, Flipkart, Myntra, Nykaa, Zara.
     - *Utilities & Subscriptions*: Electricity boards, Broadband providers, Netflix, Spotify, AWS, Google Services.
     - *Healthcare & Wellness*: Apollo, Netmeds, Practo, diagnostic clinics.
     - *Investments & Banking*: Zerodha, Groww, CRED, SIP transfers, ATM cash withdrawals.

### 4.2 Diagnostic & System Health Radar (`DetectionHealthScreen.js`)
- Dedicated in-app diagnostic dashboard that actively monitors:
  - **Android Runtime Permissions**: Checks `READ_SMS` and `RECEIVE_SMS` operational status.
  - **OEM Battery Saver Bypass**: Guides users to disable aggressive background battery optimizations (crucial on Xiaomi/MIUI, Samsung OneUI, and BBK/Oppo/Vivo devices).
  - **Parser Metric Telemetry**: Displays the ratio of successfully parsed messages vs. skipped non-financial SMS.

### 4.3 Financial Analytics & Predictive Engine (`AnalyticsScreen.js`, `predictive.js`)
- **Real-Time Cashflow & Balance**: Computes net monthly cashflow (Income minus Spends) with currency-aware formatting.
- **Budget Rings (`BudgetRing.js`)**: Visual dynamic gauge indicating budget exhaustion percentage against preset monthly thresholds.
- **Predictive Spending Forecaster (`predictive.js`)**: Calculates average daily spend velocity, projecting estimated end-of-month expenditure and alerting users when burn rate exceeds safe levels.
- **Fixed Commitments (`FixedExpensesScreen.js`)**: Identifies recurrent debit patterns (EMIs, home rent, SIP investments) to predict fixed obligations due before salary dates.

### 4.4 Shared Expenses & Splitwise Integration (`SplitwiseScreen.js`)
- Built-in peer ledger allowing users to split group expenses (dinners, trips, household groceries).
- Automatically calculates debt simplification graphs (who owes whom) with one-click settle-up action items.

### 4.5 Security, Privacy & Data Isolation Standards
- **Zero-Knowledge Architecture**: Raw personal messages never touch the network stack or remote servers. Only structured, non-identifiable financial ledger records are synchronized.
- **Strict Multi-User Isolation (`localDB.js`)**:
  - The SQLite database partitions records and purges unauthenticated cached sessions upon logout (`clearAllLocalData`).
  - Eliminates data leakage when multiple users share or switch accounts on the same mobile device.
- **Stateless Cloud Security**: Cloud endpoints require Bearer JWT tokens with signed expiry; database records enforce strict ownership validation at the Mongoose query level (`userId` binding).

---

## 5. REST API Specification

| HTTP Method | Route | Description | Security |
|---|---|---|---|
| `POST` | `/api/auth/register` | Create a new user account with encrypted password | Public |
| `POST` | `/api/auth/login` | Validate user credentials and return signed JWT | Public |
| `GET` | `/api/auth/profile` | Fetch authenticated user profile & preferences | Bearer JWT |
| `PUT` | `/api/auth/update-profile` | Update user display name, avatar, and monthly budget | Bearer JWT |
| `GET` | `/api/transactions` | Query transaction records (with category, date, and keyword filters) | Bearer JWT |
| `POST` | `/api/transactions` | Add a new manual or batch-synced transaction | Bearer JWT |
| `PUT` | `/api/transactions/:id` | Update transaction metadata, category, or note | Bearer JWT |
| `DELETE` | `/api/transactions/:id` | Remove a transaction from ledger | Bearer JWT |

---

## 6. Key Engineering Milestones & Solved Challenges

1. **Expo SDK 57 & React Native New Architecture Migration**:
   - Replaced obsolete legacy hooks (`ReactNativeHostWrapper`) with the modern `ExpoReactHostFactory.getDefaultReactHost` API.
   - Successfully configured and compiled CMake NDK toolchains for all 4 target Android architectures (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`).
2. **Android 14/15 Modern Manifest Compliance**:
   - Overrode restrictive `android:maxSdkVersion` annotations to ensure uninterrupted SMS receiver operation across the latest Android operating system revisions.
3. **High-Resilience Cloud EAS Build Pipeline**:
   - Resolved Gradle daemon memory constraints and configured cloud keystore signing to produce signed standalone release APKs (`app-release.apk`, ~89.8 MB).

---

## 7. Future Roadmap & Enhancement Scope

- **Bank Statement Importer**: PDF/CSV parser for offline net-banking statements from banks with password-protected statements.
- **UPI Deep-Linking**: Direct intent navigation to banking apps to settle peer debts initiated within the Splitwise module.
- **On-Device LLM Categorization**: Integration of lightweight local models (e.g. MobileBERT / Gemma 2B nano) for context-aware expense categorization without cloud dependency.
- **Smart Push Alerts**: Push notifications alerting users immediately upon detecting irregular or high-value debit spikes.
