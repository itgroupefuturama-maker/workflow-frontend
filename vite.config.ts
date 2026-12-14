import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import fs from 'fs'
import type { Plugin } from 'vite'

// Lecture des passeports (OCR) : moteur Tesseract servi par notre site sous /tesseract/, jamais par un CDN.
// Fichiers chargés seulement à la première lecture (≈ 4 Mo de moteur). Le modèle de lecture de la bande MRZ
// (tesseractMRZ de Doubango, licence BSD, 1,3 Mo) est dans public/tesseract/lang/.
const FICHIERS_TESSERACT: Record<string, string> = {
  'tesseract/worker.min.js': 'node_modules/tesseract.js/dist/worker.min.js',
  'tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'tesseract/core/tesseract-core-simd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract/core/tesseract-core-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
}

function tesseractLocal(): Plugin {
  return {
    name: 'tesseract-local',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const chemin = (req.url ?? '').split('?')[0].replace(/^\//, '')
        const source = FICHIERS_TESSERACT[chemin]
        if (!source) return next()
        res.setHeader('Content-Type', chemin.endsWith('.gz') ? 'application/octet-stream' : 'application/javascript')
        fs.createReadStream(path.resolve(__dirname, source)).pipe(res)
      })
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(FICHIERS_TESSERACT)) {
        this.emitFile({ type: 'asset', fileName, source: fs.readFileSync(path.resolve(__dirname, source)) })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [tailwindcss(), react(), tesseractLocal()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      host: "0.0.0.0",
      port: 5173,
      allowedHosts: ['serveur'],
      // Proxy dev uniquement (n'existe pas sur le build de prod) : rend les appels API
      // same-origin du point de vue du navigateur. Nécessaire quand le backend tourne sur une
      // autre machine (ex. via Tailscale) — sinon les cookies SameSite=Lax d'auth ne sont jamais
      // attachés aux requêtes XHR/fetch cross-site, seulement posés au login. Actif seulement si
      // VITE_API_PROXY_URL=/api est défini dans .env.local (voir src/service/env.ts).
      proxy: env.VITE_API_PROXY_URL === '/api' ? {
        '/api': {
          target: env.VITE_API_URL,
          changeOrigin: true,
          rewrite: (requestPath: string) => requestPath.replace(/^\/api/, ''),
          // refresh_token est posé par le backend avec Path=/auth (restriction côté serveur, sur
          // l'URL réelle sans le préfixe /api). Vu du navigateur, la requête passe par /api/auth/...
          // — sans réécriture, le cookie est posé sur un chemin que le navigateur ne redemandera
          // jamais via le proxy, donc jamais renvoyé (voire jamais stocké visiblement).
          cookiePathRewrite: { '/auth': '/api/auth' },
        },
      } : undefined,
    },
  };
})
