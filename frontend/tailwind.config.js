/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#e9f6ee',
          100: '#d3eedc',
          200: '#a7ddb9',
          300: '#7ccf95',
          400: '#52bf71',
          500: '#2eaa4f',
          600: '#009933',
          700: '#006633',
          800: '#005428',
          900: '#003f1f',
          950: '#002812',
        },
        brand: {
          primary: '#006633',
          secondary: '#009933',
          lime: '#99CC33',
          leaf: '#4BAD2F',
          ink: '#003854',
          slate: '#666666',
          mist: '#CCCCCC',
        },
        accent: {
          sun: '#FBBC43',
          cyan: '#009FE3',
          brick: '#BA4818',
        },
      },
      fontFamily: {
        sans: ['Nunito', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
