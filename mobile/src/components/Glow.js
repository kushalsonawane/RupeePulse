import React from "react";
import { View } from "react-native";
import Svg, { Defs, RadialGradient, Stop, Circle } from "react-native-svg";

/**
 * Glow component — Renders a true native vector radial gradient blur.
 * Essential for premium fintech backdrops without web CSS filter hacks.
 */
export default function Glow({ color = "#00D2FF", size = 300, style }) {
  return (
    <View
      style={[
        {
          position: "absolute",
          width: size,
          height: size,
          pointerEvents: "none",
        },
        style,
      ]}
    >
      <Svg height={size} width={size}>
        <Defs>
          <RadialGradient
            id="glowGrad"
            cx="50%"
            cy="50%"
            rx="50%"
            ry="50%"
            fx="50%"
            fy="50%"
          >
            <Stop offset="0%" stopColor={color} stopOpacity="0.25" />
            <Stop offset="50%" stopColor={color} stopOpacity="0.08" />
            <Stop offset="100%" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#glowGrad)" />
      </Svg>
    </View>
  );
}
