import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'
import { createApi } from './server/api.mjs'

function connect(server: ViteDevServer | PreviewServer) {
  const api = createApi()
  server.middlewares.use(api)
  server.httpServer?.once('close', api.close)
}

export default defineConfig({
  // Prepare the lazy PDF entry alongside the initial dependencies. A separate
  // cache keeps unrelated Vite test runners from invalidating open workspaces.
  cacheDir: 'node_modules/.vite-stageform',
  optimizeDeps: { include: ['jspdf'] },
  plugins: [{
    name: 'stageform-api',
    configureServer: connect,
    configurePreviewServer: connect,
  }],
  server: {
    watch: { ignored: ['**/.stageform/**'] },
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.stageform/**', '**/*.sqlite*'],
    },
  },
})
