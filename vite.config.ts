import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { offline } from './build/offline.ts'
import { bundle } from './build/bundle.ts'

export default defineConfig({
  plugins: [react(), offline()],
  build: bundle,
})
