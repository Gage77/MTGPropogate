import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-geist)", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      colors: {
        mtg: {
          white: "#F9FAF4",
          blue: "#0E68AB",
          black: "#150B00",
          red: "#D3202A",
          green: "#00733E",
          gold: "#D4AF37",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
