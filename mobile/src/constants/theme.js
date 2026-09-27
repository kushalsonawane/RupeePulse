// RupeePulse Design System v3
// Aesthetic: Zerodha / Paytm Money — pro trading terminal, dense, data-forward, no decoration

export const Colors = {
  // ── Backgrounds ──────────────────────────────────────────────────────────
  bg:        "#0B1120",   // deep navy
  bgCard:    "#101828",   // card surface
  bgCardAlt: "#131F30",   // slightly lighter card
  bgInput:   "#0D1526",   // input fields, darker than card
  bgRow:     "#0F1A2B",   // table row hover/selected

  // ── Accents ───────────────────────────────────────────────────────────────
  green:        "#1EC28B",   // Zerodha green — primary CTA, positive amounts
  greenDim:     "rgba(30,194,139,0.12)",
  greenBorder:  "rgba(30,194,139,0.3)",
  red:          "#EF4444",   // loss / debit
  redDim:       "rgba(239,68,68,0.12)",
  redBorder:    "rgba(239,68,68,0.3)",
  blue:         "#3B82F6",   // info, links
  blueDim:      "rgba(59,130,246,0.12)",
  amber:        "#F59E0B",   // warning, budget alerts
  amberDim:     "rgba(245,158,11,0.12)",

  // ── Text ──────────────────────────────────────────────────────────────────
  textPrimary:   "#E8EDF5",   // near-white
  textSecondary: "#8A9BB5",   // medium slate
  textMuted:     "#4A5568",   // dim slate
  textInverse:   "#0B1120",   // dark text on green buttons

  // ── Borders ───────────────────────────────────────────────────────────────
  border:       "rgba(255,255,255,0.07)",
  borderStrong: "rgba(255,255,255,0.13)",
  borderGreen:  "rgba(30,194,139,0.25)",

  // ── Status ────────────────────────────────────────────────────────────────
  success: "#1EC28B",
  error:   "#EF4444",
  warning: "#F59E0B",
  info:    "#3B82F6",
};

// ── Category palette ─────────────────────────────────────────────────────────
export const CategoryConfig = {
  food: {
    color:  "#F59E0B",
    dimmed: "rgba(245,158,11,0.12)",
    bg:     "rgba(245,158,11,0.10)",
    icon:   "coffee",
    label:  "Food & Dining",
  },
  travel: {
    color:  "#3B82F6",
    dimmed: "rgba(59,130,246,0.12)",
    bg:     "rgba(59,130,246,0.10)",
    icon:   "navigation",
    label:  "Travel",
  },
  bills: {
    color:  "#EF4444",
    dimmed: "rgba(239,68,68,0.12)",
    bg:     "rgba(239,68,68,0.10)",
    icon:   "credit-card",
    label:  "Bills",
  },
  shopping: {
    color:  "#A855F7",
    dimmed: "rgba(168,85,247,0.12)",
    bg:     "rgba(168,85,247,0.10)",
    icon:   "shopping-bag",
    label:  "Shopping",
  },
  entertainment: {
    color:  "#1EC28B",
    dimmed: "rgba(30,194,139,0.12)",
    bg:     "rgba(30,194,139,0.10)",
    icon:   "play-circle",
    label:  "Entertainment",
  },
  others: {
    color:  "#8A9BB5",
    dimmed: "rgba(138,155,181,0.12)",
    bg:     "rgba(138,155,181,0.10)",
    icon:   "grid",
    label:  "Others",
  },
};

// ── Spacing ───────────────────────────────────────────────────────────────────
export const Spacing = {
  xs:  4,
  sm:  8,
  md:  16,
  lg:  24,
  xl:  36,
  xxl: 56,
};

// ── Border Radii ──────────────────────────────────────────────────────────────
export const Radius = {
  xs:   4,
  sm:   6,
  md:   10,
  lg:   14,
  xl:   20,
  full: 9999,
};

// ── Typography ────────────────────────────────────────────────────────────────
export const FontSize = {
  xs:   11,
  sm:   13,
  md:   15,
  lg:   18,
  xl:   22,
  xxl:  28,
  xxxl: 36,
  hero: 44,
};

export const FontWeight = {
  regular:  "400",
  medium:   "500",
  semibold: "600",
  bold:     "700",
  black:    "900",
};
