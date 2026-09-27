import React, { useEffect } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { View, Text, ActivityIndicator, StyleSheet, Platform } from "react-native";
import { Feather } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { initDB } from "./src/services/localDB";

// Screens
import LoginScreen from "./src/screens/auth/LoginScreen";
import RegisterScreen from "./src/screens/auth/RegisterScreen";
import DashboardScreen from "./src/screens/main/DashboardScreen";
import TransactionsScreen from "./src/screens/main/TransactionsScreen";
import AnalyticsScreen from "./src/screens/main/AnalyticsScreen";
import SplitwiseScreen from "./src/screens/main/SplitwiseScreen";
import FixedExpensesScreen from "./src/screens/main/FixedExpensesScreen";
import SettingsScreen from "./src/screens/main/SettingsScreen";

import { Colors, Radius, FontSize, FontWeight } from "./src/constants/theme";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Bottom tab navigator for main app screens
function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: Colors.bgCard,
          borderTopColor: Colors.border,
          borderTopWidth: 1,
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: Colors.green,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: FontWeight.medium,
          letterSpacing: 0.2,
        },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: "Dashboard",
          tabBarIcon: ({ color }) => (
            <Feather name="home" size={20} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Transactions"
        component={TransactionsScreen}
        options={{
          tabBarLabel: "Transactions",
          tabBarIcon: ({ color }) => (
            <Feather name="list" size={20} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Analytics"
        component={AnalyticsScreen}
        options={{
          tabBarLabel: "Analytics",
          tabBarIcon: ({ color }) => (
            <Feather name="pie-chart" size={20} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Splitwise"
        component={SplitwiseScreen}
        options={{
          tabBarLabel: "Splitwise",
          tabBarIcon: ({ color }) => (
            <Feather name="users" size={20} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Fixed"
        component={FixedExpensesScreen}
        options={{
          tabBarLabel: "Fixed/EMI",
          tabBarIcon: ({ color }) => (
            <Feather name="calendar" size={20} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

// Root navigator decides: show auth screens or main app
function RootNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <View style={styles.loadingBrand}>
          <Text style={styles.loadingRupee}>₹</Text>
          <Text style={styles.loadingTitle}>RupeePulse</Text>
        </View>
        <ActivityIndicator color={Colors.green} style={{ marginTop: 32 }} size="small" />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {user ? (
        <>
          <Stack.Screen name="Main" component={MainTabs} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  useEffect(() => {
    // Initialize SQLite tables on first launch
    initDB().catch((e) => console.log("DB init error:", e));
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NavigationContainer>
          <StatusBar style="light" backgroundColor={Colors.bg} />
          <RootNavigator />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: Colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  loadingRupee: {
    fontSize: 36,
    color: Colors.green,
    fontWeight: FontWeight.bold,
  },
  loadingTitle: {
    fontSize: FontSize.xxl,
    color: Colors.textPrimary,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.5,
  },
});
