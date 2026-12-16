import process from 'node:process'
import { Buffer } from 'node:buffer'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { neon } from '@neondatabase/serverless'
import { healthCheck, loadWorkspace, executeOp, markAccessCodeUsed } from './api/_lib/workspace.js'

// Em desenvolvimento, monta as mesmas rotas de /api (Vercel Functions em
// produção) usando DATABASE_URL do .env — acesso somente servidor.
function neonApiDevPlugin(databaseUrl) {
  const routes = {
    '/health': { method: 'GET', run: async (sql) => healthCheck(sql) },
    '/workspace': { method: 'POST', run: async (sql, body) => loadWorkspace(sql, body?.defaults ?? {}) },
    '/op': { method: 'POST', run: async (sql, body) => { await executeOp(sql, body?.op); return { ok: true } } },
    '/mark-used': { method: 'POST', run: async (sql, body) => { await markAccessCodeUsed(sql, body?.userId); return { ok: true } } }
  }
  return {
    name: 'neon-api-dev',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res, next) => {
        const path = (req.url || '').split('?')[0]
        const route = routes[path]
        if (!route) return next()
        const send = (status, payload) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(payload))
        }
        if (req.method !== route.method) return send(405, { error: `Método não permitido. Use ${route.method}.` })
        if (!databaseUrl) return send(503, { error: 'DATABASE_URL não configurada. Defina-a no arquivo .env.' })
        try {
          let body = {}
          if (route.method === 'POST') {
            const chunks = []
            for await (const chunk of req) chunks.push(chunk)
            const raw = Buffer.concat(chunks).toString('utf8')
            body = raw ? JSON.parse(raw) : {}
          }
          const data = await route.run(neon(databaseUrl), body)
          return send(200, data ?? { ok: true })
        } catch (err) {
          console.error('[api dev]', err)
          return send(500, { error: err.message || 'Erro interno do servidor' })
        }
      })
    }
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  if (env.DATABASE_URL && !process.env.DATABASE_URL) process.env.DATABASE_URL = env.DATABASE_URL
  return {
  plugins: [
    react(),
    tailwindcss(),
    neonApiDevPlugin(env.DATABASE_URL || process.env.DATABASE_URL),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'icon.svg'],
      manifest: {
        id: '/',
        name: 'Sttudio Sorriso — Gestão Odontológica',
        short_name: 'Sttudio',
        description: 'Gestão odontológica integrada, prontuários, odontograma, agenda e financeiro da Sttudio Sorriso em Valença-BA.',
        theme_color: '#722637',
        background_color: '#faf7f7',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: '/',
        scope: '/',
        categories: ['medical', 'business', 'productivity'],
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      },
      devOptions: {
        enabled: true,
        type: 'module'
      }
    })
  ],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'icons-vendor': ['lucide-react'],
        },
      },
    },
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'lucide-react',
    ],
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false,
  },
  }
})

