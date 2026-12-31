import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["var(--font-sans)", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      fontSize: {
        "display-xl": ["3.5rem", { lineHeight: "1.1", letterSpacing: "-0.02em" }],
        "display-lg": ["3rem", { lineHeight: "1.15", letterSpacing: "-0.02em" }],
        "display-md": ["2.25rem", { lineHeight: "1.2", letterSpacing: "-0.02em" }],
        "display-sm": ["1.875rem", { lineHeight: "1.25" }],
        "body-lg": ["1.125rem", { lineHeight: "1.6" }],
        "body": ["1rem", { lineHeight: "1.6" }],
        "body-sm": ["0.875rem", { lineHeight: "1.5" }],
      },
      colors: {
        ink: "#1D2B27",
        muted: "#55645F",
        // Brand: pine for headings and dark panels, brand for buttons and links.
        pine: { DEFAULT: "#0E3B32", light: "#174A3F", line: "#2F5A50" },
        brand: { DEFAULT: "#00735A", dark: "#005C48" },
        sand: { DEFAULT: "#F7F2E9", dark: "#EDE5D6" },
        mint: { DEFAULT: "#DCEFE6", light: "#EEF7F2" },
        peach: "#FDE3D8",
        coral: "#F2664B",
        rule: "#DDD6C8",
        field: "#76847E",
        // Highlighter: resume text behind a score, and the button that starts a ranking.
        mark: "#FFE27A",
        // Status colours are always shown with a word.
        ok: { DEFAULT: "#0B6B4F", soft: "#DCEFE6" },
        warn: { DEFAULT: "#7A4B00", soft: "#FFEBC2", bar: "#D98B16" },
        bad: { DEFAULT: "#A32A17", soft: "#FBDCD4" },
        primary: {
          50: "#eef2ff",
          100: "#e0e7ff",
          200: "#c7d2fe",
          300: "#a5b4fc",
          400: "#818cf8",
          500: "#6366f1",
          600: "#4f46e5",
          700: "#4338ca",
          800: "#3730a3",
          900: "#312e81",
        },
        surface: {
          DEFAULT: "#0f0f14",
          elevated: "rgba(30, 30, 40, 0.6)",
          raised: "rgba(40, 40, 55, 0.8)",
        },
      },
      spacing: {
        18: "4.5rem",
        22: "5.5rem",
        30: "7.5rem",
      },
      borderRadius: {
        "theme-sm": "8px",
        "theme-md": "12px",
        "theme-lg": "16px",
        "theme-xl": "20px",
      },
      boxShadow: {
        soft: "0 1px 3px 0 rgba(0, 0, 0, 0.12), 0 4px 12px -4px rgba(0, 0, 0, 0.2)",
        medium: "0 4px 6px -2px rgba(0, 0, 0, 0.15), 0 12px 24px -8px rgba(0, 0, 0, 0.25)",
        glow: "0 0 32px -8px rgba(99, 102, 241, 0.35)",
      },
      animation: {
        "fade-in": "fadeIn 0.4s ease-out forwards",
        "slide-up": "slideUp 0.3s ease-out",
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        slideUp: {
          "0%": { transform: "translateY(100%)" },
          "100%": { transform: "translateY(0)" },
        },
      },
      transitionDuration: {
        200: "200ms",
        250: "250ms",
      },
    },
  },
  plugins: [],
};

export default config;
