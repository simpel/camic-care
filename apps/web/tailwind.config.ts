/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      fontFamily: {
        sans: '"Inter", ui-sans-serif, system-ui, sans-serif',
        heading: '"Lora", serif',
      },
      colors: {
        brand: {
          50: '#f0fdf4',
          500: '#22c55e',
          600: '#16a34a',
          900: '#14532d',
        },
      },
      animation: {
        'sheet-in': 'sheet-in 300ms cubic-bezier(0.16, 1, 0.3, 1)',
        'sheet-out': 'sheet-out 220ms ease-in',
        'overlay-in': 'overlay-in 200ms ease-out',
        'overlay-out': 'overlay-out 180ms ease-in',
      },
      keyframes: {
        'sheet-in': {
          from: { transform: 'translateX(100%)' },
          to: { transform: 'translateX(0)' },
        },
        'sheet-out': {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(100%)' },
        },
        'overlay-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'overlay-out': {
          from: { opacity: '1' },
          to: { opacity: '0' },
        },
      },
    },
  },
}
