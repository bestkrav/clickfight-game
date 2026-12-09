/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        hebrew: ['"Chakra Petch"', '"Secular One"', 'Rubik', 'sans-serif'],
        display: ['Tektur', '"Secular One"', 'Rubik', 'sans-serif'],
        lobby: ['Orbitron', 'Karantina', 'Tektur', 'sans-serif'],
        hud: ['Orbitron', 'Tektur', '"Secular One"', 'sans-serif'],
        mono: ['"Chakra Petch"', 'Orbitron', 'Consolas', 'monospace'],
      },
      colors: {
        stage: {
          obsidian: '#0B0F19',
          charcoal: '#121826',
          surface: '#171F31',
          elevated: '#1E283D',
          gold: '#D4AF37',
          'gold-light': '#F3D878',
          'gold-dark': '#9A7818',
          click: '#22D3EE',
          'click-deep': '#0891B2',
          fight: '#c084fc',
          'fight-deep': '#7C3AED',
        },
      },
      animation: {
        'stage-sweep': 'stageSweep 2.4s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'gold-shimmer': 'goldShimmer 4.5s linear infinite',
        'reveal-up': 'revealUp 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'scale-reveal': 'scaleReveal 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'subtle-float': 'subtleFloat 6s ease-in-out infinite',
      },
      keyframes: {
        stageSweep: {
          '0%': { transform: 'translateX(120%) skewX(-24deg)', opacity: '0' },
          '25%': { opacity: '0.65' },
          '100%': { transform: 'translateX(-140%) skewX(-24deg)', opacity: '0' },
        },
        goldShimmer: {
          '0%': { backgroundPosition: '200% center' },
          '100%': { backgroundPosition: '-200% center' },
        },
        revealUp: {
          '0%': { opacity: '0', transform: 'translateY(22px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleReveal: {
          '0%': { opacity: '0', transform: 'scale(0.92)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        subtleFloat: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
    },
  },
  plugins: [],
};
