import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'desk-offline-assets',
    generateBundle(_, bundle) {
      this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(Object.keys(bundle).map(path => '/' + path)) })
    },
    writeBundle(options, bundle) {
      const version = createHash('sha256').update(Object.keys(bundle).join('|')).digest('hex').slice(0, 12)
      const sw = readFileSync('public/sw.js', 'utf8').replace('scholar-desk-v1', 'scholar-desk-' + version)
      writeFileSync(options.dir + '/sw.js', sw)
    }
  }],
})
