import React, { useEffect, useRef, useState } from "react";
import {
  NavigationContainer,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import {
  View, Text, Animated, StyleSheet, Platform, Easing,
  PermissionsAndroid, Alert,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { initDB } from "./src/services/localDB";

import LoginScreen from "./src/screens/auth/LoginScreen";
import RegisterScreen from "./src/screens/auth/RegisterScreen";
import DashboardScreen from "./src/screens/main/DashboardScreen";
import TransactionsScreen from "./src/screens/main/TransactionsScreen";
import InsightsScreen from "./src/screens/main/InsightsScreen";
import BillsScreen from "./src/screens/main/BillsScreen";
import MoreScreen from "./src/screens/main/MoreScreen";
import DetectionHealthScreen from "./src/screens/main/DetectionHealthScreen";

import { Colors, FontSize, FontWeight, Radius } from "./src/constants/theme";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// ── Request SMS permissions on first launch ────────────────────────────────────
const requestFirstLaunchPermissions = async () => {
  if (Platform.OS !== "android") return;
  try {
    const receiveGranted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS);
    const readGranted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS);
    if (receiveGranted && readGranted) return;

    await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
      PermissionsAndroid.PERMISSIONS.READ_SMS,
    ]);
  } catch (e) {
    console.log("Permission request error:", e);
  }
};


// ── Animated Branded Splash Screen (Matches Preview Card Layout) ──────────────
function SplashScreen({ isReady, onFinish }) {
  const cardScale = useRef(new Animated.Value(0.85)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const screenFade = useRef(new Animated.Value(1)).current;

  // Bouncing dots
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  const [minTimeElapsed, setMinTimeElapsed] = useState(false);

  useEffect(() => {
    // 1. Entrance animation for the center squircle card
    Animated.parallel([
      Animated.spring(cardScale, {
        toValue: 1,
        tension: 70,
        friction: 7,
        useNativeDriver: true,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
    ]).start();

    // 2. Continuous dot bouncing
    const bounce = (anim, delay) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: -5, duration: 240, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: 240, useNativeDriver: true }),
        ])
      );

    const b1 = bounce(dot1, 0);
    const b2 = bounce(dot2, 120);
    const b3 = bounce(dot3, 240);
    b1.start();
    b2.start();
    b3.start();

    const timer = setTimeout(() => {
      setMinTimeElapsed(true);
    }, 1600);

    return () => {
      clearTimeout(timer);
      b1.stop();
      b2.stop();
      b3.stop();
    };
  }, []);

  // When both minimum display time AND background tasks are ready, transition smoothly
  useEffect(() => {
    if (minTimeElapsed && isReady) {
      Animated.timing(screenFade, {
        toValue: 0,
        duration: 350,
        easing: Easing.ease,
        useNativeDriver: true,
      }).start(() => {
        onFinish();
      });
    }
  }, [minTimeElapsed, isReady, onFinish]);

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  return (
    <Animated.View style={[splashStyles.root, { opacity: screenFade }]}>
      <StatusBar style="dark" backgroundColor={Colors.bg} />

      <View style={splashStyles.center}>
        {/* Elevated Rounded White Squircle Card (Exact match to preview image) */}
        <Animated.View
          style={[
            splashStyles.splashCard,
            {
              opacity: cardOpacity,
              transform: [{ scale: cardScale }],
            },
          ]}
        >
          {/* Logo Badge */}
          <View style={splashStyles.logoBadge}>
            <Text style={splashStyles.logoSymbol}>₹</Text>
          </View>

          {/* App Title & Tagline */}
          <Text style={splashStyles.appName}>RupeePulse</Text>
          <Text style={splashStyles.tagline}>Smart Expense Intelligence</Text>

          {/* Slim Progress Bar */}
          <View style={splashStyles.progressBarBg}>
            <Animated.View
              style={[splashStyles.progressBarFill, { width: progressWidth }]}
            />
          </View>

          {/* Bouncing Indicator Dots */}
          <View style={splashStyles.dotsRow}>
            {[dot1, dot2, dot3].map((anim, i) => (
              <Animated.View
                key={i}
                style={[splashStyles.dot, { transform: [{ translateY: anim }] }]}
              />
            ))}
          </View>
        </Animated.View>
      </View>

      {/* Footer Branding */}
      <View style={splashStyles.footer}>
        <Text style={splashStyles.footerText}>Secure • Offline-First • Fast</Text>
      </View>
    </Animated.View>
  );
}

