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
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from "../constants/theme";
import { updateTransaction, deleteTransaction } from "../services/localDB";
import { syncNow } from "../services/syncQueue";

export default function TransactionDetailsModal({
  visible,
  transaction,
  onClose,
  onUpdated,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editMerchant, setEditMerchant] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editCategory, setEditCategory] = useState("others");
  const [editNote, setEditNote] = useState("");

  if (!transaction) return null;

  const {
    local_id,
    amount,
    currency = "INR",
    type = "debit",
    merchant = "Unknown",
    bank = "Unknown",
    category = "others",
    account_last4,
    upi_id,
    reference_number,
    balance_after,
    source = "manual",
    sync_state = "synced",
    review_required = 0,
    note = "",
    transaction_date,
    created_at,
  } = transaction;

  const config = CategoryConfig[category] || CategoryConfig.others;
  const isDebit = !type || ["debit", "cash_withdrawal", "bill_payment"].includes(type.toLowerCase());

  const startEdit = () => {
    setEditMerchant(merchant);
    setEditAmount(String(amount));
    setEditCategory(category);
    setEditNote(note || "");
    setIsEditing(true);
  };

  const handleSaveEdit = async () => {
    const amt = parseFloat(editAmount);
    if (isNaN(amt) || amt <= 0) {
      Alert.alert("Invalid Amount", "Please enter a valid amount.");
      return;
    }

    try {
      await updateTransaction(local_id, {
        merchant: editMerchant.trim() || merchant,
        amount: amt,
        category: editCategory,
        note: editNote.trim(),
      });
      setIsEditing(false);
      syncNow().catch(() => {});
      if (typeof onUpdated === "function") {
        onUpdated();
      }
    } catch (e) {
      Alert.alert("Error", "Could not update transaction.");
    }
  };

  const handleDelete = () => {
    Alert.alert(
      "Delete Transaction",
      "Are you sure you want to delete this transaction record?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteTransaction(local_id);
              onClose();
              if (typeof onUpdated === "function") {
                onUpdated();
              }
            } catch (e) {
              Alert.alert("Error", "Could not delete transaction.");
            }
          },
        },
      ]
    );
  };

  // Format date
  const rawDate = transaction_date || created_at;
  let dateFormatted = "";
  if (rawDate) {
    const d = new Date(typeof rawDate === "string" ? rawDate.replace(" ", "T") : rawDate);
    if (!isNaN(d.getTime())) {
      dateFormatted = d.toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>{isEditing ? "Edit Transaction" : "Transaction Details"}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Feather name="x" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            {isEditing ? (
              /* Edit Mode */
              <View style={styles.editSection}>
                <Text style={styles.label}>Merchant / Payee</Text>
                <TextInput
                  style={styles.input}
                  value={editMerchant}
                  onChangeText={setEditMerchant}
                />

                <Text style={styles.label}>Amount (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={editAmount}
                  onChangeText={setEditAmount}
                  keyboardType="numeric"
                />

                <Text style={styles.label}>Category</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catRow}>
                  {Object.entries(CategoryConfig).map(([key, cfg]) => {
                    const active = editCategory === key;
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[
                          styles.catChip,
                          active && { backgroundColor: cfg.bg, borderColor: cfg.color },
                        ]}
                        onPress={() => setEditCategory(key)}
                      >
                        <Text style={{ fontSize: 13, marginRight: 4 }}>{cfg.emoji}</Text>
                        <Text style={[styles.catChipText, active && { color: cfg.color, fontWeight: FontWeight.bold }]}>
                          {cfg.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={styles.label}>Note</Text>
                <TextInput
                  style={styles.input}
                  value={editNote}
                  onChangeText={setEditNote}
                  placeholder="Add a personal note..."
                  placeholderTextColor={Colors.textMuted}
                />

                <View style={styles.btnRow}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.cancelBtn]}
                    onPress={() => setIsEditing(false)}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.saveBtn]}
                    onPress={handleSaveEdit}
                  >
                    <Text style={styles.saveBtnText}>Save Changes</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              /* View Mode */
              <View>
                {/* Hero Amount */}
                <View style={styles.heroBox}>
                  <View style={[styles.categoryIconWrap, { backgroundColor: config.bg }]}>
                    <Text style={{ fontSize: 28 }}>{config.emoji}</Text>
                  </View>
                  <Text
                    style={[
                      styles.heroAmount,
                      { color: isDebit ? Colors.textPrimary : Colors.green },
                    ]}
                  >
                    {isDebit ? "−" : "+"}₹{Number(amount || 0).toLocaleString("en-IN")}
                  </Text>
                  <Text style={styles.heroMerchant}>{merchant}</Text>

                  {/* Review Badge if medium confidence */}
                  {review_required ? (
                    <View style={styles.reviewPill}>
                      <Feather name="alert-circle" size={12} color={Colors.amber} style={{ marginRight: 4 }} />
                      <Text style={styles.reviewPillText}>Needs Review</Text>
                    </View>
                  ) : null}
                </View>

                {/* Key metadata grid */}
                <View style={styles.metaList}>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Category</Text>
                    <Text style={styles.metaVal}>{config.label}</Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Bank / Provider</Text>
                    <Text style={styles.metaVal}>{bank}</Text>
                  </View>
                  {account_last4 ? (
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Account / Card</Text>
                      <Text style={styles.metaVal}>•••• {account_last4}</Text>
                    </View>
                  ) : null}
                  {upi_id ? (
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>UPI ID</Text>
                      <Text style={styles.metaVal}>{upi_id}</Text>
                    </View>
                  ) : null}
                  {reference_number ? (
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Reference / UTR</Text>
                      <Text style={styles.metaVal}>{reference_number}</Text>
                    </View>
                  ) : null}
                  {balance_after !== null && balance_after !== undefined ? (
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>Balance After</Text>
                      <Text style={styles.metaVal}>₹{Number(balance_after).toLocaleString("en-IN")}</Text>
                    </View>
                  ) : null}
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Date & Time</Text>
                    <Text style={styles.metaVal}>{dateFormatted}</Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Source</Text>
                    <View style={styles.sourceBadge}>
                      <Text style={styles.sourceText}>{source.toUpperCase()}</Text>
                    </View>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Sync State</Text>
                    <View style={styles.syncRow}>
                      <Feather
                        name={sync_state === "synced" ? "check-circle" : "clock"}
                        size={12}
                        color={sync_state === "synced" ? Colors.green : Colors.amber}
                        style={{ marginRight: 4 }}
                      />
                      <Text
                        style={[
                          styles.metaVal,
                          { color: sync_state === "synced" ? Colors.green : Colors.amber },
                        ]}
                      >
                        {sync_state.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                  {note ? (
                    <View style={[styles.metaRow, { borderBottomWidth: 0 }]}>
                      <Text style={styles.metaLabel}>Note</Text>
                      <Text style={[styles.metaVal, { maxWidth: "60%" }]}>{note}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Actions */}
                <View style={styles.btnRow}>
                  <TouchableOpacity style={[styles.actionBtn, styles.editBtn]} onPress={startEdit}>
                    <Feather name="edit-2" size={15} color={Colors.textPrimary} style={{ marginRight: 6 }} />
                    <Text style={styles.editBtnText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionBtn, styles.deleteBtn]} onPress={handleDelete}>
                    <Feather name="trash-2" size={15} color={Colors.red} style={{ marginRight: 6 }} />
                    <Text style={styles.deleteBtnText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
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
  card: {
    backgroundColor: Colors.bgCard,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 36,
    maxHeight: "85%",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  closeBtn: {
    padding: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.bgCardAlt,
  },
  scroll: {
    maxHeight: 500,
  },
  heroBox: {
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    marginBottom: 14,
  },
  categoryIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  heroAmount: {
    fontSize: 32,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.5,
  },
  heroMerchant: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  reviewPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.amberDim,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    marginTop: 8,
    borderWidth: 1,
    borderColor: "rgba(217, 119, 6, 0.2)",
  },
  reviewPillText: {
    fontSize: 11,
    color: Colors.amber,
    fontWeight: FontWeight.semibold,
  },
  metaList: {
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  metaLabel: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
  },
  metaVal: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    fontWeight: FontWeight.semibold,
  },
  sourceBadge: {
    backgroundColor: Colors.bgCard,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sourceText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },
  syncRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  btnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
    marginBottom: 14,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  editBtn: {
    backgroundColor: Colors.bgCardAlt,
    borderColor: Colors.border,
  },
  editBtnText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  deleteBtn: {
    backgroundColor: Colors.redDim,
    borderColor: Colors.redBorder,
  },
  deleteBtnText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.red,
  },
  editSection: {
    paddingVertical: 6,
  },
  label: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    marginBottom: 6,
    marginTop: 8,
    textTransform: "uppercase",
  },
  input: {
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
  },
  catRow: {
    flexDirection: "row",
    paddingVertical: 4,
    marginBottom: 4,
  },
  catChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.bgCardAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  catChipText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  cancelBtn: {
    backgroundColor: Colors.bgCardAlt,
    borderColor: Colors.border,
  },
  cancelBtnText: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  saveBtnText: {
    color: Colors.textInverse,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
});
