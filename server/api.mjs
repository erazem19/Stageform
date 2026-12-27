import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { openShow, sessionSeconds } from './store.mjs'
import { RequestError, requireInput } from './validate.mjs'

const maxBytes = 25 * 1024 * 1024
const peers = new Set(['::1', '127.0.0.1', '::ffff:127.0.0.1'])

function isLocal(req) {
  return peers.has(req.socket.remoteAddress) &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/i.test(req.headers.host ?? '') &&
    !Object.keys(req.headers).some(key => key === 'forwarded' || key.startsWith('x-forwarded-'))
}

async function readBody(req) {
  if (req.method === 'GET') return {}
  let length = 0
  const chunks = []
  for await (const chunk of req) {
    length += chunk.length
    if (length > maxBytes) throw new RequestError(413, 'Song exceeds 25 MB. Split it into two songs.')
    chunks.push(chunk)
  }
  if (!length) return {}
  let value
  try {
    value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new RequestError(400, 'Invalid JSON body.')
  }
  requireInput(value && typeof value === 'object' && !Array.isArray(value), 'Expected a JSON object.')
  return value
}

export function createApi(options = {}) {
  const directory = options.directory ?? process.env.STAGEFORM_DATA_DIR ?? '.stageform'
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const store = openShow(join(directory, 'show.sqlite'), options)

  async function api(req, res, next) {
    if (!req.url.startsWith('/api/')) return next()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    try {
      const { origin, host, cookie = '' } = req.headers
      if ((origin && origin !== 'http://' + host && origin !== 'https://' + host) ||
          req.headers['sec-fetch-site'] === 'cross-site') {
        throw new RequestError(403, 'Use the original event address.')
      }
      if (req.method !== 'GET' && !/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
        throw new RequestError(415, 'Use application/json.')
      }
      const url = new URL(req.url, 'http://localhost')
      const response = store.execute({
        path: url.pathname.slice(4), method: req.method,
        body: await readBody(req),
        since: url.searchParams.has('since') ? Number(url.searchParams.get('since')) : null,
        local: isLocal(req),
        cookie: /(?:^|;\s*)stageform=([\w-]{43})(?:;|$)/.exec(cookie)?.[1],
      })
      if ('cookie' in response) {
        const secure = req.socket.encrypted || origin?.startsWith('https://')
        const ttl = response.cookie ? sessionSeconds : 0
        res.setHeader('Set-Cookie', `stageform=${response.cookie}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${ttl}${secure ? '; Secure' : ''}`)
      }
      res.end(JSON.stringify(response.result ?? response))
    } catch (error) {
      if (error instanceof RequestError) {
        res.statusCode = error.status
        res.end(JSON.stringify({error:error.message}))
      } else {
        console.error('Show request failed:', error.message)
        res.statusCode = 500
        res.end(JSON.stringify({error:'Server could not complete this request.'}))
      }
    }
  }

  api.close = store.close
  return api
}
