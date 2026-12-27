import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { checkSong, requireInput, RequestError, title } from './validate.mjs'

const secret = () => randomBytes(32).toString('base64url')
const digest = value => createHash('sha256').update(value).digest('hex')
const matches = (a, b) => typeof a === 'string' && typeof b === 'string' &&
  timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)))
const leaseDuration = 60_000
export const sessionSeconds = 30 * 24 * 3600

export function openShow(file, { now = Date.now, hostToken = process.env.STAGEFORM_HOST_TOKEN } = {}) {
  if (hostToken && hostToken.length < 32) throw Error('STAGEFORM_HOST_TOKEN requires at least 32 characters.')
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS event (
      id INTEGER PRIMARY KEY CHECK(id=1),
      title TEXT NOT NULL,
      invite TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      host INTEGER NOT NULL,
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS songs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      position INTEGER NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0,
      revision INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL,
      owner TEXT REFERENCES sessions(id) ON DELETE SET NULL,
      tab TEXT,
      until_ms INTEGER
    );
  `)
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  const one = (sql, ...args) => db.prepare(sql).get(...args)
  run('INSERT OR IGNORE INTO event (id,title,invite) VALUES(1,?,?)', 'Mala dvorana', secret())
  const info = 'SELECT id,title,revision,position,archived,owner,tab,until_ms FROM songs'
  const touch = () => run('UPDATE event SET version=version+1')

  function dispatch({ method, path, since, body, sessionId, local }) {
    const time = now()
    const user = one('SELECT name,host FROM sessions WHERE id=? AND expires>?', sessionId, time)
    const session = user ? { name: user.name, host: Boolean(user.host) } : null
    const autoHost = !hostToken && local
    const invite = () => one('SELECT invite FROM event').invite

    if (method === 'GET' && path === '/session') return { session, guest: !autoHost }
    if (method === 'POST' && path === '/join') {
      const name = title(body.name, 64)
      const host = (autoHost && !body.token) || (Boolean(hostToken) && matches(body.token, hostToken))
      if (!host && !matches(body.token, invite())) throw new RequestError(401, 'This link is invalid or has expired. Ask the organizer for a new one.')
      run('DELETE FROM sessions WHERE expires<=? OR id=?', time, sessionId)
      const cookie = secret()
      run('INSERT INTO sessions VALUES (?,?,?,?)', digest(cookie), name, Number(host), time + sessionSeconds * 1000)
      return { cookie, result: {name, host} }
    }
    if (method === 'POST' && path === '/logout') {
      run('DELETE FROM sessions WHERE id=?', sessionId)
      return { cookie: '', result: {} }
    }
    if (!session) throw new RequestError(401, 'Please join the event again.')
    if (path === '/invite' && (method === 'GET' || method === 'POST')) {
      if (!session.host) throw new RequestError(403, 'Only the organizer can manage the invitation.')
      if (method === 'POST') {
        run('UPDATE event SET invite=?', secret())
        run('DELETE FROM sessions WHERE host=0')
      }
      return { token: invite() }
    }

    const lease = song => song.until_ms > time && song.owner !== null
    function describe(song) {
      const editor = lease(song)
        ? one('SELECT name FROM sessions WHERE id=? AND expires>?', song.owner, time)?.name ?? null
        : null
      return {id: song.id, title: song.title, revision: song.revision, editor}
    }
    if (path === '/show' && method === 'GET') {
      const show = one('SELECT title,version FROM event')
      show.songs = []
      show.archived = []
      for (const song of db.prepare(info + ' ORDER BY position').iterate()) {
        const list = song.archived ? show.archived : show.songs
        list.push(describe(song))
      }
      return show
    }
    if (path === '/show' && method === 'PATCH') {
      run('UPDATE event SET title=?,version=version+1', title(body.title))
      return one('SELECT title,version FROM event')
    }
    if (path === '/songs' && method === 'POST') {
      checkSong(body.data)
      const id = randomUUID()
      const name = title(body.title)
      run(`INSERT INTO songs(id,title,data,position)
        SELECT ?,?,?,coalesce(max(position),0)+1 FROM songs`, id, name, JSON.stringify(body.data))
      touch()
      return describe(one(info + ' WHERE id=?', id))
    }
    const route = /^\/songs\/([\w-]+)(?:\/(lock|release))?$/.exec(path)
    if (!route) throw new RequestError(404, 'Unknown request.')
    const [, id, action] = route
    const song = one(info + ' WHERE id=?', id)
    if (!song) throw new RequestError(404, 'Song not found.')

    function read(revision) {
      const data = song.revision === revision ? null : JSON.parse(one('SELECT data FROM songs WHERE id=?', id).data)
      return { ...describe(song), data }
    }
    if (method === 'GET' && !action) return read(since)
    const tab = typeof body.tab === 'string' && body.tab.length >= 8 && body.tab.length <= 160 ? digest(body.tab) : null
    const occupied = lease(song) && describe(song).editor !== null
    const mine = occupied && song.owner === sessionId && tab && song.tab === tab
    function requireAvailable() {
      if (occupied && !mine) throw new RequestError(409, `${describe(song).editor} is already editing this song.`)
    }

    if (method === 'PATCH' && !action) {
      const operations = ['title', 'archived', 'direction'].filter(key => key in body)
      requireInput(operations.length === 1, 'Choose one song change.')
      if ('title' in body) {
        requireAvailable()
        run('UPDATE songs SET title=? WHERE id=?', title(body.title), id)
      } else if ('archived' in body) {
        requireAvailable()
        requireInput(typeof body.archived === 'boolean', 'Choose archive or restore.')
        run('UPDATE songs SET archived=?,owner=NULL,tab=NULL,until_ms=NULL WHERE id=?', Number(body.archived), id)
      } else {
        requireInput(body.direction === 1 || body.direction === -1, 'Choose up or down.')
        const next = body.direction === 1
        const adjacent = one(`SELECT id,position FROM songs WHERE archived=0 AND position ${next ? '>' : '<'} ?
          ORDER BY position ${next ? 'ASC' : 'DESC'} LIMIT 1`, song.position)
        if (!adjacent || song.archived) return describe(song)
        run('UPDATE songs SET position=? WHERE id=?', adjacent.position, id)
        run('UPDATE songs SET position=? WHERE id=?', song.position, adjacent.id)
      }
      touch()
      return describe(one(info + ' WHERE id=?', id))
    }
    if (song.archived) throw new RequestError(409, 'Restore this song before editing.')
    requireInput(tab, 'Missing editor tab ID.')
    if (method === 'POST' && action === 'lock') {
      // Only a deliberate opening action may acquire a new lease. A delayed
      // heartbeat after pagehide must never resurrect the previous editor.
      if (body.revision !== undefined && !mine) throw new RequestError(409, 'Editing session ended. Reopen this song.')
      requireAvailable()
      run('UPDATE songs SET owner=?,tab=?,until_ms=? WHERE id=?', sessionId, tab, time + leaseDuration, id)
      return { ...read(body.revision), editor: session.name }
    }
    const release = method === 'POST' && action === 'release'
    if (release || (method === 'PUT' && !action)) {
      if (!mine) throw new RequestError(409, 'Editing session ended. Reopen the song before saving.')
      if (!release || body.data !== undefined) {
        if (body.revision !== song.revision) throw new RequestError(409, 'This song has changed. Reopen it before saving.')
        checkSong(body.data)
        run('UPDATE songs SET data=?,revision=revision+1,until_ms=? WHERE id=?',
          JSON.stringify(body.data), time + leaseDuration, id)
        song.revision++
        touch()
      }
      if (release) run('UPDATE songs SET owner=NULL,tab=NULL,until_ms=NULL WHERE id=?', id)
      return { revision: song.revision }
    }
    throw new RequestError(405, 'Method not allowed.')
  }

  return {
    close: () => db.close(),
    autoHost: !hostToken,
    execute(request) {
      // BEGIN IMMEDIATE serializes lease, version and order checks even across processes.
      db.exec(request.method === 'GET' ? 'BEGIN' : 'BEGIN IMMEDIATE')
      try {
        const response = dispatch({ ...request, sessionId: digest(request.cookie ?? '') })
        db.exec('COMMIT')
        return response
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
}
