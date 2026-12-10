/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        'custom-dark-green': '#75bb75',
        'custom-light-green': '#2da58d',
        'custom-gray': '#BDBDBD',
        // Palette commune aux CRM (variables dans globals.css)
        paper: 'var(--bg)',
        'paper-2': 'var(--bg2)',
        glass: 'var(--glass)',
        soft: 'var(--soft)',
        line: 'var(--line)',
        'line-2': 'var(--line-2)',
        ink: 'var(--fg)',
        'ink-2': 'var(--fg-2)',
        'ink-3': 'var(--fg-3)',
        accent: 'var(--accent)',
        'accent-soft': 'var(--accent-soft)',
        ok: 'var(--ok)',
        warn: 'var(--warn)',
        bad: 'var(--bad)',
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic":
          "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
      },
      fontFamily: {
        garamond: ['Garamond', 'serif'],
        display: ['var(--f-display)', 'Didot', 'Times New Roman', 'serif'],
        ui: ['var(--f-ui)', 'Futura', 'Century Gothic', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};