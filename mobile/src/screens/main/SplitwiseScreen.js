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
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Colors, Spacing, Radius, FontSize, FontWeight } from "../../constants/theme";
import { Feather } from "@expo/vector-icons";
import { getSplits, insertSplit, settleSplit, insertTransaction } from "../../services/localDB";

export default function SplitwiseScreen() {
  const [splits, setSplits] = useState([]);
  const [description, setDescription] = useState("");
  const [friendName, setFriendName] = useState("");
  const [amount, setAmount] = useState("");
  const [shareAmount, setShareAmount] = useState("");
  const [isOwed, setIsOwed] = useState(true);

  const loadSplits = useCallback(async () => {
    try {
      const data = await getSplits();
      setSplits(data);
    } catch (e) {
      console.log("Load splits error:", e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSplits();
    }, [loadSplits])
  );

  const handleAddSplit = async () => {
    if (!description.trim() || !friendName.trim() || !amount.trim() || !shareAmount.trim()) {
      Alert.alert("Missing fields", "Please fill in all details.");
      return;
    }

    const amt = parseFloat(amount);
    const share = parseFloat(shareAmount);

    if (isNaN(amt) || isNaN(share) || amt <= 0 || share <= 0) {
      Alert.alert("Invalid input", "Amount and share must be valid numbers.");
      return;
    }

    try {
      const splitType = isOwed ? "owes_me" : "i_owe";
      await insertSplit({
        description: description.trim(),
        amount: amt,
        friend_name: friendName.trim(),
        type: splitType,
        share_amount: share,
      });

      setDescription("");
      setFriendName("");
      setAmount("");
      setShareAmount("");
      Alert.alert("Success", "Split added successfully.");
      loadSplits();
    } catch (e) {
      Alert.alert("Error", "Could not save split.");
    }
  };

  const handleSettle = async (item) => {
    Alert.alert(
      "Settle Balance",
      `Mark split of ₹${item.share_amount.toLocaleString("en-IN")} with ${item.friend_name} as settled?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Settle",
          onPress: async () => {
            try {
              await settleSplit(item.id);

              const isCredit = item.type === "owes_me";
              await insertTransaction({
                amount: item.share_amount,
                type: isCredit ? "credit" : "debit",
                merchant: `Settle: ${item.friend_name}`,
                bank: "Splitwise",
                category: "others",
                rawSms: `Splitwise settlement of ${item.description}`,
                note: `Settled with ${item.friend_name}`,
                transaction_date: new Date().toISOString(),
              });

              Alert.alert("Settled", "Balance cleared and logged as transaction.");
              loadSplits();
            } catch (e) {
              Alert.alert("Error", "Could not settle balance.");
            }
          },
        },
      ]
    );
  };

  const activeSplits = splits.filter((s) => s.settled === 0);
  const totalYouAreOwed = activeSplits
    .filter((s) => s.type === "owes_me")
    .reduce((acc, s) => acc + s.share_amount, 0);
  const totalYouOwe = activeSplits
    .filter((s) => s.type === "i_owe")
    .reduce((acc, s) => acc + s.share_amount, 0);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle={Colors.statusBarStyle} backgroundColor={Colors.bg} />

      <View style={styles.header}>
        <Text style={styles.title}>Splitwise</Text>
        <Text style={styles.subtitle}>Split bills & track group balances</Text>
      </View>

      {/* Balance Summary Card */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryCol}>
          <Text style={styles.summaryLabel}>YOU ARE OWED</Text>
          <Text style={[styles.summaryValue, { color: Colors.green }]}>
            ₹{totalYouAreOwed.toLocaleString("en-IN")}
          </Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryCol}>
          <Text style={styles.summaryLabel}>YOU OWE</Text>
          <Text style={[styles.summaryValue, { color: Colors.red }]}>
            ₹{totalYouOwe.toLocaleString("en-IN")}
          </Text>
        </View>
      </View>

      {/* Quick Add Split Form */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>NEW SPLIT</Text>

        <TextInput
          style={styles.input}
          placeholder="Description (e.g. Dinner, Uber ride)"
          placeholderTextColor={Colors.textMuted}
          value={description}
          onChangeText={setDescription}
        />

        <TextInput
          style={styles.input}
          placeholder="Friend's Name"
          placeholderTextColor={Colors.textMuted}
          value={friendName}
          onChangeText={setFriendName}
        />

        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1, marginRight: 8 }]}
            placeholder="Total Bill (₹)"
            placeholderTextColor={Colors.textMuted}
            keyboardType="numeric"
            value={amount}
            onChangeText={setAmount}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Their Share (₹)"
            placeholderTextColor={Colors.textMuted}
            keyboardType="numeric"
            value={shareAmount}
            onChangeText={setShareAmount}
          />
        </View>

        {/* Toggle Split Type */}
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[
              styles.toggleBtn,
              isOwed && { backgroundColor: Colors.greenDim, borderColor: Colors.green },
            ]}
            onPress={() => setIsOwed(true)}
            activeOpacity={0.7}
          >
            <Text style={[styles.toggleText, isOwed && { color: Colors.green, fontWeight: FontWeight.bold }]}>
              They owe me
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.toggleBtn,
              !isOwed && { backgroundColor: Colors.redDim, borderColor: Colors.red },
            ]}
            onPress={() => setIsOwed(false)}
            activeOpacity={0.7}
          >
            <Text style={[styles.toggleText, !isOwed && { color: Colors.red, fontWeight: FontWeight.bold }]}>
              I owe them
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.addBtn} onPress={handleAddSplit} activeOpacity={0.85}>
          <Text style={styles.addBtnText}>Save Split</Text>
        </TouchableOpacity>
      </View>

      {/* Active Splits List */}
      <Text style={styles.sectionLabel}>PENDING BALANCES</Text>
      {activeSplits.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyEmoji}>🤝</Text>
          <Text style={styles.emptyText}>All balances are settled</Text>
        </View>
      ) : (
        activeSplits.map((item) => {
          const owesMe = item.type === "owes_me";
          const accentColor = owesMe ? Colors.green : Colors.red;

          return (
            <View key={item.id} style={styles.splitItem}>
              <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
              <View style={styles.splitDetails}>
                <Text style={styles.splitDesc}>{item.description}</Text>
                <Text style={styles.splitMeta}>
                  {owesMe ? `${item.friend_name} owes you` : `You owe ${item.friend_name}`} • Total ₹{item.amount.toLocaleString("en-IN")}
                </Text>
              </View>
              <View style={styles.splitAmountCol}>
                <Text style={[styles.splitAmount, { color: accentColor }]}>
                  {owesMe ? "+" : "−"}₹{item.share_amount.toLocaleString("en-IN")}
                </Text>
                <TouchableOpacity onPress={() => handleSettle(item)} style={styles.settleBtn} activeOpacity={0.8}>
                  <Text style={styles.settleText}>Settle</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  content: { paddingHorizontal: Spacing.md, paddingBottom: 120, paddingTop: 56 },
  header: { marginBottom: Spacing.lg },
  title: {
    fontSize: FontSize.xxl, color: Colors.textPrimary,
    fontWeight: FontWeight.bold, letterSpacing: -0.6,
  },
  subtitle: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
  summaryCard: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgCard, borderRadius: Radius.xl,
    padding: Spacing.lg, borderWidth: 1, borderColor: Colors.border,
    marginBottom: Spacing.lg, shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05,
    shadowRadius: 10, elevation: 2,
  },
  summaryCol: { flex: 1, alignItems: "center" },
  summaryDivider: { width: 1, height: 36, backgroundColor: Colors.border },
  summaryLabel: { fontSize: 9, color: Colors.textMuted, fontWeight: FontWeight.bold, letterSpacing: 1, marginBottom: 4 },
  summaryValue: { fontSize: FontSize.lg, fontWeight: FontWeight.black },
  card: {
    backgroundColor: Colors.bgCard, borderRadius: Radius.xl,
    borderWidth: 1, borderColor: Colors.border,
    padding: Spacing.lg, marginBottom: Spacing.lg,
    shadowColor: "#0F172A", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05, shadowRadius: 10, elevation: 2,
  },
  cardTitle: {
    fontSize: 10, color: Colors.textMuted,
    fontWeight: FontWeight.bold, letterSpacing: 1.2,
    textTransform: "uppercase", marginBottom: Spacing.md,
  },
  input: {
    backgroundColor: Colors.bgInput, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border, color: Colors.textPrimary,
    fontSize: FontSize.sm, paddingHorizontal: Spacing.md, paddingVertical: 12,
    marginBottom: 8,
  },
  row: { flexDirection: "row" },
  toggleRow: { flexDirection: "row", gap: 8, marginVertical: Spacing.sm },
  toggleBtn: {
    flex: 1, paddingVertical: 10, borderRadius: Radius.md,
    borderWidth: 1.5, borderColor: Colors.border, alignItems: "center",
    backgroundColor: Colors.bgInput,
  },
  toggleText: { color: Colors.textSecondary, fontSize: FontSize.xs, fontWeight: FontWeight.semibold },
  addBtn: {
    backgroundColor: Colors.green, borderRadius: Radius.md,
    paddingVertical: 14, alignItems: "center", marginTop: Spacing.md,
    shadowColor: Colors.green, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2, shadowRadius: 6, elevation: 2,
  },
  addBtnText: { color: Colors.textInverse, fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  sectionLabel: { fontSize: 10, color: Colors.textMuted, fontWeight: FontWeight.bold, letterSpacing: 1.5, marginBottom: Spacing.sm },
  empty: {
    alignItems: "center", paddingVertical: Spacing.xl,
    backgroundColor: Colors.bgCard, borderRadius: Radius.xl,
    borderWidth: 1, borderColor: Colors.border,
  },
  emptyEmoji: { fontSize: 32, marginBottom: 8 },
  emptyText: { color: Colors.textMuted, fontSize: FontSize.sm },
  splitItem: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgCard, borderRadius: Radius.lg,
    borderWidth: 1, borderColor: Colors.border,
    marginBottom: 8, overflow: "hidden",
    shadowColor: "#0F172A", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03, shadowRadius: 6, elevation: 1,
  },
  accentBar: { width: 4, alignSelf: "stretch" },
  splitDetails: { flex: 1, paddingVertical: 14, paddingHorizontal: 12 },
  splitDesc: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: FontWeight.semibold },
  splitMeta: { color: Colors.textSecondary, fontSize: 11, marginTop: 3 },
  splitAmountCol: { alignItems: "flex-end", gap: 6, paddingRight: 12, paddingVertical: 10 },
  splitAmount: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  settleBtn: {
    backgroundColor: Colors.bgInput, borderWidth: 1, borderColor: Colors.border,
    borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 4,
  },
  settleText: { color: Colors.textPrimary, fontSize: FontSize.xs, fontWeight: FontWeight.semibold },
});