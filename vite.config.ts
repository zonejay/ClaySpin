import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'

const license = { fileName: 'THIRD_PARTY_LICENSES.md' }

// A downloaded copy has no adjacent files. Keep the notices Vite derives
// from the bundled modules inside the HTML, alongside scripts and textures.
function inlineLicenses(): Plugin {
  return {
    name: 'clayspin:portable-licenses',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const html = bundle['index.html']
        const notices = bundle[license.fileName]
        if (html?.type !== 'asset' || notices?.type !== 'asset')
          this.error('Missing HTML or third-party licenses')
        const escaped = String(notices.source).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
        html.source = String(html.source).replace(
          '</body>',
          () => '<template id="licenses">' + escaped + '</template></body>',
        )
        delete bundle[license.fileName]
      },
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [vue(), ...(mode === 'portable' ? [viteSingleFile(), inlineLicenses()] : [])],
  base: './',
  server: { host: '0.0.0.0', port: Number(process.env.PORT) || 5173, strictPort: true },
  build:
    mode === 'portable'
      ? { outDir: 'portable', license }
      : {
          license,
          rolldownOptions: {
            output: {
              codeSplitting: {
                groups: [
                  { name: 'three-core', test: /three\.core\.js/ },
                  { name: 'three-renderer', test: /three\.module\.js/ },
                ],
              },
            },
          },
        },
  test: { include: ['tests/**/*.test.ts'] },
}))
