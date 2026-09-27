import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  StatusBar,
  Alert,
  Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, Radius, FontSize, FontWeight } from "../../constants/theme";
import {
  getAutomaticDetectionHealth,
  setAutomaticDetection,
  openAndroidSettings,
  drainPendingInbox,
  processIncomingMessage,
} from "../../services/smsService";
import { parseSms } from "../../utils/smsParser";
import { getSyncState, syncNow } from "../../services/syncQueue";

const PRESET_MESSAGES = [
  {
    bank: "HDFC",
    sender: "AD-HDFCBK",
    text: "Sent Rs.450.00 from HDFC Bank A/C **1234 to SWIGGY on 25-09-24 via UPI Ref 426812345678. Bal: Rs.12450.00",
  },
  {
    bank: "SBI",
    sender: "VK-SBIINB",
    text: "Dear SBI User, your A/c ending 5678 has been credited by Rs. 25,000.00 on 24-09-24 by transfer from SALARY. Avl Bal: Rs. 45,200.00",
  },
  {
    bank: "AU Bank",
    sender: "BZ-AUBANK",
    text: "Rs 1,200.00 debited from A/c XX4321 on 26-Sep-24 towards ZOMATO. UPI Ref no 427011223344. Avl Bal: Rs 8,500.00 - AU Small Finance Bank",
  },
  {
    bank: "BoI",
    sender: "CP-BOISMS",
    text: "Your A/C ending 9876 is debited for Rs 350.00 on 27-09-2024 by UPI/427199887766/ChaiPoint. Avail Bal Rs 3210.00 - Bank of India",
  },
  {
    bank: "DBS",
    sender: "AD-DBSBNK",
    text: "Payment of INR 899.00 to NETFLIX from DBS Bank Account XX8899 on 25-09-2024 is successful. Ref: 9988776655.",
  },
  {
    bank: "ICICI",
    sender: "VM-ICICIB",
    text: "Dear Customer, your ICICI Bank Credit Card XX9012 has been debited for Rs 3,499.00 on 26-Sep-24 at ZARA. Avl lmt: Rs 75,000.",
  },
];

