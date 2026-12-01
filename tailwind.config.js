/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        senai: {
          red: '#E30613',
          'red-dark': '#B8050F',
          'red-deep': '#8E040C',
          dark: '#16191F',
          charcoal: '#20242D',
          surface: '#F3F4F6',
          blue: '#004A8D',
        },
      },
      fontFamily: {
        sans: ['"Segoe UI"', 'Inter', 'system-ui', '-apple-system', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
