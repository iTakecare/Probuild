import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        sidebar: {
          bg: "#0f1117",
          hover: "#1a1d2e",
          active: "#252a3a",
          border: "#1e2235",
        },
        dashboard: {
          bg: "#111318",
          card: "#1a1d28",
          cardHover: "#1e2130",
          border: "#252836",
        },
        accent: {
          blue: "#3b82f6",
          purple: "#8b5cf6",
          green: "#22c55e",
          orange: "#f59e0b",
          red: "#ef4444",
          cyan: "#06b6d4",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
