import React, { useEffect, useState, useCallback, useMemo } from "react";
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
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from "../../constants/theme";
import { getTransactions, loadUserSession, getFixedExpenses } from "../../services/localDB";
import { calculateProjection, detectAnomalies, generateInsights } from "../../utils/predictive";
import PieChart from "../../components/PieChart";

export default function InsightsScreen({ navigation }) {
  const [transactions, setTransactions] = useState([]);
  const [fixedExpenses, setFixedExpenses] = useState([]);
  const [userBudgets, setUserBudgets] = useState({});
  const [refreshing, setRefreshing] = useState(false);
  const [period, setPeriod] = useState("month"); // "month" | "all"
  const [selectedCategory, setSelectedCategory] = useState(null);

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  const monthName = now.toLocaleString("en-IN", { month: "short" });

  const loadData = useCallback(async () => {
    try {
      const [session, txns, fixed] = await Promise.all([
        loadUserSession(),
        getTransactions({ limit: 300 }),
        getFixedExpenses(),
      ]);

      setUserBudgets(session?.budgets || {});
      setTransactions(txns);
      setFixedExpenses(fixed);
    } catch (e) {
      console.log("Error loading insights data:", e);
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

  // Filter debits based on period
  const activeDebits = useMemo(() => {
    return transactions.filter((t) => {
      const isDebit =
        !t.type || ["debit", "cash_withdrawal", "bill_payment", "expense"].includes(t.type.toLowerCase());
      if (!isDebit) return false;

      if (period === "month") {
        const raw = t.transaction_date || t.created_at;
        const d = new Date(typeof raw === "string" ? raw.replace(" ", "T") : raw);
        return !isNaN(d.getTime()) && d.getMonth() + 1 === currentMonth && d.getFullYear() === currentYear;
      }
      return true;
    });
  }, [transactions, period, currentMonth, currentYear]);

  const totalSpent = useMemo(() => {
    return activeDebits.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  }, [activeDebits]);

  // Category spending breakdown
  const categoryBreakdown = useMemo(() => {
    const summary = {};
    Object.keys(CategoryConfig).forEach((k) => (summary[k] = 0));

    activeDebits.forEach((t) => {
      const cat = t.category && summary[t.category] !== undefined ? t.category : "others";
      summary[cat] += Number(t.amount) || 0;
    });

    return Object.entries(summary)
      .filter(([, val]) => val > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, val]) => ({
        category: cat,
        amount: val,
        config: CategoryConfig[cat] || CategoryConfig.others,
        percentage: totalSpent > 0 ? Math.round((val / totalSpent) * 100) : 0,
      }));
  }, [activeDebits, totalSpent]);

  // Chart data formatted for PieChart
  const chartData = useMemo(() => {
    return categoryBreakdown.map((item) => ({
      category: item.category,
      value: item.amount,
      color: item.config.color,
      label: item.config.label,
      emoji: item.config.emoji,
    }));
  }, [categoryBreakdown]);

  // Total budget & monthly projection
  const totalBudget = useMemo(() => {
    return Object.values(userBudgets).reduce((a, b) => a + Number(b), 0) || 24000;
  }, [userBudgets]);

  const projection = useMemo(() => {
    return calculateProjection(activeDebits, totalBudget);
  }, [activeDebits, totalBudget]);

  // Top merchants ranked
  const topMerchants = useMemo(() => {
    const map = {};
    activeDebits.forEach((t) => {
      const name = t.merchant && t.merchant !== "Unknown" ? t.merchant : "Direct Bank Txn";
      if (!map[name]) {
        map[name] = { total: 0, count: 0, category: t.category };
      }
      map[name].total += Number(t.amount) || 0;
      map[name].count += 1;
    });

    return Object.entries(map)
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 5)
      .map(([name, data]) => ({ name, ...data }));
  }, [activeDebits]);

  // Anomaly detection
  const anomalies = useMemo(() => {
    return detectAnomalies(transactions).slice(0, 3);
  }, [transactions]);

  // Budget comparison
  const budgetComparison = useMemo(() => {
    const activeBudgets = {
      food: 5000,
      travel: 3000,
      bills: 5000,
      shopping: 3000,
      entertainment: 2000,
      others: 2000,
      ...userBudgets,
    };

    const spentMap = {};
    activeDebits.forEach((t) => {
      const cat = t.category || "others";
      spentMap[cat] = (spentMap[cat] || 0) + (Number(t.amount) || 0);
    });

    return Object.entries(activeBudgets).map(([cat, limit]) => {
      const spent = spentMap[cat] || 0;
      const ratio = Math.min(Math.round((spent / Number(limit)) * 100), 100);
      return {
        category: cat,
        config: CategoryConfig[cat] || CategoryConfig.others,
        spent,
        limit: Number(limit),
        ratio,
        isOver: spent > Number(limit),
      };
    });
  }, [activeDebits, userBudgets]);

  // Smart financial insights
  const smartInsights = useMemo(() => {
    const spentMap = {};
    activeDebits.forEach((t) => {
      const cat = t.category || "others";
      spentMap[cat] = (spentMap[cat] || 0) + (Number(t.amount) || 0);
    });
    return generateInsights(spentMap, userBudgets);
  }, [activeDebits, userBudgets]);

  const hasData = activeDebits.length > 0;
  const monthLabel = now.toLocaleString("en-IN", { month: "long" });

  const toggleCategorySelection = (catKey) => {
    if (selectedCategory?.category === catKey) {
      setSelectedCategory(null);
    } else {
      const found = chartData.find((c) => c.category === catKey);
      setSelectedCategory(found || null);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={Colors.primary}
          colors={[Colors.primary]}
        />
      }
    >
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      {/* ── Top Header with Period Switcher ── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>Insights</Text>
          <Text style={styles.subtitle}>
            {period === "month" ? `${monthLabel} ${currentYear}` : "All-Time Overview"}
          </Text>
        </View>

        {/* Bento Period Switcher Tabs */}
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

      {!hasData ? (
        /* ── Empty State ── */
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconBox}>
            <Feather name="pie-chart" size={32} color={Colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>No Spending Data Yet</Text>
          <Text style={styles.emptyDesc}>
            Log your daily expenses or enable SMS Radar to see your interactive donut breakdown,
            monthly projections, and category analytics.
          </Text>
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={() => navigation.navigate("Dashboard")}
            activeOpacity={0.8}
          >
            <Feather name="plus-circle" size={15} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.emptyBtnText}>Log First Expense</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View>
          {/* ── [1] FLAGSHIP PIECHART BENTO CARD ── */}
          <View style={styles.flagshipCard}>
            <View style={styles.cardHeaderRow}>
              <View>
                <View style={styles.tagRow}>
                  <Feather name="pie-chart" size={13} color={Colors.primary} style={{ marginRight: 6 }} />
                  <Text style={styles.tagText}>EXPENSE BREAKDOWN</Text>
                </View>
                <Text style={styles.cardSubText}>
                  {period === "month" ? `${monthLabel} Spending Distribution` : "All-Time Spending Distribution"}
                </Text>
              </View>

              <View style={styles.totalBadge}>
                <Text style={styles.totalBadgeText}>
                  {categoryBreakdown.length} {categoryBreakdown.length === 1 ? "Cat" : "Cats"}
                </Text>
              </View>
            </View>

            {/* Interactive Donut PieChart */}
            <View style={styles.chartWrapper}>
              <PieChart
                data={chartData}
                size={210}
                strokeWidth={28}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                showLegend={false}
              />
            </View>

            {/* Interactive Category List */}
            <View style={styles.catList}>
              {categoryBreakdown.map((item) => {
                const isSelected = selectedCategory?.category === item.category;

                return (
                  <TouchableOpacity
                    key={item.category}
                    style={[
                      styles.catRow,
                      isSelected && [
                        styles.catRowSelected,
                        { borderColor: item.config.color, backgroundColor: item.config.color + "12" },
                      ],
                    ]}
                    onPress={() => toggleCategorySelection(item.category)}
                    activeOpacity={0.7}
                  >
                    {/* Color dot */}
                    <View style={[styles.catDot, { backgroundColor: item.config.color }]} />

                    {/* Emoji + Name */}
                    <Text style={styles.catEmoji}>{item.config.emoji}</Text>
                    <Text style={styles.catName} numberOfLines={1}>
                      {item.config.label}
                    </Text>

                    {/* Pct badge */}
                    <View style={[styles.catPctBadge, { backgroundColor: item.config.color + "22" }]}>
                      <Text style={[styles.catPct, { color: item.config.color }]}>
                        {item.percentage}%
                      </Text>
                    </View>

                    {/* Amount */}
                    <Text style={styles.catAmt} numberOfLines={1} adjustsFontSizeToFit>
                      ₹{item.amount.toLocaleString("en-IN")}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* ── [2] MONTHLY FORECAST CARD ── */}
          <View style={styles.bentoCard}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.tagRow}>
                <Feather name="trending-up" size={13} color={Colors.primary} style={{ marginRight: 6 }} />
                <Text style={styles.tagText}>MONTHLY FORECAST</Text>
              </View>
            </View>

            <View style={styles.forecastGrid}>
              <View style={styles.forecastTile}>
                <Text style={styles.forecastLabel}>SPENT SO FAR</Text>
                <Text style={styles.forecastValue}>
                  ₹{totalSpent.toLocaleString("en-IN")}
                </Text>
                <Text style={styles.forecastSub}>
                  {activeDebits.length} transactions
                </Text>
              </View>

              <View style={styles.forecastTile}>
                <Text style={styles.forecastLabel}>PROJECTED END</Text>
                <Text
                  style={[
                    styles.forecastValue,
                    { color: projection > totalBudget ? Colors.red : Colors.green },
                  ]}
                >
                  ₹{projection.toLocaleString("en-IN")}
                </Text>
                <Text style={styles.forecastSub}>
                  {projection > totalBudget ? "Over budget pace" : "Under budget pace"}
                </Text>
              </View>
            </View>
          </View>

          {/* ── [3] BUDGET ALLOCATION LIMITS ── */}
          <View style={styles.bentoCard}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.tagRow}>
                <Feather name="sliders" size={13} color={Colors.primary} style={{ marginRight: 6 }} />
                <Text style={styles.tagText}>BUDGET ALLOCATION LIMITS</Text>
              </View>
            </View>

            <View style={styles.sectionGap}>
              {budgetComparison.map((b) => (
                <View key={b.category}>
                  <View style={styles.budgetRowTop}>
                    <View style={styles.budgetRowLeft}>
                      <Text style={styles.budgetEmoji}>{b.config.emoji}</Text>
                      <Text style={styles.budgetCatLabel} numberOfLines={1}>
                        {b.config.label}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.budgetValText,
                        b.isOver && { color: Colors.red },
                      ]}
                      numberOfLines={1}
                    >
                      ₹{b.spent.toLocaleString("en-IN")} / ₹{b.limit.toLocaleString("en-IN")}
                    </Text>
                  </View>
                  <View style={styles.budgetBarBg}>
                    <View
                      style={[
                        styles.budgetBarFill,
                        {
                          width: `${b.ratio}%`,
                          backgroundColor: b.isOver ? Colors.red : b.config.color,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* ── [4] TOP MERCHANTS ── */}
          {topMerchants.length > 0 && (
            <View style={styles.bentoCard}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.tagRow}>
                  <Feather name="award" size={13} color={Colors.amber} style={{ marginRight: 6 }} />
                  <Text style={styles.tagText}>TOP SPENDING MERCHANTS</Text>
                </View>
              </View>
              <View style={styles.sectionGap}>
                {topMerchants.map((m, idx) => (
                  <View key={m.name} style={styles.merchantRow}>
                    <View style={styles.rankBadge}>
                      <Text style={styles.rankText}>#{idx + 1}</Text>
                    </View>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.merchantName} numberOfLines={1}>
                        {m.name}
                      </Text>
                      <Text style={styles.merchantCount} numberOfLines={1}>
                        {m.count} payment{m.count !== 1 ? "s" : ""}
                      </Text>
                    </View>
                    <Text style={styles.merchantTotal} numberOfLines={1} adjustsFontSizeToFit>
                      ₹{m.total.toLocaleString("en-IN")}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* ── [5] UNUSUAL EXPENSES / ANOMALIES ── */}
          {anomalies.length > 0 && (
            <View style={styles.bentoCard}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.tagRow}>
                  <Feather name="alert-triangle" size={13} color={Colors.amber} style={{ marginRight: 6 }} />
                  <Text style={[styles.tagText, { color: Colors.amber }]}>
                    UNUSUAL EXPENSES DETECTED
                  </Text>
                </View>
              </View>
              <Text style={styles.anomalyDesc}>
                Transactions significantly higher than your typical spending pattern.
              </Text>
              <View style={styles.sectionGap}>
                {anomalies.map((a) => (
                  <View key={a.local_id || a.id} style={styles.anomalyRow}>
                    <View style={styles.anomalyIconWrap}>
                      <Feather name="zap" size={13} color={Colors.amber} />
                    </View>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.anomalyMerchant} numberOfLines={1}>
                        {a.merchant || "Transaction"}
                      </Text>
                      <Text style={styles.anomalyBank} numberOfLines={1}>
                        {a.bank || "Bank"}
                      </Text>
                    </View>
                    <Text style={styles.anomalyAmount} numberOfLines={1} adjustsFontSizeToFit>
                      ₹{Number(a.amount).toLocaleString("en-IN")}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* ── [6] SMART FINANCIAL INSIGHTS ── */}
          {smartInsights.length > 0 && (
            <View style={styles.bentoCard}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.tagRow}>
                  <Feather name="cpu" size={13} color={Colors.primary} style={{ marginRight: 6 }} />
                  <Text style={styles.tagText}>SMART FINANCIAL INSIGHTS</Text>
                </View>
              </View>
              <View style={styles.sectionGap}>
                {smartInsights.map((tip, i) => {
                  const isDanger = tip.type === "danger";
                  const isWarning = tip.type === "warning";
                  const iconName = isDanger
                    ? "alert-circle"
                    : isWarning
                    ? "alert-triangle"
                    : "zap";
                  const iconColor = isDanger ? Colors.red : isWarning ? Colors.amber : Colors.green;
                  const tipBg = isDanger ? Colors.redDim : isWarning ? Colors.amberDim : Colors.greenDim;
                  const tipBorder = isDanger
                    ? Colors.redBorder
                    : isWarning
                    ? "rgba(251,199,31,0.3)"
                    : Colors.greenBorder;

                  return (
                    <View
                      key={i}
                      style={[
                        styles.tipBox,
                        { backgroundColor: tipBg, borderColor: tipBorder },
                      ]}
                    >
                      <View style={[styles.tipIconWrap, { backgroundColor: iconColor + "22" }]}>
                        <Feather name={iconName} size={13} color={iconColor} />
                      </View>
                      <Text style={styles.tipText}>{tip.text}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  content: {
    paddingHorizontal: Spacing.md,
    paddingTop: 54,
    paddingBottom: 110,
  },

  // ── Header ──
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  headerLeft: {
    flex: 1,
    marginRight: 10,
  },
  title: {
    fontSize: 26,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  periodSwitcher: {
    flexDirection: "row",
    backgroundColor: Colors.bgInput,
    borderRadius: Radius.full,
    padding: 3,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  switcherTab: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  switcherTabActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  switcherText: {
    fontSize: 11,
    fontWeight: FontWeight.medium,
    color: Colors.textSecondary,
  },
  switcherTextActive: {
    color: Colors.primary,
    fontWeight: FontWeight.bold,
  },

  // ── Flagship PieChart Bento Card ──
  flagshipCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  tagRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  tagText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
    letterSpacing: 1.1,
  },
  cardSubText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  totalBadge: {
    backgroundColor: Colors.violetDim,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.violetBorder,
  },
  totalBadgeText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  chartWrapper: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
  },

  // ── Category List ──
  catList: {
    gap: 8,
    marginTop: 10,
  },
  catRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: "transparent",
    backgroundColor: Colors.bgCardAlt,
  },
  catRowSelected: {
    borderWidth: 1,
  },
  catDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
    flexShrink: 0,
  },
  catEmoji: {
    fontSize: 14,
    marginRight: 8,
    flexShrink: 0,
  },
  catName: {
    flex: 1,
    fontSize: 13,
    color: Colors.textPrimary,
    fontWeight: FontWeight.semibold,
    marginRight: 8,
  },
  catPctBadge: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginRight: 8,
    flexShrink: 0,
  },
  catPct: {
    fontSize: 11,
    fontWeight: FontWeight.bold,
  },
  catAmt: {
    fontSize: 13,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    flexShrink: 0,
  },

  // ── Bento Cards ──
  bentoCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  sectionGap: {
    gap: 10,
  },

  // ── Forecast Grid ──
  forecastGrid: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  forecastTile: {
    flex: 1,
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.md,
    padding: 12,
  },
  forecastLabel: {
    fontSize: 9,
    fontWeight: FontWeight.bold,
    color: Colors.textMuted,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  forecastValue: {
    fontSize: 18,
    fontWeight: FontWeight.black,
    color: Colors.textPrimary,
    letterSpacing: -0.4,
  },
  forecastSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 4,
  },

  // ── Budget Bars ──
  budgetRowTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  budgetRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 8,
  },
  budgetEmoji: {
    fontSize: 13,
    marginRight: 6,
    flexShrink: 0,
  },
  budgetCatLabel: {
    fontSize: 12,
    color: Colors.textPrimary,
    fontWeight: FontWeight.medium,
    flex: 1,
  },
  budgetValText: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: FontWeight.semibold,
    flexShrink: 0,
  },
  budgetBarBg: {
    height: 6,
    backgroundColor: Colors.bgCardAlt,
    borderRadius: 3,
    overflow: "hidden",
  },
  budgetBarFill: {
    height: "100%",
    borderRadius: 3,
  },

  // ── Merchant Rows ──
  merchantRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 2,
  },
  rankBadge: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: Colors.violetDim,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    flexShrink: 0,
  },
  rankText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  merchantName: {
    fontSize: 13,
    fontWeight: FontWeight.semibold,
    color: Colors.textPrimary,
  },
  merchantCount: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  merchantTotal: {
    fontSize: 13,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    flexShrink: 0,
  },

  // ── Anomaly Rows ──
  anomalyDesc: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginBottom: 10,
    lineHeight: 16,
  },
  anomalyRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: Radius.sm,
    backgroundColor: Colors.amberDim,
    borderWidth: 1,
    borderColor: "rgba(251,199,31,0.3)",
  },
  anomalyIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "rgba(251,199,31,0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    flexShrink: 0,
  },
  anomalyMerchant: {
    fontSize: 12,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  anomalyBank: {
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  anomalyAmount: {
    fontSize: 13,
    fontWeight: FontWeight.bold,
    color: "#B45309",
    flexShrink: 0,
  },

  // ── Insight Tips ──
  tipBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: 12,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  tipIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    marginTop: 1,
    flexShrink: 0,
  },
  tipText: {
    flex: 1,
    fontSize: 12,
    color: Colors.textPrimary,
    lineHeight: 17,
  },

  // ── Empty State ──
  emptyCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 24,
    padding: 32,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 20,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
    elevation: 2,
  },
  emptyIconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Colors.violetDim,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.violetBorder,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: 8,
    textAlign: "center",
  },
  emptyDesc: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 280,
    marginBottom: 20,
  },
  emptyBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  emptyBtnText: {
    fontSize: 13,
    fontWeight: FontWeight.bold,
    color: "#FFFFFF",
  },
});
