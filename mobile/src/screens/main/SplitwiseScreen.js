import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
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
      `Mark split of ₹${item.share_amount} with ${item.friend_name} as settled?`,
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
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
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
        <Text style={styles.cardTitle}>new split</Text>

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
          >
            <Text style={[styles.toggleText, !isOwed && { color: Colors.red, fontWeight: FontWeight.bold }]}>
              I owe them
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.addBtn} onPress={handleAddSplit} activeOpacity={0.8}>
          <Text style={styles.addBtnText}>Log split</Text>
        </TouchableOpacity>
      </View>

      {/* Splits List */}
      <Text style={styles.sectionLabel}>ACTIVE SPLITS</Text>
      {activeSplits.length === 0 ? (
        <View style={styles.empty}>
          <Feather name="check-circle" size={32} color={Colors.green} style={{ marginBottom: 12 }} />
          <Text style={styles.emptyText}>All balances settled</Text>
        </View>
      ) : (
        activeSplits.map((item) => {
          const owesMe = item.type === "owes_me";
          const accentColor = owesMe ? Colors.green : Colors.red;
          return (
            <View key={item.id} style={styles.splitItem}>
              <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
              <View style={styles.splitDetails}>
                <Text style={styles.splitDesc} numberOfLines={1}>{item.description}</Text>
                <Text style={styles.splitMeta}>
                  with {item.friend_name} · Total bill: ₹{item.amount}
                </Text>
              </View>
              <View style={styles.splitAmountCol}>
                <Text style={[styles.splitAmount, { color: accentColor }]}>
                  {owesMe ? "+" : "-"}₹{item.share_amount}
                </Text>
                <TouchableOpacity onPress={() => handleSettle(item)} style={styles.settleBtn} activeOpacity={0.7}>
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
    fontWeight: FontWeight.black, letterSpacing: -1,
  },
  subtitle: { fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2, textTransform: "uppercase", letterSpacing: 0.5 },
  summaryCard: {
    flexDirection: "row", backgroundColor: Colors.bgCard,
    borderRadius: Radius.xl, borderWidth: 1, borderColor: Colors.border,
    padding: Spacing.lg, marginBottom: Spacing.lg, alignItems: "center",
  },
  summaryCol: { flex: 1, alignItems: "center" },
  summaryDivider: { width: 1, height: 36, backgroundColor: Colors.border },
  summaryLabel: { color: Colors.textMuted, fontSize: 9, fontWeight: FontWeight.bold, letterSpacing: 1, marginBottom: 4 },
  summaryValue: { fontSize: FontSize.xl, fontWeight: FontWeight.black, letterSpacing: -0.5 },
  card: {
    backgroundColor: Colors.bgCard, borderRadius: Radius.xl,
    borderWidth: 1, borderColor: Colors.border,
    padding: Spacing.lg, marginBottom: Spacing.lg,
  },
  cardTitle: {
    fontSize: 10, color: Colors.textMuted,
    fontWeight: FontWeight.bold, letterSpacing: 1.5,
    textTransform: "uppercase", marginBottom: Spacing.md,
  },
  input: {
    backgroundColor: Colors.bgInput, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border, color: Colors.textPrimary,
    fontSize: FontSize.md, paddingHorizontal: Spacing.md, paddingVertical: 12,
    marginBottom: 8,
  },
  row: { flexDirection: "row" },
  toggleRow: { flexDirection: "row", gap: 8, marginVertical: Spacing.sm },
  toggleBtn: {
    flex: 1, paddingVertical: 12, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border, alignItems: "center",
    backgroundColor: Colors.bgInput,
  },
  toggleText: { color: Colors.textSecondary, fontSize: FontSize.sm },
  addBtn: {
    backgroundColor: Colors.green, borderRadius: Radius.md,
    paddingVertical: 16, alignItems: "center", marginTop: Spacing.md,
  },
  addBtnText: { color: "#000", fontSize: FontSize.md, fontWeight: FontWeight.bold },
  sectionLabel: { fontSize: 10, color: Colors.textMuted, fontWeight: FontWeight.bold, letterSpacing: 1.5, marginBottom: Spacing.sm },
  empty: { alignItems: "center", paddingVertical: Spacing.xl },
  emptyText: { color: Colors.textMuted, fontSize: FontSize.md },
  splitItem: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgCard, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border,
    marginBottom: 8, overflow: "hidden",
  },
  accentBar: { width: 3, alignSelf: "stretch" },
  splitDetails: { flex: 1, paddingVertical: 14, paddingHorizontal: 12 },
  splitDesc: { color: Colors.textPrimary, fontSize: FontSize.md, fontWeight: FontWeight.semibold, letterSpacing: -0.2 },
  splitMeta: { color: Colors.textMuted, fontSize: 10, marginTop: 4 },
  splitAmountCol: { alignItems: "flex-end", gap: 6, paddingRight: 12, paddingVertical: 10 },
  splitAmount: { fontSize: FontSize.md, fontWeight: FontWeight.bold, letterSpacing: -0.3 },
  settleBtn: {
    backgroundColor: Colors.bgInput, borderWidth: 1, borderColor: Colors.border,
    borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 4,
  },
  settleText: { color: Colors.textSecondary, fontSize: FontSize.xs, fontWeight: FontWeight.semibold },
});

