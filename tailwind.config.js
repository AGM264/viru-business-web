/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"],
      },
      colors: {
        canvas: "#0F172A",
        card: "#1E293B",
        elevated: "#283548",
        borderDark: "#334155",
        coral: "#FF5A36",
        logoOrange: "#FF6A28",
        logoMagenta: "#E11D74",
      },
    },
  },
  plugins: [],
};
