import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StatusBar,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "../../context/AuthContext";
import { Colors, CategoryConfig, FontWeight } from "../../constants/theme";
import {
  getCustomRules,
  insertCustomRule,
  deleteCustomRule,
  saveUserSession,
} from "../../services/localDB";
import { apiUpdateBudgets, getCurrentBaseUrl } from "../../services/api";
import { getAutomaticDetectionHealth } from "../../services/smsService";
import { getSyncState, subscribeToSyncState, syncNow } from "../../services/syncQueue";
import ApiConfigModal from "./ApiConfigModal";
import EditProfileModal from "./EditProfileModal";

// ── Design tokens ────────────────────────────────────────────────────────────
const C = {
  bg: Colors.bg,
  card: Colors.bgCard,
  cardAlt: Colors.bgCardAlt,
  border: Colors.border,
  blue: Colors.primary,
  blueDim: Colors.violetDim,
  teal: Colors.green,
  tealDim: Colors.greenDim,
  rose: Colors.red,
  roseDim: Colors.redDim,
  amber: Colors.amber,
  amberDim: Colors.amberDim,
  purple: Colors.purple,
  purpleDim: Colors.purpleDim,
  textPrimary: Colors.textPrimary,
  textSecondary: Colors.textSecondary,
  textMuted: Colors.textMuted,
  white: "#FFFFFF",
};

// ── Helpers ──────────────────────────────────────────────────────────────────
function totalBudget(budgets) {
  return Object.values(budgets)
    .reduce((sum, v) => sum + (parseFloat(v) || 0), 0)
    .toFixed(0);
}

// ── Sub-components ────────────────────────────────────────────────────────────
function SectionLabel({ title }) {
  return <Text style={styles.sectionLabel}>{title}</Text>;
}

function Divider() {
  return <View style={styles.divider} />;
}

