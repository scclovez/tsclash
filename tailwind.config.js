/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#070a12',
          900: '#0b0f19',
          850: '#101624',
          800: '#151d2e',
          700: '#1f2a40',
          600: '#2d3b55'
        }
      },
      fontFamily: {
        sans: [
          'Inter',
          'Segoe UI',
          'Microsoft YaHei UI',
          'PingFang SC',
          'system-ui',
          'sans-serif'
        ],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace']
      }
    }
  },
  plugins: []
}
