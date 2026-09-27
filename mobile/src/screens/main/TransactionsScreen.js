import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  StatusBar,
  Alert,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from "../../constants/theme";
import TransactionCard from "../../components/TransactionCard";
import TransactionDetailsModal from "../../components/TransactionDetailsModal";
import QuickAddModal from "../../components/QuickAddModal";
import {
  getTransactions,
  getUnrecognizedMessages,
  deleteUnrecognizedMessage,
  insertTransaction,
} from "../../services/localDB";
import { getAllCategories } from "../../utils/categorize";
import { syncNow } from "../../services/syncQueue";

const FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "debit", label: "Debits" },
  { id: "credit", label: "Credits" },
  { id: "review", label: "Review" },
  ...getAllCategories().map((cat) => ({ id: cat, label: CategoryConfig[cat]?.label || cat, emoji: CategoryConfig[cat]?.emoji })),
];

export default function TransactionsScreen() {
  const [transactions, setTransactions] = useState([]);
  const [unrecognized, setUnrecognized] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTab, setSelectedTab] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedTxn, setSelectedTxn] = useState(null);
  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const [showUnrecognized, setShowUnrecognized] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [txns, unrec] = await Promise.all([
        getTransactions({ limit: 200 }),
        getUnrecognizedMessages(),
      ]);
      setTransactions(txns);
      setUnrecognized(unrec);
    } catch (e) {
      console.log("Error loading transactions:", e);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    await syncNow();
    setRefreshing(false);
  };

  // Convert and group by date
  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      // Tab filter
      if (selectedTab === "debit") {
        if (!["debit", "cash_withdrawal", "bill_payment"].includes(t.type?.toLowerCase())) return false;
      } else if (selectedTab === "credit") {
        if (!["credit", "refund"].includes(t.type?.toLowerCase())) return false;
      } else if (selectedTab === "review") {
        if (!t.review_required) return false;
      } else if (selectedTab !== "all") {
        if (t.category !== selectedTab) return false;
      }

      // Search filter
      if (search.trim()) {
        const s = search.trim().toLowerCase();
        const m = t.merchant?.toLowerCase() || "";
        const b = t.bank?.toLowerCase() || "";
        const n = t.note?.toLowerCase() || "";
        const ref = t.reference_number?.toLowerCase() || "";
        const amt = String(t.amount || "");
        if (!m.includes(s) && !b.includes(s) && !n.includes(s) && !ref.includes(s) && !amt.includes(s)) {
          return false;
        }
      }

      return true;
    });
  }, [transactions, selectedTab, search]);

  // Group into Date sections
  const groupedData = useMemo(() => {
    const groups = {};
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const todayStr = today.toISOString().split("T")[0];
    const yestStr = yesterday.toISOString().split("T")[0];

    filtered.forEach((txn) => {
      const raw = txn.transaction_date || txn.created_at;
      const d = new Date(typeof raw === "string" ? raw.replace(" ", "T") : raw);
      const dateKey = !isNaN(d.getTime()) ? d.toISOString().split("T")[0] : "Other";

      let header = dateKey;
      if (dateKey === todayStr) {
        header = "Today";
      } else if (dateKey === yestStr) {
        header = "Yesterday";
      } else if (dateKey !== "Other") {
        header = d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
      }

      if (!groups[header]) {
        groups[header] = [];
      }
      groups[header].push(txn);
    });

    return Object.entries(groups).map(([title, data]) => ({ title, data }));
  }, [filtered]);

  const handleAcceptUnrecognized = async (item) => {
    try {
      await insertTransaction({
        amount: item.amount || 100,
        type: "debit",
        merchant: item.sender || "Unrecognized SMS",
        bank: item.sender || "SMS",
        category: "others",
        source: "sms",
        rawSms: item.body,
        note: `Approved from unrecognized inbox (${item.reason})`,
        transactionDate: item.created_at || new Date().toISOString(),
      });
      await deleteUnrecognizedMessage(item.id);
      await loadData();
      syncNow().catch(() => {});
      Alert.alert("Recorded", "Transaction logged into history.");
    } catch (e) {
      Alert.alert("Error", "Could not convert message.");
    }
  };

  const handleDismissUnrecognized = async (id) => {
    await deleteUnrecognizedMessage(id);
    await loadData();
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      {/* Header */}
      <View style={styles.header}>
        <View style={{ flexShrink: 1, marginRight: 12 }}>
          <Text style={styles.title} numberOfLines={1}>Transactions</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {filtered.length} {filtered.length === 1 ? "record" : "records"} found
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => setQuickAddVisible(true)}
            activeOpacity={0.75}
          >
            <Feather name="plus" size={18} color={Colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} activeOpacity={0.75}>
            <Feather name="sliders" size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Bar */}
      <View style={styles.searchBar}>
        <Feather name="search" size={16} color={Colors.textMuted} style={{ marginRight: 8, flexShrink: 0 }} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search merchant, amount, bank, ref..."
          placeholderTextColor={Colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity
            onPress={() => setSearch("")}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={{ flexShrink: 0 }}
          >
            <Feather name="x" size={16} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Chips */}
      <View style={styles.filterRowWrap}>
        <FlatList
          horizontal
          data={FILTER_TABS}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
          renderItem={({ item }) => {
            const active = selectedTab === item.id;
            return (
              <TouchableOpacity
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setSelectedTab(item.id)}
                activeOpacity={0.7}
              >
                {item.emoji ? (
                  <Text style={{ fontSize: 13, marginRight: 4 }}>{item.emoji}</Text>
                ) : null}
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {/* Unrecognized SMS Review Banner */}
      {unrecognized.length > 0 && (
        <View style={styles.unrecContainer}>
          <TouchableOpacity
            style={styles.unrecHeader}
            onPress={() => setShowUnrecognized(!showUnrecognized)}
            activeOpacity={0.8}
          >
            <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1, marginRight: 8 }}>
              <Feather name="alert-circle" size={16} color="#F59E0B" style={{ marginRight: 8, flexShrink: 0 }} />
              <Text style={styles.unrecTitle} numberOfLines={1}>
                {unrecognized.length} Unrecognized SMS to Review
              </Text>
            </View>
            <Feather
              name={showUnrecognized ? "chevron-up" : "chevron-down"}
              size={16}
              color="#94A3B8"
              style={{ flexShrink: 0 }}
            />
          </TouchableOpacity>

          {showUnrecognized && (
            <View style={styles.unrecList}>
              {unrecognized.map((item) => (
                <View key={item.id} style={styles.unrecCard}>
                  <Text style={styles.unrecSender} numberOfLines={1}>
                    {item.sender} • {item.reason}
                  </Text>
                  <Text style={styles.unrecBody} numberOfLines={3}>{item.body}</Text>
                  <View style={styles.unrecActions}>
                    <TouchableOpacity
                      style={styles.unrecDismissBtn}
                      onPress={() => handleDismissUnrecognized(item.id)}
                    >
                      <Text style={styles.unrecDismissText}>Dismiss</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.unrecAcceptBtn}
                      onPress={() => handleAcceptUnrecognized(item)}
                    >
                      <Text style={styles.unrecAcceptText}>Accept</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Grouped Transactions List */}
      <FlatList
        data={groupedData}
        keyExtractor={(item) => item.title}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
        renderItem={({ item }) => (
          <View style={styles.dateGroup}>
            <Text style={styles.dateGroupTitle} numberOfLines={1}>{item.title}</Text>
            {item.data.map((txn) => (
              <TransactionCard
                key={txn.local_id || String(txn.id)}
                transaction={txn}
                onPress={() => setSelectedTxn(txn)}
              />
            ))}
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconBox}>
                <Feather name="file-text" size={32} color={Colors.textMuted} />
              </View>
              <Text style={styles.emptyTitle}>No matching transactions</Text>
              <Text style={styles.emptyDesc}>
                {search.trim()
                  ? "Try a different search keyword or clear your filters."
                  : "Record your expenses manually or enable automatic SMS detection."}
              </Text>
              <TouchableOpacity
                style={styles.emptyBtn}
                onPress={() => setQuickAddVisible(true)}
                activeOpacity={0.8}
              >
                <Feather name="plus" size={14} color={Colors.textInverse} style={{ marginRight: 6 }} />
                <Text style={styles.emptyBtnText}>Add Transaction</Text>
              </TouchableOpacity>
            </View>
          </View>
        }
      />

      {/* Transaction Details Modal */}
      <TransactionDetailsModal
        visible={Boolean(selectedTxn)}
        transaction={selectedTxn}
        onClose={() => setSelectedTxn(null)}
        onUpdated={() => {
          setSelectedTxn(null);
          loadData();
        }}
      />

      {/* Quick Add Modal */}
      <QuickAddModal
        visible={quickAddVisible}
        onClose={() => setQuickAddVisible(false)}
        onSuccess={loadData}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.bgCard,
    borderRadius: 14,
    marginHorizontal: 20,
    marginTop: 4,
    marginBottom: 4,
    paddingHorizontal: 14,
    height: 46,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: 14,
  },
  filterRowWrap: {
    marginTop: 10,
    marginBottom: 10,
  },
  filterRow: {
    paddingHorizontal: 20,
    gap: 8,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterChipText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: "500",
  },
  filterChipTextActive: {
    color: Colors.textInverse,
    fontWeight: "700",
  },
  unrecContainer: {
    marginHorizontal: 20,
    marginBottom: 8,
    backgroundColor: Colors.bgCard,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(251,199,31,0.28)",
  },
  unrecHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    borderRadius: 16,
    backgroundColor: Colors.amberDim,
  },
  unrecTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#B45309",
  },
  unrecList: {
    padding: 10,
    gap: 8,
  },
  unrecCard: {
    backgroundColor: Colors.bgCardAlt,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 6,
  },
  unrecSender: {
    fontSize: 10,
    fontWeight: "700",
    color: Colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  unrecBody: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  unrecActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 8,
  },
  unrecDismissBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  unrecDismissText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: "500",
  },
  unrecAcceptBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.primary,
  },
  unrecAcceptText: {
    fontSize: 12,
    color: Colors.textInverse,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 110,
  },
  dateGroup: {
    marginBottom: 8,
  },
  dateGroupTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: Colors.textMuted,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 8,
    marginTop: 8,
  },
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: 20,
  },
  emptyCard: {
    width: "100%",
    backgroundColor: Colors.bgCard,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    paddingVertical: 40,
    paddingHorizontal: 28,
  },
  emptyIconBox: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.bgCardAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: Colors.textPrimary,
    marginBottom: 8,
    textAlign: "center",
  },
  emptyDesc: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 260,
    marginBottom: 24,
  },
  emptyBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  emptyBtnText: {
    fontSize: 14,
    color: Colors.textInverse,
    fontWeight: "700",
  },
});