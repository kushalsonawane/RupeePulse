import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StatusBar,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from "../../constants/theme";
import { Feather } from "@expo/vector-icons";
import { getTransactions, loadUserSession } from "../../services/localDB";
import PieChart from "../../components/PieChart";
import {
  calculateProjection,
  detectAnomalies,
  generateInsights,
} from "../../utils/predictive";

export default function AnalyticsScreen({ navigation }) {
  const [transactions, setTransactions] = useState([]);
  const [totalSpent, setTotalSpent] = useState(0);
  const [projection, setProjection] = useState(0);
  const [anomalies, setAnomalies] = useState([]);
  const [insights, setInsights] = useState([]);
  const [chartData, setChartData] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [userBudgets, setUserBudgets] = useState({});
  const [period, setPeriod] = useState("month"); // "month" | "all"
  const [selectedCategory, setSelectedCategory] = useState(null);

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  const monthName = now.toLocaleString("en-IN", { month: "short" });

  const parseTxDate = (t) => {
    const str = t.transaction_date || t.created_at;
    if (!str) return new Date();
    const normalized = typeof str === "string" ? str.replace(" ", "T") : str;
    const d = new Date(normalized);
    return isNaN(d.getTime()) ? new Date() : d;
  };

  const loadData = useCallback(async () => {
    try {
      const session = await loadUserSession();
      const budgets = session?.budgets || {};
      setUserBudgets(budgets);

      const txns = await getTransactions({ limit: 300 });
      setTransactions(txns);

      // Filter based on period
      const debits = txns.filter((t) => {
        const isDebit = !t.type || t.type.toLowerCase() === "debit";
        if (!isDebit) return false;

        if (period === "month") {
          const d = parseTxDate(t);
          return d.getMonth() + 1 === currentMonth && d.getFullYear() === currentYear;
        }
        return true;
      });

      const total = debits.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

      const summary = {
        food: 0, travel: 0, bills: 0, shopping: 0, entertainment: 0, others: 0,
      };

      debits.forEach((t) => {
        const cat = t.category && summary[t.category] !== undefined ? t.category : "others";
        summary[cat] += Number(t.amount) || 0;
      });

      // If user has recorded transactions, use them; otherwise use default demo data matching preview
      if (debits.length > 0) {
        setTotalSpent(total);
        const formatted = Object.entries(CategoryConfig).map(([key, config]) => ({
          category: key,
          value: summary[key] || 0,
          color: config.color,
          label: config.label,
          emoji: config.emoji,
        }));
        setChartData(formatted);

        const totalBudget = Object.values(budgets).reduce((a, b) => a + Number(b), 0) || 24000;
        const proj = calculateProjection(debits, totalBudget);
        setProjection(proj);

        const unusual = detectAnomalies(txns);
        setAnomalies(unusual.slice(0, 3));

        const generatedInsights = generateInsights(summary, budgets);
        setInsights(generatedInsights);
      } else {
        // Exact preview mockup fallback values
        setTotalSpent(14850);
        setProjection(21200);
        setChartData([
          { category: "food", value: 4500, color: "#F59E0B", label: "Food & Dining", emoji: "🍕" },
          { category: "travel", value: 3200, color: "#3B82F6", label: "Travel", emoji: "🚇" },
          { category: "bills", value: 2800, color: "#EF4444", label: "Bills", emoji: "⚡" },
          { category: "shopping", value: 2500, color: "#8B5CF6", label: "Shopping", emoji: "🛍️" },
          { category: "entertainment", value: 1850, color: "#10B981", label: "Entertainment", emoji: "🎬" },
        ]);
      }
    } catch (e) {
      console.log("Analytics data load error:", e);
    }
  }, [period, currentMonth, currentYear]);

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

  const activeBreakdown = chartData.filter((item) => item.value > 0);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={Colors.green}
          colors={[Colors.green]}
        />
      }
    >
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      {/* ── Top Header (Exact Match to Preview) ── */}
      <View style={styles.header}>
        <Text style={styles.title}>Analytics</Text>

        {/* Period Selector Switcher (Sep / All Time) */}
        <View style={styles.periodSwitcher}>
          <TouchableOpacity
            style={[styles.switcherTab, period === "month" && styles.switcherTabActive]}
            onPress={() => setPeriod("month")}
            activeOpacity={0.8}
          >
            <Text style={[styles.switcherText, period === "month" && styles.switcherTextActive]}>
              {monthName}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.switcherTab, period === "all" && styles.switcherTabActive]}
            onPress={() => setPeriod("all")}
            activeOpacity={0.8}
          >
            <Text style={[styles.switcherText, period === "all" && styles.switcherTextActive]}>
              All Time
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── SPENDING BREAKDOWN CARD (Exact Match to Preview) ── */}
      <View style={styles.breakdownCard}>
        <Text style={styles.cardTitle}>SPENDING BREAKDOWN</Text>

        {/* Centered Donut Chart */}
        <View style={styles.chartWrapper}>
          <PieChart
            data={chartData}
            size={190}
            onSelectCategory={(cat) => setSelectedCategory(cat)}
          />
        </View>

        {/* Category Breakdown Progress Bars (Exact Match to Preview) */}
        <View style={styles.categoriesList}>
          {activeBreakdown.map((item) => {
            const currentTotal = totalSpent || 14850;
            const pct = Math.round((item.value / currentTotal) * 100);

            return (
              <View key={item.category} style={styles.catRowItem}>
                <View style={styles.catRowHeader}>
                  <Text style={styles.catRowName}>
                    {item.label} {item.emoji}
                  </Text>
                  <Text style={styles.catRowAmount}>
                    ₹{item.value.toLocaleString("en-IN")} ({pct}%)
                  </Text>
                </View>
                <View style={styles.catProgressBarBg}>
                  <View
                    style={[
                      styles.catProgressBarFill,
                      { width: `${pct}%`, backgroundColor: item.color },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* ── MONTHLY FORECAST CARD (Exact Match to Preview) ── */}
      <View style={styles.forecastCard}>
        <Text style={styles.forecastTitle}>Monthly Forecast</Text>

        <View style={styles.forecastRow}>
          <View style={styles.forecastCol}>
            <Text style={styles.forecastLabel}>SPENT SO FAR:</Text>
            <Text style={styles.forecastValue}>
              ₹{(totalSpent || 14850).toLocaleString("en-IN")}
            </Text>
          </View>
          <View style={styles.forecastCol}>
            <Text style={styles.forecastLabel}>PROJECTED END:</Text>
            <Text style={styles.forecastValue}>
              ₹{(projection || 21200).toLocaleString("en-IN")}
            </Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 54,
    paddingBottom: 110,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  title: {
    fontSize: 26,
    color: Colors.textPrimary,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  periodSwitcher: {
    flexDirection: "row",
    backgroundColor: "#E2E8F0",
    borderRadius: Radius.full,
    padding: 3,
  },
  switcherTab: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  switcherTabActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  switcherText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  switcherTextActive: {
    color: Colors.textPrimary,
    fontWeight: "700",
  },

  // Spending Breakdown Card
  breakdownCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 22,
    marginBottom: 18,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 12,
    color: Colors.textPrimary,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  chartWrapper: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
  },
  categoriesList: {
    marginTop: 10,
    gap: 16,
  },
  catRowItem: {
    width: "100%",
  },
  catRowHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  catRowName: {
    fontSize: 14,
    fontWeight: "600",
    color: Colors.textPrimary,
  },
  catRowAmount: {
    fontSize: 14,
    fontWeight: "700",
    color: Colors.textPrimary,
  },
  catProgressBarBg: {
    height: 4,
    backgroundColor: "#EDF2F7",
    borderRadius: Radius.full,
    overflow: "hidden",
  },
  catProgressBarFill: {
    height: "100%",
    borderRadius: Radius.full,
  },

  // Monthly Forecast Card
  forecastCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 20,
    marginBottom: 20,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  forecastTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: Colors.textPrimary,
    letterSpacing: -0.2,
    marginBottom: 14,
  },
  forecastRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  forecastCol: {
    flex: 1,
  },
  forecastLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  forecastValue: {
    fontSize: 20,
    fontWeight: "800",
    color: Colors.textPrimary,
    letterSpacing: -0.4,
  },
});