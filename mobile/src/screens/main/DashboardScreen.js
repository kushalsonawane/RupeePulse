import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Platform,
  TextInput,
  Modal,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import * as Clipboard from "expo-clipboard";
import * as Network from "expo-network";
import {
  Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig,
} from "../../constants/theme";
import { useAuth } from "../../context/AuthContext";
import { Feather } from "@expo/vector-icons";
import TransactionCard from "../../components/TransactionCard";
import {
  getTransactions,
  getMonthlySummaryLocal,
  insertTransaction,
  getUnsyncedTransactions,
  markAsSynced,
  getCustomRules,
  insertCustomRule,
} from "../../services/localDB";
import { parseSms } from "../../utils/smsParser";
import { categorize } from "../../utils/categorize";
import { apiSyncTransactions } from "../../services/api";

export default function DashboardScreen({ navigation }) {
  const { user, logout } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState({
    food: 0, travel: 0, bills: 0, shopping: 0, entertainment: 0, others: 0,
  });
  const [totalSpent, setTotalSpent] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [syncStatus, setSyncStatus] = useState("idle");
  const [clipboardBanner, setClipboardBanner] = useState(null);
  const [clipboardCategory, setClipboardCategory] = useState("others");
  const [clipboardRemember, setClipboardRemember] = useState(false);
  const lastClipboardText = useRef(""); // Track already-processed SMS to avoid re-showing

  const [modalVisible, setModalVisible] = useState(false);
  const [manualAmount, setManualAmount] = useState("");
  const [manualMerchant, setManualMerchant] = useState("");
  const [manualCategory, setManualCategory] = useState("bills");
  const [manualType, setManualType] = useState("debit");
  const [manualNote, setManualNote] = useState("");

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const loadData = useCallback(async () => {
    try {
      const txns = await getTransactions({ month: currentMonth, year: currentYear, limit: 15 });
      setTransactions(txns);
      const { summary: s, totalSpent: t } = await getMonthlySummaryLocal(currentMonth, currentYear);
      setSummary(s);
      setTotalSpent(t);
    } catch (e) {
      console.log("Load data error:", e);
    }
  }, []);

  const checkClipboard = useCallback(async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text || text.length < 10) return;
      // Skip if we already processed this exact clipboard text
      if (text === lastClipboardText.current) return;
      const parsed = parseSms(text);
      if (parsed && parsed.amount) {
        const rules = await getCustomRules();
        const category = categorize(parsed.merchant, parsed.rawSms, rules);
        lastClipboardText.current = text; // Mark as seen
        setClipboardCategory(category || "others"); // Pre-select detected category
        setClipboardRemember(false);
        setClipboardBanner({ ...parsed, category });
      }
    } catch (_) {}
  }, []);

  const syncToCloud = useCallback(async () => {
    try {
      const net = await Network.getNetworkStateAsync();
      if (!net.isConnected) { setSyncStatus("offline"); return; }
      const unsync = await getUnsyncedTransactions();
      if (!unsync.length) { setSyncStatus("synced"); return; }
      await apiSyncTransactions(unsync);
      for (const t of unsync) await markAsSynced(t.local_id);
      setSyncStatus("synced");
    } catch (_) { setSyncStatus("offline"); }
  }, []);

  useEffect(() => {
    loadData();
    checkClipboard();
    syncToCloud();
  }, []);

  // Re-check clipboard every time user navigates back to this screen
  useFocusEffect(
    useCallback(() => {
      checkClipboard();
    }, [checkClipboard])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    await checkClipboard();
    await syncToCloud();
    setRefreshing(false);
  }, []);

  const logClipboardTransaction = async () => {
    if (!clipboardBanner) return;
    const finalCategory = clipboardCategory;
    try {
      await insertTransaction({
        amount: clipboardBanner.amount,
        type: clipboardBanner.type,
        merchant: clipboardBanner.merchant || "Unknown",
        bank: clipboardBanner.bank || "Bank",
        category: finalCategory,
        note: "",
      });
      // Save custom rule if user asked to remember
      if (clipboardRemember && clipboardBanner.merchant && clipboardBanner.merchant !== "Unknown") {
        try {
          await insertCustomRule(clipboardBanner.merchant.split(" ")[0], finalCategory);
        } catch (_) {}
      }
      await Clipboard.setStringAsync("");
      setClipboardBanner(null);
      await loadData();
      await syncToCloud();
    } catch (_) {}
  };

  const handleSaveManualTransaction = async () => {
    const amt = parseFloat(manualAmount);
    if (!amt || amt <= 0) { Alert.alert("Invalid amount"); return; }
    try {
      await insertTransaction({
        amount: amt,
        type: manualType,
        merchant: manualMerchant.trim() || "Manual",
        bank: "Manual Log",
        category: manualCategory,
        note: manualNote.trim(),
      });
      setManualAmount(""); setManualMerchant(""); setManualCategory("bills");
      setManualType("debit"); setManualNote("");
      setModalVisible(false);
      Alert.alert("Saved", "Transaction logged.");
      await loadData(); await syncToCloud();
    } catch (_) { Alert.alert("Error", "Could not log transaction."); }
  };

  const totalBudget = user?.budgets ? Object.values(user.budgets).reduce((a, b) => a + b, 0) : 20000;
  const pct = Math.min((totalSpent / totalBudget) * 100, 100);
  const monthName = now.toLocaleString("en-IN", { month: "long" });
  const remaining = totalBudget - totalSpent;

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.green} />
        }
      >
        {/* ── Header ──────────────────────────────────── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Hi, {user?.name?.split(" ")[0]} 👋</Text>
            <Text style={styles.greetingSub}>{monthName} {currentYear}</Text>
          </View>
          <View style={styles.headerRight}>
            {syncStatus === "synced" && (
              <View style={styles.syncBadge}>
                <View style={styles.syncDot} />
                <Text style={styles.syncBadgeText}>live</Text>
              </View>
            )}
            <TouchableOpacity onPress={() => navigation.navigate("Settings")} style={styles.avatarBtn}>
              <Text style={styles.avatarText}>{user?.name?.charAt(0).toUpperCase()}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {clipboardBanner && (() => {
          const isUnknown = clipboardBanner.category === "others";
          return (
            <View style={styles.clipBanner}>
              {/* Top row — amount + dismiss */}
              <View style={styles.clipTopRow}>
                <View style={styles.clipLeft}>
                  <Feather name="clipboard" size={14} color={Colors.green} />
                  <View style={{ marginLeft: 10 }}>
                    <Text style={styles.clipLabel}>Detected in clipboard</Text>
                    <Text style={styles.clipAmt}>
                      {clipboardBanner.type === "debit" ? "-" : "+"}₹
                      {clipboardBanner.amount?.toLocaleString("en-IN")}
                      {clipboardBanner.merchant && clipboardBanner.merchant !== "Unknown"
                        ? "  ·  " + clipboardBanner.merchant
                        : ""}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => {
                  setClipboardBanner(null);
                  lastClipboardText.current = ""; // Allow fresh detection next time
                }} style={{ padding: 4 }}>
                  <Feather name="x" size={14} color={Colors.textMuted} />
                </TouchableOpacity>
              </View>

              {/* If unknown merchant — show category picker */}
              {isUnknown && (
                <View style={styles.clipExpandedSection}>
                  <Text style={styles.clipHint}>
                    Unknown merchant — pick a category:
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.clipCatRow}>
                    {Object.entries(CategoryConfig).map(([key, config]) => (
                      <TouchableOpacity
                        key={key}
                        style={[
                          styles.clipCatChip,
                          clipboardCategory === key && { backgroundColor: config.bg, borderColor: config.color },
                        ]}
                        onPress={() => setClipboardCategory(key)}
                      >
                        <Feather
                          name={config.icon}
                          size={12}
                          color={clipboardCategory === key ? config.color : Colors.textMuted}
                          style={{ marginRight: 4 }}
                        />
                        <Text style={[
                          styles.clipCatText,
                          clipboardCategory === key && { color: config.color, fontWeight: FontWeight.semibold },
                        ]}>
                          {config.label.split(" ")[0]}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  {/* Remember toggle */}
                  <TouchableOpacity
                    style={styles.clipRememberRow}
                    onPress={() => setClipboardRemember(v => !v)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.clipCheckbox, clipboardRemember && styles.clipCheckboxOn]}>
                      {clipboardRemember && <Feather name="check" size={10} color={Colors.textInverse} />}
                    </View>
                    <Text style={styles.clipRememberText}>
                      Remember "{clipboardBanner.merchant?.split(" ")[0]}" as {CategoryConfig[clipboardCategory]?.label}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Log button */}
              <TouchableOpacity onPress={logClipboardTransaction} style={styles.clipLogBtn}>
                <Text style={styles.clipLogText}>
                  Log as {CategoryConfig[clipboardCategory]?.label || "Others"}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })()}

        {/* ── Budget Overview Card ─────────────────────── */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.heroLabel}>TOTAL SPENT</Text>
              <Text style={styles.heroAmount}>
                ₹{totalSpent.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
              </Text>
            </View>
            <View style={styles.heroRightCol}>
              <Text style={styles.heroBudgetLabel}>BUDGET</Text>
              <Text style={styles.heroBudgetAmt}>₹{totalBudget.toLocaleString("en-IN")}</Text>
            </View>
          </View>

          {/* Progress bar */}
          <View style={styles.trackBg}>
            <View
              style={[
                styles.trackFill,
                {
                  width: `${pct}%`,
                  backgroundColor: pct >= 100 ? Colors.red : pct >= 80 ? Colors.amber : Colors.green,
                },
              ]}
            />
          </View>

          <View style={styles.heroFooter}>
            <Text style={styles.heroRemaining}>
              {remaining >= 0
                ? `₹${remaining.toLocaleString("en-IN")} remaining`
                : `₹${Math.abs(remaining).toLocaleString("en-IN")} over budget`}
            </Text>
            <Text style={[
              styles.heroPct,
              { color: pct >= 100 ? Colors.red : pct >= 80 ? Colors.amber : Colors.green }
            ]}>
              {pct.toFixed(1)}%
            </Text>
          </View>
        </View>

        {/* ── Category Breakdown Table ─────────────────── */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Category Breakdown</Text>
          <Text style={styles.sectionSub}>{monthName}</Text>
        </View>
        <View style={styles.categoryTable}>
          {Object.entries(CategoryConfig).map(([key, config], index) => {
            const spent = summary[key] || 0;
            const budget = user?.budgets?.[key] || 1;
            const catPct = Math.min((spent / budget) * 100, 100);
            const isLast = index === Object.keys(CategoryConfig).length - 1;
            return (
              <View key={key} style={[styles.categoryRow, !isLast && styles.categoryRowBorder]}>
                <View style={styles.categoryLeft}>
                  <View style={[styles.categoryIcon, { backgroundColor: config.bg }]}>
                    <Feather name={config.icon} size={14} color={config.color} />
                  </View>
                  <View style={styles.categoryInfo}>
                    <Text style={styles.categoryName}>{config.label}</Text>
                    <View style={styles.catBarBg}>
                      <View style={[styles.catBarFill, { width: `${catPct}%`, backgroundColor: config.color }]} />
                    </View>
                  </View>
                </View>
                <View style={styles.categoryRight}>
                  <Text style={[styles.categoryAmt, { color: spent > 0 ? Colors.textPrimary : Colors.textMuted }]}>
                    ₹{spent.toLocaleString("en-IN")}
                  </Text>
                  <Text style={styles.categoryBudget}>of ₹{budget.toLocaleString("en-IN")}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* ── Recent Transactions ──────────────────────── */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Transactions</Text>
          <TouchableOpacity onPress={() => navigation.navigate("Transactions")}>
            <Text style={styles.seeAll}>See all →</Text>
          </TouchableOpacity>
        </View>

        {transactions.length === 0 ? (
          <View style={styles.emptyState}>
            <Feather name="inbox" size={32} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No transactions yet</Text>
            <Text style={styles.emptySub}>
              Copy a bank SMS and pull to refresh, or tap + to log manually
            </Text>
          </View>
        ) : (
          transactions.map((txn) => (
            <TransactionCard key={txn.local_id} transaction={txn} />
          ))
        )}
      </ScrollView>

      {/* ── FAB ─────────────────────────────────────── */}
      <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)} activeOpacity={0.85}>
        <Feather name="plus" size={22} color={Colors.textInverse} />
      </TouchableOpacity>

      {/* ── Manual Log Modal ─────────────────────────── */}
      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Log Transaction</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.sheetCloseBtn}>
                <Feather name="x" size={18} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Type toggle */}
            <View style={styles.typeRow}>
              {["debit", "credit"].map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[
                    styles.typeBtn,
                    manualType === t && {
                      backgroundColor: t === "debit" ? Colors.redDim : Colors.greenDim,
                      borderColor: t === "debit" ? Colors.red : Colors.green,
                    },
                  ]}
                  onPress={() => setManualType(t)}
                >
                  <Text style={[
                    styles.typeLabel,
                    manualType === t && {
                      color: t === "debit" ? Colors.red : Colors.green,
                      fontWeight: FontWeight.bold,
                    }
                  ]}>
                    {t === "debit" ? "Expense" : "Income"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalFieldWrap}>
              <Text style={styles.modalFieldLabel}>AMOUNT (₹)</Text>
              <TextInput
                style={styles.sheetInput}
                placeholder="0"
                placeholderTextColor={Colors.textMuted}
                keyboardType="numeric"
                value={manualAmount}
                onChangeText={setManualAmount}
              />
            </View>

            <View style={styles.modalFieldWrap}>
              <Text style={styles.modalFieldLabel}>MERCHANT / WHERE</Text>
              <TextInput
                style={styles.sheetInput}
                placeholder="e.g. Zomato, Netflix..."
                placeholderTextColor={Colors.textMuted}
                value={manualMerchant}
                onChangeText={setManualMerchant}
              />
            </View>

            <View style={styles.modalFieldWrap}>
              <Text style={styles.modalFieldLabel}>NOTE (OPTIONAL)</Text>
              <TextInput
                style={styles.sheetInput}
                placeholder="Add a note"
                placeholderTextColor={Colors.textMuted}
                value={manualNote}
                onChangeText={setManualNote}
              />
            </View>

            {/* Category selector */}
            <Text style={[styles.modalFieldLabel, { marginBottom: 8 }]}>CATEGORY</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catPicker}>
              {Object.entries(CategoryConfig).map(([key, config]) => (
                <TouchableOpacity
                  key={key}
                  style={[
                    styles.catChip,
                    manualCategory === key && { backgroundColor: config.bg, borderColor: config.color },
                  ]}
                  onPress={() => setManualCategory(key)}
                >
                  <Feather
                    name={config.icon}
                    size={13}
                    color={manualCategory === key ? config.color : Colors.textMuted}
                    style={{ marginRight: 5 }}
                  />
                  <Text style={[
                    styles.catChipText,
                    manualCategory === key && { color: config.color, fontWeight: FontWeight.semibold }
                  ]}>
                    {config.label.split(" ")[0]}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity style={styles.saveBtn} onPress={handleSaveManualTransaction} activeOpacity={0.85}>
              <Text style={styles.saveBtnText}>Save Transaction</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.md, paddingTop: 52, paddingBottom: 120 },

  // Header
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginBottom: Spacing.md,
  },
  greeting: { fontSize: FontSize.xl, color: Colors.textPrimary, fontWeight: FontWeight.bold, letterSpacing: -0.4 },
  greetingSub: { fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  syncBadge: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.greenDim, borderRadius: Radius.full,
    paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: Colors.greenBorder,
  },
  syncDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: Colors.green, marginRight: 5 },
  syncBadgeText: { fontSize: 10, color: Colors.green, fontWeight: FontWeight.bold, letterSpacing: 0.3 },
  avatarBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: Colors.bgCard, borderWidth: 1, borderColor: Colors.borderStrong,
    alignItems: "center", justifyContent: "center",
  },
  avatarText: { color: Colors.green, fontSize: FontSize.md, fontWeight: FontWeight.bold },

  // Clipboard banner
  clipBanner: {
    backgroundColor: Colors.bgCard, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.borderGreen,
    padding: Spacing.md, marginBottom: Spacing.md,
  },
  clipTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  clipLeft: { flexDirection: "row", alignItems: "center", flex: 1 },
  clipLabel: { fontSize: 10, color: Colors.green, fontWeight: FontWeight.bold, letterSpacing: 0.8, textTransform: "uppercase" },
  clipAmt: { fontSize: FontSize.sm, color: Colors.textPrimary, fontWeight: FontWeight.semibold, marginTop: 2 },
  clipActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  clipExpandedSection: { marginTop: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: Spacing.sm },
  clipHint: { fontSize: 11, color: Colors.textMuted, marginBottom: 8 },
  clipCatRow: { marginBottom: 10 },
  clipCatChip: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgInput, borderWidth: 1, borderColor: Colors.border,
    borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 5, marginRight: 7,
  },
  clipCatText: { fontSize: 11, color: Colors.textMuted },
  clipRememberRow: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  clipCheckbox: {
    width: 16, height: 16, borderRadius: 3,
    borderWidth: 1, borderColor: Colors.borderStrong,
    backgroundColor: Colors.bgInput,
    alignItems: "center", justifyContent: "center", marginRight: 8,
  },
  clipCheckboxOn: { backgroundColor: Colors.green, borderColor: Colors.green },
  clipRememberText: { fontSize: 11, color: Colors.textSecondary, flex: 1 },
  clipLogBtn: {
    backgroundColor: Colors.green, borderRadius: Radius.xs,
    paddingVertical: 9, alignItems: "center", marginTop: Spacing.sm,
  },
  clipLogText: { color: Colors.textInverse, fontSize: FontSize.xs, fontWeight: FontWeight.bold },

  // Hero card
  heroCard: {
    backgroundColor: Colors.bgCard, borderRadius: Radius.lg,
    borderWidth: 1, borderColor: Colors.border,
    padding: Spacing.md, marginBottom: Spacing.lg,
  },
  heroTop: { flexDirection: "row", justifyContent: "space-between", marginBottom: Spacing.md },
  heroLabel: { fontSize: 10, color: Colors.textMuted, letterSpacing: 1.2, fontWeight: FontWeight.bold, marginBottom: 4 },
  heroAmount: { fontSize: FontSize.xxxl, color: Colors.textPrimary, fontWeight: FontWeight.bold, letterSpacing: -1 },
  heroRightCol: { alignItems: "flex-end" },
  heroBudgetLabel: { fontSize: 10, color: Colors.textMuted, letterSpacing: 1.2, fontWeight: FontWeight.bold, marginBottom: 4 },
  heroBudgetAmt: { fontSize: FontSize.lg, color: Colors.textSecondary, fontWeight: FontWeight.semibold },
  trackBg: { height: 4, backgroundColor: Colors.bgInput, borderRadius: Radius.full, overflow: "hidden", marginBottom: 8 },
  trackFill: { height: "100%", borderRadius: Radius.full },
  heroFooter: { flexDirection: "row", justifyContent: "space-between" },
  heroRemaining: { fontSize: FontSize.xs, color: Colors.textMuted },
  heroPct: { fontSize: FontSize.xs, fontWeight: FontWeight.bold },

  // Section header
  sectionHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginBottom: 10, marginTop: 4,
  },
  sectionTitle: { fontSize: FontSize.sm, color: Colors.textSecondary, fontWeight: FontWeight.semibold },
  sectionSub: { fontSize: FontSize.xs, color: Colors.textMuted },
  seeAll: { fontSize: FontSize.xs, color: Colors.green, fontWeight: FontWeight.semibold },

  // Category table
  categoryTable: {
    backgroundColor: Colors.bgCard, borderRadius: Radius.lg,
    borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.lg, overflow: "hidden",
  },
  categoryRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: Spacing.md, paddingVertical: 12,
  },
  categoryRowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.border },
  categoryLeft: { flexDirection: "row", alignItems: "center", flex: 1 },
  categoryIcon: {
    width: 32, height: 32, borderRadius: Radius.sm,
    alignItems: "center", justifyContent: "center", marginRight: 12, flexShrink: 0,
  },
  categoryInfo: { flex: 1 },
  categoryName: { fontSize: FontSize.sm, color: Colors.textPrimary, fontWeight: FontWeight.medium, marginBottom: 5 },
  catBarBg: { height: 2, backgroundColor: Colors.bgInput, borderRadius: Radius.full, overflow: "hidden" },
  catBarFill: { height: "100%", borderRadius: Radius.full },
  categoryRight: { alignItems: "flex-end", marginLeft: 12 },
  categoryAmt: { fontSize: FontSize.sm, fontWeight: FontWeight.bold, letterSpacing: -0.2 },
  categoryBudget: { fontSize: 10, color: Colors.textMuted, marginTop: 2 },

  // Empty state
  emptyState: { alignItems: "center", paddingVertical: Spacing.xl },
  emptyTitle: { fontSize: FontSize.md, color: Colors.textSecondary, fontWeight: FontWeight.semibold, marginTop: 12, marginBottom: 6 },
  emptySub: { fontSize: FontSize.xs, color: Colors.textMuted, textAlign: "center", lineHeight: 18, paddingHorizontal: Spacing.lg },

  // FAB
  fab: {
    position: "absolute", bottom: 98, right: 18,
    width: 50, height: 50, borderRadius: 25,
    backgroundColor: Colors.green,
    alignItems: "center", justifyContent: "center",
    elevation: 6,
  },

  // Modal
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: Colors.bgCard,
    borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl,
    borderWidth: 1, borderColor: Colors.borderStrong,
    padding: Spacing.lg,
    paddingBottom: Platform.OS === "ios" ? 40 : Spacing.xl,
  },
  sheetHandle: { width: 36, height: 3, backgroundColor: Colors.border, borderRadius: 2, alignSelf: "center", marginBottom: Spacing.md },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.md },
  sheetTitle: { fontSize: FontSize.lg, color: Colors.textPrimary, fontWeight: FontWeight.bold },
  sheetCloseBtn: { padding: 4 },
  typeRow: { flexDirection: "row", gap: 8, marginBottom: Spacing.md },
  typeBtn: {
    flex: 1, paddingVertical: 11, borderRadius: Radius.sm,
    borderWidth: 1, borderColor: Colors.border,
    backgroundColor: Colors.bgInput, alignItems: "center",
  },
  typeLabel: { color: Colors.textSecondary, fontSize: FontSize.sm },
  modalFieldWrap: { marginBottom: Spacing.sm },
  modalFieldLabel: { fontSize: 10, color: Colors.textMuted, fontWeight: FontWeight.bold, letterSpacing: 1.2, marginBottom: 6 },
  sheetInput: {
    backgroundColor: Colors.bgInput, borderRadius: Radius.sm, borderWidth: 1,
    borderColor: Colors.border, color: Colors.textPrimary, fontSize: FontSize.md,
    paddingHorizontal: Spacing.md, paddingVertical: 12,
  },
  catPicker: { marginBottom: Spacing.md },
  catChip: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgInput, borderWidth: 1, borderColor: Colors.border,
    borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 7, marginRight: 8,
  },
  catChipText: { color: Colors.textMuted, fontSize: FontSize.xs },
  saveBtn: {
    backgroundColor: Colors.green, borderRadius: Radius.sm,
    paddingVertical: 15, alignItems: "center", marginTop: 4,
  },
  saveBtnText: { color: Colors.textInverse, fontSize: FontSize.md, fontWeight: FontWeight.bold, letterSpacing: 0.3 },
});
