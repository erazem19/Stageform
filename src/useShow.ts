import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { Session, Song, SongData } from './show'

class RequestError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown, keepalive = false): Promise<T> {
  const response = await fetch('/api/' + path.replace(/^\//, ''), {
    method,
    headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: keepalive ? undefined : AbortSignal.timeout(12000),
    keepalive,
    cache: 'no-store',
  })
  const result = response.status === 204 ? null : await response.json()
  if (!response.ok) throw new RequestError(result?.error || 'Request failed', response.status)
  return result
}

type Remote = Song & { data: SongData | null }
type Snapshot = {
  data: SongData | null
  editor: string | null
  editing: boolean
  status: string
  error: string
  recovery: boolean
}
type Backup = { revision: number, data: SongData }

const empty: Snapshot = {
  data: null, editor: null, editing: false, status: 'Loading…', error: '', recovery: false,
}

// A lease belongs to one open editor, not to the login cookie or display name.
// A duplicate tab can inherit sessionStorage, so never put the token there.
class SongEditor {
  readonly tab = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  private state = empty
  private url: string
  private key: string
  private name: string
  private revision = -1
  private dirty = false
  private timer?: number
  private saving?: Promise<boolean>
  private pending = false
  private generation = 0
  private listeners = new Set<() => void>()

