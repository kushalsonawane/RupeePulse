import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  StatusBar,
  RefreshControl,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from "../../constants/theme";
import {
  getFixedExpenses,
  insertFixedExpense,
  markFixedExpensePaid,
  deleteFixedExpense,
  getSplits,
  insertSplit,
  settleSplit,
  insertTransaction,
} from "../../services/localDB";
import { syncNow } from "../../services/syncQueue";

// ─── Design tokens ────────────────────────────────────────────────────────────
const D = {
  bg: Colors.bg,
  card: Colors.bgCard,
  cardAlt: Colors.bgCardAlt,
  accent: Colors.primary,
  teal: Colors.green,
  rose: Colors.red,
  amber: Colors.amber,
  textPrimary: Colors.textPrimary,
  textSecondary: Colors.textSecondary,
  textMuted: Colors.textMuted,
  border: Colors.border,
  roseBorder: Colors.redBorder,
  tealBorder: Colors.greenBorder,
  accentBorder: Colors.violetBorder,
};

// Category emoji + colour map for bill icons
const BILL_CATEGORY = {
  bills: { emoji: "🏠", bg: Colors.violetDim },
  emi: { emoji: "🏦", bg: Colors.amberDim },
  subscription: { emoji: "📺", bg: Colors.lavenderDim },
  utility: { emoji: "⚡", bg: Colors.redDim },
  insurance: { emoji: "🛡️", bg: Colors.purpleDim },
  others: { emoji: "📋", bg: Colors.bgCardAlt },
};

function getCategoryConfig(cat) {
  return BILL_CATEGORY[cat] || BILL_CATEGORY.others;
}

