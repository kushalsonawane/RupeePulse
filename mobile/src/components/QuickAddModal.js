import React, { useState } from "react";
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from "../constants/theme";
import { insertTransaction, insertFixedExpense, insertSplit, markFixedExpensePaid } from "../services/localDB";
import { syncNow } from "../services/syncQueue";

const QUICK_TYPES = [
  { id: "expense", label: "Expense", icon: "arrow-up-right", color: Colors.red, bg: Colors.redDim },
  { id: "income", label: "Income", icon: "arrow-down-left", color: Colors.green, bg: Colors.greenDim },
  { id: "transfer", label: "Transfer", icon: "repeat", color: Colors.primary, bg: Colors.violetDim },
  { id: "bill", label: "Bill Pay", icon: "zap", color: Colors.amber, bg: Colors.amberDim },
  { id: "split", label: "Split", icon: "users", color: Colors.purple, bg: Colors.purpleDim },
];

export default function QuickAddModal({ visible, onClose, onSuccess }) {
  const [selectedType, setSelectedType] = useState("expense");
  const [amount, setAmount] = useState("");
  const [merchant, setMerchant] = useState("");
  const [category, setCategory] = useState("food");
  const [note, setNote] = useState("");

  // Split-specific fields
  const [friendName, setFriendName] = useState("");
  const [shareAmount, setShareAmount] = useState("");
  const [isOwed, setIsOwed] = useState(true);

  // Bill-specific fields
  const [dueDay, setDueDay] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);

  const resetForm = () => {
    setAmount("");
    setMerchant("");
    setCategory("food");
    setNote("");
    setFriendName("");
    setShareAmount("");
    setDueDay("");
    setIsRecurring(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSave = async () => {
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) {
      Alert.alert("Invalid Amount", "Please enter a valid amount greater than ₹0.");
      return;
    }

    try {
      const now = new Date();
      const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

      if (selectedType === "split") {
        if (!friendName.trim()) {
          Alert.alert("Missing Details", "Please enter the friend's name.");
          return;
        }
        const share = parseFloat(shareAmount) || amt / 2;

        await insertSplit({
          description: merchant.trim() || "Shared Expense",
          amount: amt,
          friend_name: friendName.trim(),
          type: isOwed ? "owes_me" : "i_owe",
          share_amount: share,
        });

        // Insert local transaction for your share
        await insertTransaction({
          amount: share,
          type: isOwed ? "debit" : "credit",
          merchant: `${merchant.trim() || "Split"} with ${friendName.trim()}`,
          bank: "Shared Split",
          category: category || "others",
          source: "split",
          note: `Total ₹${amt}, friend's share ₹${share}`,
          transactionDate: now.toISOString(),
        });

      } else if (selectedType === "bill") {
        const title = merchant.trim() || "Bill Payment";

        // Record payment transaction
        await insertTransaction({
          amount: amt,
          type: "bill_payment",
          merchant: title,
          bank: "Bill Payment",
          category: "bills",
          source: "bill",
          note: note.trim() || "Manual Bill Payment",
          transactionDate: now.toISOString(),
        });

        // If user wants to save as recurring EMI / Bill
        if (isRecurring && dueDay) {
          const day = parseInt(dueDay, 10);
          if (day >= 1 && day <= 31) {
            await insertFixedExpense({
              name: title,
              amount: amt,
              category: "bills",
              due_date: day,
            });
          }
        }

      } else {
        // Standard Expense, Income, or Transfer
        let txType = "debit";
        if (selectedType === "income") txType = "credit";
        if (selectedType === "transfer") txType = "transfer";

        await insertTransaction({
          amount: amt,
          type: txType,
          merchant: merchant.trim() || (selectedType === "income" ? "Income Deposit" : "Manual Log"),
          bank: selectedType === "transfer" ? "Bank Transfer" : "Manual Entry",
          category: selectedType === "income" ? "others" : category,
          source: "manual",
          note: note.trim(),
          transactionDate: now.toISOString(),
        });
      }

      resetForm();
      onClose();
      syncNow().catch(() => {});
      if (typeof onSuccess === "function") {
        onSuccess();
      }
    } catch (e) {
      console.log("Error saving transaction:", e);
      Alert.alert("Error", "Could not record transaction. Please try again.");
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.overlay}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={handleClose} />

        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Quick Add Transaction</Text>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
              <Feather name="x" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Type Selector Chips */}
          <View style={styles.typeRow}>
            {QUICK_TYPES.map((t) => {
              const active = selectedType === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[
                    styles.typeChip,
                    active && { backgroundColor: t.color, borderColor: t.color },
                  ]}
                  onPress={() => setSelectedType(t.id)}
                  activeOpacity={0.8}
                >
                  <Feather
                    name={t.icon}
                    size={14}
                    color={active ? Colors.textInverse : t.color}
                    style={{ marginRight: 4 }}
                  />
                  <Text
                    style={[
                      styles.typeChipText,
                      active && { color: Colors.textInverse, fontWeight: FontWeight.bold },
                    ]}
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView style={styles.formScroll} showsVerticalScrollIndicator={false}>
            {/* Amount input */}
            <View style={styles.amountBox}>
              <Text style={styles.currencySymbol}>₹</Text>
              <TextInput
                style={styles.amountInput}
                placeholder="0"
                placeholderTextColor={Colors.textMuted}
                keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
                autoFocus={true}
              />
            </View>

            {/* Merchant / Description */}
            <Text style={styles.fieldLabel}>
              {selectedType === "income" ? "Source / Payer" : "Title / Merchant"}
            </Text>
            <TextInput
              style={styles.input}
              placeholder={
                selectedType === "income"
                  ? "e.g. Salary, Freelance, Dividend"
                  : selectedType === "bill"
                  ? "e.g. Electricity, Netflix, Wifi"
                  : selectedType === "split"
                  ? "e.g. Dinner, Movie tickets, Groceries"
                  : "e.g. Swiggy, Starbucks, Uber"
              }
              placeholderTextColor={Colors.textMuted}
              value={merchant}
              onChangeText={setMerchant}
            />

            {/* Splitwise specific inputs */}
            {selectedType === "split" && (
              <View style={styles.splitBox}>
                <Text style={styles.fieldLabel}>Friend's Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Rahul, Priya"
                  placeholderTextColor={Colors.textMuted}
                  value={friendName}
                  onChangeText={setFriendName}
                />

                <Text style={styles.fieldLabel}>Split Status</Text>
                <View style={styles.splitToggleRow}>
                  <TouchableOpacity
                    style={[styles.splitToggleBtn, isOwed && styles.splitToggleActive]}
                    onPress={() => setIsOwed(true)}
                  >
                    <Text style={[styles.splitToggleText, isOwed && styles.splitToggleTextActive]}>
                      They owe me
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.splitToggleBtn, !isOwed && styles.splitToggleActive]}
                    onPress={() => setIsOwed(false)}
                  >
                    <Text style={[styles.splitToggleText, !isOwed && styles.splitToggleTextActive]}>
                      I owe them
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.fieldLabel}>Friend's Share (₹)</Text>
                <TextInput
                  style={styles.input}
                  placeholder={amount ? `e.g. ${parseFloat(amount) / 2}` : "e.g. 500"}
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="numeric"
                  value={shareAmount}
                  onChangeText={setShareAmount}
                />
              </View>
            )}

            {/* Bill specific inputs */}
            {selectedType === "bill" && (
              <View style={styles.billBox}>
                <TouchableOpacity
                  style={styles.checkboxRow}
                  onPress={() => setIsRecurring(!isRecurring)}
                  activeOpacity={0.8}
                >
                  <View style={[styles.checkbox, isRecurring && styles.checkboxChecked]}>
                    {isRecurring && <Feather name="check" size={14} color="#FFF" />}
                  </View>
                  <Text style={styles.checkboxText}>Save as monthly recurring bill</Text>
                </TouchableOpacity>

                {isRecurring && (
                  <View style={{ marginTop: 8 }}>
                    <Text style={styles.fieldLabel}>Monthly Due Day (1-31)</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. 5"
                      placeholderTextColor={Colors.textMuted}
                      keyboardType="numeric"
                      value={dueDay}
                      onChangeText={setDueDay}
                      maxLength={2}
                    />
                  </View>
                )}
              </View>
            )}

            {/* Category selection (for expense, split, bill) */}
            {selectedType !== "income" && (
              <View style={{ marginTop: 6 }}>
                <Text style={styles.fieldLabel}>Category</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryRow}>
                  {Object.entries(CategoryConfig).map(([key, cfg]) => {
                    const isSelected = category === key;
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[
                          styles.catChip,
                          isSelected && { borderColor: cfg.color, backgroundColor: cfg.bg },
                        ]}
                        onPress={() => setCategory(key)}
                        activeOpacity={0.7}
                      >
                        <Text style={{ fontSize: 13, marginRight: 4 }}>{cfg.emoji}</Text>
                        <Text
                          style={[
                            styles.catChipText,
                            isSelected && { color: cfg.color, fontWeight: FontWeight.bold },
                          ]}
                        >
                          {cfg.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Note input */}
            <Text style={styles.fieldLabel}>Note (Optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Dinner with team"
              placeholderTextColor={Colors.textMuted}
              value={note}
              onChangeText={setNote}
            />

            {/* Save Button */}
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave} activeOpacity={0.85}>
              <Text style={styles.saveBtnText}>Save Transaction</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.bgOverlay,
  },
  sheet: {
    backgroundColor: Colors.bgCard,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === "ios" ? 40 : 24,
    maxHeight: "88%",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 12,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  closeBtn: {
    padding: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgCardAlt,
  },
  typeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
    gap: 6,
  },
  typeChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: Radius.md,
    backgroundColor: Colors.bgCardAlt,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  typeChipText: {
    fontSize: 12,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  formScroll: {
    maxHeight: 450,
  },
  amountBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.lg,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  currencySymbol: {
    fontSize: 32,
    fontWeight: FontWeight.bold,
    color: Colors.green,
    marginRight: 6,
  },
  amountInput: {
    fontSize: 36,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    minWidth: 120,
  },
  fieldLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    marginBottom: 6,
    marginTop: 6,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  categoryRow: {
    flexDirection: "row",
    marginBottom: 10,
    paddingVertical: 4,
  },
  catChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.bgCardAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
  },
  catChipText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  splitBox: {
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.md,
    padding: 12,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  splitToggleRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  splitToggleBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: Radius.sm,
    backgroundColor: Colors.bgCard,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  splitToggleActive: {
    backgroundColor: Colors.green,
    borderColor: Colors.green,
  },
  splitToggleText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  splitToggleTextActive: {
    color: Colors.textInverse,
    fontWeight: FontWeight.bold,
  },
  billBox: {
    marginVertical: 6,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 6,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.bgCard,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  checkboxChecked: {
    backgroundColor: Colors.green,
    borderColor: Colors.green,
  },
  checkboxText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    fontWeight: FontWeight.medium,
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 16,
    marginBottom: 20,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  saveBtnText: {
    color: Colors.textInverse,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.2,
  },
});
