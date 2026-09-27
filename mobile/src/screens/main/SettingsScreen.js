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
      Alert.alert("Error", "Could not delete rule.");
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backText}>← back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>Configure budgets & categorization rules</Text>
      </View>

      {/* Profile Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>device profile</Text>
        <Text style={styles.profileName}>{user?.name?.toLowerCase()}</Text>
        <Text style={styles.profileEmail}>{user?.email}</Text>
        <TouchableOpacity onPress={logout} style={styles.logoutBtn} activeOpacity={0.8}>
          <Text style={styles.logoutText}>logout from device</Text>
        </TouchableOpacity>
      </View>

      {/* Budgets Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>category budget limits (₹)</Text>
        {Object.keys(budgets).map((category) => {
          const config = CategoryConfig[category] || CategoryConfig.others;
          return (
            <View key={category} style={styles.budgetRow}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Feather name={config.icon} size={15} color={config.color} style={{ marginRight: 8 }} />
                <Text style={styles.budgetLabel}>
                  {config.label.toLowerCase()}
                </Text>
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
        <TouchableOpacity style={styles.saveBtn} onPress={handleSaveBudgets} activeOpacity={0.8}>
          {savingBudgets ? (
            <ActivityIndicator color="#000" size="small" />
          ) : (
            <Text style={styles.saveBtnText}>Save budgets</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Custom Rules Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>custom category rules</Text>
        <Text style={styles.sectionDesc}>
          Define custom keywords to override auto-categorization. If an SMS contains the keyword, it automatically assigns that category.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Keyword (e.g. Uber, Chai)"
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
                  <Feather name={config.icon} size={14} color={selectedCategory === key ? config.color : Colors.textSecondary} style={{ marginRight: 6 }} />
                  <Text style={[styles.pickerChipText, selectedCategory === key && { color: config.color, fontWeight: FontWeight.bold }]}>
                    {config.label.split(" ")[0].toLowerCase()}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity style={styles.addBtn} onPress={handleAddRule} activeOpacity={0.8}>
          <Text style={styles.addBtnText}>Add custom rule</Text>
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
                    <Feather name="arrow-right" size={12} color={Colors.textMuted} style={{ marginHorizontal: 6 }} />
                    <Feather name={config.icon} size={12} color={config.color} style={{ marginRight: 4 }} />
                    <Text style={[styles.ruleCategory, { color: config.color }]}>
                      {config.label.toLowerCase()}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDeleteRule(rule.id)}>
                    <Text style={styles.ruleDelete}>remove</Text>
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
  backBtn: { marginBottom: Spacing.md },
  backText: { color: Colors.green, fontSize: FontSize.sm, fontWeight: FontWeight.semibold },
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
  profileName: { color: Colors.textPrimary, fontSize: FontSize.lg, fontWeight: FontWeight.bold },
  profileEmail: { color: Colors.textMuted, fontSize: FontSize.sm, marginTop: 2, marginBottom: Spacing.md },
  logoutBtn: {
    backgroundColor: Colors.redDim, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.red,
    paddingVertical: 14, alignItems: "center",
  },
  logoutText: { color: Colors.red, fontSize: FontSize.xs, fontWeight: FontWeight.bold, textTransform: "uppercase", letterSpacing: 0.5 },
  budgetRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginBottom: Spacing.sm,
  },
  budgetLabel: { color: Colors.textSecondary, fontSize: FontSize.sm },
  budgetInput: {
    backgroundColor: Colors.bgInput, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border, color: Colors.textPrimary,
    fontSize: FontSize.sm, paddingHorizontal: 12, paddingVertical: 6,
    width: 100, textAlign: "right",
  },
  saveBtn: {
    backgroundColor: Colors.green, borderRadius: Radius.sm,
    paddingVertical: 15, alignItems: "center", marginTop: Spacing.md,
  },
  saveBtnText: { color: Colors.textInverse, fontSize: FontSize.md, fontWeight: FontWeight.bold },
  sectionDesc: { color: Colors.textMuted, fontSize: FontSize.xs, lineHeight: 18, marginBottom: Spacing.md },
  input: {
    backgroundColor: Colors.bgInput, borderRadius: Radius.md,
    borderWidth: 1, borderColor: Colors.border, color: Colors.textPrimary,
    fontSize: FontSize.md, paddingHorizontal: Spacing.md, paddingVertical: 12,
    marginBottom: 8,
  },
  pickerRow: { flexDirection: "row", marginVertical: Spacing.sm },
  pickerChip: {
    backgroundColor: Colors.bgInput, borderWidth: 1, borderColor: Colors.border,
    borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 7, marginRight: 8,
  },
  pickerChipText: { color: Colors.textSecondary, fontSize: FontSize.xs },
  addBtn: {
    backgroundColor: Colors.green, borderRadius: Radius.sm,
    paddingVertical: 15, alignItems: "center", marginTop: Spacing.md,
  },
  addBtnText: { color: Colors.textInverse, fontSize: FontSize.md, fontWeight: FontWeight.bold },
  rulesList: { marginTop: Spacing.lg, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: Spacing.md },
  subCardTitle: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: FontWeight.bold, marginBottom: Spacing.sm },
  ruleRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  ruleMeta: { flexDirection: "row", alignItems: "center" },
  ruleKeyword: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: FontWeight.semibold },
  ruleCategory: { fontSize: FontSize.xs, marginLeft: 8 },
  ruleDelete: { color: Colors.red, fontSize: FontSize.xs, fontWeight: FontWeight.semibold },
});
