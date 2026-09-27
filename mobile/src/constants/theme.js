// RupeePulse Design System v9 — Middle Light Bento Fintech
// Reference: Middle (https://middle.finance/) — Bento Grid, playful minimalism, high-contrast typography

export const Colors = {
  // ── Backgrounds (Light Canvas) ──────────────────────────────
  bg:          "#FAFAFB",   // crisp porcelain / warm white canvas
  bgCard:      "#FFFFFF",   // elevated pure white bento card surface
  bgCardAlt:   "#F5F3F8",   // subtle lavender-tinted secondary surface
  bgInput:     "#F3F4F8",   // clean soft input fields
  bgOverlay:   "rgba(17, 13, 29, 0.55)",

  // ── Middle Brand Palette ─────────────────────────────────────
  primary:     "#503784",   // Middle Deep Royal Violet (Hero / Primary CTAs)
  violet:      "#503784",   // Deep Royal Violet
  violetDim:   "rgba(80, 55, 132, 0.12)",
  violetBorder:"rgba(80, 55, 132, 0.22)",

  purple:      "#804DB0",   // Middle Rich Violet
  purpleDim:   "rgba(128, 77, 176, 0.12)",

  lavender:    "#B06CF5",   // Middle Electric Lilac / Lavender
  lavenderDim: "rgba(176, 108, 245, 0.12)",

  amber:       "#FBC71F",   // Middle Sunny Amber / Gold
  amberDim:    "rgba(251, 199, 31, 0.16)",
  gold:        "#FBC71F",

  mutedBlue:   "#A4B4CC",   // Middle Muted Slate Blue-Gray
  blue:        "#3B82F6",   // Electric Blue
  blueDim:     "rgba(59, 130, 246, 0.12)",

  // ── Financial Semantic Indicators ───────────────────────────
  green:       "#059669",   // Vibrant Emerald Teal for Income & Success
  greenDim:    "rgba(5, 150, 105, 0.12)",
  greenBorder: "rgba(5, 150, 105, 0.25)",
  greenDeep:   "#047857",
  teal:        "#059669",
  emerald:     "#059669",
  emeraldDim:  "rgba(5, 150, 105, 0.12)",

  red:         "#F43F5E",   // Vibrant Rose for Expense & Debit
  redDim:      "rgba(244, 63, 94, 0.12)",
  redBorder:   "rgba(244, 63, 94, 0.25)",
  rose:        "#F43F5E",
  roseDim:     "rgba(244, 63, 94, 0.12)",

  // ── Typography (High-Contrast Dark on Light) ────────────────
  textPrimary:   "#110D1D",   // Near-black deep violet slate (maximum readability)
  textSecondary: "#4B4658",   // Refined slate for secondary labels
  textMuted:     "#8C879A",   // Gentle muted gray for timestamps and helper text
  textInverse:   "#FFFFFF",   // Pure white for text on primary buttons/cards

  // ── Borders & Outlines ──────────────────────────────────────
  border:       "#EAEBF0",   // Subtle crisp border
  borderStrong: "#D6D8E1",   // Elevated border
  borderViolet: "rgba(80, 55, 132, 0.18)",

  // ── Status Bar & System ─────────────────────────────────────
  statusBarStyle: "dark-content",
  statusBarBg:    "#FAFAFB",

  // ── Semantic Aliases ────────────────────────────────────────
  success: "#059669",
  error:   "#F43F5E",
  warning: "#FBC71F",
  info:    "#503784",
};

// Aliases for compatibility
export const DarkColors = { ...Colors };

export const CategoryConfig = {
  food: {
    color:  "#FBC71F",
    bg:     "rgba(251, 199, 31, 0.16)",
    border: "rgba(251, 199, 31, 0.28)",
    icon:   "coffee",
    label:  "Food & Dining",
    emoji:  "🍕",
  },
  travel: {
    color:  "#B06CF5",
    bg:     "rgba(176, 108, 245, 0.14)",
    border: "rgba(176, 108, 245, 0.26)",
    icon:   "navigation",
    label:  "Travel",
    emoji:  "🚇",
  },
  bills: {
    color:  "#F43F5E",
    bg:     "rgba(244, 63, 94, 0.13)",
    border: "rgba(244, 63, 94, 0.25)",
    icon:   "credit-card",
    label:  "Bills & Utilities",
    emoji:  "⚡",
  },
  shopping: {
    color:  "#804DB0",
    bg:     "rgba(128, 77, 176, 0.13)",
    border: "rgba(128, 77, 176, 0.25)",
    icon:   "shopping-bag",
    label:  "Shopping",
    emoji:  "🛍️",
  },
  entertainment: {
    color:  "#059669",
    bg:     "rgba(5, 150, 105, 0.13)",
    border: "rgba(5, 150, 105, 0.25)",
    icon:   "play-circle",
    label:  "Entertainment",
    emoji:  "🎬",
  },
  others: {
    color:  "#A4B4CC",
    bg:     "rgba(164, 180, 204, 0.18)",
    border: "rgba(164, 180, 204, 0.30)",
    icon:   "grid",
    label:  "General & Others",
    emoji:  "📦",
  },
};

export const Spacing = {
  xs:  4,
  sm:  8,
  md:  16,
  lg:  24,
  xl:  36,
  xxl: 56,
};

export const Radius = {
  xs:   6,
  sm:   10,
  md:   16,
  lg:   20,
  xl:   28,
  xxl:  36,
  full: 9999,
};

export const FontSize = {
  xs:   11,
  sm:   13,
  md:   15,
  lg:   18,
  xl:   22,
  xxl:  28,
  xxxl: 36,
  hero: 46,
};

export const FontWeight = {
  regular:  "400",
  medium:   "500",
  semibold: "600",
  bold:     "700",
  black:    "900",
};