export default function DetectionHealthScreen({ navigation }) {
  const [health, setHealth] = useState(null);
  const [autoProcess, setAutoProcess] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncState, setSyncState] = useState(getSyncState());

  // Interactive Test Simulator states
  const [testText, setTestText] = useState(PRESET_MESSAGES[0].text);
  const [testSender, setTestSender] = useState(PRESET_MESSAGES[0].sender);
  const [testResult, setTestResult] = useState(null);

  const loadHealth = useCallback(async () => {
    try {
      const data = await getAutomaticDetectionHealth();
      setHealth(data);
      setAutoProcess(Boolean(data.autoProcessEnabled));
      setSyncState(getSyncState());
    } catch (e) {
      console.log("Health load error:", e);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const onRefresh = async () => {
    setRefreshing(true);
    await drainPendingInbox();
    await loadHealth();
    setRefreshing(false);
  };

  const handleToggleAutoProcess = async (value) => {
    setAutoProcess(value); // update UI immediately
    await setAutomaticDetection(value);
    // Don't reload health here — the native module may return stale state
    // causing the toggle to snap back. It will refresh on next focus.
  };

  const handleOpenSettings = async () => {
    await openAndroidSettings();
  };

  const handleManualDrain = async () => {
    await drainPendingInbox();
    await syncNow();
    await loadHealth();
    Alert.alert("Complete", "Pending SMS inbox drained and parsed.");
  };

  const handleSelectPreset = (item) => {
    setTestText(item.text);
    setTestSender(item.sender);
    setTestResult(null);
  };

  const handleRunSimulator = async () => {
    if (!testText.trim()) {
      Alert.alert("Missing Text", "Please enter or paste an SMS message to test.");
      return;
    }

    try {
      // 1. Preview parse
      const parsed = parseSms(testText.trim(), testSender.trim());
      setTestResult(parsed);

      if (!parsed.isValid) {
        Alert.alert("Parsed as Rejected", `Reason: ${parsed.rejectionReason}`);
        return;
      }

      // 2. Ingest into application pipeline
      const msgId = `sim_${Date.now()}`;
      const res = await processIncomingMessage({
        messageId: msgId,
        sender: testSender.trim() || "BANK-SMS",
        body: testText.trim(),
        timestamp: Date.now(),
      });

      await loadHealth();

      if (res?.status === "duplicate") {
        Alert.alert("Duplicate Prevented", "This exact transaction was already recognized. Deduplication engine prevented duplicate entry.");
      } else if (res?.status === "success") {
        Alert.alert(
          "Payment Successfully Recognized!",
          `• Bank: ${parsed.bank}\n• Amount: ₹${parsed.amount}\n• Type: ${parsed.type.toUpperCase()}\n• Payee: ${parsed.merchant}\n• Ref: ${parsed.referenceNumber || "N/A"}\n\nTransaction logged offline into SQLite and reflected in Dashboard & PieChart!`
        );
      }
    } catch (e) {
      console.log("Simulation error:", e);
      Alert.alert("Error", "Could not process test message.");
    }
  };

  const formatTimestamp = (ts) => {
    if (!ts) return "None recorded";
    const d = new Date(typeof ts === "number" ? ts : String(ts).replace(" ", "T"));
    if (isNaN(d.getTime())) return "None";
    return d.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
    >
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>SMS Radar Health</Text>
        <Text style={styles.subtitle}>Native Android SMS Ingestion & Multi-Bank Parser</Text>
      </View>

      {/* Privacy Notice Card */}
      <View style={styles.noticeCard}>
        <View style={styles.noticeIconWrap}>
          <Feather name="shield" size={18} color={Colors.primary} />
        </View>
        <View style={styles.noticeTextWrap}>
          <Text style={styles.noticeTitle}>OFFLINE-FIRST PRIVACY & SECURITY</Text>
          <Text style={styles.noticeBody}>
            RupeePulse uses a high-priority native Android BroadcastReceiver to parse bank transaction alerts completely offline. No SMS text leaves your phone.
          </Text>
        </View>
      </View>

      {/* ── INTERACTIVE SMS TEST SIMULATOR CARD ── */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Feather name="cpu" size={14} color={Colors.primary} style={{ marginRight: 6 }} />
          <Text style={styles.cardHeader}>PAYMENT RECOGNITION TEST SIMULATOR</Text>
        </View>
        <Text style={styles.simulatorDesc}>
          Test payment recognition from any bank right now, or paste your own bank SMS:
        </Text>

        {/* Preset Bank Chips */}
        <View style={styles.presetRow}>
          {PRESET_MESSAGES.map((item) => (
            <TouchableOpacity
              key={item.bank}
              style={[
                styles.presetChip,
                testText === item.text && styles.presetChipActive,
              ]}
              onPress={() => handleSelectPreset(item)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.presetChipText,
                  testText === item.text && styles.presetChipTextActive,
                ]}
              >
                {item.bank}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Sender Input */}
        <Text style={styles.inputLabel}>SENDER ID</Text>
        <TextInput
          style={styles.senderInput}
          value={testSender}
          onChangeText={setTestSender}
          placeholder="e.g. AD-HDFCBK, VK-SBIINB"
          placeholderTextColor={Colors.textMuted}
        />

        {/* SMS Body Input */}
        <Text style={styles.inputLabel}>SMS MESSAGE TEXT</Text>
        <TextInput
          style={styles.textArea}
          value={testText}
          onChangeText={(txt) => {
            setTestText(txt);
            setTestResult(null);
          }}
          multiline
          placeholder="Paste incoming bank SMS here..."
          placeholderTextColor={Colors.textMuted}
        />

        {/* Run Test Button */}
        <TouchableOpacity style={styles.testBtn} onPress={handleRunSimulator} activeOpacity={0.85}>
          <Feather name="zap" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text style={styles.testBtnText}>Test &amp; Ingest Payment</Text>
        </TouchableOpacity>

        {/* Live Parse Result Banner */}
        {testResult && (
          <View
            style={[
              styles.resultBox,
              {
                backgroundColor: testResult.isValid ? Colors.greenDim : Colors.redDim,
                borderColor: testResult.isValid ? Colors.greenBorder : Colors.redBorder,
              },
            ]}
          >
            <View style={styles.resultHeader}>
              <Feather
                name={testResult.isValid ? "check-circle" : "alert-circle"}
                size={14}
                color={testResult.isValid ? Colors.green : Colors.red}
                style={{ marginRight: 6 }}
              />
              <Text
                style={[
                  styles.resultTitle,
                  { color: testResult.isValid ? Colors.green : Colors.red },
                ]}
              >
                {testResult.isValid
                  ? `Recognized (${testResult.confidence.toUpperCase()} CONFIDENCE — SCORE: ${testResult.confidenceScore}/100)`
                  : `REJECTED: ${testResult.rejectionReason}`}
              </Text>
            </View>

            {testResult.isValid && (
              <View style={styles.resultGrid}>
                <Text style={styles.resultItem}>
                  <Text style={styles.resultBold}>Bank: </Text>{testResult.bank}
                </Text>
                <Text style={styles.resultItem}>
                  <Text style={styles.resultBold}>Amount: </Text>₹{testResult.amount}
                </Text>
                <Text style={styles.resultItem}>
                  <Text style={styles.resultBold}>Type: </Text>{testResult.type?.toUpperCase()}
                </Text>
                <Text style={styles.resultItem}>
                  <Text style={styles.resultBold}>Merchant: </Text>{testResult.merchant}
                </Text>
                {testResult.accountLast4 ? (
                  <Text style={styles.resultItem}>
                    <Text style={styles.resultBold}>Account: </Text>Ending {testResult.accountLast4}
                  </Text>
                ) : null}
                {testResult.referenceNumber ? (
                  <Text style={styles.resultItem}>
                    <Text style={styles.resultBold}>Ref/UTR: </Text>{testResult.referenceNumber}
                  </Text>
                ) : null}
              </View>
            )}
          </View>
        )}
      </View>

      {/* Auto Process Toggle */}
      <View style={styles.card}>
        <View style={styles.toggleRow}>
          <View style={styles.toggleTextWrap}>
            <Text style={styles.toggleTitle}>Automatically process transaction SMS</Text>
            <Text style={styles.toggleDesc}>
              When enabled, incoming bank transactions are automatically detected and saved into offline SQLite.
            </Text>
          </View>
          <Switch
            value={autoProcess}
            onValueChange={handleToggleAutoProcess}
            trackColor={{ false: Colors.border, true: Colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* Health Metrics & Status */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Feather name="activity" size={14} color={Colors.primary} style={{ marginRight: 6 }} />
          <Text style={styles.cardHeader}>DETECTION ENGINE METRICS</Text>
        </View>

        {/* Receiver Status */}
        <View style={styles.metricRow}>
          <View style={styles.metricLeft}>
            <Feather name="radio" size={15} color={Colors.green} style={styles.metricIcon} />
            <Text style={styles.metricLabel}>Native Receiver Status</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: Colors.greenDim }]}>
            <Text style={[styles.badgeText, { color: Colors.green }]}>
              {Platform.OS === "android" ? "Active (BroadcastReceiver)" : "Simulated (Dev Mode)"}
            </Text>
          </View>
        </View>

        {/* Permission Status */}
        <View style={styles.metricRow}>
          <View style={styles.metricLeft}>
            <Feather
              name="lock"
              size={15}
              color={health?.permissionsGranted ? Colors.green : Colors.amber}
              style={styles.metricIcon}
            />
            <Text style={styles.metricLabel}>SMS Permissions</Text>
          </View>
          <View
            style={[
              styles.badge,
              { backgroundColor: health?.permissionsGranted ? Colors.greenDim : Colors.amberDim },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: health?.permissionsGranted ? Colors.green : Colors.amber },
              ]}
            >
              {health?.permissionsGranted ? "Granted" : "Needs Permission"}
            </Text>
          </View>
        </View>

        {/* Last Received Event */}
        <View style={styles.metricRow}>
          <View style={styles.metricLeft}>
            <Feather name="inbox" size={15} color={Colors.textSecondary} style={styles.metricIcon} />
            <Text style={styles.metricLabel}>Last Received Event</Text>
          </View>
          <Text style={styles.metricVal}>
            {formatTimestamp(health?.lastReceivedEvent || health?.lastReceivedTimestamp)}
          </Text>
        </View>

        {/* Last Parsed Transaction */}
        <View style={styles.metricRow}>
          <View style={styles.metricLeft}>
            <Feather name="check-circle" size={15} color={Colors.green} style={styles.metricIcon} />
            <Text style={styles.metricLabel}>Last Parsed Transaction</Text>
          </View>
          <Text style={[styles.metricVal, { maxWidth: "55%" }]} numberOfLines={1}>
            {health?.lastParsedSummary || "None yet"}
          </Text>
        </View>

        {/* Ignored Messages */}
        <View style={styles.metricRow}>
          <View style={styles.metricLeft}>
            <Feather name="filter" size={15} color={Colors.textMuted} style={styles.metricIcon} />
            <Text style={styles.metricLabel}>Ignored Messages (OTPs/Promos)</Text>
          </View>
          <Text style={styles.metricVal}>{health?.ignoredCount || 0}</Text>
        </View>

        {/* Duplicate Messages Prevented */}
        <View style={styles.metricRow}>
          <View style={styles.metricLeft}>
            <Feather name="copy" size={15} color={Colors.textMuted} style={styles.metricIcon} />
            <Text style={styles.metricLabel}>Duplicates Prevented</Text>
          </View>
          <Text style={styles.metricVal}>{health?.duplicateCount || 0}</Text>
        </View>

        {/* Pending Review Messages */}
        <View style={styles.metricRow}>
          <View style={styles.metricLeft}>
            <Feather name="alert-triangle" size={15} color={Colors.amber} style={styles.metricIcon} />
            <Text style={styles.metricLabel}>Pending Review Messages</Text>
          </View>
          <Text style={[styles.metricVal, { color: (health?.pendingReviewCount || 0) > 0 ? Colors.amber : Colors.textPrimary }]}>
            {health?.pendingReviewCount || 0}
          </Text>
        </View>

        {/* Sync Status */}
        <View style={[styles.metricRow, { borderBottomWidth: 0 }]}>
          <View style={styles.metricLeft}>
            <Feather name="cloud" size={15} color={Colors.primary} style={styles.metricIcon} />
            <Text style={styles.metricLabel}>Cloud Sync Status</Text>
          </View>
          <Text
            style={[
              styles.metricVal,
              { color: syncState?.status === "synced" ? Colors.green : Colors.amber },
            ]}
          >
            {syncState?.status ? syncState.status.toUpperCase() : "IDLE"}
          </Text>
        </View>
      </View>

      {/* Action Buttons */}
      <View style={styles.actionContainer}>
        {Platform.OS === "android" && (
          <TouchableOpacity style={styles.settingsBtn} onPress={handleOpenSettings} activeOpacity={0.85}>
            <Feather name="settings" size={16} color={Colors.textPrimary} style={{ marginRight: 8 }} />
            <Text style={styles.settingsBtnText}>Open Android App Permissions</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.drainBtn} onPress={handleManualDrain} activeOpacity={0.85}>
          <Feather name="refresh-cw" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
          <Text style={styles.drainBtnText}>Process Pending SMS Inbox Now</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  content: { paddingHorizontal: Spacing.md, paddingTop: 56, paddingBottom: 120 },
  header: { marginBottom: Spacing.md },
  backBtn: { marginBottom: Spacing.xs },
  backText: { color: Colors.primary, fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  title: { fontSize: FontSize.xxl, fontWeight: FontWeight.bold, color: Colors.textPrimary, letterSpacing: -0.6 },
  subtitle: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
  noticeCard: {
    flexDirection: "row",
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  noticeIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.violetDim,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  noticeTextWrap: { flex: 1 },
  noticeTitle: { fontSize: 10, fontWeight: FontWeight.bold, color: Colors.primary, letterSpacing: 1 },
  noticeBody: { fontSize: 12, color: Colors.textSecondary, marginTop: 3, lineHeight: 18 },
  card: {
    backgroundColor: Colors.bgCard,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  cardHeader: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.textMuted,
    letterSpacing: 1.1,
  },
  simulatorDesc: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 12,
  },
  presetRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 12,
  },
  presetChip: {
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  presetChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  presetChipText: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  presetChipTextActive: {
    color: "#FFFFFF",
    fontWeight: FontWeight.bold,
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.textMuted,
    letterSpacing: 0.8,
    marginBottom: 4,
    marginTop: 4,
  },
  senderInput: {
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
  },
  textArea: {
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.border,
    minHeight: 64,
    textAlignVertical: "top",
    marginBottom: 12,
  },
  testBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 12,
  },
  testBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: FontWeight.bold,
  },
  resultBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  resultHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  resultTitle: {
    fontSize: 11,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.5,
  },
  resultGrid: {
    gap: 3,
  },
  resultItem: {
    fontSize: 12,
    color: Colors.textPrimary,
  },
  resultBold: {
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  toggleTextWrap: { flex: 1, paddingRight: 16 },
  toggleTitle: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, color: Colors.textPrimary },
  toggleDesc: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 4, lineHeight: 16 },
  metricRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  metricLeft: { flexDirection: "row", alignItems: "center" },
  metricIcon: { marginRight: 10 },
  metricLabel: { fontSize: FontSize.xs, color: Colors.textSecondary, fontWeight: FontWeight.medium },
  metricVal: { fontSize: FontSize.xs, color: Colors.textPrimary, fontWeight: FontWeight.bold },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  badgeText: { fontSize: 11, fontWeight: FontWeight.bold },
  actionContainer: {
    marginTop: Spacing.sm,
    gap: 10,
  },
  settingsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingVertical: 13,
  },
  settingsBtnText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  drainBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 13,
  },
  drainBtnText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: "#FFFFFF",
  },
});
