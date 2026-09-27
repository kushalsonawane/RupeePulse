import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from "../constants/theme";
import { Feather } from "@expo/vector-icons";

export default function TransactionCard({ transaction, onPress }) {
  const {
    amount,
    type,
    merchant,
    bank,
    category,
    transaction_date,
  } = transaction;

  const config = CategoryConfig[category] || CategoryConfig.others;
  const isDebit = type === "debit";

  const formattedDate = transaction_date
    ? new Date(transaction_date).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.7}>
      {/* Icon */}
      <View style={[styles.iconBox, { backgroundColor: config.bg }]}>
        <Feather name={config.icon} size={16} color={config.color} />
      </View>

      {/* Details */}
      <View style={styles.details}>
        <Text style={styles.merchant} numberOfLines={1}>
          {merchant && merchant !== "Unknown" ? merchant : config.label}
        </Text>
        <Text style={styles.meta}>
          {bank !== "Manual Log" ? bank + "  ·  " : "Manual  ·  "}
          {formattedDate}
        </Text>
      </View>

      {/* Amount */}
      <View style={styles.amountCol}>
        <Text style={[styles.amount, { color: isDebit ? Colors.red : Colors.green }]}>
          {isDebit ? "-" : "+"}₹{amount?.toLocaleString("en-IN")}
        </Text>
        <Text style={[styles.categoryTag, { color: config.color }]}>
          {config.label.split(" ")[0].toUpperCase()}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.bgCard,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    flexShrink: 0,
  },
  details: {
    flex: 1,
    paddingRight: 8,
  },
  merchant: {
    color: Colors.textPrimary,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
    marginBottom: 3,
    letterSpacing: -0.1,
  },
  meta: {
    color: Colors.textMuted,
    fontSize: 10,
    letterSpacing: 0.1,
  },
  amountCol: {
    alignItems: "flex-end",
  },
  amount: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.2,
    marginBottom: 3,
  },
  categoryTag: {
    fontSize: 9,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.5,
  },
});
