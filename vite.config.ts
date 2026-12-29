import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  base: './',
  server: { host: '0.0.0.0', port: Number(process.env.PORT) || 5173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'] },
})
