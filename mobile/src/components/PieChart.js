import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import Svg, { Path, Circle } from "react-native-svg";
import { Colors, Spacing, FontSize, FontWeight } from "../constants/theme";

/**
 * Interactive Donut Chart - An advanced custom SVG chart with segment highlighting.
 * Tapping a segment shows its breakdown in the center of the donut.
 */
export default function PieChart({ data = [], size = 200 }) {
  const [selectedSegment, setSelectedSegment] = useState(null);

  const validData = data.filter((item) => item.value > 0);
  const total = validData.reduce((sum, item) => sum + item.value, 0);

  const radius = size / 2;
  const strokeWidth = 24; // Thickness of the donut ring
  const innerRadius = radius - strokeWidth;
  const center = radius;

  if (total === 0) {
    return (
      <View style={[styles.emptyContainer, { width: size, height: size }]}>
        <Text style={styles.emptyText}>No expenses logged</Text>
      </View>
    );
  }

  let currentAngle = -0.5 * Math.PI; // Start at 12 o'clock

  const slices = validData.map((item) => {
    const percentage = item.value / total;
    const angle = percentage * 2 * Math.PI;

    const startAngle = currentAngle;
    const endAngle = currentAngle + angle;
    currentAngle = endAngle;

    const isSelected = selectedSegment?.category === item.category;
    // Highlighted segment pops out slightly
    const offset = isSelected ? 6 : 0;
    const midAngle = (startAngle + endAngle) / 2;
    const offsetX = offset * Math.cos(midAngle);
    const offsetY = offset * Math.sin(midAngle);

    // Coordinate math for the outer and inner arcs
    const x1 = center + offsetX + radius * Math.cos(startAngle);
    const y1 = center + offsetY + radius * Math.sin(startAngle);
    const x2 = center + offsetX + radius * Math.cos(endAngle);
    const y2 = center + offsetY + radius * Math.sin(endAngle);

    const innerX1 = center + offsetX + innerRadius * Math.cos(endAngle);
    const innerY1 = center + offsetY + innerRadius * Math.sin(endAngle);
    const innerX2 = center + offsetX + innerRadius * Math.cos(startAngle);
    const innerY2 = center + offsetY + innerRadius * Math.sin(startAngle);

    const largeArcFlag = angle > Math.PI ? 1 : 0;

    // SVG Path to draw a donut slice
    const d = `
      M ${x1} ${y1}
      A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2}
      L ${innerX1} ${innerY1}
      A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 0 ${innerX2} ${innerY2}
      Z
    `;

    return {
      d,
      color: item.color,
      category: item.category,
      label: item.label,
      value: item.value,
      percentage: Math.round(percentage * 100),
    };
  });

  const handlePressSlice = (slice) => {
    if (selectedSegment?.category === slice.category) {
      setSelectedSegment(null); // Deselect if tapped again
    } else {
      setSelectedSegment(slice);
    }
  };

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        {slices.map((slice, index) => (
          <Path
            key={index}
            d={slice.d}
            fill={slice.color}
            stroke={Colors.bg}
            strokeWidth={1.5}
            onPress={() => handlePressSlice(slice)}
          />
        ))}
      </Svg>

      {/* Donut Center Overlay Text */}
      <TouchableOpacity
        style={[
          styles.centerTextContainer,
          {
            width: innerRadius * 2 - 4,
            height: innerRadius * 2 - 4,
            borderRadius: innerRadius,
          },
        ]}
        onPress={() => setSelectedSegment(null)}
        activeOpacity={0.9}
      >
        <Text style={styles.centerLabel} numberOfLines={1}>
          {selectedSegment ? selectedSegment.label : "Total Spent"}
        </Text>
        <Text style={styles.centerValue} numberOfLines={1}>
          ₹{selectedSegment ? selectedSegment.value.toLocaleString("en-IN") : total.toLocaleString("en-IN")}
        </Text>
        <Text style={styles.centerSub} numberOfLines={1}>
          {selectedSegment ? `${selectedSegment.percentage}% of total` : "Tap a slice"}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  centerTextContainer: {
    position: "absolute",
    backgroundColor: Colors.bgCard,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.sm,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  centerLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    textTransform: "uppercase",
    fontWeight: FontWeight.bold,
    letterSpacing: 1,
  },
  centerValue: {
    fontSize: FontSize.lg,
    color: Colors.textPrimary,
    fontWeight: FontWeight.bold,
    marginVertical: 2,
  },
  centerSub: {
    fontSize: 9,
    color: Colors.green,
    fontWeight: FontWeight.medium,
  },
  emptyContainer: {
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.bgInput,
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
  },
});

