import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors, Radius, FontSize, FontWeight, CategoryConfig } from '../constants/theme';

export default function TransactionCard({ transaction, onPress }) {
  const { amount, type, merchant, bank, category, sync_state, review_required } = transaction;

  // Income / expense logic
  const isIncome = type === 'credit' || type === 'income';
  const isExpense = type === 'debit' || type === 'expense' || type === 'bill_payment';

  const amountColor = isIncome ? Colors.green : Colors.red;
  const amountPrefix = isIncome ? '+' : '-';

  // Category config
  const categoryKey = category || 'others';
  const cfg = CategoryConfig[categoryKey] || CategoryConfig.others;

  // Date display
  const rawDate = transaction.transaction_date || transaction.created_at;
  const d = rawDate ? new Date(rawDate) : new Date();
  const dateDisplay = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

  // Sync dot color
  const syncColor =
    sync_state === 'synced'
      ? Colors.green
      : sync_state === 'pending'
      ? Colors.amber
      : Colors.textMuted;

  // Type chip style
  const typeLabel =
    type === 'credit' || type === 'income'
      ? 'Income'
      : type === 'bill_payment'
      ? 'Bill'
      : 'Expense';

  const typeChipStyle =
    isIncome
      ? styles.chipIncome
      : type === 'bill_payment'
      ? styles.chipBill
      : styles.chipExpense;

  const typeChipTextStyle =
    isIncome
      ? styles.chipTextIncome
      : type === 'bill_payment'
      ? styles.chipTextBill
      : styles.chipTextExpense;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.75}
    >
      {/* Left: Category icon circle */}
      <View style={[styles.iconCircle, { backgroundColor: cfg.bg || 'rgba(59,130,246,0.15)' }]}>
        <Text style={styles.iconEmoji}>{cfg.emoji || '💳'}</Text>
      </View>

      {/* Middle: Info */}
      <View style={styles.middle}>
        {/* Row 1: Merchant */}
        <Text style={styles.merchant} numberOfLines={1}>
          {merchant || 'Unknown'}
        </Text>

        {/* Row 2: Bank • Date */}
        <Text style={styles.subText} numberOfLines={1}>
          {bank ? bank + ' • ' : ''}{dateDisplay}
        </Text>

        {/* Row 3: Chips */}
        <View style={styles.chipsRow}>
          <View style={[styles.chip, typeChipStyle]}>
            <Text style={[styles.chipText, typeChipTextStyle]}>{typeLabel}</Text>
          </View>
          {review_required ? (
            <View style={[styles.chip, styles.chipReview]}>
              <Text style={[styles.chipText, styles.chipTextReview]}>Review</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Right: Amount + Sync dot */}
      <View style={styles.right}>
        <Text
          style={[styles.amount, { color: amountColor }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {amountPrefix}₹{amount}
        </Text>
        <View style={[styles.syncDot, { backgroundColor: syncColor }]} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },

  // Left icon circle
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconEmoji: {
    fontSize: 18,
  },

  // Middle section
  middle: {
    flex: 1,
    marginHorizontal: 12,
  },
  merchant: {
    fontSize: 15,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  subText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 6,
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
  },

  // Generic chip base
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 20,
    marginRight: 6,
  },
  chipText: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
  },

  // Income chip (teal/green)
  chipIncome: {
    backgroundColor: Colors.greenDim,
  },
  chipTextIncome: {
    color: Colors.green,
  },

  // Expense chip (rose)
  chipExpense: {
    backgroundColor: Colors.redDim,
  },
  chipTextExpense: {
    color: Colors.red,
  },

  // Bill chip (amber)
  chipBill: {
    backgroundColor: Colors.amberDim,
  },
  chipTextBill: {
    color: "#B45309",
  },

  // Review badge
  chipReview: {
    backgroundColor: Colors.lavenderDim,
  },
  chipTextReview: {
    color: Colors.purple,
  },

  // Right section
  right: {
    flexShrink: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  amount: {
    fontSize: 16,
    fontWeight: FontWeight.bold,
    marginBottom: 6,
    textAlign: 'right',
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});