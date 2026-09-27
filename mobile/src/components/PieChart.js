import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import Svg, { Path, Circle } from "react-native-svg";
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, FontSize, FontWeight, Radius } from "../constants/theme";

/**
 * Interactive Donut Chart — SVG-based financial breakdown chart.
 * Follows the Middle Light Bento Fintech aesthetic:
 * Soft diffused donut geometry, high-contrast center metric, and tactile touch interactions.
 */
export default function PieChart({
  data = [],
  size = 200,
  strokeWidth = 26,
  selectedCategory = undefined,
  onSelectCategory,
  showLegend = false,
}) {
  const [internalSelected, setInternalSelected] = useState(null);

  const activeCategory =
    selectedCategory !== undefined ? selectedCategory : internalSelected;

  const handleSelect = (item) => {
    const next = activeCategory?.category === item?.category ? null : item;
    if (selectedCategory === undefined) {
      setInternalSelected(next);
    }
    if (onSelectCategory) {
      onSelectCategory(next);
    }
  };

  const validData = data.filter((item) => Number(item.value) > 0);
  const total = validData.reduce((sum, item) => sum + Number(item.value), 0);

  const radius = size / 2;
  const ringRadius = radius - strokeWidth / 2;
  const innerRadius = radius - strokeWidth;
  const center = radius;

  // ── Empty State: Elegant dotted/neutral ring with center zero ──
  if (total === 0 || validData.length === 0) {
    return (
      <View style={styles.outerWrap}>
        <View style={[styles.container, { width: size, height: size }]}>
          <Svg width={size} height={size}>
            <Circle
              cx={center}
              cy={center}
              r={ringRadius}
              stroke={Colors.border}
              strokeWidth={strokeWidth}
              fill="none"
              strokeDasharray="6,6"
            />
          </Svg>
          <View
            style={[
              styles.centerTextContainer,
              {
                width: innerRadius * 2,
                height: innerRadius * 2,
                borderRadius: innerRadius,
              },
            ]}
          >
            <View style={styles.emptyIconWrap}>
              <Feather name="pie-chart" size={18} color={Colors.textMuted} />
            </View>
            <Text style={styles.centerLabel}>NO EXPENSES</Text>
            <Text style={[styles.centerValue, { fontSize: 18, color: Colors.textMuted }]}>
              ₹0
            </Text>
            <Text style={styles.emptySubText}>Add to see breakdown</Text>
          </View>
        </View>
      </View>
    );
  }

  // ── Single Category (100% full circle) ──
  if (validData.length === 1) {
    const item = validData[0];
    const isSelected = activeCategory?.category === item.category;

    return (
      <View style={styles.outerWrap}>
        <View style={[styles.container, { width: size, height: size }]}>
          <Svg width={size} height={size}>
            <Circle
              cx={center}
              cy={center}
              r={ringRadius}
              stroke={item.color || Colors.primary}
              strokeWidth={strokeWidth}
              fill="none"
            />
          </Svg>

          <TouchableOpacity
            style={[
              styles.centerTextContainer,
              {
                width: innerRadius * 2,
                height: innerRadius * 2,
                borderRadius: innerRadius,
              },
            ]}
            onPress={() => handleSelect(item)}
            activeOpacity={0.85}
          >
            <Text style={styles.centerLabel} numberOfLines={1}>
              {item.emoji ? `${item.emoji} ` : ""}{item.label}
            </Text>
            <Text style={styles.centerValue} numberOfLines={1}>
              ₹{total.toLocaleString("en-IN")}
            </Text>
            <View style={styles.centerBadge}>
              <Text style={styles.centerBadgeText}>100% of spending</Text>
            </View>
          </TouchableOpacity>
        </View>

        {showLegend && renderLegend(validData, activeCategory, handleSelect, total)}
      </View>
    );
  }

  // ── Multi-category Segmented Donut Arcs ──
  let currentAngle = -0.5 * Math.PI; // Start at 12 o'clock

  const slices = validData.map((item) => {
    const percentage = Number(item.value) / total;
    const angle = percentage * 2 * Math.PI;

    const startAngle = currentAngle;
    const endAngle = currentAngle + angle - 0.035; // Clean crisp gap
    currentAngle = currentAngle + angle;

    const isSelected = activeCategory?.category === item.category;
    const offset = isSelected ? 4 : 0;
    const midAngle = (startAngle + endAngle) / 2;
    const offsetX = offset * Math.cos(midAngle);
    const offsetY = offset * Math.sin(midAngle);

    const x1 = center + offsetX + radius * Math.cos(startAngle);
    const y1 = center + offsetY + radius * Math.sin(startAngle);
    const x2 = center + offsetX + radius * Math.cos(endAngle);
    const y2 = center + offsetY + radius * Math.sin(endAngle);

    const innerX1 = center + offsetX + innerRadius * Math.cos(endAngle);
    const innerY1 = center + offsetY + innerRadius * Math.sin(endAngle);
    const innerX2 = center + offsetX + innerRadius * Math.cos(startAngle);
    const innerY2 = center + offsetY + innerRadius * Math.sin(startAngle);

    const largeArcFlag = angle > Math.PI ? 1 : 0;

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
      emoji: item.emoji,
      value: item.value,
      percentage: Math.round(percentage * 100),
      isSelected,
    };
  });

  const activeItem = activeCategory
    ? slices.find((s) => s.category === activeCategory.category) || activeCategory
    : null;

  return (
    <View style={styles.outerWrap}>
      <View style={[styles.container, { width: size, height: size }]}>
        <Svg width={size} height={size}>
          {slices.map((slice, index) => (
            <Path
              key={index}
              d={slice.d}
              fill={slice.color}
              stroke="#FFFFFF"
              strokeWidth={2}
              opacity={activeItem && !slice.isSelected ? 0.35 : 1}
              onPress={() => handleSelect(slice)}
            />
          ))}
        </Svg>

        {/* ── Donut Center Overlay Text ── */}
        <TouchableOpacity
          style={[
            styles.centerTextContainer,
            {
              width: innerRadius * 2,
              height: innerRadius * 2,
              borderRadius: innerRadius,
            },
          ]}
          onPress={() => handleSelect(null)}
          activeOpacity={0.85}
        >
          <Text style={styles.centerLabel} numberOfLines={1}>
            {activeItem
              ? `${activeItem.emoji ? activeItem.emoji + " " : ""}${activeItem.label}`
              : "TOTAL SPENT"}
          </Text>
          <Text
            style={[
              styles.centerValue,
              activeItem && { color: activeItem.color },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            ₹
            {activeItem
              ? Number(activeItem.value).toLocaleString("en-IN")
              : total.toLocaleString("en-IN")}
          </Text>
          {activeItem ? (
            <View
              style={[
                styles.centerBadge,
                { backgroundColor: (activeItem.color || Colors.primary) + "20" },
              ]}
            >
              <Text
                style={[
                  styles.centerBadgeText,
                  { color: activeItem.color || Colors.primary },
                ]}
                numberOfLines={1}
              >
                {activeItem.percentage || Math.round((Number(activeItem.value) / total) * 100)}% of total
              </Text>
            </View>
          ) : (
            <Text style={styles.centerSubText} numberOfLines={1}>
              {validData.length} {validData.length === 1 ? "category" : "categories"}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {showLegend && renderLegend(slices, activeItem, handleSelect, total)}
    </View>
  );
}

function renderLegend(items, activeItem, onSelect, total) {
  return (
    <View style={styles.legendContainer}>
      {items.map((item) => {
        const isSelected = activeItem?.category === item.category;
        const pct = item.percentage || Math.round((Number(item.value) / (total || 1)) * 100);

        return (
          <TouchableOpacity
            key={item.category}
            style={[
              styles.legendChip,
              isSelected && {
                borderColor: item.color,
                backgroundColor: item.color + "18",
              },
            ]}
            onPress={() => onSelect(item)}
            activeOpacity={0.75}
          >
            <View style={[styles.legendDot, { backgroundColor: item.color }]} />
            <Text style={styles.legendLabel} numberOfLines={1}>
              {item.emoji ? `${item.emoji} ` : ""}{item.label}
            </Text>
            <Text style={[styles.legendPct, isSelected && { color: item.color }]}>
              {pct}%
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  centerTextContainer: {
    position: "absolute",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xs,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  centerLabel: {
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 2,
    textAlign: "center",
  },
  centerValue: {
    fontSize: 20,
    color: Colors.textPrimary,
    fontWeight: FontWeight.black,
    letterSpacing: -0.5,
  },
  centerBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    marginTop: 4,
  },
  centerBadgeText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
  },
  centerSubText: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: FontWeight.medium,
    marginTop: 2,
  },
  emptyIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.bgCardAlt,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptySubText: {
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 2,
  },

  // ── Legend ──
  legendContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 12,
  },
  legendChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.bgCardAlt,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginRight: 6,
  },
  legendLabel: {
    fontSize: 11,
    color: Colors.textPrimary,
    fontWeight: FontWeight.medium,
    marginRight: 6,
  },
  legendPct: {
    fontSize: 11,
    fontWeight: FontWeight.bold,
    color: Colors.textSecondary,
  },
});