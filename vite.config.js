import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Same-origin proxy also works through the Web tunnel on an iPhone.
  // The default target is the Flask address supplied in openapi.yml.
  const proxy = {
    '/api/v1': { target: env.API_PROXY_TARGET || 'http://localhost:5000', changeOrigin: true },
    '/liveness-api': {
      target: env.LIVENESS_PROXY_TARGET || 'http://127.0.0.1:8000', changeOrigin: true,
      rewrite: path => path.replace(/^\/liveness-api/, '') || '/',
      configure(proxy) {
        proxy.on('error', (_error, _request, response) => {
          if (!response || !('writeHead' in response) || response.headersSent || response.writableEnded) return
          response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' })
          response.end(JSON.stringify({ detail: 'Không kết nối được dịch vụ liveness. Hãy khởi động MiniVision (mặc định cổng 8000) rồi xác thực lại.' }))
        })
      },
    },
  }
  return {
    // Android 9 emulator ships Chrome 69, which cannot parse optional chaining.
    define: { globalThis: 'self' },
    build: { target: ['chrome69', 'edge79', 'firefox78', 'safari14'] },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        manifest: false,
        injectRegister: 'script-defer',
        workbox: {
          globPatterns: ['index.html', 'assets/**/*.{js,css,png,svg}', 'icons/icon-*.png', 'manifest.webmanifest'],
          navigateFallbackAllowlist: [/^\/(?:index\.html)?$/],
        },
      }),
    ],
    server: { allowedHosts: ['.trycloudflare.com', '.ngrok-free.app', '.ngrok-free.dev'], proxy },
    preview: { allowedHosts: ['.trycloudflare.com', '.ngrok-free.app', '.ngrok-free.dev'], proxy },
  }
})
