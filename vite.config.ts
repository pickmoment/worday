import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { appPath, offline } from './build/offline.ts'
import { bundle } from './build/bundle.ts'

export default defineConfig({
  base: appPath,
  plugins: [react(), offline()],
  build: bundle,
})
