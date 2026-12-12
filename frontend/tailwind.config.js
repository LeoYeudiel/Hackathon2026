/** @type {import('tailwindcss').Config} */
const accentScale = {
  50: 'rgb(var(--accent-50) / <alpha-value>)',
  100: 'rgb(var(--accent-100) / <alpha-value>)',
  200: 'rgb(var(--accent-200) / <alpha-value>)',
  300: 'rgb(var(--accent-300) / <alpha-value>)',
  400: 'rgb(var(--accent-400) / <alpha-value>)',
  500: 'rgb(var(--accent-500) / <alpha-value>)',
  600: 'rgb(var(--accent-600) / <alpha-value>)',
  700: 'rgb(var(--accent-700) / <alpha-value>)',
  800: 'rgb(var(--accent-800) / <alpha-value>)',
  900: 'rgb(var(--accent-900) / <alpha-value>)',
  950: 'rgb(var(--accent-950) / <alpha-value>)',
};

module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        accent: accentScale,
        emerald: accentScale,
      },
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
