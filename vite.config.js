import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 빌드마다 다른 번호 — 화면에 심고(__APP_BUILD__), 같은 번호를 /version.json으로도 내보낸다.
// 오래 열어 둔 화면이 새 버전이 나온 것을 알아채는 데 쓴다(src/utils/appVersion.js).
const build = String(Date.now())
const versionFile = () => ({
  name: 'version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build }) })
  },
})

export default defineConfig(({ command }) => ({
  plugins: [react(), versionFile()],
  define: { __APP_BUILD__: JSON.stringify(command === 'build' ? build : '') },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          animation: ['framer-motion', 'canvas-confetti'],
          parsers: ['jszip', 'xlsx', 'mammoth/mammoth.browser.js'],
          db: ['dexie'],
        },
      },
    },
  },
  optimizeDeps: {
    // mammoth는 큰 라이브러리 — pre-bundle로 dev 속도 개선
    include: ['mammoth/mammoth.browser.js'],
  },
}))
