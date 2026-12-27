import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApi } from './api.mjs'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const types = {
  ttf: 'font/ttf',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  html: 'text/html; charset=utf-8',
}

// Serve the production bundle only. Keep the database and application sources private.
function serveBuild(req, res) {
  const path = req.url.split('?')[0]
  const file = path === '/' ? 'index.html' : path.slice(1)
  if (!['GET', 'HEAD'].includes(req.method) ||
      !(file === 'index.html' || /^assets\/[\w.-]+\.(js|css|ttf)$/.test(file))) {
    res.writeHead(404).end()
    return
  }
  const stream = createReadStream(join(dist, file))
  stream.on('error', () => res.writeHead(404).end('Build unavailable. Run npm run build.'))
  stream.on('open', () => {
    res.setHeader('Content-Type', types[file.split('.').at(-1)])
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cache-Control', file === 'index.html' ? 'no-cache' : 'public,max-age=31536000,immutable')
    stream.pipe(res)
  })
}

const api = createApi()
const server = createServer((req, res) => api(req, res, () => serveBuild(req, res)))
server.on('close', api.close)
const port = Number(process.env.PORT ?? 5180)
const host = process.env.HOST ?? '127.0.0.1'
server.listen(port, host, () => console.log(`Stageform ready at http://${host}:${port}/`))
