/** @type {import('tailwindcss').Config} */
import colors from 'tailwindcss/colors';

// Theme: red (brand) + grey (neutrals) + amber (accent).
// `slate` is remapped to a true grey so every existing slate-* class turns neutral grey.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  // Hover styles only on devices that can hover: no "stuck" hover highlight after a tap on phones.
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        slate: colors.zinc,
        brand: colors.red,
        accent: colors.amber,
        band: { green: '#16a34a', amber: '#d97706', red: '#dc2626', grey: '#94a3b8' },
      },
    },
  },
  plugins: [],
};
