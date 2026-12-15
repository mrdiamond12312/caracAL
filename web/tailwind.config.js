/** @type {import('tailwindcss').Config} */
export default {
  // .ts too: class names also live in const/ (LOG_LEVEL_COLOR) and helpers
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // every color comes from the active theme in global.css
      colors: {
        'hud-ink': 'rgb(var(--hud-ink) / <alpha-value>)',
        'hud-panel': 'rgb(var(--hud-panel) / <alpha-value>)',
        'hud-accent': 'rgb(var(--hud-accent) / <alpha-value>)',
        'hud-hp': 'rgb(var(--hud-hp) / <alpha-value>)',
        'hud-mp': 'rgb(var(--hud-mp) / <alpha-value>)',
      },
      keyframes: {
        sweep: {
          '0%': { backgroundPosition: '150% 0' },
          '100%': { backgroundPosition: '-50% 0' },
        },
      },
      animation: {
        sweep: 'sweep 2.4s linear infinite',
      },
      backgroundImage: {
        // the HUD's HP fill, a blend in ZZZ, flat in other themes
        'hud-hp-fill': 'var(--hud-hp-fill)',
        // a band of the accent colour, slid across by animate-sweep
        sweep:
          'linear-gradient(110deg, transparent 35%, rgb(255 255 255 / 0.45) 50%, transparent 65%)',
      },
      // type scale off the 16px base: title x1.5, subtitle x1.25, caption x0.875
      fontSize: {
        title: ['24px', '32px'],
        subtitle: ['20px', '28px'],
        body: ['16px', '24px'],
        caption: ['14px', '20px'],
      },
      fontFamily: {
        // the font is bold by design, so title text never asks for a weight
        title: ['"Inpin Hongmengti"', 'Helvetica', 'Arial', 'sans-serif'],
        // Inpin everywhere, the user's call (2026-12-15)
        sans: ['"Inpin Hongmengti"', 'Helvetica', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
