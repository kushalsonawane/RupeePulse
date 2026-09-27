import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Colors, FontSize, FontWeight } from "../constants/theme";
import { Feather } from "@expo/vector-icons";

/**
 * BudgetRing — A circular SVG progress indicator.
 * Shows a colored arc based on spent/budget ratio.
 */
export default function BudgetRing({
  spent = 0,
  budget = 1,
  color = Colors.green,
  size = 80,
  strokeWidth = 8,
  label = "",
  icon = "",
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(spent / Math.max(budget, 1), 1);
  const strokeDashoffset = circumference * (1 - ratio);

  // Color logic: green → amber → rose based on percentage
  let arcColor = color;
  if (ratio >= 1) arcColor = Colors.red;
  else if (ratio >= 0.8) arcColor = Colors.amber;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size} rotation={-90}>
        {/* Background track */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={Colors.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Progress arc */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={arcColor}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
      </Svg>
      {/* Center content */}
      <View style={styles.center}>
        {icon ? (
          <Feather name={icon} size={18} color={arcColor} />
        ) : (
          <Text style={[styles.percent, { color: arcColor }]}>
            {Math.round(ratio * 100)}%
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  percent: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
  },
  icon: {
    fontSize: 18,
  },
});
