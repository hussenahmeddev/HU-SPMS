/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        hu: {
          primary: '#1166A5',
          deep: '#07518C',
          navy: '#12324D',
          bg: '#F4F7FB',
          success: '#16A36A',
          warning: '#E99A21',
          danger: '#DC4652',
          muted: '#64748B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(18, 50, 77, 0.06), 0 1px 2px -1px rgba(18, 50, 77, 0.04)',
        banner: '0 10px 25px -5px rgba(7, 81, 140, 0.25)',
      },
    },
  },
  plugins: [],
};
