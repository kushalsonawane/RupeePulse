# RupeePulse — Transfer & Setup Guide for New PC

This guide walks you through setting up and running RupeePulse on a new computer.

---

## 1. Prerequisites on the New PC

Make sure the following are installed:
1. **Node.js**: v18 or v20+ (Download from [nodejs.org](https://nodejs.org/))
2. **Git**: (Download from [git-scm.com](https://git-scm.com/))
3. **Java JDK**: JDK 17 (Recommended: OpenJDK 17 or Oracle JDK 17)
4. **Android Studio**:
   - Install **Android SDK Platform 34 or 35** and **Android SDK Build-Tools**.
   - Set up an Android Virtual Device (AVD / Emulator) or enable **USB Debugging** on an Android phone.
   - Configure Environment Variables:
     - `ANDROID_HOME` pointing to your Android SDK (e.g. `C:\Users\<User>\AppData\Local\Android\Sdk`)
     - Add `%ANDROID_HOME%\platform-tools` to your system `PATH`.

---

## 2. Setting Up the Backend

Open a terminal inside the project root:

```bash
cd backend
npm install
npm run dev
```

* The backend server will start on `http://localhost:5000` (or `http://10.0.2.2:5000` for Android emulator).
* Check the terminal output to ensure MongoDB or local mock mode is connected.

---

## 3. Setting Up the Mobile App (React Native / Expo)

Open a **second terminal**:

```bash
cd mobile
npm install
npm run android
```

### What `npm run android` does:
1. Compiles the native Android code including `SmsBroadcastReceiver` and `SmsInboxDbHelper`.
2. Starts the Metro Bundler on port 8081.
3. Automatically installs and launches **RupeePulse** on your connected Android device or emulator.

---

## 4. First-Time In-App Configuration

1. **SMS Radar Permission**:
   - When the app opens, navigate to **SMS Radar** (from Home Dashboard or More -> Detection Health).
   - Tap **Open Android App Permissions** and grant **SMS (Receive & Read)** permission so incoming bank transaction alerts are auto-detected.
2. **Testing Without Waiting for Bank SMS**:
   - On the **SMS Radar** screen, use the **Payment Recognition Test Simulator**.
   - Tap any preset bank button (**HDFC**, **SBI**, **AU Bank**, **BoI**, **DBS**, or **ICICI**) or paste your own bank SMS.
   - Tap **Test & Ingest Payment** to see it immediately reflect on your Dashboard and Donut PieChart!

---

## 5. Troubleshooting

* **Android build fails due to SDK version**:
  Ensure Android Studio has SDK Platforms 34/35 and NDK installed via Tools -> SDK Manager.
* **Metro bundler port conflict**:
  If port 8081 is busy, run: `npx expo start --clear` in `mobile/`.
* **Database Reset (if needed)**:
  To clear local SQLite cache on the device, uninstall and reinstall the app, or clear App Data in Android App Settings.
