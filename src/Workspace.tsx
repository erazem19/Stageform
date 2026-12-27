import { useState, useEffect, useRef } from 'react'
import { ChevronDown, CloudCheck, CloudUpload, FileDown, ListMusic, LockKeyhole, Pencil, Plus, UserPlus, Check, X } from 'lucide-react'
import { api, useSong } from './useShow'
import { isDraft, loadCue, newSong, record, type Show, type Session, type Song, type SongData } from './show'
import { Account, ExportDialog, Join, message, Modal, Order } from './Dialogs'
import { StartSong, Timeline } from './Timeline'

const invitation = new URLSearchParams(location.hash.slice(1)).get('invite') ?? ''
if (invitation) history.replaceState(null,'',location.pathname+location.search)
const lastSongKey = 'stageform:lastSong'

export default function Workspace({Studio}: {Studio:typeof import('./main').Studio}) {
  const [session,setSession] = useState<Session|null>(null)
  const [guest,setGuest] = useState<boolean|null>(null)
  const [retry,setRetry] = useState(0)
  const [show,setShow] = useState<Show|null>(null)
  const [current,setCurrent] = useState<string|null>(null)
  const [openForEdit,setOpenForEdit] = useState(false)
  const [sandbox, setSandbox] = useState(newSong)
  const [preview,setPreview] = useState<string|null>(null)
  const [dialog,setDialog] = useState<'order'|'account'|'pdf'|'create'|null>(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [title,setTitle] = useState('')
  const [historyStack,setHistory] = useState<SongData[]>([])
  const lastChange = useRef(0)
  const editor = useSong(current,session)
  const showSong = show?.songs.find(s=>s.id===current)
  const number = show ? show.songs.findIndex(s=>s.id===current)+1 : 0
  const writable = !busy && (!current || (editor.editing && !editor.recovery && editor.status !== 'Finishing…'))
  const saved = current ? editor.data : sandbox
  const viewing = !editor.editing && saved?.cues.find(c=>c.id===preview)
  const data = saved && viewing ? loadCue(saved,viewing) : saved
  const editing = editor.editing

  async function refresh() {
    const next = await api<Show>('show')
    setShow(prev=>prev && next.version < prev.version ? prev : next)
    return next
  }

  useEffect(()=>{
    let cancelled = false
    let timer:number
    async function start() {
      try {
        const result = await api<{session:Session|null,guest:boolean}>('session')
        if(cancelled) return
        setSession(result.session)
        setGuest(result.guest)
        setError('')
      } catch {
        if(cancelled) return
        setError('Waiting for the show server. Retrying automatically.')
        timer = window.setTimeout(start,3000)
      }
    }
    void start()
    return ()=>{ cancelled=true; window.clearTimeout(timer) }
  },[retry])

  useEffect(()=>{
    if(!session) return
    let cancelled = false
    let first = true
    let running = false
    async function poll() {
      if(running) return
      running = true
      try {
        const list = await api<Show>('show')
        if(cancelled) return
        setShow(prev=>prev && prev.version > list.version ? prev : list)
        if(first) {
          let last: string | null = null
          try { last = localStorage.getItem(lastSongKey) } catch { /* Start on the first song. */ }
          setCurrent(list.songs.find(s=>s.id===last)?.id ?? list.songs[0]?.id ?? null)
          first = false
        }
        setError(prev=>prev.startsWith('Running order offline')?'':prev)
      } catch(e) {
        if(cancelled) return
        if ((e as {status?:number}).status===401) {
          setSession(null)
          setGuest(true)
          setShow(null)
          setCurrent(null)
          setDialog(null)
        } else {
          setError('Running order offline. Retrying…')
        }
      } finally { running = false }
    }
    void poll()
    const timer = window.setInterval(poll,3500)
    return ()=>{cancelled=true; clearInterval(timer)}
  },[session])

  useEffect(()=>{
    if(show && current && !showSong && !editing) setCurrent(show.songs[0]?.id ?? null)
  },[show,current,showSong,editing])
  useEffect(()=>{
    setPreview(null)
    setHistory([])
    if(current) try { localStorage.setItem(lastSongKey,current) } catch { /* Optional preference */ }
  },[current,editing])
  useEffect(()=>{
    if(openForEdit && current) {
      setOpenForEdit(false)
      void editor.edit()
    }
  },[openForEdit,current,editor.edit])

  function change(next:SongData, action=true) {
    if(!current) { setSandbox(next);return }
    if(!editing) {setPreview(next.current);return}
    if(!writable || !data) return
    const now = Date.now()
    if(action || now-lastChange.current>600) setHistory(old=>[...old.slice(-24),data])
    lastChange.current = action ? 0 : now
    editor.change(next)
  }

  async function capture(update:boolean, nextId?:string) {
    if(!writable || !data || busy) return
    setBusy(true)
    setError('')
    try {
      const {thumbnail} = await import('./export/camera')
      const jpeg = await thumbnail(data.draft)
      const recorded = record(data,jpeg,update)
      const destination = recorded.cues.find(c=>c.id === nextId)
      change(destination ? loadCue(recorded,destination) : recorded)
    } catch(e) {setError('Could not record this step. '+message(e))}
    finally {setBusy(false)}
  }

  async function open(id:string|null,edit=false) {
    if (busy) return false
    if(id===current && id!==null && !edit) {
      setDialog(null)
      return true
    }
    if(id!==current || !edit) {
      if(!await editor.done()) throw Error('Wait for your changes to save before switching songs.')
      setCurrent(id)
      setOpenForEdit(edit)
    } else await editor.edit()
    setDialog(null)
    return true
  }
  async function add(name:string) {
    if(!await editor.done()) throw Error('Wait for your changes to save before creating another song.')
    const result = await api<Song>('songs','POST',{title:name,data:current ? newSong() : sandbox})
    await refresh()
    setCurrent(result.id)
    setOpenForEdit(true)
    setDialog(null)
    setSandbox(newSong())
  }
  async function logout() {
    if(!await editor.done()) throw Error('Wait for changes to save before signing out.')
    await api('logout','POST')
    location.reload()
  }
  const close = ()=>setDialog(null)
  const ready = !!session && !!show
  const displayName = session?.name ?? ''
  const edit = async()=>{
    const viewed = viewing
    const before = saved
    await editor.edit()
    if (!viewed || viewed.id===before?.current) return
    const fresh = editor.latest()
    if (!fresh.editing || fresh.recovery || !fresh.data) return
    const cue = fresh.data.cues.find(c=>c.id === viewed.id)
    if(cue && !isDraft(fresh.data) && before && JSON.stringify(before) === JSON.stringify(fresh.data)) {
      editor.change(loadCue(fresh.data,cue))
    }
  }
  const warning = error || editor.error
  return <>
    <Studio
      scene={data?.draft ?? sandbox.draft}
      writable={ready && writable}
      change={patch=>{ if(data && writable) change({...data,draft:{...data.draft,...patch}},false) }}
      top={<button className="event-picker" title="Running order" aria-label="Running order" onClick={()=>setDialog('order')}>
        <ListMusic/><span>{show?.title || 'Running order'}</span><ChevronDown/>
      </button>}
      userMenu={<>
        <button className="download" aria-label="Export PDF" title="Export PDF" disabled={!show?.songs.length || busy}
          onClick={()=>setDialog('pdf')}><FileDown/><span>Export PDF</span></button>
        <button aria-label={session?.host?'Invite collaborators':'Your profile'} className="profile" title={displayName}
          onClick={()=>setDialog('account')}>{session?.host && <UserPlus/>}<span>{displayName.slice(0,1).toUpperCase()}</span></button>
      </>}
      songBar={<div className="songbar">
        <button className="song-title" onClick={()=>setDialog('order')}>
          {number>0 && <b>{String(number).padStart(2,'0')}</b>}
          <span>{showSong?.title ?? 'Stage preview'}</span><ChevronDown/>
        </button>
        {current ? <>
          <span role="status" className="save-state">{editing ?
            <>{editor.status==='Saved'?<CloudCheck/>:<CloudUpload/>}{editor.status}</> :
            editor.editor ? <><LockKeyhole/>{editor.editor} is editing</> : editor.status}</span>
          {editing ? <button className="secondary" disabled={busy || editor.recovery} onClick={()=>editor.done()}><Check/>Done editing</button> :
            <button className="primary" disabled={!!editor.editor || !data || editor.status==='Opening…'} onClick={edit}><Pencil/>Edit song</button>}
        </> : <button className="secondary" onClick={()=>setDialog('order')}><ListMusic/>Running order</button>}
      </div>}
      timeline={current ? data && <Timeline key={current} data={data} change={change} number={number}
        writable={writable} busy={busy} capture={capture} edit={edit} locked={!!editor.editor}
        canUndo={!!historyStack.length} undo={()=>{
          const prev = historyStack.at(-1)
          if (prev) editor.change(prev)
          setHistory(historyStack.slice(0,-1))
        }}/> : <StartSong order={()=>setDialog('order')} create={()=>{setTitle('');setDialog('create')}}/>}
    />
    {!session && guest!==null && <Join guest={guest} token={invitation} joined={setSession}/>}
    {warning && <div role="alert" className="problem">{warning}
      {guest===null ? <button className="primary" onClick={()=>setRetry(r=>r+1)}>Retry now</button> :
        <button aria-label="Dismiss message" onClick={()=>setError('')}><X/></button>}
    </div>}
    {busy && <div className="capturing" role="status">Recording step…</div>}
    {editor.recovery && editing && <Modal title="Unsaved draft found">
      <p>The server has a different version of this song. Restore your local draft to replace the server copy, or keep the server version.</p>
      <div className="dialog-actions">
        <button className="primary" onClick={editor.discardRecovery}>Keep server version</button>
        <button onClick={editor.recover}>Restore draft</button>
      </div>
    </Modal>}
    {show && dialog==='order' && <Order show={show} current={current} tab={editor.tab} close={close} refresh={refresh} open={open} add={add}/>}
    {show && dialog==='pdf' && <ExportDialog show={show} song={showSong} flush={editor.flush} close={close}/>}
    {session && dialog==='account' && <Account session={session} close={close} logout={logout}/>}
    {dialog==='create' && <Modal title="Add song" close={busy?undefined:close}>
      <form className="join" onSubmit={async e=>{
        e.preventDefault()
        setBusy(true)
        try { await add(title.trim()) }
        catch(e) { setError(message(e)) }
        finally {setBusy(false)}
      }}>
        <label>Song title<input autoFocus maxLength={150} placeholder="Enter a song or act" required
          value={title} onChange={e=>setTitle(e.target.value)}/></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={!title.trim() || busy}><Plus/>Create song</button>
      </form>
    </Modal>}
  </>
}
