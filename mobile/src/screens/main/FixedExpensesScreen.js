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
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from "../../constants/theme";
import { Feather } from "@expo/vector-icons";
import {
  getFixedExpenses,
  insertFixedExpense,
  markFixedExpensePaid,
  deleteFixedExpense,
  insertTransaction,
} from "../../services/localDB";

export default function FixedExpensesScreen() {
  const [expenses, setExpenses] = useState([]);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("bills");

  const loadExpenses = useCallback(async () => {
    try {
      const data = await getFixedExpenses();
      setExpenses(data);
    } catch (e) {
      console.log("Load fixed expenses error:", e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadExpenses();
    }, [loadExpenses])
  );

  const handleAddExpense = async () => {
    if (!name.trim() || !amount.trim() || !dueDate.trim()) {
      Alert.alert("Missing fields", "Please fill in all details.");
      return;
    }

    const amt = parseFloat(amount);
    const day = parseInt(dueDate);

    if (isNaN(amt) || isNaN(day) || amt <= 0 || day < 1 || day > 31) {
      Alert.alert("Invalid input", "Please enter a valid amount and day of the month (1-31).");
      return;
    }

    try {
      await insertFixedExpense({
        name: name.trim(),
        amount: amt,
        category: selectedCategory,
        due_date: day,
      });

      setName("");
      setAmount("");
      setDueDate("");
      Alert.alert("Success", "Fixed expense / EMI added.");
      loadExpenses();
    } catch (e) {
      Alert.alert("Error", "Could not save expense.");
    }
  };

  const handlePay = async (item) => {
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    Alert.alert(
      "Pay Bill",
      `Log payment of ₹${item.amount.toLocaleString("en-IN")} for ${item.name}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Pay",
          onPress: async () => {
            try {
              await insertTransaction({
                amount: item.amount,
                type: "debit",
                merchant: item.name,
                bank: "EMI Payment",
                category: item.category,
                rawSms: `Recurring payment for ${item.name}`,
                note: `EMI payment for ${currentMonthStr}`,
                transaction_date: new Date().toISOString(),
              });

              await markFixedExpensePaid(item.id, currentMonthStr);
              Alert.alert("Paid", "EMI logged successfully in transaction history.");
              loadExpenses();
            } catch (e) {
              Alert.alert("Error", "Could not log payment.");
            }
          },
        },
      ]
    );
  };

  const handleDelete = async (id) => {
    Alert.alert(
      "Delete Fixed Expense",
      "Are you sure you want to delete this recurring expense?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deleteFixedExpense(id);
            loadExpenses();
          },
        },
      ]
    );
  };

  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const todayDay = now.getDate();

  const upcomingBills = expenses.filter((item) => {
    const isPaidThisMonth = item.last_paid_month === currentMonthStr;
    if (isPaidThisMonth) return false;
    const daysUntilDue = item.due_date - todayDay;
    return daysUntilDue <= 5;
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle={Colors.statusBarStyle} backgroundColor={Colors.bg} />

      <View style={styles.header}>
        <Text style={styles.title}>Bills & EMIs</Text>
        <Text style={styles.subtitle}>Track and manage recurring payments</Text>
      </View>

      {/* Bill Alerts Banner */}
      {upcomingBills.length > 0 && (
        <View style={styles.alertCard}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: Spacing.sm }}>
            <Feather name="bell" size={16} color={Colors.red} style={{ marginRight: 8 }} />
            <Text style={styles.alertHeader}>UPCOMING DUES</Text>
          </View>
          {upcomingBills.map((bill) => (
            <View key={bill.id} style={styles.alertRow}>
              <Text style={styles.alertText} numberOfLines={1}>
                {bill.name} due on the {bill.due_date}th (₹{bill.amount.toLocaleString("en-IN")})
              </Text>
              <TouchableOpacity onPress={() => handlePay(bill)} style={styles.alertPayBtn} activeOpacity={0.7}>
                <Text style={styles.alertPayText}>Pay</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {/* Add New Fixed Expense Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>NEW RECURRING BILL / EMI</Text>
        <TextInput
          style={styles.input}
          placeholder="Bill Title (e.g. Rent, Netflix, Car Loan)"
          placeholderTextColor={Colors.textMuted}
          value={name}
          onChangeText={setName}
        />
        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1, marginRight: 8 }]}
            placeholder="Amount (₹)"
            placeholderTextColor={Colors.textMuted}
            keyboardType="numeric"
            value={amount}
            onChangeText={setAmount}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Due Day (1-31)"
            placeholderTextColor={Colors.textMuted}
            keyboardType="numeric"
            value={dueDate}
            onChangeText={setDueDate}
          />
        </View>

        <Text style={styles.pickerLabel}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pickerRow}>
          {Object.entries(CategoryConfig).map(([key, config]) => {
            const isSelected = selectedCategory === key;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.pickerChip, isSelected && styles.pickerChipSelected]}
                onPress={() => setSelectedCategory(key)}
              >
                <Text style={styles.pickerEmoji}>{config.emoji}</Text>
                <Text style={[styles.pickerChipText, isSelected && styles.pickerChipTextSelected]}>
                  {config.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity style={styles.addBtn} onPress={handleAddExpense} activeOpacity={0.85}>
          <Text style={styles.addBtnText}>Save Recurring Bill</Text>
        </TouchableOpacity>
      </View>

      {/* List of Fixed Expenses */}
      <Text style={styles.sectionLabel}>YOUR RECURRING BILLS</Text>
      {expenses.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyEmoji}>📅</Text>
          <Text style={styles.emptyText}>No recurring bills added yet</Text>
        </View>
      ) : (
        expenses.map((item) => {
          const config = CategoryConfig[item.category] || CategoryConfig.others;
          const isPaid = item.last_paid_month === currentMonthStr;

          return (
            <View key={item.id} style={styles.expenseItem}>
              <View style={[styles.accentBar, { backgroundColor: isPaid ? Colors.green : Colors.amber }]} />
              <View style={[styles.iconBubble, { backgroundColor: config.bg }]}>
                <Text style={styles.icon}>{config.emoji}</Text>
              </View>
              <View style={styles.expenseDetails}>
                <Text style={styles.expenseName}>{item.name}</Text>
                <Text style={styles.expenseMeta}>
                  Due on the {item.due_date}th of every month
                </Text>
              </View>
              <View style={styles.expenseActions}>
                <Text style={styles.expenseAmount}>₹{item.amount.toLocaleString("en-IN")}</Text>
                <View style={styles.btnRow}>
                  {isPaid ? (
                    <View style={styles.paidBadge}>
                      <Text style={styles.paidText}>Paid</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      onPress={() => handlePay(item)}
                      style={styles.payBtn}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.payBtnText}>Pay</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity onPress={() => handleDelete(item.id)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Feather name="trash-2" size={16} color={Colors.textMuted} />
                  </TouchableOpacity>
                </View>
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
  alertCard: {
    backgroundColor: Colors.redDim, borderRadius: Radius.xl,
    borderWidth: 1, borderColor: Colors.redBorder,
    padding: Spacing.md, marginBottom: Spacing.lg,
  },
  alertHeader: { color: Colors.red, fontSize: 10, fontWeight: FontWeight.bold, letterSpacing: 1 },
  alertRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  alertText: { color: Colors.textPrimary, fontSize: FontSize.sm, flex: 1, marginRight: Spacing.sm },
  alertPayBtn: { backgroundColor: Colors.red, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 5 },
  alertPayText: { color: Colors.textInverse, fontSize: FontSize.xs, fontWeight: FontWeight.bold },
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
  pickerLabel: {
    color: Colors.textMuted, fontSize: 10,
    textTransform: "uppercase", fontWeight: FontWeight.bold,
    letterSpacing: 0.5, marginTop: Spacing.sm,
  },
  pickerRow: { flexDirection: "row", marginVertical: Spacing.sm },
  pickerChip: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgInput, borderWidth: 1, borderColor: Colors.border,
    borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 7, marginRight: 8,
  },
  pickerChipSelected: { backgroundColor: Colors.greenDim, borderColor: Colors.green },
  pickerEmoji: { fontSize: 14, marginRight: 5 },
  pickerChipText: { color: Colors.textSecondary, fontSize: FontSize.xs },
  pickerChipTextSelected: { color: Colors.green, fontWeight: FontWeight.bold },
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
  expenseItem: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgCard, borderRadius: Radius.lg,
    borderWidth: 1, borderColor: Colors.border,
    marginBottom: 8, overflow: "hidden",
    shadowColor: "#0F172A", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03, shadowRadius: 6, elevation: 1,
  },
  accentBar: { width: 4, alignSelf: "stretch" },
  iconBubble: {
    width: 40, height: 40, borderRadius: Radius.md,
    alignItems: "center", justifyContent: "center",
    marginHorizontal: 12, flexShrink: 0,
  },
  icon: { fontSize: 18 },
  expenseDetails: { flex: 1, paddingVertical: 14, paddingRight: 8 },
  expenseName: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: FontWeight.semibold },
  expenseMeta: { color: Colors.textSecondary, fontSize: 11, marginTop: 3 },
  expenseActions: { alignItems: "flex-end", gap: 6, paddingRight: 12, paddingVertical: 10 },
  expenseAmount: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  btnRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  paidBadge: { backgroundColor: Colors.greenDim, borderRadius: Radius.md, paddingHorizontal: 10, paddingVertical: 4 },
  paidText: { color: Colors.green, fontSize: FontSize.xs, fontWeight: FontWeight.bold },
  payBtn: { backgroundColor: Colors.green, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 4 },
  payBtnText: { color: Colors.textInverse, fontSize: FontSize.xs, fontWeight: FontWeight.bold },
});