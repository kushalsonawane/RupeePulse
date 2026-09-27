import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, RefreshControl, TextInput,
} from "react-native";
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from "../../constants/theme";
import { Feather } from "@expo/vector-icons";
import TransactionCard from "../../components/TransactionCard";
import { getTransactions } from "../../services/localDB";
import { getAllCategories } from "../../utils/categorize";

const ALL_FILTERS = ["all", ...getAllCategories()];

export default function TransactionsScreen() {
  const [transactions, setTransactions] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [search, setSearch] = useState("");

  const loadTxns = useCallback(async (category) => {
    const txns = await getTransactions({
      category: category !== "all" ? category : undefined,
      limit: 100,
    });
    setTransactions(txns);
  }, []);

  useEffect(() => {
    loadTxns(selectedCategory);
  }, [selectedCategory]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadTxns(selectedCategory);
    setRefreshing(false);
  };

  const filtered = transactions.filter((t) => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      t.merchant?.toLowerCase().includes(s) ||
      t.bank?.toLowerCase().includes(s) ||
      String(t.amount).includes(s)
    );
  });

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Transactions</Text>
      </View>

      {/* Search bar */}
      <View style={styles.searchBar}>
        <Feather name="search" size={16} color={Colors.textMuted} style={{ marginRight: Spacing.sm }} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search merchant, bank..."
          placeholderTextColor={Colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {/* Category filter chips */}
      <View style={styles.filterRowContainer}>
        <FlatList
          horizontal
          data={ALL_FILTERS}
          keyExtractor={(item) => item}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
          renderItem={({ item }) => {
            const isAll = item === "all";
            const config = !isAll ? CategoryConfig[item] : null;
            const isActive = selectedCategory === item;
            return (
              <TouchableOpacity
                style={[
                  styles.chip,
                  isActive && {
                    backgroundColor: config?.bg || Colors.greenDim,
                    borderColor: config?.color || Colors.green,
                  },
                ]}
                onPress={() => setSelectedCategory(item)}
                activeOpacity={0.7}
              >
                {config && <Feather name={config.icon} size={13} color={isActive ? config.color : Colors.textMuted} style={{ marginRight: 5 }} />}
                <Text
                  style={[
                    styles.chipText,
                    isActive && { color: config?.color || Colors.green, fontWeight: FontWeight.semibold },
                  ]}
                >
                  {isAll ? "All" : config.label.split(" ")[0]}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {/* Transactions list */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.local_id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.green} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Feather name="inbox" size={40} color={Colors.textMuted} style={{ marginBottom: 12 }} />
            <Text style={styles.emptyText}>No transactions found</Text>
          </View>
        }
        renderItem={({ item }) => <TransactionCard transaction={item} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: { paddingHorizontal: Spacing.md, paddingTop: 56, paddingBottom: Spacing.md },
  title: {
    fontSize: FontSize.xl, color: Colors.textPrimary,
    fontWeight: FontWeight.bold, letterSpacing: -0.4,
  },
  searchBar: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgCard, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border,
    marginHorizontal: Spacing.md, marginBottom: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  searchIcon: { fontSize: 16, marginRight: Spacing.sm },
  searchInput: {
    flex: 1, color: Colors.textPrimary,
    fontSize: FontSize.md, paddingVertical: 12,
  },
  filterRowContainer: { marginBottom: Spacing.md },
  filterRow: { paddingHorizontal: Spacing.md, gap: 8 },
  chip: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgCard, borderRadius: Radius.full,
    paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: Colors.border,
    marginRight: 6,
  },
  chipIcon: { fontSize: 14, marginRight: 4 },
  chipText: { color: Colors.textSecondary, fontSize: FontSize.sm },
  listContent: { paddingBottom: 90 },
  empty: { alignItems: "center", paddingTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: Spacing.md },
  emptyText: { color: Colors.textMuted, fontSize: FontSize.md },
});