function MenuRow({ iconName, iconColor, iconBg, label, value, onPress, isLast }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[styles.menuRow, !isLast && styles.menuRowBorder]}
    >
      <View style={[styles.menuIconCircle, { backgroundColor: iconBg }]}>
        <Feather name={iconName} size={18} color={iconColor} />
      </View>
      <Text style={styles.menuRowLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.menuRowRight}>
        {value ? (
          <Text style={styles.menuRowValue} numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        <Feather name="chevron-right" size={16} color={C.textMuted} style={styles.menuChevron} />
      </View>
    </TouchableOpacity>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function MoreScreen({ navigation }) {
  const { user, logout, setUser } = useAuth();
  const [budgets, setBudgets] = useState({
    food: "5000",
    travel: "3000",
    bills: "5000",
    shopping: "3000",
    entertainment: "2000",
    others: "2000",
  });
  const [savingBudgets, setSavingBudgets] = useState(false);
  const [syncState, setSyncState] = useState(getSyncState());
  const [detectionHealth, setDetectionHealth] = useState(null);
  const [apiModalVisible, setApiModalVisible] = useState(false);
  const [editProfileVisible, setEditProfileVisible] = useState(false);

  // Custom rules
  const [rules, setRules] = useState([]);
  const [newKeyword, setNewKeyword] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("food");

  const loadData = useCallback(async () => {
    if (user?.budgets) {
      const budgetMap = {};
      Object.entries(user.budgets).forEach(([k, v]) => {
        budgetMap[k] = String(v);
      });
      setBudgets((prev) => ({ ...prev, ...budgetMap }));
    }

    try {
      const [r, h] = await Promise.all([
        getCustomRules(),
        getAutomaticDetectionHealth(),
      ]);
      setRules(r);
      setDetectionHealth(h);
    } catch (e) {
      console.log("Error loading MoreScreen data:", e);
    }
  }, [user]);

  useEffect(() => {
    loadData();
    const unsub = subscribeToSyncState((state) => {
      setSyncState(state);
    });
    return unsub;
  }, [loadData]);

  const handleManualSync = async () => {
    await syncNow();
  };

  const handleSaveBudgets = async () => {
    const parsedBudgets = {};
    for (const [cat, val] of Object.entries(budgets)) {
      const num = parseFloat(val);
      if (isNaN(num) || num < 0) {
        Alert.alert("Invalid Input", `Please enter a valid amount for ${cat}.`);
        return;
      }
      parsedBudgets[cat] = num;
    }

    setSavingBudgets(true);
    try {
      await apiUpdateBudgets(parsedBudgets);
      const updatedUser = { ...user, budgets: parsedBudgets };
      await saveUserSession(updatedUser);
      setUser(updatedUser);
      Alert.alert("Success", "Budgets updated in cloud and device.");
    } catch (e) {
      // Offline fallback: save locally
      const updatedUser = { ...user, budgets: parsedBudgets };
      await saveUserSession(updatedUser);
      setUser(updatedUser);
      Alert.alert("Saved Locally", "Budgets saved locally. Will sync when online.");
    } finally {
      setSavingBudgets(false);
    }
  };

  const handleAddRule = async () => {
    if (!newKeyword.trim()) {
      Alert.alert("Missing Keyword", "Please enter a merchant keyword.");
      return;
    }

    try {
      await insertCustomRule(newKeyword.trim(), selectedCategory);
      setNewKeyword("");
      Alert.alert("Rule Saved", `Keyword "${newKeyword}" maps to ${selectedCategory}.`);
      loadData();
    } catch (e) {
      Alert.alert("Error", "Could not save custom rule.");
    }
  };

  const handleDeleteRule = async (id) => {
    try {
      await deleteCustomRule(id);
      loadData();
    } catch (e) {
      console.log("Delete rule error:", e);
    }
  };

  const handleLogout = () => {
    Alert.alert("Log Out", "Are you sure you want to log out of RupeePulse?", [
      { text: "Cancel", style: "cancel" },
      { text: "Log Out", style: "destructive", onPress: logout },
    ]);
  };

  // Sync pill colour
  const syncPillStyle =
    syncState.status === "synced"
      ? { bg: C.tealDim, text: C.teal }
      : syncState.status === "offline"
      ? { bg: "rgba(71,85,105,0.25)", text: C.textMuted }
      : { bg: C.amberDim, text: C.amber };

  const budgetTotal = totalBudget(budgets);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />

      {/* ── Page title ─────────────────────────────────────────────────────── */}
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>More</Text>
        <Text style={styles.pageSubtitle}>Settings & Preferences</Text>
      </View>

      {/* ── Profile Card ───────────────────────────────────────────────────── */}
      <TouchableOpacity
        style={styles.profileCard}
        onPress={() => setEditProfileVisible(true)}
        activeOpacity={0.85}
      >
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarLetter}>
            {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
          </Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName} numberOfLines={1}>
            {user?.name || "User"}
          </Text>
          <Text style={styles.profileEmail} numberOfLines={1}>
            {user?.email || "user@example.com"}
          </Text>
        </View>
        <View style={styles.editBadge}>
          <Feather name="edit-2" size={14} color={C.blue} />
        </View>
      </TouchableOpacity>

      {/* ── Core Features ──────────────────────────────────────────────────── */}
      <SectionLabel title="CORE FEATURES" />
      <View style={styles.card}>
        {/* Automatic Detection */}
        <MenuRow
          iconName="shield"
          iconColor={C.teal}
          iconBg={C.tealDim}
          label="SMS Radar / Auto Detection"
          value={detectionHealth?.permissionsGranted ? "Active" : "Setup"}
          onPress={() => navigation.navigate("DetectionHealth")}
        />
        <MenuRow
          iconName="server"
          iconColor={C.blue}
          iconBg={C.blueDim}
          label="Backend Server Endpoint"
          value={getCurrentBaseUrl()}
          onPress={() => setApiModalVisible(true)}
          isLast
        />
      </View>

      {/* ── Budgets ────────────────────────────────────────────────────────── */}
      <SectionLabel title="BUDGET LIMITS" />
      <View style={styles.card}>
        {/* Budget summary row – navigates to budget edit inline */}
        <View style={styles.menuRow}>
          <View style={[styles.menuIconCircle, { backgroundColor: C.purpleDim }]}>
            <Feather name="pie-chart" size={18} color={C.purple} />
          </View>
          <Text style={styles.menuRowLabel} numberOfLines={1}>
            Monthly Budget Total
          </Text>
          <View style={styles.menuRowRight}>
            <Text
              style={[styles.menuRowValue, { color: C.textPrimary }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              ₹{budgetTotal}
            </Text>
          </View>
        </View>

        <Divider />

        {/* Per-category budget inputs */}
        <Text style={styles.budgetHint}>
          Set per-category spending limits to receive overspend warnings.
        </Text>

        {Object.keys(budgets).map((category, idx, arr) => {
          const config = CategoryConfig[category] || CategoryConfig.others;
          return (
            <View
              key={category}
              style={[styles.budgetRow, idx < arr.length - 1 && styles.budgetRowBorder]}
            >
              <View style={styles.catMeta}>
                <View style={[styles.colorDot, { backgroundColor: config.color }]} />
                <Text style={styles.catLabel} numberOfLines={1}>
                  {config.label}
                </Text>
              </View>
              <View style={styles.budgetInputWrap}>
                <Text style={styles.rupeeSymbol}>₹</Text>
                <TextInput
                  style={styles.budgetInput}
                  keyboardType="numeric"
                  value={budgets[category]}
                  onChangeText={(val) =>
                    setBudgets((prev) => ({ ...prev, [category]: val }))
                  }
                />
              </View>
            </View>
          );
        })}

        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={handleSaveBudgets}
          activeOpacity={0.85}
        >
          {savingBudgets ? (
            <ActivityIndicator color={C.white} size="small" />
          ) : (
            <Text style={styles.primaryBtnText}>Save Budgets</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* ── Sync Center ────────────────────────────────────────────────────── */}
      <SectionLabel title="OFFLINE SYNC CENTER" />
      <View style={styles.card}>
        <View style={styles.syncHeader}>
          <View style={styles.syncHeaderLeft}>
            <View style={[styles.menuIconCircle, { backgroundColor: C.tealDim }]}>
              <Feather name="refresh-cw" size={18} color={C.teal} />
            </View>
            <Text style={styles.syncTitle} numberOfLines={1}>
              Data Sync
            </Text>
          </View>
          <View style={[styles.syncPill, { backgroundColor: syncPillStyle.bg }]}>
            <Text style={[styles.syncPillText, { color: syncPillStyle.text }]}>
              {syncState.status.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.syncStatsRow}>
          <View style={styles.syncStatBox}>
            <Text style={styles.syncStatVal}>{syncState.pendingCount || 0}</Text>
            <Text style={styles.syncStatLabel}>Pending</Text>
          </View>
          <View style={[styles.syncStatBox, { marginLeft: 10 }]}>
            <Text
              style={[
                styles.syncStatVal,
                (syncState.failedCount || 0) > 0 && { color: C.rose },
              ]}
            >
              {syncState.failedCount || 0}
            </Text>
            <Text style={styles.syncStatLabel}>Failed</Text>
          </View>
        </View>

        {syncState.lastSyncError ? (
          <View style={styles.syncErrorBox}>
            <Feather
              name="alert-circle"
              size={13}
              color={C.rose}
              style={{ marginRight: 6, flexShrink: 0 }}
            />
            <Text style={styles.syncErrorText}>{syncState.lastSyncError}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: C.teal }]}
          onPress={handleManualSync}
          activeOpacity={0.85}
          disabled={syncState.status === "syncing"}
        >
          {syncState.status === "syncing" ? (
            <ActivityIndicator color={C.white} size="small" />
          ) : (
            <>
              <Feather
                name="refresh-cw"
                size={15}
                color={C.white}
                style={{ marginRight: 8 }}
              />
              <Text style={styles.primaryBtnText}>Sync Now</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* ── Custom Category Rules ───────────────────────────────────────────── */}
      <SectionLabel title="CUSTOM CATEGORY RULES" />
      <View style={styles.card}>
        <Text style={styles.rulesHint}>
          Define keywords to override auto-categorisation. If an SMS contains the
          keyword, it automatically assigns that category.
        </Text>

        <TextInput
          style={styles.textInput}
          placeholder="Merchant keyword (e.g. Uber, Chai, Zomato)"
          placeholderTextColor={C.textMuted}
          value={newKeyword}
          onChangeText={setNewKeyword}
        />

        {/* Category chip selector */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipRow}
          contentContainerStyle={{ paddingVertical: 2 }}
        >
          {Object.entries(CategoryConfig).map(([key, config]) => {
            const isSelected = selectedCategory === key;
            return (
              <TouchableOpacity
                key={key}
                style={[
                  styles.chip,
                  isSelected && {
                    backgroundColor: config.bg,
                    borderColor: config.color,
                  },
                ]}
                onPress={() => setSelectedCategory(key)}
              >
                <Text style={styles.chipEmoji}>{config.emoji}</Text>
                <Text
                  style={[
                    styles.chipText,
                    isSelected && { color: config.color, fontWeight: FontWeight.bold },
                  ]}
                >
                  {config.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: C.blue }]}
          onPress={handleAddRule}
          activeOpacity={0.85}
        >
          <Feather name="plus" size={15} color={C.white} style={{ marginRight: 6 }} />
          <Text style={styles.primaryBtnText}>Add Custom Rule</Text>
        </TouchableOpacity>

        {/* Existing rules list */}
        {rules.length > 0 && (
          <View style={styles.rulesList}>
            <Text style={styles.rulesListTitle}>Active Keyword Rules</Text>
            {rules.map((rule) => {
              const config = CategoryConfig[rule.category] || CategoryConfig.others;
              return (
                <View key={rule.id} style={styles.ruleRow}>
                  <View style={styles.ruleMeta}>
                    <Text style={styles.ruleKeyword} numberOfLines={1}>
                      "{rule.keyword}"
                    </Text>
                    <Text
                      style={[styles.ruleCategory, { color: config.color }]}
                      numberOfLines={1}
                    >
                      → {config.label}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handleDeleteRule(rule.id)}
                    style={styles.ruleDeleteBtn}
                  >
                    <Feather name="trash-2" size={14} color={C.rose} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* ── Account / Security ─────────────────────────────────────────────── */}
      <SectionLabel title="ACCOUNT &amp; SECURITY" />
      <View style={styles.card}>
        <MenuRow
          iconName="activity"
          iconColor={C.blue}
          iconBg={C.blueDim}
          label="Detection Health"
          onPress={() => navigation.navigate("DetectionHealth")}
          isLast
        />
      </View>

      {/* ── Logout ─────────────────────────────────────────────────────────── */}
      <TouchableOpacity
        style={styles.logoutBtn}
        onPress={handleLogout}
        activeOpacity={0.85}
      >
        <Feather name="log-out" size={18} color={C.rose} style={{ marginRight: 10 }} />
        <Text style={styles.logoutBtnText}>Log Out</Text>
      </TouchableOpacity>

      {/* ── Version info ───────────────────────────────────────────────────── */}
      <Text style={styles.versionText}>RupeePulse · v1.0.0 (build 1)</Text>

      {/* ── Modals ────────────────────────────────────────────────────────── */}
      <ApiConfigModal
        visible={apiModalVisible}
        onClose={() => setApiModalVisible(false)}
      />
      <EditProfileModal
        visible={editProfileVisible}
        onClose={() => setEditProfileVisible(false)}
      />
    </ScrollView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // Layout
  container: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: 16, paddingTop: 56, paddingBottom: 120 },

  // Page header
  pageHeader: { marginBottom: 24 },
  pageTitle: {
    fontSize: 28,
    fontWeight: "700",
    color: C.textPrimary,
    letterSpacing: -0.6,
  },
  pageSubtitle: { fontSize: 13, color: C.textSecondary, marginTop: 2 },

  // Section label
  sectionLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: C.textMuted,
    letterSpacing: 1.4,
    marginBottom: 8,
    marginTop: 4,
    marginLeft: 4,
  },

  // Generic card
  card: {
    backgroundColor: C.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 20,
    overflow: "hidden",
  },

  // ── Profile card ──────────────────────────────────────────────────────────
  profileCard: {
    backgroundColor: C.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 18,
    marginBottom: 20,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.blue,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
    flexShrink: 0,
  },
  avatarLetter: { fontSize: 26, fontWeight: "700", color: C.white },
  profileInfo: { flex: 1, marginRight: 8 },
  profileName: { fontSize: 20, fontWeight: "700", color: C.textPrimary },
  profileEmail: { fontSize: 13, color: C.textSecondary, marginTop: 3 },
  editBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: C.blueDim,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  // ── Menu row ──────────────────────────────────────────────────────────────
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  menuRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  menuIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    flexShrink: 0,
  },
  menuRowLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: C.textPrimary,
    marginRight: 8,
  },
  menuRowRight: { flexDirection: "row", alignItems: "center", flexShrink: 0 },
  menuRowValue: { color: C.textSecondary, fontSize: 13, maxWidth: 140 },
  menuChevron: { marginLeft: 4 },

  // ── Divider ───────────────────────────────────────────────────────────────
  divider: { height: 1, backgroundColor: C.border, marginHorizontal: 16 },

  // ── Budget section ────────────────────────────────────────────────────────
  budgetHint: {
    fontSize: 12,
    color: C.textSecondary,
    lineHeight: 18,
    paddingHorizontal: 16,
    paddingBottom: 8,
    paddingTop: 4,
  },
  budgetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  budgetRowBorder: { borderBottomWidth: 1, borderBottomColor: C.border },
  catMeta: { flexDirection: "row", alignItems: "center", flex: 1, marginRight: 12 },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 10,
    flexShrink: 0,
  },
  catLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
    color: C.textPrimary,
  },
  budgetInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.cardAlt,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 10,
    flexShrink: 0,
  },
  rupeeSymbol: { color: C.textSecondary, fontSize: 13, marginRight: 2 },
  budgetInput: {
    color: C.textPrimary,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "right",
    paddingVertical: 6,
    minWidth: 70,
  },

  // ── Primary button ────────────────────────────────────────────────────────
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.blue,
    borderRadius: 12,
    paddingVertical: 13,
    margin: 16,
    marginTop: 14,
  },
  primaryBtnText: { color: C.white, fontSize: 14, fontWeight: "700" },

  // ── Sync section ──────────────────────────────────────────────────────────
  syncHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  syncHeaderLeft: { flexDirection: "row", alignItems: "center", flex: 1, marginRight: 8 },
  syncTitle: { fontSize: 15, fontWeight: "500", color: C.textPrimary, marginLeft: 12, flex: 1 },
  syncPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    flexShrink: 0,
  },
  syncPillText: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  syncStatsRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  syncStatBox: {
    flex: 1,
    backgroundColor: C.cardAlt,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: C.border,
  },
  syncStatVal: { fontSize: 20, fontWeight: "700", color: C.textPrimary },
  syncStatLabel: { fontSize: 11, color: C.textSecondary, marginTop: 2 },
  syncErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.roseDim,
    borderRadius: 8,
    padding: 10,
    marginHorizontal: 16,
    marginBottom: 4,
  },
  syncErrorText: { flex: 1, fontSize: 12, color: C.rose },

  // ── Custom rules ──────────────────────────────────────────────────────────
  rulesHint: {
    fontSize: 12,
    color: C.textSecondary,
    lineHeight: 18,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  textInput: {
    backgroundColor: C.cardAlt,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    color: C.textPrimary,
    fontSize: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginHorizontal: 16,
    marginBottom: 10,
  },
  chipRow: { paddingLeft: 16, marginBottom: 12 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.cardAlt,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  chipEmoji: { fontSize: 13, marginRight: 5 },
  chipText: { color: C.textSecondary, fontSize: 12 },

  rulesList: {
    marginHorizontal: 16,
    marginBottom: 16,
    marginTop: 4,
  },
  rulesListTitle: {
    fontSize: 10,
    fontWeight: "700",
    color: C.textMuted,
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  ruleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  ruleMeta: { flexDirection: "row", alignItems: "center", flex: 1, marginRight: 10, gap: 8 },
  ruleKeyword: {
    color: C.textPrimary,
    fontSize: 13,
    fontWeight: "700",
    flexShrink: 1,
  },
  ruleCategory: { fontSize: 12, flexShrink: 0 },
  ruleDeleteBtn: {
    padding: 4,
    flexShrink: 0,
  },

  // ── Logout button ─────────────────────────────────────────────────────────
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.roseDim,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(244,63,94,0.25)",
    paddingVertical: 15,
    marginBottom: 16,
  },
  logoutBtnText: { fontSize: 15, fontWeight: "700", color: C.rose },

  // ── Version info ──────────────────────────────────────────────────────────
  versionText: {
    textAlign: "center",
    fontSize: 11,
    color: C.textMuted,
    marginBottom: 8,
  },
});
