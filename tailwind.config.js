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
        // Couleurs historiques (utilisées par All sales / planning : ne pas toucher)
        'custom-dark-green': '#75bb75',
        'custom-light-green': '#2da58d',
        'custom-gray': '#BDBDBD',
        // Design system Renove Habitat — dérivé des couleurs existantes
        rh: {
          forest: '#004225',   // vert profond (en-têtes calendrier historiques)
          'forest-2': '#0b5233',
          leaf: '#7db86e',     // vert marque (ancienne navbar)
          'leaf-soft': '#e6f1e2',
          sage: '#2da58d',     // vert d'action (planning, carte)
          'sage-dark': '#238470',
          canvas: '#f3f5f1',
          surface: '#ffffff',
          line: '#dde3da',
          ink: '#14231c',
          muted: '#5e6b63',
          lemon: '#f2d64b',    // jaune (badge NEW, fond planning)
          danger: '#d64545',
        },
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic":
          "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
      },
      fontFamily: {
        garamond: ['Garamond', 'serif'],
        ui: ['var(--font-geist-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Instrument Serif"', 'Garamond', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(20, 35, 28, 0.04), 0 4px 16px -8px rgba(20, 35, 28, 0.10)',
        pop: '0 12px 40px -12px rgba(0, 66, 37, 0.30), 0 2px 6px rgba(20, 35, 28, 0.06)',
      },
      height: { nav: '4rem' },
    },
  },
  plugins: [],
};
