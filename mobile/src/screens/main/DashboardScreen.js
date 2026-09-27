import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Animated,
  StatusBar,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Feather } from '@expo/vector-icons';
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import {
  getTransactions,
  getMonthlySummaryLocal,
  getTotalBalanceLocal,
  getFixedExpenses,
  markFixedExpensePaid,
  insertTransaction,
} from '../../services/localDB';
import { getAutomaticDetectionHealth, initSmsService } from '../../services/smsService';
import { getSyncState, subscribeToSyncState, syncNow } from '../../services/syncQueue';
import TransactionCard from '../../components/TransactionCard';
import QuickAddModal from '../../components/QuickAddModal';
import TransactionDetailsModal from '../../components/TransactionDetailsModal';
import PieChart from '../../components/PieChart';

export default function DashboardScreen({ navigation }) {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState({
    food: 0,
    travel: 0,
    bills: 0,
    shopping: 0,
    entertainment: 0,
    others: 0,
  });
  const [totalSpent, setTotalSpent] = useState(0);
  const [totalIncome, setTotalIncome] = useState(0);
  const [totalBalance, setTotalBalance] = useState(0);
  const [upcomingBills, setUpcomingBills] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [syncState, setSyncState] = useState(getSyncState());
  const [detectionHealth, setDetectionHealth] = useState(null);
  const [selectedChartCat, setSelectedChartCat] = useState(null);

  // Modals
  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const [selectedTxn, setSelectedTxn] = useState(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();
  const daysInCurrentMonth = new Date(currentYear, currentMonth, 0).getDate();
  const daysRemaining = Math.max(1, daysInCurrentMonth - now.getDate());

  const dateGreeting = now.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const getGreetingTime = () => {
    const hours = now.getHours();
    if (hours < 12) return 'Good morning';
    if (hours < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const loadData = useCallback(async () => {
    try {
      const [txns, monthly, balance, bills, health] = await Promise.all([
        getTransactions({ limit: 10 }),
        getMonthlySummaryLocal(currentMonth, currentYear),
        getTotalBalanceLocal(),
        getFixedExpenses(),
        getAutomaticDetectionHealth(),
      ]);

      setTransactions(txns);
      setSummary(monthly.summary);
      setTotalSpent(monthly.totalSpent);
      setTotalIncome(monthly.totalIncome);
      setTotalBalance(balance);
      setDetectionHealth(health);

      // Filter upcoming bills due in next 7 days
      const currentMonthStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
      const todayDay = now.getDate();
      const upcoming = bills.filter((b) => {
        if (b.last_paid_month === currentMonthStr) return false;
        const diff = b.due_date - todayDay;
        return diff >= -2 && diff <= 7;
      });
      setUpcomingBills(upcoming);
    } catch (e) {
      console.log('Dashboard load error:', e);
    }
  }, [currentMonth, currentYear]);

  useEffect(() => {
    loadData();
    const unsubscribeSync = subscribeToSyncState((state) => {
      setSyncState(state);
    });
    const cleanupSms = initSmsService();

    Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }).start();

    return () => {
      unsubscribeSync();
      if (cleanupSms) cleanupSms();
    };
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    await syncNow();
    setRefreshing(false);
  }, [loadData]);

  const handlePayBill = async (bill) => {
    try {
      const currentMonthStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
      await insertTransaction({
        amount: bill.amount,
        type: 'bill_payment',
        merchant: bill.name,
        bank: 'Bill Payment',
        category: bill.category || 'bills',
        source: 'bill',
        note: `Paid ${bill.name} for ${currentMonthStr}`,
        transactionDate: new Date().toISOString(),
      });
      await markFixedExpensePaid(bill.id, currentMonthStr);
      await loadData();
      syncNow().catch(() => {});
    } catch (e) {
      console.log('Pay bill error:', e);
    }
  };

  // Budget calculations
  const totalBudget = user?.budgets
    ? Object.values(user.budgets).reduce((a, b) => a + Number(b), 0)
    : 24000;
  const budgetRatio = Math.min(Math.round((totalSpent / (totalBudget || 1)) * 100), 100);
  const remainingBudget = totalBudget - totalSpent;
  const isOverBudget = remainingBudget < 0;
  const dailyBurn = remainingBudget > 0 ? Math.round(remainingBudget / daysRemaining) : 0;

  const budgetColor =
    budgetRatio >= 100 ? Colors.red : budgetRatio >= 80 ? Colors.amber : Colors.green;

  // Chart data for PieChart
  const chartData = useMemo(() => {
    return Object.entries(summary)
      .filter(([, v]) => Number(v) > 0)
      .map(([cat, val]) => {
        const cfg = CategoryConfig[cat] || CategoryConfig.others;
        return {
          category: cat,
          value: Number(val),
          color: cfg.color,
          label: cfg.label,
          emoji: cfg.emoji,
        };
      });
  }, [summary]);

  const userInitial = user?.name ? user.name.trim().charAt(0).toUpperCase() : 'U';
  const firstName = user?.name ? user.name.trim().split(' ')[0] : 'There';

  // Sync pill helpers
  const syncColor =
    syncState.status === 'synced'
      ? Colors.green
      : syncState.status === 'offline'
      ? Colors.textMuted
      : Colors.amber;
  const syncBorderColor =
    syncState.status === 'synced'
      ? Colors.greenBorder
      : syncState.status === 'offline'
      ? Colors.border
      : 'rgba(251,199,31,0.3)';
  const syncBgColor =
    syncState.status === 'synced'
      ? Colors.greenDim
      : syncState.status === 'offline'
      ? Colors.bgCardAlt
      : Colors.amberDim;
  const syncIcon =
    syncState.status === 'synced'
      ? 'check-circle'
      : syncState.status === 'offline'
      ? 'cloud-off'
      : 'refresh-cw';
  const syncLabel =
    syncState.status === 'synced'
      ? 'Synced'
      : syncState.status === 'offline'
      ? 'Offline'
      : 'Syncing';

  const isRadarHealthy = detectionHealth?.permissionsGranted && detectionHealth?.autoProcessEnabled;
  const radarColor = isRadarHealthy ? Colors.green : Colors.amber;
  const radarBgColor = isRadarHealthy ? Colors.greenDim : Colors.amberDim;
  const radarBorderColor = isRadarHealthy ? Colors.greenBorder : 'rgba(251,199,31,0.3)';

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
        }
      >
        <Animated.View style={{ opacity: fadeAnim }}>

          {/* ─── [1] HEADER ROW ─── */}
          <View style={styles.headerRow}>
            {/* Avatar + Greeting */}
            <View style={styles.headerLeft}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarInitial}>{userInitial}</Text>
              </View>
              <View style={styles.greetingStack}>
                <Text style={styles.greetingName} numberOfLines={1}>
                  {getGreetingTime()}, {firstName}
                </Text>
                <Text style={styles.greetingDate} numberOfLines={1}>
                  {dateGreeting}
                </Text>
              </View>
            </View>

            {/* Sync Pill */}
            <TouchableOpacity
              style={[styles.syncPill, { backgroundColor: syncBgColor, borderColor: syncBorderColor }]}
              onPress={() => syncNow()}
              activeOpacity={0.75}
            >
              <Feather name={syncIcon} size={11} color={syncColor} style={styles.syncIcon} />
              <Text style={[styles.syncPillText, { color: syncColor }]} numberOfLines={1}>
                {syncLabel}
              </Text>
            </TouchableOpacity>
          </View>

          {/* ─── [2] MIDDLE FINTECH HERO BALANCE CARD ─── */}
          <View style={styles.heroCard}>
            {/* Top row: Pill badge */}
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadge}>
                <Text style={styles.heroBadgeText}>TOTAL BALANCE</Text>
              </View>
              <View style={styles.heroActiveDot} />
            </View>

            {/* Main Balance Display */}
            <View style={styles.heroBalanceRow}>
              <Text style={styles.heroCurrencySuper}>₹</Text>
              <Text
                style={styles.heroBalanceNumber}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
              >
                {totalBalance >= 0
                  ? totalBalance.toLocaleString('en-IN')
                  : `-${Math.abs(totalBalance).toLocaleString('en-IN')}`}
              </Text>
            </View>

            {/* Income / Spent translucent chips */}
            <View style={styles.heroChipsRow}>
              <View style={styles.chipIncome}>
                <View style={styles.chipIconBoxIncome}>
                  <Feather name="arrow-up-right" size={12} color="#FFFFFF" />
                </View>
                <View>
                  <Text style={styles.chipMetaLabel}>Income</Text>
                  <Text style={styles.chipIncomeText} numberOfLines={1}>
                    +₹{totalIncome.toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>

              <View style={styles.chipSpent}>
                <View style={styles.chipIconBoxSpent}>
                  <Feather name="arrow-down-left" size={12} color="#FFFFFF" />
                </View>
                <View>
                  <Text style={styles.chipMetaLabel}>Spent</Text>
                  <Text style={styles.chipSpentText} numberOfLines={1}>
                    -₹{totalSpent.toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* ─── [3] QUICK ACTIONS BENTO ROW ─── */}
          <View style={styles.quickActionsRow}>
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => setQuickAddVisible(true)}
              activeOpacity={0.8}
            >
              <View style={[styles.quickActionCircle, { backgroundColor: Colors.primary }]}>
                <Feather name="plus" size={20} color="#FFFFFF" />
              </View>
              <Text style={styles.quickActionLabel} numberOfLines={1}>Add</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => navigation.navigate('Insights')}
              activeOpacity={0.8}
            >
              <View style={[styles.quickActionCircle, { backgroundColor: Colors.lavenderDim, borderColor: Colors.lavender }]}>
                <Feather name="pie-chart" size={19} color={Colors.purple} />
              </View>
              <Text style={styles.quickActionLabel} numberOfLines={1}>Expenses</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => navigation.navigate('Bills')}
              activeOpacity={0.8}
            >
              <View style={[styles.quickActionCircle, { backgroundColor: Colors.amberDim, borderColor: Colors.amber }]}>
                <Feather name="calendar" size={19} color="#B45309" />
              </View>
              <Text style={styles.quickActionLabel} numberOfLines={1}>Bills</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => navigation.navigate('DetectionHealth')}
              activeOpacity={0.8}
            >
              <View style={[styles.quickActionCircle, { backgroundColor: Colors.greenDim, borderColor: Colors.green }]}>
                <Feather name="shield" size={19} color={Colors.green} />
              </View>
              <Text style={styles.quickActionLabel} numberOfLines={1}>SMS Radar</Text>
            </TouchableOpacity>
          </View>

          {/* ─── [4] SMS RADAR STATUS PILL ─── */}
          <TouchableOpacity
            style={[styles.radarBanner, { borderColor: radarBorderColor, backgroundColor: radarBgColor }]}
            onPress={() => navigation.navigate('DetectionHealth')}
            activeOpacity={0.8}
          >
            <View style={styles.radarBannerLeft}>
              <Feather name={isRadarHealthy ? 'shield' : 'alert-triangle'} size={14} color={radarColor} style={styles.radarBannerIcon} />
              <Text style={[styles.radarBannerText, { color: radarColor }]} numberOfLines={1}>
                {isRadarHealthy
                  ? 'SMS Radar active — offline bank transaction detection'
                  : detectionHealth?.permissionsGranted
                  ? 'Detection paused — tap to enable'
                  : 'Grant SMS permission to enable auto-radar'}
              </Text>
            </View>
            <Feather name="chevron-right" size={14} color={radarColor} style={{ flexShrink: 0 }} />
          </TouchableOpacity>

          {/* ─── [5] EXPENSE BREAKDOWN (PIECHART) BENTO CARD ─── */}
          <View style={styles.pieCard}>
            <View style={styles.pieCardHeader}>
              <View>
                <View style={styles.pieCardTagRow}>
                  <Feather name="pie-chart" size={13} color={Colors.primary} style={{ marginRight: 6 }} />
                  <Text style={styles.pieCardTag}>EXPENSE BREAKDOWN</Text>
                </View>
                <Text style={styles.pieCardSub}>Spending distribution by category</Text>
              </View>

              <TouchableOpacity
                onPress={() => navigation.navigate('Insights')}
                style={styles.pieInsightsBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.pieInsightsBtnText}>Full Report</Text>
                <Feather name="arrow-right" size={12} color={Colors.primary} style={{ marginLeft: 3 }} />
              </TouchableOpacity>
            </View>

            {/* The Donut Chart */}
            <View style={styles.pieWrapper}>
              <PieChart
                data={chartData}
                size={180}
                strokeWidth={24}
                selectedCategory={selectedChartCat}
                onSelectCategory={setSelectedChartCat}
                showLegend={true}
              />
            </View>
          </View>

          {/* ─── [6] 2×2 BENTO STAT CARDS ─── */}
          <View style={styles.bentoGrid}>
            {/* Card A: Budget */}
            <View style={[styles.bentoCard, styles.bentoHalf]}>
              <View style={styles.bentoCardHeaderRow}>
                <Text style={styles.bentoCardLabel} numberOfLines={1}>Budget</Text>
                <Feather name="sliders" size={12} color={Colors.textMuted} />
              </View>
              <Text
                style={[styles.bentoCardValue, { color: budgetColor }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                ₹{Math.abs(remainingBudget).toLocaleString('en-IN')}
              </Text>
              <Text style={styles.bentoCardSub} numberOfLines={1}>
                {isOverBudget ? 'over monthly limit' : 'left for this month'}
              </Text>
              {/* Progress bar */}
              <View style={styles.bentoBudgetTrack}>
                <View
                  style={[
                    styles.bentoBudgetFill,
                    { width: `${budgetRatio}%`, backgroundColor: budgetColor },
                  ]}
                />
              </View>
            </View>

            {/* Card B: Daily Burn */}
            <View style={[styles.bentoCard, styles.bentoHalf]}>
              <View style={styles.bentoCardHeaderRow}>
                <Text style={styles.bentoCardLabel} numberOfLines={1}>Daily Burn</Text>
                <Feather name="zap" size={12} color={Colors.amber} />
              </View>
              <Text
                style={styles.bentoCardValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                {isOverBudget ? '—' : `₹${dailyBurn.toLocaleString('en-IN')}`}
              </Text>
              <Text style={styles.bentoCardSub} numberOfLines={1}>
                {daysRemaining} days left
              </Text>
              <View style={[styles.bentoBadge, { backgroundColor: isOverBudget ? Colors.redDim : Colors.violetDim }]}>
                <Text style={[styles.bentoBadgeText, { color: isOverBudget ? Colors.red : Colors.primary }]} numberOfLines={1}>
                  {budgetRatio}% budget spent
                </Text>
              </View>
            </View>

            {/* Card C: This Month Spent */}
            <View style={[styles.bentoCard, styles.bentoHalf]}>
              <View style={styles.bentoCardHeaderRow}>
                <Text style={styles.bentoCardLabel} numberOfLines={1}>This Month</Text>
                <Feather name="arrow-down-left" size={12} color={Colors.red} />
              </View>
              <Text
                style={[styles.bentoCardValue, { color: Colors.red }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                ₹{totalSpent.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.bentoCardSub} numberOfLines={1}>total expenses</Text>
            </View>

            {/* Card D: Income */}
            <View style={[styles.bentoCard, styles.bentoHalf]}>
              <View style={styles.bentoCardHeaderRow}>
                <Text style={styles.bentoCardLabel} numberOfLines={1}>Income</Text>
                <Feather name="arrow-up-right" size={12} color={Colors.green} />
              </View>
              <Text
                style={[styles.bentoCardValue, { color: Colors.green }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                ₹{totalIncome.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.bentoCardSub} numberOfLines={1}>received</Text>
            </View>
          </View>

          {/* ─── [7] UPCOMING BILLS ─── */}
          {upcomingBills.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle} numberOfLines={1}>Upcoming Bills</Text>
                <TouchableOpacity onPress={() => navigation.navigate('Bills')} activeOpacity={0.7}>
                  <Text style={styles.sectionViewAll}>View All</Text>
                </TouchableOpacity>
              </View>

              {upcomingBills.slice(0, 3).map((bill) => {
                const cfg = CategoryConfig[bill.category] || CategoryConfig.bills;
                return (
                  <View key={bill.id} style={styles.billRow}>
                    <View style={[styles.billEmojiCircle, { backgroundColor: cfg.bg }]}>
                      <Text style={styles.billEmoji}>{cfg.emoji}</Text>
                    </View>
                    <View style={styles.billDetails}>
                      <Text style={styles.billName} numberOfLines={1}>{bill.name}</Text>
                      <Text style={styles.billDue} numberOfLines={1}>
                        Due on {bill.due_date}th of this month
                      </Text>
                    </View>
                    <View style={styles.billAction}>
                      <Text style={styles.billAmount} numberOfLines={1} adjustsFontSizeToFit>
                        ₹{Number(bill.amount).toLocaleString('en-IN')}
                      </Text>
                      <TouchableOpacity
                        style={styles.billPayBtn}
                        onPress={() => handlePayBill(bill)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.billPayText}>Mark Paid</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* ─── [8] RECENT TRANSACTIONS ─── */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} numberOfLines={1}>Recent Transactions</Text>
            {transactions.length > 0 && (
              <TouchableOpacity onPress={() => navigation.navigate('Transactions')} activeOpacity={0.7}>
                <Text style={styles.sectionViewAll}>View All</Text>
              </TouchableOpacity>
            )}
          </View>

          {transactions.length === 0 ? (
            /* Empty State */
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Feather name="credit-card" size={26} color={Colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>No Transactions Yet</Text>
              <Text style={styles.emptySubtitle}>
                RupeePulse auto-detects transactions from bank SMS messages completely offline and private.
              </Text>
              <View style={styles.emptyActions}>
                <TouchableOpacity
                  style={styles.emptyPrimaryBtn}
                  onPress={() => setQuickAddVisible(true)}
                  activeOpacity={0.85}
                >
                  <Feather name="plus-circle" size={15} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={styles.emptyPrimaryText}>Log First Expense</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.emptySecondaryBtn}
                  onPress={() => navigation.navigate('DetectionHealth')}
                  activeOpacity={0.85}
                >
                  <Feather name="shield" size={15} color={Colors.textSecondary} style={{ marginRight: 6 }} />
                  <Text style={styles.emptySecondaryText}>Check SMS Radar</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.txnList}>
              {transactions.slice(0, 5).map((txn) => (
                <TransactionCard
                  key={txn.local_id || String(txn.id)}
                  transaction={txn}
                  onPress={() => setSelectedTxn(txn)}
                />
              ))}
            </View>
          )}

        </Animated.View>
      </ScrollView>

      {/* Floating Add Button */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setQuickAddVisible(true)}
        activeOpacity={0.9}
      >
        <Feather name="plus" size={24} color="#FFFFFF" />
      </TouchableOpacity>

      {/* Quick Add Modal */}
      <QuickAddModal
        visible={quickAddVisible}
        onClose={() => setQuickAddVisible(false)}
        onSuccess={loadData}
      />

      {/* Transaction Details Modal */}
      <TransactionDetailsModal
        visible={Boolean(selectedTxn)}
        transaction={selectedTxn}
        onClose={() => setSelectedTxn(null)}
        onUpdated={() => {
          setSelectedTxn(null);
          loadData();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.md,
    paddingTop: Platform.OS === 'ios' ? 54 : 44,
    paddingBottom: 110,
  },

  // ─── [1] HEADER ───────────────────────────────────────────────────────────
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    flexShrink: 0,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
  },
  greetingStack: {
    flex: 1,
  },
  greetingName: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    letterSpacing: -0.2,
  },
  greetingDate: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexShrink: 0,
  },
  syncIcon: {
    marginRight: 4,
  },
  syncPillText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },

  // ─── [2] MIDDLE SIGNATURE HERO BALANCE CARD ──────────────────────────────
  heroCard: {
    backgroundColor: Colors.primary,
    borderRadius: 28,
    padding: 22,
    marginBottom: 20,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 8,
    position: 'relative',
    overflow: 'hidden',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  heroBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  heroBadgeText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: '#FFFFFF',
    letterSpacing: 1.2,
  },
  heroActiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.amber,
  },
  heroBalanceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 18,
  },
  heroCurrencySuper: {
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    color: Colors.amber,
    marginRight: 4,
    flexShrink: 0,
  },
  heroBalanceNumber: {
    fontSize: 40,
    fontWeight: FontWeight.black,
    color: '#FFFFFF',
    letterSpacing: -1.2,
    flex: 1,
  },
  heroChipsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  chipIncome: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: Radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    gap: 8,
  },
  chipIconBoxIncome: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  chipSpent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: Radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    gap: 8,
  },
  chipIconBoxSpent: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  chipMetaLabel: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.75)',
    fontWeight: FontWeight.medium,
  },
  chipIncomeText: {
    fontSize: 12,
    fontWeight: FontWeight.bold,
    color: '#FFFFFF',
    marginTop: 1,
  },
  chipSpentText: {
    fontSize: 12,
    fontWeight: FontWeight.bold,
    color: '#FFFFFF',
    marginTop: 1,
  },

  // ─── [3] QUICK ACTIONS ────────────────────────────────────────────────────
  quickActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
    paddingHorizontal: 4,
  },
  quickAction: {
    alignItems: 'center',
    width: '22%',
  },
  quickActionCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  quickActionLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: Colors.textSecondary,
    textAlign: 'center',
  },

  // ─── [4] SMS RADAR BANNER ─────────────────────────────────────────────────
  radarBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    marginBottom: 18,
  },
  radarBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  radarBannerIcon: {
    marginRight: 8,
    flexShrink: 0,
  },
  radarBannerText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    flex: 1,
  },

  // ─── [5] EXPENSE BREAKDOWN (PIECHART) BENTO CARD ──────────────────────────
  pieCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 18,
    marginBottom: 18,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
    elevation: 2,
  },
  pieCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  pieCardTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pieCardTag: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
    letterSpacing: 1.1,
  },
  pieCardSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  pieInsightsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.violetDim,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.violetBorder,
  },
  pieInsightsBtnText: {
    fontSize: 11,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  pieWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },

  // ─── [6] 2×2 BENTO STAT CARDS ─────────────────────────────────────────────
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  bentoCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 1,
  },
  bentoHalf: {
    width: '48%',
  },
  bentoCardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  bentoCardLabel: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  bentoCardValue: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.black,
    color: Colors.textPrimary,
    letterSpacing: -0.4,
    marginBottom: 2,
  },
  bentoCardSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginBottom: 8,
  },
  bentoBudgetTrack: {
    height: 4,
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.full,
    overflow: 'hidden',
    marginTop: 4,
  },
  bentoBudgetFill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  bentoBadge: {
    alignSelf: 'flex-start',
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 4,
  },
  bentoBadgeText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
  },

  // ─── [7] UPCOMING BILLS ───────────────────────────────────────────────────
  section: {
    marginBottom: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    letterSpacing: -0.2,
    flex: 1,
    marginRight: 8,
  },
  sectionViewAll: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
    flexShrink: 0,
  },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    padding: 13,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  billEmojiCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    flexShrink: 0,
  },
  billEmoji: {
    fontSize: 16,
  },
  billDetails: {
    flex: 1,
    marginRight: 8,
  },
  billName: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
  },
  billDue: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    marginTop: 2,
  },
  billAction: {
    alignItems: 'flex-end',
  },
  billAmount: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  billPayBtn: {
    borderWidth: 1,
    borderColor: Colors.redBorder,
    backgroundColor: Colors.redDim,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  billPayText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
    color: Colors.red,
  },

  // ─── RECENT TRANSACTIONS ──────────────────────────────────────────────────
  txnList: {
    marginBottom: 10,
  },

  // ─── [9] EMPTY STATE ──────────────────────────────────────────────────────
  emptyCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  emptyIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.violetDim,
    borderWidth: 1,
    borderColor: Colors.violetBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: Colors.textPrimary,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 18,
    paddingHorizontal: 10,
  },
  emptyActions: {
    width: '100%',
    gap: 10,
  },
  emptyPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: Radius.md,
    paddingVertical: 12,
  },
  emptyPrimaryText: {
    color: '#FFFFFF',
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  emptySecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.md,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptySecondaryText: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },

  // ─── FLOATING ACTION BUTTON ───────────────────────────────────────────────
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.38,
    shadowRadius: 12,
    elevation: 8,
  },
});