const splashStyles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.bg,
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 50,
    zIndex: 999,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    paddingHorizontal: 20,
  },
  splashCard: {
    width: "86%",
    maxWidth: 310,
    backgroundColor: Colors.bgCard,
    borderRadius: 32,
    paddingVertical: 38,
    paddingHorizontal: 28,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },
  logoBadge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  logoSymbol: {
    fontSize: 34,
    color: Colors.amber,
    fontWeight: FontWeight.bold,
  },
  appName: {
    fontSize: 26,
    color: Colors.textPrimary,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  tagline: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
    marginBottom: 22,
    letterSpacing: 0.1,
  },
  progressBarBg: {
    width: 170,
    height: 5,
    backgroundColor: "#EAEBF0",
    borderRadius: Radius.full,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
  },
  dotsRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 14,
    alignItems: "center",
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.lavender,
  },
  footer: {
    alignItems: "center",
  },
  footerText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    letterSpacing: 0.5,
    fontWeight: FontWeight.medium,
  },
});

// ── Bottom Tabs ────────────────────────────────────────────────────────────────
function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: Colors.bgCard,
          borderTopColor: Colors.border,
          borderTopWidth: 1,
          height: Platform.OS === "ios" ? 84 : 64,
          paddingBottom: Platform.OS === "ios" ? 22 : 10,
          paddingTop: 8,
          shadowColor: Colors.primary,
          shadowOffset: { width: 0, height: -3 },
          shadowOpacity: 0.05,
          shadowRadius: 8,
          elevation: 6,
        },
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
          letterSpacing: 0.3,
          marginTop: 2,
        },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: "Home",
          tabBarIcon: ({ color, focused }) => (
            <Feather name="home" size={focused ? 22 : 20} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Transactions"
        component={TransactionsScreen}
        options={{
          tabBarLabel: "Txns",
          tabBarIcon: ({ color, focused }) => (
            <Feather name="list" size={focused ? 22 : 20} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Insights"
        component={InsightsScreen}
        options={{
          tabBarLabel: "Insights",
          tabBarIcon: ({ color, focused }) => (
            <Feather name="bar-chart-2" size={focused ? 22 : 20} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Bills"
        component={BillsScreen}
        options={{
          tabBarLabel: "Bills",
          tabBarIcon: ({ color, focused }) => (
            <Feather name="calendar" size={focused ? 22 : 20} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="More"
        component={MoreScreen}
        options={{
          tabBarLabel: "More",
          tabBarIcon: ({ color, focused }) => (
            <Feather name="grid" size={focused ? 22 : 20} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

// ── Root Navigator ─────────────────────────────────────────────────────────────
function RootNavigator() {
  const { user } = useAuth();

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: "fade" }}>
      {user ? (
        <>
          <Stack.Screen name="Main" component={MainTabs} />
          <Stack.Screen name="DetectionHealth" component={DetectionHealthScreen} />
          <Stack.Screen name="Settings" component={MoreScreen} />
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

// ── App Content Wrapper ─────────────────────────────────────────────────────────
function AppContent() {
  const { loading: authLoading } = useAuth();
  const [dbReady, setDbReady] = useState(false);
  const [splashFinished, setSplashFinished] = useState(false);

  useEffect(() => {
    requestFirstLaunchPermissions();
    initDB()
      .then(() => setDbReady(true))
      .catch((e) => {
        console.log("DB init error:", e);
        setDbReady(true);
      });
  }, []);


  const appReady = dbReady && !authLoading;

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }}>
      <StatusBar style="dark" backgroundColor={Colors.bg} />
      {dbReady && !authLoading ? (
        <NavigationContainer>
          <RootNavigator />
        </NavigationContainer>
      ) : null}

      {/* Splash Screen overlays until animations + auth & DB initialization complete */}
      {!splashFinished && (
        <SplashScreen
          isReady={appReady}
          onFinish={() => setSplashFinished(true)}
        />
      )}
    </View>
  );
}

// ── App Root ───────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </SafeAreaProvider>
  );
}