import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({
  plugins: [vue(), ...(mode === 'portable' ? [viteSingleFile()] : [])],
  base: './',
  server: { host: '0.0.0.0', port: Number(process.env.PORT) || 5173, strictPort: true },
  build: mode === 'portable' ? { outDir: 'portable' } : {
    rolldownOptions: {
      output: { codeSplitting: { groups: [
        { name: 'three-core', test: /three\.core\.js/ },
        { name: 'three-renderer', test: /three\.module\.js/ },
      ] } },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
}))