  constructor(id: string | null, session: Session | null) {
    this.url = id && session ? 'songs/' + encodeURIComponent(id) : ''
    this.name = session?.name ?? ''
    this.key = 'stageform-draft:' + JSON.stringify([this.name, id])
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  snapshot = () => this.state

  private set(patch: Partial<Snapshot>) {
    this.state = {...this.state, ...patch}
    this.listeners.forEach(listener => listener())
  }

  private backup() {
    try {
      localStorage.setItem(this.key, JSON.stringify({revision: this.revision, data: this.state.data}))
    } catch {
      this.set({error: 'Browser storage is full or unavailable. Keep this tab open until saved.'})
    }
  }

  private readBackup(): Backup | null {
    try {
      const copy: Backup | null = JSON.parse(localStorage.getItem(this.key) ?? 'null')
      if (copy && Array.isArray(copy.data?.cues) && copy.data.draft?.look) return copy
    } catch { /* Local recovery can be unavailable in private browsing. */ }
    return null
  }

  discardRecovery = () => {
    try { localStorage.removeItem(this.key) } catch { /* Storage is optional. */ }
    this.set({recovery: false})
  }

  recover = () => {
    if (!this.state.editing || !this.state.recovery) return
    const copy = this.readBackup()
    this.set({recovery: false})
    if (copy) this.change(copy.data)
  }

  change = (data: SongData) => {
    if (!this.state.editing || this.state.status === 'Finishing…') return
    this.dirty = true
    this.set({data, status:'Saving…'})
    this.backup()
    // Limit writes while faders move, but also save during a long drag.
    if (!this.timer) this.timer = window.setTimeout(this.flush, 450)
  }

  private fail(reason: unknown) {
    const status = reason instanceof RequestError ? reason.status : 0
    const lost = [401,403,404,409].includes(status)
    if (lost) {
      this.dirty = false
      this.revision = -1
    }
    this.set({
      editing: this.state.editing && !lost,
      status: lost ? 'View only' : 'Save pending',
      error: status && status < 500 ? (reason as Error).message : 'Connection lost. Retrying…',
    })
  }

  private async save() {
    const generation = this.generation
    try {
      // Only one PUT at a time; later changes wait for the acknowledged revision.
      while (this.dirty && this.state.editing) {
        const data = this.state.data
        const {revision} = await api<{revision:number}>(this.url, 'PUT', {
          tab: this.tab, revision: this.revision, data,
        })
        if (generation !== this.generation) return false
        this.revision = revision
        this.dirty = data !== this.state.data
        if (this.dirty) this.backup()
        else this.discardRecovery()
      }
      if (this.state.status !== 'Finishing…') this.set({status:'Saved', error:''})
      return true
    } catch (reason) {
      if (generation === this.generation) this.fail(reason)
      return false
    }
  }

  flush = async (): Promise<boolean> => {
    window.clearTimeout(this.timer)
    this.timer = undefined
    if (this.saving) return this.saving
    if (!this.dirty) return true
    this.saving = this.save()
    try { return await this.saving }
    finally { this.saving = undefined }
  }

  private poll = async () => {
    if (!this.url || this.pending || this.saving || this.state.status === 'Opening…' || this.state.status === 'Finishing…') return
    if (this.dirty) return this.flush()
    const generation = this.generation
    this.pending = true
    const editing = this.state.editing
    try {
      const song = editing
        ? await api<Remote>(this.url + '/lock', 'POST', {tab:this.tab, revision:this.revision})
        : await api<Remote>(this.url + '?since=' + this.revision)
      if (generation !== this.generation || this.dirty || this.saving || this.state.status === 'Finishing…') return
      if (editing && song.revision !== this.revision) {
        // An expired lease was re-acquired after another editor changed the song.
        this.fail(new RequestError('The song changed while disconnected. Reopen it to edit.',409))
        await api(this.url + '/release','POST',{tab:this.tab})
        return
      }
      this.revision = song.revision
      this.set({editor:song.editor, data:song.data ?? this.state.data,
        status: editing ? 'Saved' : 'View only', error:''})
    } catch (reason) {
      if (generation === this.generation && !this.saving) this.fail(reason)
    } finally { this.pending = false }
  }

  edit = async () => {
    if (!this.url || this.state.editing || this.state.status === 'Opening…') return
    const generation = ++this.generation
    this.set({status:'Opening…', error:''})
    try {
      const song = await api<Remote>(this.url + '/lock', 'POST', {tab:this.tab})
      if (generation !== this.generation) return
      this.revision = song.revision
      const copy = this.readBackup()
      const recovery = copy && JSON.stringify(copy.data) !== JSON.stringify(song.data)
      this.set({editing:true, data:song.data, editor:this.name, error:'', status:'Saved', recovery:!!recovery})
      if (copy && !recovery) this.discardRecovery()
      else if (copy && copy.revision === song.revision) this.recover()
    } catch (reason) {
      if (generation === this.generation) this.fail(reason)
    }
  }

  done = async () => {
    if (this.state.status === 'Opening…' || this.state.status === 'Finishing…') return false
    if (!this.state.editing) return true
    this.set({status:'Finishing…'})
    if (!await this.flush()) return false
    try {
      await api(this.url + '/release','POST',{tab:this.tab})
      this.set({editing:false, editor:null, status:'Saved', error:''})
      return true
    } catch (reason) {
      this.fail(reason)
      return false
    }
  }

  private leave = () => {
    this.generation++
    window.clearTimeout(this.timer)
    this.timer = undefined
    if (!this.state.editing && this.state.status !== 'Opening…') return
    // Keepalive has a shared 64 KiB limit. Larger scenes use the recovery copy.
    const extra = this.dirty ? {revision:this.revision, data:this.state.data} : {}
    const body = {tab:this.tab, ...extra}
    const payload = new Blob([JSON.stringify(body)]).size < 60000 ? body : {tab:this.tab}
    void api(this.url + '/release','POST',payload,true).catch(() => {})
    this.dirty = false
    this.revision = -1
    this.set({...empty})
  }

  start = () => {
    if (!this.url) return
    void this.poll()
    const timer = window.setInterval(this.poll, 3000)
    const hide = () => { if (document.hidden) void this.flush() }
    window.addEventListener('pagehide', this.leave)
    window.addEventListener('pageshow', this.poll)
    window.addEventListener('online', this.poll)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('pagehide', this.leave)
      window.removeEventListener('pageshow', this.poll)
      window.removeEventListener('online', this.poll)
      document.removeEventListener('visibilitychange', hide)
      this.leave()
    }
  }
}

export function useSong(id: string | null, session: Session | null) {
  const editor = useMemo(() => new SongEditor(id, session), [id, session?.name, session?.host])
  const state = useSyncExternalStore(editor.subscribe, editor.snapshot)
  useEffect(editor.start, [editor])
  return {
    ...state, latest:editor.snapshot, tab:editor.tab, edit:editor.edit, done:editor.done, flush:editor.flush,
    change:editor.change, recover:editor.recover, discardRecovery:editor.discardRecovery,
  }
}
