/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        awd: {
          primary: '#15803d',     // Green 700 (pertanian)
          'primary-dark': '#166534', // Green 800
          'primary-light': '#dcfce7', // Green 100
          water: '#0284c7',       // Sky 600
          'water-light': '#e0f2fe', // Sky 100
          'water-dark': '#0369a1', // Sky 700
          surface: '#f8fafc',
          card: '#ffffff',
          border: '#e2e8f0',
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      }
    },
  },
  plugins: [],
}

