import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: './', // relative Pfade: läuft unter jeder Adresse, z. B. GitHub Pages /finanzcockpit/
  plugins: [react()],
})