export default function BillsScreen() {
  const [activeTab, setActiveTab] = useState("bills"); // "bills" | "splits"
  const [bills, setBills] = useState([]);
  const [splits, setSplits] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  // New Bill Form states
  const [showAddBill, setShowAddBill] = useState(false);
  const [billName, setBillName] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billDueDay, setBillDueDay] = useState("");
  const [billCategory, setBillCategory] = useState("bills");

  // New Split Form states
  const [showAddSplit, setShowAddSplit] = useState(false);
  const [splitDesc, setSplitDesc] = useState("");
  const [splitFriend, setSplitFriend] = useState("");
  const [splitTotal, setSplitTotal] = useState("");
  const [splitShare, setSplitShare] = useState("");
  const [isOwed, setIsOwed] = useState(true);

  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const todayDay = now.getDate();

  const loadData = useCallback(async () => {
    try {
      const [billsData, splitsData] = await Promise.all([
        getFixedExpenses(),
        getSplits(),
      ]);
      setBills(billsData);
      setSplits(splitsData);
    } catch (e) {
      console.log("Error loading bills/splits:", e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  // Add Bill
  const handleAddBill = async () => {
    const amt = parseFloat(billAmount);
    const day = parseInt(billDueDay, 10);

    if (!billName.trim() || isNaN(amt) || amt <= 0 || isNaN(day) || day < 1 || day > 31) {
      Alert.alert("Invalid Input", "Please provide a valid bill name, amount, and due day (1-31).");
      return;
    }

    try {
      await insertFixedExpense({
        name: billName.trim(),
        amount: amt,
        category: billCategory,
        due_date: day,
      });
      setBillName("");
      setBillAmount("");
      setBillDueDay("");
      setShowAddBill(false);
      await loadData();
    } catch (e) {
      Alert.alert("Error", "Could not save bill.");
    }
  };

  // Pay Bill (Prevents duplicate bill payment in same month)
  const handlePayBill = (item) => {
    if (item.last_paid_month === currentMonthStr) {
      Alert.alert("Already Paid", "This bill has already been logged as paid for this month.");
      return;
    }

    Alert.alert(
      "Pay Bill",
      `Log payment of ₹${item.amount.toLocaleString("en-IN")} for ${item.name}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm Pay",
          onPress: async () => {
            try {
              // Insert transaction
              await insertTransaction({
                amount: item.amount,
                type: "bill_payment",
                merchant: item.name,
                bank: "Bill Payment",
                category: item.category || "bills",
                source: "bill",
                note: `Recurring bill paid for ${currentMonthStr}`,
                transactionDate: new Date().toISOString(),
              });

              // Mark paid in month to prevent duplicate payment
              await markFixedExpensePaid(item.id, currentMonthStr);
              await loadData();
              syncNow().catch(() => {});
            } catch (e) {
              Alert.alert("Error", "Could not log bill payment.");
            }
          },
        },
      ]
    );
  };

  // Delete Bill
  const handleDeleteBill = (id) => {
    Alert.alert("Delete Bill", "Remove this recurring bill?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteFixedExpense(id);
          await loadData();
        },
      },
    ]);
  };

  // Add Split
  const handleAddSplit = async () => {
    const tot = parseFloat(splitTotal);
    const shr = parseFloat(splitShare) || (tot > 0 ? tot / 2 : 0);

    if (!splitDesc.trim() || !splitFriend.trim() || isNaN(tot) || tot <= 0 || shr <= 0) {
      Alert.alert("Invalid Input", "Please provide a valid description, friend name, and amounts.");
      return;
    }

    try {
      await insertSplit({
        description: splitDesc.trim(),
        amount: tot,
        friend_name: splitFriend.trim(),
        type: isOwed ? "owes_me" : "i_owe",
        share_amount: shr,
      });

      // Insert transaction for your portion
      await insertTransaction({
        amount: shr,
        type: isOwed ? "debit" : "credit",
        merchant: `${splitDesc.trim()} (Split with ${splitFriend.trim()})`,
        bank: "Shared Split",
        category: "others",
        source: "split",
        note: `Total ₹${tot}, friend's share ₹${shr}`,
        transactionDate: new Date().toISOString(),
      });

      setSplitDesc("");
      setSplitFriend("");
      setSplitTotal("");
      setSplitShare("");
      setShowAddSplit(false);
      await loadData();
      syncNow().catch(() => {});
    } catch (e) {
      Alert.alert("Error", "Could not save split.");
    }
  };

  // Settle Split (Prevents duplicate settlement)
  const handleSettleSplit = (item) => {
    if (item.settled) {
      Alert.alert("Already Settled", "This split is already settled.");
      return;
    }

    const actionText = item.type === "owes_me" ? "received from" : "paid to";
    Alert.alert(
      "Settle Balance",
      `Record ₹${item.share_amount.toLocaleString("en-IN")} ${actionText} ${item.friend_name}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm Settle",
          onPress: async () => {
            try {
              await settleSplit(item.id);

              // Log corresponding settlement transaction
              const isCredit = item.type === "owes_me";
              await insertTransaction({
                amount: item.share_amount,
                type: isCredit ? "credit" : "debit",
                merchant: `Settled with ${item.friend_name}`,
                bank: "Split Settlement",
                category: "others",
                source: "split",
                note: `Settlement for: ${item.description}`,
                transactionDate: new Date().toISOString(),
              });

              await loadData();
              syncNow().catch(() => {});
            } catch (e) {
              Alert.alert("Error", "Could not settle balance.");
            }
          },
        },
      ]
    );
  };

  // Group bills into Due / Paid
  const pendingBills = bills.filter((b) => b.last_paid_month !== currentMonthStr);
  const paidBills = bills.filter((b) => b.last_paid_month === currentMonthStr);

  // Split summaries
  const totalOwedToMe = splits
    .filter((s) => !s.settled && s.type === "owes_me")
    .reduce((acc, s) => acc + (Number(s.share_amount) || 0), 0);

  const totalIOwe = splits
    .filter((s) => !s.settled && s.type === "i_owe")
    .reduce((acc, s) => acc + (Number(s.share_amount) || 0), 0);

  // Total monthly amount for summary chips
  const totalMonthly = bills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={D.teal}
          colors={[D.teal]}
        />
      }
    >
      <StatusBar barStyle="dark-content" backgroundColor={D.bg} />

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Bills &amp; Dues</Text>
          <Text style={styles.headerSub}>Recurring bills &amp; shared splits</Text>
        </View>
        <TouchableOpacity
          style={styles.headerAddBtn}
          onPress={() => activeTab === "bills" ? setShowAddBill(!showAddBill) : setShowAddSplit(!showAddSplit)}
          activeOpacity={0.8}
        >
          <Feather name="plus" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* ── Summary Chips ───────────────────────────────────────────────────── */}
      <View style={styles.chipsRow}>
        <View style={styles.chip}>
          <Text style={styles.chipLabel}>TOTAL BILLS</Text>
          <Text style={styles.chipValue}>{bills.length}</Text>
        </View>
        <View style={[styles.chip, styles.chipAccent]}>
          <Text style={styles.chipLabel}>MONTHLY DUE</Text>
          <Text
            style={[styles.chipValue, { color: D.rose }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            ₹{totalMonthly.toLocaleString("en-IN")}
          </Text>
        </View>
        <View style={styles.chip}>
          <Text style={styles.chipLabel}>PAID</Text>
          <Text style={[styles.chipValue, { color: D.teal }]}>{paidBills.length}</Text>
        </View>
      </View>

      {/* ── Tab Toggle ──────────────────────────────────────────────────────── */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === "bills" && styles.tabBtnActive]}
          onPress={() => setActiveTab("bills")}
          activeOpacity={0.8}
        >
          <Feather
            name="calendar"
            size={13}
            color={activeTab === "bills" ? "#fff" : D.textSecondary}
            style={{ marginRight: 5 }}
          />
          <Text style={[styles.tabBtnText, activeTab === "bills" && styles.tabBtnTextActive]}>
            Bills &amp; EMIs
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === "splits" && styles.tabBtnActive]}
          onPress={() => setActiveTab("splits")}
          activeOpacity={0.8}
        >
          <Feather
            name="users"
            size={13}
            color={activeTab === "splits" ? "#fff" : D.textSecondary}
            style={{ marginRight: 5 }}
          />
          <Text style={[styles.tabBtnText, activeTab === "splits" && styles.tabBtnTextActive]}>
            Shared Splits
          </Text>
        </TouchableOpacity>
      </View>

      {/* ════════════════════ BILLS TAB ════════════════════════════════════════ */}
      {activeTab === "bills" ? (
        <View>
          {/* Add Bill inline form toggle */}
          {showAddBill && (
            <View style={styles.formCard}>
              <View style={styles.formHeaderRow}>
                <Text style={styles.formTitle}>NEW RECURRING BILL</Text>
                <TouchableOpacity onPress={() => setShowAddBill(false)}>
                  <Feather name="x" size={16} color={D.textSecondary} />
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.input}
                placeholder="Bill Title (e.g. Rent, Netflix, Wifi)"
                placeholderTextColor={D.textSecondary}
                value={billName}
                onChangeText={setBillName}
              />
              <View style={styles.inputRow}>
                <TextInput
                  style={[styles.input, { flex: 1, marginRight: 8 }]}
                  placeholder="Amount (₹)"
                  placeholderTextColor={D.textSecondary}
                  keyboardType="numeric"
                  value={billAmount}
                  onChangeText={setBillAmount}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Due Day (1-31)"
                  placeholderTextColor={D.textSecondary}
                  keyboardType="numeric"
                  value={billDueDay}
                  onChangeText={setBillDueDay}
                  maxLength={2}
                />
              </View>

              <TouchableOpacity style={styles.saveBtn} onPress={handleAddBill} activeOpacity={0.85}>
                <Feather name="check" size={15} color="#fff" style={{ marginRight: 6 }} />
                <Text style={styles.saveBtnText}>Save Bill</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ── Pending Bills ──────────────────────────────────────────────── */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionLabel}>DUE THIS MONTH</Text>
            <View style={styles.sectionBadge}>
              <Text style={styles.sectionBadgeText}>{pendingBills.length}</Text>
            </View>
          </View>

          {pendingBills.length === 0 ? (
            <View style={styles.emptyBox}>
              <View style={styles.emptyIcon}>
                <Feather name="check-circle" size={28} color={D.teal} />
              </View>
              <Text style={styles.emptyTitle}>All Caught Up!</Text>
              <Text style={styles.emptySubtitle}>All recurring bills are paid for this month.</Text>
            </View>
          ) : (
            pendingBills.map((b) => {
              const diff = b.due_date - todayDay;
              const isUrgent = diff <= 3;
              const cfg = getCategoryConfig(b.category);
              return (
                <View key={b.id} style={styles.billCard}>
                  <View style={{ flexDirection: "row", alignItems: "center", padding: 14 }}>
                    {/* Category icon */}
                    <View
                      style={[
                        styles.categoryIcon,
                        { backgroundColor: cfg.bg, flexShrink: 0 },
                      ]}
                    >
                      <Text style={{ fontSize: 20 }}>{cfg.emoji}</Text>
                    </View>

                    {/* Middle: name + due info */}
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text numberOfLines={1} style={styles.billName}>
                        {b.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.billDue, isUrgent && { color: D.amber }]}
                      >
                        Due on {b.due_date}th{" "}
                        {diff < 0
                          ? `· ${Math.abs(diff)}d overdue`
                          : diff === 0
                          ? "· Due Today"
                          : `· in ${diff}d`}
                      </Text>
                    </View>

                    {/* Right: amount + actions */}
                    <View style={{ flexShrink: 0, alignItems: "flex-end" }}>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={styles.billAmount}
                      >
                        ₹{b.amount.toLocaleString("en-IN")}
                      </Text>
                      <View style={styles.billActions}>
                        <TouchableOpacity
                          style={styles.delBtn}
                          onPress={() => handleDeleteBill(b.id)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Feather name="trash-2" size={13} color={D.rose} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.payBtn}
                          onPress={() => handlePayBill(b)}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.payBtnText}>Mark Paid</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>

                  {/* Urgent indicator stripe */}
                  {isUrgent && <View style={styles.urgentStripe} />}
                </View>
              );
            })
          )}

          {/* ── Paid Bills ─────────────────────────────────────────────────── */}
          {paidBills.length > 0 && (
            <View style={{ marginTop: 20 }}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionLabel}>PAID THIS MONTH</Text>
                <View style={[styles.sectionBadge, { backgroundColor: "rgba(0,201,167,0.15)" }]}>
                  <Text style={[styles.sectionBadgeText, { color: D.teal }]}>{paidBills.length}</Text>
                </View>
              </View>

              {paidBills.map((b) => {
                const cfg = getCategoryConfig(b.category);
                return (
                  <View key={b.id} style={[styles.billCard, styles.billCardPaid]}>
                    <View style={{ flexDirection: "row", alignItems: "center", padding: 14 }}>
                      {/* Category icon — dimmed */}
                      <View
                        style={[
                          styles.categoryIcon,
                          { backgroundColor: cfg.bg, opacity: 0.6, flexShrink: 0 },
                        ]}
                      >
                        <Text style={{ fontSize: 20 }}>{cfg.emoji}</Text>
                      </View>

                      {/* Middle */}
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text numberOfLines={1} style={[styles.billName, { opacity: 0.7 }]}>
                          {b.name}
                        </Text>
                        <Text numberOfLines={1} style={[styles.billDue, { color: D.teal }]}>
                          ✓ Paid for this cycle
                        </Text>
                      </View>

                      {/* Right */}
                      <View style={{ flexShrink: 0, alignItems: "flex-end" }}>
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          style={[styles.billAmount, { color: D.textSecondary, opacity: 0.7 }]}
                        >
                          ₹{b.amount.toLocaleString("en-IN")}
                        </Text>
                        <View style={styles.paidBadge}>
                          <Feather name="check" size={10} color={D.teal} style={{ marginRight: 3 }} />
                          <Text style={styles.paidBadgeText}>Paid</Text>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      ) : (
        /* ════════════════════ SPLITS TAB ══════════════════════════════════════ */
        <View>
          {/* Split Summary Cards */}
          <View style={styles.splitSummaryRow}>
            <View style={[styles.splitSummaryCard, { borderColor: D.tealBorder }]}>
              <View style={styles.splitIconWrap}>
                <Feather name="arrow-down-left" size={14} color={D.teal} />
              </View>
              <Text style={styles.splitSummaryLabel}>YOU ARE OWED</Text>
              <Text
                style={[styles.splitSummaryAmount, { color: D.teal }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                ₹{totalOwedToMe.toLocaleString("en-IN")}
              </Text>
            </View>
            <View style={[styles.splitSummaryCard, { borderColor: D.roseBorder }]}>
              <View style={[styles.splitIconWrap, { backgroundColor: "rgba(244,63,94,0.12)" }]}>
                <Feather name="arrow-up-right" size={14} color={D.rose} />
              </View>
              <Text style={styles.splitSummaryLabel}>YOU OWE</Text>
              <Text
                style={[styles.splitSummaryAmount, { color: D.rose }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                ₹{totalIOwe.toLocaleString("en-IN")}
              </Text>
            </View>
          </View>

          {/* Add Split inline form */}
          {showAddSplit && (
            <View style={styles.formCard}>
              <View style={styles.formHeaderRow}>
                <Text style={styles.formTitle}>NEW SHARED EXPENSE</Text>
                <TouchableOpacity onPress={() => setShowAddSplit(false)}>
                  <Feather name="x" size={16} color={D.textSecondary} />
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.input}
                placeholder="Description (e.g. Dinner, Grocery run)"
                placeholderTextColor={D.textSecondary}
                value={splitDesc}
                onChangeText={setSplitDesc}
              />
              <TextInput
                style={styles.input}
                placeholder="Friend's Name"
                placeholderTextColor={D.textSecondary}
                value={splitFriend}
                onChangeText={setSplitFriend}
              />
              <View style={styles.inputRow}>
                <TextInput
                  style={[styles.input, { flex: 1, marginRight: 8 }]}
                  placeholder="Total Amount (₹)"
                  placeholderTextColor={D.textSecondary}
                  keyboardType="numeric"
                  value={splitTotal}
                  onChangeText={setSplitTotal}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Their Share (₹)"
                  placeholderTextColor={D.textSecondary}
                  keyboardType="numeric"
                  value={splitShare}
                  onChangeText={setSplitShare}
                />
              </View>

              <View style={styles.splitToggleRow}>
                <TouchableOpacity
                  style={[styles.toggleBtn, isOwed && styles.toggleBtnOwedActive]}
                  onPress={() => setIsOwed(true)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.toggleBtnText, isOwed && { color: "#fff", fontWeight: "700" }]}>
                    They owe me
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.toggleBtn, !isOwed && styles.toggleBtnIOweActive]}
                  onPress={() => setIsOwed(false)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.toggleBtnText, !isOwed && { color: "#fff", fontWeight: "700" }]}>
                    I owe them
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.saveBtn} onPress={handleAddSplit} activeOpacity={0.85}>
                <Feather name="check" size={15} color="#fff" style={{ marginRight: 6 }} />
                <Text style={styles.saveBtnText}>Save Split</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Splits History list */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionLabel}>SPLITS HISTORY</Text>
          </View>

          {splits.length === 0 ? (
            <View style={styles.emptyBox}>
              <View style={[styles.emptyIcon, { backgroundColor: "rgba(59,130,246,0.12)" }]}>
                <Feather name="users" size={28} color={D.accent} />
              </View>
              <Text style={styles.emptyTitle}>No Shared Expenses</Text>
              <Text style={styles.emptySubtitle}>Add a split to start tracking shared costs.</Text>
              <TouchableOpacity
                style={styles.emptyAddBtn}
                onPress={() => setShowAddSplit(true)}
                activeOpacity={0.8}
              >
                <Feather name="plus" size={14} color="#fff" style={{ marginRight: 5 }} />
                <Text style={styles.emptyAddBtnText}>Add Split</Text>
              </TouchableOpacity>
            </View>
          ) : (
            splits.map((s) => {
              const isOwedToMe = s.type === "owes_me";
              return (
                <View key={s.id} style={[styles.billCard, s.settled && { opacity: 0.65 }]}>
                  <View style={{ flexDirection: "row", alignItems: "center", padding: 14 }}>
                    {/* Avatar icon */}
                    <View
                      style={[
                        styles.categoryIcon,
                        {
                          backgroundColor: isOwedToMe
                            ? "rgba(0,201,167,0.15)"
                            : "rgba(244,63,94,0.15)",
                          flexShrink: 0,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 20 }}>{isOwedToMe ? "💰" : "🤝"}</Text>
                    </View>

                    {/* Middle */}
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text numberOfLines={1} style={styles.billName}>
                        {s.description}
                      </Text>
                      <Text numberOfLines={1} style={styles.billDue}>
                        {isOwedToMe
                          ? `${s.friend_name} owes you`
                          : `You owe ${s.friend_name}`}
                      </Text>
                    </View>

                    {/* Right */}
                    <View style={{ flexShrink: 0, alignItems: "flex-end" }}>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={[
                          styles.billAmount,
                          { color: isOwedToMe ? D.teal : D.rose },
                        ]}
                      >
                        {isOwedToMe ? "+" : "−"}₹{Number(s.share_amount).toLocaleString("en-IN")}
                      </Text>

                      {s.settled ? (
                        <View style={styles.paidBadge}>
                          <Feather name="check" size={10} color={D.teal} style={{ marginRight: 3 }} />
                          <Text style={styles.paidBadgeText}>Settled</Text>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={styles.settleBtn}
                          onPress={() => handleSettleSplit(s)}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.settleBtnText}>Settle</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // ── Layout ─────────────────────────────────────────────────────────────────
  container: {
    flex: 1,
    backgroundColor: D.bg,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 56,
    paddingBottom: 110,
  },

  // ── Header ─────────────────────────────────────────────────────────────────
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  headerLeft: {
    flex: 1,
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: D.textPrimary,
    letterSpacing: -0.5,
  },
  headerSub: {
    fontSize: 12,
    color: D.textSecondary,
    marginTop: 2,
  },
  headerAddBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: D.accent,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  // ── Summary Chips ──────────────────────────────────────────────────────────
  chipsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    flex: 1,
    backgroundColor: D.card,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: D.border,
    alignItems: "center",
  },
  chipAccent: {
    borderColor: D.roseBorder,
  },
  chipLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: D.textSecondary,
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  chipValue: {
    fontSize: 16,
    fontWeight: "700",
    color: D.textPrimary,
  },

  // ── Tab Toggle ─────────────────────────────────────────────────────────────
  tabRow: {
    flexDirection: "row",
    backgroundColor: D.card,
    borderRadius: 14,
    padding: 4,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: D.border,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 10,
  },
  tabBtnActive: {
    backgroundColor: D.accent,
  },
  tabBtnText: {
    fontSize: 12,
    color: D.textSecondary,
    fontWeight: "600",
  },
  tabBtnTextActive: {
    color: "#fff",
    fontWeight: "700",
  },

  // ── Section header ─────────────────────────────────────────────────────────
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    marginTop: 2,
    gap: 8,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: D.textSecondary,
    letterSpacing: 1.2,
  },
  sectionBadge: {
    backgroundColor: "rgba(244,63,94,0.15)",
    borderRadius: 20,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  sectionBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: D.rose,
  },

  // ── Bill Card ──────────────────────────────────────────────────────────────
  billCard: {
    backgroundColor: D.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: D.border,
    marginBottom: 10,
    overflow: "visible",
  },
  billCardPaid: {
    borderColor: Colors.greenDim,
  },
  categoryIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  billName: {
    fontSize: 15,
    fontWeight: "700",
    color: D.textPrimary,
  },
  billDue: {
    fontSize: 12,
    color: D.textSecondary,
    marginTop: 3,
  },
  billAmount: {
    fontSize: 15,
    fontWeight: "700",
    color: D.rose,
  },
  billActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  delBtn: {
    padding: 4,
  },
  payBtn: {
    backgroundColor: D.accent,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  payBtnText: {
    fontSize: 11,
    color: "#fff",
    fontWeight: "700",
  },
  paidBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.greenDim,
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 6,
  },
  paidBadgeText: {
    fontSize: 11,
    color: D.teal,
    fontWeight: "700",
  },
  urgentStripe: {
    position: "absolute",
    left: 0,
    top: 12,
    bottom: 12,
    width: 3,
    borderRadius: 3,
    backgroundColor: D.amber,
  },

  // ── Form Card ──────────────────────────────────────────────────────────────
  formCard: {
    backgroundColor: D.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: D.accentBorder,
    marginBottom: 18,
  },
  formHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  formTitle: {
    fontSize: 10,
    fontWeight: "700",
    color: D.textSecondary,
    letterSpacing: 1.2,
  },
  input: {
    backgroundColor: Colors.bgInput,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: D.border,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    color: D.textPrimary,
    marginBottom: 8,
  },
  inputRow: {
    flexDirection: "row",
    marginBottom: 2,
  },
  splitToggleRow: {
    flexDirection: "row",
    gap: 8,
    marginVertical: 8,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: "center",
    borderRadius: 10,
    backgroundColor: Colors.bgCardAlt,
    borderWidth: 1,
    borderColor: D.border,
  },
  toggleBtnOwedActive: {
    backgroundColor: D.teal,
    borderColor: D.teal,
  },
  toggleBtnIOweActive: {
    backgroundColor: D.rose,
    borderColor: D.rose,
  },
  toggleBtnText: {
    fontSize: 12,
    color: D.textSecondary,
    fontWeight: "600",
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: D.accent,
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 6,
  },
  saveBtnText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },

  // ── Splits Summary ─────────────────────────────────────────────────────────
  splitSummaryRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  splitSummaryCard: {
    flex: 1,
    backgroundColor: D.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
  },
  splitIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.greenDim,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  splitSummaryLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: D.textSecondary,
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  splitSummaryAmount: {
    fontSize: 18,
    fontWeight: "700",
  },

  // ── Settle button ──────────────────────────────────────────────────────────
  settleBtn: {
    backgroundColor: Colors.bgCardAlt,
    borderWidth: 1,
    borderColor: D.border,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginTop: 6,
  },
  settleBtnText: {
    fontSize: 11,
    color: D.textPrimary,
    fontWeight: "700",
  },

  // ── Empty State ────────────────────────────────────────────────────────────
  emptyBox: {
    alignItems: "center",
    backgroundColor: D.card,
    borderRadius: 18,
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderWidth: 1,
    borderColor: D.border,
    marginBottom: 12,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.greenDim,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: D.textPrimary,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: D.textSecondary,
    textAlign: "center",
    lineHeight: 19,
  },
  emptyAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: D.accent,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginTop: 16,
  },
  emptyAddBtnText: {
    fontSize: 13,
    color: "#fff",
    fontWeight: "700",
  },
});
