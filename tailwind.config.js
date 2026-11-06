/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)', surface: 'var(--surface)', raised: 'var(--raised)', line: 'var(--line)',
        fg: 'var(--fg)', muted: 'var(--muted)', accent: 'var(--accent)', 'on-accent': 'var(--on-accent)',
        success: 'var(--success)', warn: 'var(--warn)', gold: 'var(--gold)',
      },
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'] },
    },
  },
};
