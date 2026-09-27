import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StatusBar,
} from "react-native";
import { useAuth } from "../../context/AuthContext";
import { Colors, Spacing, Radius, FontSize, FontWeight, CategoryConfig } from "../../constants/theme";
import { Feather } from "@expo/vector-icons";
import {
  getCustomRules,
  insertCustomRule,
  deleteCustomRule,
  saveUserSession,
} from "../../services/localDB";
import { apiUpdateBudgets } from "../../services/api";

export default function SettingsScreen({ navigation }) {
  const { user, logout, setUser } = useAuth();
  const [budgets, setBudgets] = useState({
    food: "5000", travel: "3000", bills: "5000",
    shopping: "3000", entertainment: "2000", others: "2000",
  });
  const [savingBudgets, setSavingBudgets] = useState(false);

  // Custom Rules states
  const [rules, setRules] = useState([]);
  const [newKeyword, setNewKeyword] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("food");

  const loadSettingsData = useCallback(async () => {
    if (user?.budgets) {
      const budgetMap = {};
      Object.entries(user.budgets).forEach(([k, v]) => {
        budgetMap[k] = String(v);
      });
      setBudgets((prev) => ({ ...prev, ...budgetMap }));
    }

    try {
      const r = await getCustomRules();
      setRules(r);
    } catch (e) {
      console.log("Error loading custom rules:", e);
    }
  }, [user]);

  useEffect(() => {
    loadSettingsData();
  }, [loadSettingsData]);

  const handleSaveBudgets = async () => {
    const parsedBudgets = {};
    for (const [cat, val] of Object.entries(budgets)) {
      const num = parseFloat(val);
      if (isNaN(num) || num < 0) {
        Alert.alert("Invalid input", `Please enter a valid number for ${cat} budget.`);
        return;
      }
      parsedBudgets[cat] = num;
    }

    setSavingBudgets(true);
    try {
      await apiUpdateBudgets(parsedBudgets);

      const updatedUser = { ...user, budgets: parsedBudgets };
      await saveUserSession(updatedUser);
      setUser(updatedUser);

      Alert.alert("Success", "Budgets updated in cloud and device.");
    } catch (e) {
      Alert.alert("Error", "Could not sync budgets with cloud. Try again.");
    } finally {
      setSavingBudgets(false);
    }
  };

  const handleAddRule = async () => {
    if (!newKeyword.trim()) {
      Alert.alert("Missing keyword", "Please enter a merchant keyword.");
      return;
    }

    try {
      await insertCustomRule(newKeyword.trim(), selectedCategory);
      setNewKeyword("");
      Alert.alert("Rule Added", `Keyword '${newKeyword}' now maps to ${selectedCategory}.`);
      loadSettingsData();
    } catch (e) {
      Alert.alert("Error", "Could not save custom rule.");
    }
  };

  const handleDeleteRule = async (id) => {
    try {
      await deleteCustomRule(id);
      loadSettingsData();
    } catch (e) {
      console.log("Delete rule error:", e);
    }
  };

  const handleLogout = () => {
    Alert.alert("Log Out", "Are you sure you want to log out of RupeePulse?", [
      { text: "Cancel", style: "cancel" },
      { text: "Log Out", style: "destructive", onPress: logout },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <StatusBar barStyle={Colors.statusBarStyle} backgroundColor={Colors.bg} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>Preferences & Custom Rules</Text>
      </View>

      {/* Profile Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>ACCOUNT</Text>
        <Text style={styles.profileName}>{user?.name || "User"}</Text>
        <Text style={styles.profileEmail}>{user?.email || "user@example.com"}</Text>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>
      </View>

      {/* Monthly Budgets Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>MONTHLY BUDGET LIMITS (₹)</Text>
        <Text style={styles.sectionDesc}>
          Set budget allocations for each category to track overspending warnings.
        </Text>

        {Object.keys(budgets).map((category) => {
          const config = CategoryConfig[category] || CategoryConfig.others;
          return (
            <View key={category} style={styles.budgetRow}>
              <View style={styles.catMeta}>
                <View style={[styles.colorDot, { backgroundColor: config.color }]} />
                <Text style={styles.catLabel}>{config.label}</Text>
              </View>
              <TextInput
                style={styles.budgetInput}
                keyboardType="numeric"
                value={budgets[category]}
                onChangeText={(val) => setBudgets((prev) => ({ ...prev, [category]: val }))}
              />
            </View>
          );
        })}
        <TouchableOpacity style={styles.saveBtn} onPress={handleSaveBudgets} activeOpacity={0.85}>
          {savingBudgets ? (
            <ActivityIndicator color={Colors.textInverse} size="small" />
          ) : (
            <Text style={styles.saveBtnText}>Save Budgets</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Custom Rules Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>CUSTOM CATEGORY RULES</Text>
        <Text style={styles.sectionDesc}>
          Define keywords to override auto-categorization. If an SMS contains the keyword, it automatically assigns that category.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Merchant keyword (e.g. Uber, Chai, Zomato)"
          placeholderTextColor={Colors.textMuted}
          value={newKeyword}
          onChangeText={setNewKeyword}
        />

        {/* Category Horizontal Selector */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pickerRow}>
          {Object.entries(CategoryConfig).map(([key, config]) => {
            const isSelected = selectedCategory === key;
            return (
              <TouchableOpacity
                key={key}
                style={[
                  styles.pickerChip,
                  isSelected && {
                    backgroundColor: config.bg,
                    borderColor: config.color,
                  },
                ]}
                onPress={() => setSelectedCategory(key)}
              >
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text style={{ fontSize: 14, marginRight: 5 }}>{config.emoji}</Text>
                  <Text style={[styles.pickerChipText, isSelected && { color: config.color, fontWeight: FontWeight.bold }]}>
                    {config.label}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity style={styles.addBtn} onPress={handleAddRule} activeOpacity={0.85}>
          <Text style={styles.addBtnText}>Add Custom Rule</Text>
        </TouchableOpacity>

        {/* Existing Rules List */}
        {rules.length > 0 && (
          <View style={styles.rulesList}>
            <Text style={styles.subCardTitle}>Active Keyword Rules</Text>
            {rules.map((rule) => {
              const config = CategoryConfig[rule.category] || CategoryConfig.others;
              return (
                <View key={rule.id} style={styles.ruleRow}>
                  <View style={styles.ruleMeta}>
                    <Text style={styles.ruleKeyword}>"{rule.keyword}"</Text>
                    <Text style={[styles.ruleCategory, { color: config.color }]}>
                      → {config.label}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDeleteRule(rule.id)}>
                    <Text style={styles.ruleDelete}>Remove</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  content: { paddingHorizontal: Spacing.md, paddingBottom: 120, paddingTop: 56 },
  header: { marginBottom: Spacing.lg },
  backBtn: { marginBottom: Spacing.sm },
  backText: { color: Colors.green, fontSize: FontSize.sm, fontWeight: FontWeight.semibold },
  title: {
    fontSize: FontSize.xxl, color: Colors.textPrimary,
    fontWeight: FontWeight.bold, letterSpacing: -0.6,
  },
  subtitle: { fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
  card: {
    backgroundColor: Colors.bgCard, borderRadius: Radius.xl,
    borderWidth: 1, borderColor: Colors.border,
    padding: Spacing.lg, marginBottom: Spacing.md,
    shadowColor: "#0F172A", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05, shadowRadius: 10, elevation: 2,
  },
  cardTitle: {
    fontSize: 10, color: Colors.textMuted,
    fontWeight: FontWeight.bold, letterSpacing: 1.2,
    textTransform: "uppercase", marginBottom: Spacing.sm,
  },
  sectionDesc: { fontSize: FontSize.xs, color: Colors.textSecondary, lineHeight: 18, marginBottom: Spacing.md },
  profileName: { color: Colors.textPrimary, fontSize: FontSize.lg, fontWeight: FontWeight.bold },
  profileEmail: { color: Colors.textSecondary, fontSize: FontSize.sm, marginTop: 2, marginBottom: Spacing.md },
  logoutBtn: {
    backgroundColor: Colors.redDim, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.redBorder,
    paddingVertical: 12, alignItems: "center",
  },
  logoutText: { color: Colors.red, fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  budgetRow: {
    flexDirection: "row", justifyContent: "space-between",
    alignItems: "center", paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  catMeta: { flexDirection: "row", alignItems: "center" },
  colorDot: { width: 8, height: 8, borderRadius: 4, marginRight: 10 },
  catLabel: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: FontWeight.medium },
  budgetInput: {
    backgroundColor: Colors.bgInput, borderRadius: Radius.sm,
    borderWidth: 1, borderColor: Colors.border,
    color: Colors.textPrimary, fontSize: FontSize.sm,
    fontWeight: FontWeight.bold, textAlign: "right",
    paddingHorizontal: 12, paddingVertical: 6, minWidth: 90,
  },
  saveBtn: {
    backgroundColor: Colors.green, borderRadius: Radius.md,
    paddingVertical: 14, alignItems: "center", marginTop: Spacing.lg,
    shadowColor: Colors.green, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2, shadowRadius: 6, elevation: 2,
  },
  saveBtnText: { color: Colors.textInverse, fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  input: {
    backgroundColor: Colors.bgInput, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border, color: Colors.textPrimary,
    fontSize: FontSize.sm, paddingHorizontal: Spacing.md, paddingVertical: 12,
    marginBottom: 8,
  },
  pickerRow: { marginBottom: Spacing.md, paddingVertical: 4 },
  pickerChip: {
    backgroundColor: Colors.bgInput, borderWidth: 1, borderColor: Colors.border,
    borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 8, marginRight: 8,
  },
  pickerChipText: { color: Colors.textSecondary, fontSize: FontSize.xs },
  addBtn: {
    backgroundColor: Colors.green, borderRadius: Radius.md,
    paddingVertical: 14, alignItems: "center",
    shadowColor: Colors.green, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2, shadowRadius: 6, elevation: 2,
  },
  addBtnText: { color: Colors.textInverse, fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  rulesList: { marginTop: Spacing.lg },
  subCardTitle: { fontSize: FontSize.xs, color: Colors.textMuted, fontWeight: FontWeight.bold, marginBottom: 8 },
  ruleRow: {
    flexDirection: "row", justifyContent: "space-between",
    alignItems: "center", paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  ruleMeta: { flexDirection: "row", alignItems: "center", gap: 8 },
  ruleKeyword: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  ruleCategory: { fontSize: FontSize.xs },
  ruleDelete: { color: Colors.red, fontSize: FontSize.xs, fontWeight: FontWeight.semibold },
});