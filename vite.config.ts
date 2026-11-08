import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: './', // relative Pfade: läuft unter jeder Adresse (GitHub Pages, Claude)
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // .mjs-Dateien (PDF-Worker) als .js ausliefern – wird von jedem Server korrekt als JavaScript erkannt
        assetFileNames: (info) => (info.names?.[0]?.endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]'),
      },
    },
  },
})
