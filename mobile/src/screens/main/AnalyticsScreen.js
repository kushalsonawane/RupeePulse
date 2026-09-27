import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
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

export default function AnalyticsScreen() {
  const [transactions, setTransactions] = useState([]);
  const [totalSpent, setTotalSpent] = useState(0);
  const [projection, setProjection] = useState(0);
  const [anomalies, setAnomalies] = useState([]);
  const [insights, setInsights] = useState([]);
  const [chartData, setChartData] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [userBudgets, setUserBudgets] = useState({});

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const loadData = useCallback(async () => {
    try {
      const session = await loadUserSession();
      const budgets = session?.budgets || {};
      setUserBudgets(budgets);

      const txns = await getTransactions({ limit: 200 });
      setTransactions(txns);

      const currentMonthDebits = txns.filter((t) => {
        if (t.type !== "debit") return false;
        const d = new Date(t.transaction_date);
        return d.getMonth() + 1 === currentMonth && d.getFullYear() === currentYear;
      });

      const total = currentMonthDebits.reduce((acc, t) => acc + t.amount, 0);
      setTotalSpent(total);

      const categorySummary = {
        food: 0, travel: 0, bills: 0, shopping: 0, entertainment: 0, others: 0,
      };
      currentMonthDebits.forEach((t) => {
        if (categorySummary[t.category] !== undefined) {
          categorySummary[t.category] += t.amount;
        } else {
          categorySummary.others += t.amount;
        }
      });

      const chartFormatted = Object.entries(CategoryConfig).map(([key, config]) => ({
        category: key,
        value: categorySummary[key] || 0,
        color: config.color,
        label: config.label,
      }));
      setChartData(chartFormatted);

      const totalBudget = Object.values(budgets).reduce((a, b) => a + b, 0) || 20000;
      const proj = calculateProjection(currentMonthDebits, totalBudget);
      setProjection(proj);

      const unusual = detectAnomalies(txns);
      setAnomalies(unusual.slice(0, 3));

      const generatedInsights = generateInsights(categorySummary, budgets);
      setInsights(generatedInsights);
    } catch (e) {
      console.log("Analytics data load error:", e);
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

  const budgetTotal = Object.values(userBudgets).reduce((a, b) => a + b, 0) || 20000;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.green} />
      }
    >
      <View style={styles.header}>
        <Text style={styles.title}>Analytics</Text>
        <Text style={styles.subtitle}>Predictive modeling & spend breakdown</Text>
      </View>

      {/* Donut Chart Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>spending breakdown</Text>
        <View style={styles.chartContainer}>
          <PieChart data={chartData} size={160} />
          <View style={styles.legendGrid}>
            {chartData.filter(item => item.value > 0).map((item) => (
              <View key={item.category} style={styles.legendItem}>
                <View style={[styles.legendIndicator, { backgroundColor: item.color }]} />
                <Text style={styles.legendLabel} numberOfLines={1}>
                  {item.label.toLowerCase()}
                </Text>
                <Text style={styles.legendValue}>
                  ₹{item.value.toLocaleString("en-IN")}
                </Text>
              </View>
            ))}
            {chartData.filter(item => item.value > 0).length === 0 && (
              <Text style={styles.legendEmpty}>No data to chart yet</Text>
            )}
          </View>
        </View>
      </View>

      {/* Predictions Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>monthly forecast</Text>
        <View style={styles.predRow}>
          <View style={styles.predCol}>
            <Text style={styles.predLabel}>SPENT SO FAR</Text>
            <Text style={styles.predValueText}>₹{totalSpent.toLocaleString("en-IN")}</Text>
          </View>
          <View style={styles.predDivider} />
          <View style={styles.predCol}>
            <Text style={styles.predLabel}>PROJECTED END</Text>
            <Text style={[styles.predValueText, { color: projection > budgetTotal ? Colors.red : Colors.green }]}>
              ₹{projection.toLocaleString("en-IN")}
            </Text>
          </View>
        </View>
        {projection > budgetTotal && (
          <View style={styles.alertBox}>
            <Feather name="alert-triangle" size={14} color={Colors.red} style={{ marginRight: 6 }} />
            <Text style={styles.alertText}>
              Based on spending habits, you'll exceed your budget by ₹
              {(projection - budgetTotal).toLocaleString("en-IN")}.
            </Text>
          </View>
        )}
      </View>

      {/* Anomaly / Unusual Spends */}
      {anomalies.length > 0 && (
        <View style={styles.card}>
          <Text style={[styles.cardTitle, { color: Colors.amber }]}>unusual activity flagged</Text>
          {anomalies.map((item, idx) => {
            const config = CategoryConfig[item.category] || CategoryConfig.others;
            return (
              <View key={idx} style={styles.anomalyItem}>
                <View style={[styles.accentBar, { backgroundColor: Colors.amber }]} />
                <View style={styles.anomalyDetails}>
                  <Text style={styles.anomalyMerchant} numberOfLines={1}>{item.merchant}</Text>
                  <Text style={styles.anomalyDate}>
                    {new Date(item.transaction_date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  </Text>
                </View>
                <Text style={styles.anomalyAmount}>₹{item.amount}</Text>
              </View>
            );
          })}
        </View>
      )}

      {/* Smart Recommendations */}
      <Text style={styles.sectionLabel}>SMART INSIGHTS</Text>
      {insights.map((insight, idx) => {
        let dotColor = Colors.green;
        if (insight.type === "danger") dotColor = Colors.red;
        else if (insight.type === "warning") dotColor = Colors.amber;
        else if (insight.type === "success") dotColor = Colors.green;
        return (
          <View key={idx} style={styles.insightCard}>
            <View style={[styles.insightDot, { backgroundColor: dotColor }]} />
            <Text style={styles.insightText}>{insight.text}</Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  content: { paddingHorizontal: Spacing.md, paddingBottom: 120, paddingTop: 56 },
  header: { marginBottom: Spacing.lg },
  title: {
    fontSize: FontSize.xl, color: Colors.textPrimary,
    fontWeight: FontWeight.bold, letterSpacing: -0.5,
  },
  subtitle: { fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2, textTransform: "uppercase", letterSpacing: 0.5 },
  card: {
    backgroundColor: Colors.bgCard, borderRadius: Radius.xl,
    borderWidth: 1, borderColor: Colors.border,
    padding: Spacing.lg, marginBottom: Spacing.md,
  },
  cardTitle: {
    fontSize: 10, color: Colors.textMuted,
    fontWeight: FontWeight.bold, letterSpacing: 1.5,
    textTransform: "uppercase", marginBottom: Spacing.md,
  },
  chartContainer: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
  },
  legendGrid: { flex: 1, marginLeft: Spacing.md, gap: 10 },
  legendItem: { flexDirection: "row", alignItems: "center" },
  legendIndicator: { width: 6, height: 6, borderRadius: 3, marginRight: 8 },
  legendLabel: { flex: 1, color: Colors.textSecondary, fontSize: 11 },
  legendValue: { color: Colors.textPrimary, fontSize: 11, fontWeight: FontWeight.bold },
  legendEmpty: { color: Colors.textMuted, fontSize: FontSize.xs, textAlign: "center", marginTop: 20 },
  predRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  predCol: { flex: 1, alignItems: "center" },
  predDivider: { width: 1, height: 36, backgroundColor: Colors.border },
  predLabel: { color: Colors.textMuted, fontSize: 9, fontWeight: FontWeight.bold, letterSpacing: 1, marginBottom: 4 },
  predValueText: { color: Colors.textPrimary, fontSize: FontSize.xl, fontWeight: FontWeight.black, letterSpacing: -0.5 },
  alertBox: {
    marginTop: Spacing.md, backgroundColor: Colors.redDim,
    borderRadius: Radius.md, padding: Spacing.sm, borderWidth: 1, borderColor: Colors.redBorder,
    flexDirection: "row", alignItems: "center",
  },
  alertText: { color: Colors.red, fontSize: FontSize.xs, lineHeight: 16, flex: 1 },
  anomalyItem: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgInput, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border,
    marginBottom: 8, overflow: "hidden",
  },
  accentBar: { width: 3, alignSelf: "stretch" },
  anomalyDetails: { flex: 1, paddingVertical: 12, paddingHorizontal: 12 },
  anomalyMerchant: { color: Colors.textPrimary, fontSize: FontSize.md, fontWeight: FontWeight.semibold, letterSpacing: -0.2 },
  anomalyDate: { color: Colors.textMuted, fontSize: 10, marginTop: 2 },
  anomalyAmount: { color: Colors.amber, fontSize: FontSize.md, fontWeight: FontWeight.bold, paddingRight: 12 },
  sectionLabel: { fontSize: 10, color: Colors.textMuted, fontWeight: FontWeight.bold, letterSpacing: 1.5, marginTop: Spacing.md, marginBottom: Spacing.sm },
  insightCard: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.bgCard, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border,
    padding: Spacing.md, marginBottom: 6,
  },
  insightDot: { width: 6, height: 6, borderRadius: 3, marginRight: 10 },
  insightText: { flex: 1, color: Colors.textPrimary, fontSize: FontSize.sm, lineHeight: 18 },
});
