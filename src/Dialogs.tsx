import { useState, useEffect, useRef, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Archive, ArchiveRestore, Check, Copy, Pencil, Plus, X, Music2, LockKeyhole, Download, LogOut } from 'lucide-react'
import { selection } from './export/selection'
import { api } from './useShow'
import { newSong, type Show, type Song, type SongData, type Session } from './show'

export function Modal({ title, children, close }: {title:string, children:ReactNode, close?:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog className="show-modal" ref={ref} aria-label={title} onCancel={e => {
    e.preventDefault()
    close?.()
  }} onClick={e => { if (e.target === e.currentTarget) close?.() }}>
    <article>
      {close && <button className="close" aria-label="Close" onClick={close}><X /></button>}
      <h2>{title}</h2>
      {children}
    </article>
  </dialog>
}

export function message(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong. Please retry.'
}

export function Join({guest, token, joined}: {guest:boolean, token:string, joined:(user:Session)=>void}) {
  const [name, setName] = useState('')
  const [error,setError] = useState('')
  const [pending,setPending] = useState(false)
  const needsInvite = guest && !token
  return <Modal title={needsInvite ? 'Invitation required' : 'Join the stage'}>
    {needsInvite ? <p>Open the invitation link from the event organizer to join this show.</p> : <>
      <p>Everyone can see the running order. Your name appears beside the song you’re editing.</p>
      <form className="join" onSubmit={async e=>{
        e.preventDefault()
        setPending(true)
        try {
          joined(await api<Session>('join','POST',{name,token}))
        } catch(e) {setError(message(e));setPending(false)}
      }}>
        <label>Your name<input autoComplete="given-name" autoFocus maxLength={64} required
          placeholder="Enter your name" value={name} onChange={e=>setName(e.target.value)}/></label>
        <button className="primary" disabled={pending || !name.trim()}>{token ? 'Join show' : 'Open workspace'}</button>
      </form>
    </>}
    {error && <p role="alert">{error}</p>}
  </Modal>
}

export function Account({session,close,logout}: {session:Session,close:()=>void,logout:()=>Promise<void>}) {
  const [url,setUrl] = useState('')
  const [status,setStatus] = useState('')
  const [error,setError] = useState('')
  async function getLink(renew = false) {
    if (renew && !window.confirm('Replace this link and sign out all invited users? Ask them to finish editing first.')) return
    try {
      const result = await api<{token:string}>('invite',renew?'POST':'GET')
      setUrl(location.origin + '/#invite=' + result.token)
      setStatus('')
    } catch (e) {setError(message(e))}
  }
  useEffect(()=>{ if (session.host) void getLink() },[session.host])
  return <Modal title={session.host ? 'Invite collaborators' : 'Your profile'} close={close}>
    <p>Signed in as <b>{session.name}</b></p>
    {session.host && <>
      <p>Anyone with this link can view and edit every song. Only one person can edit each song at a time.</p>
      <input aria-label="Invitation link" readOnly value={url} onFocus={e=>e.target.select()}/>
      {['localhost','127.0.0.1','[::1]'].includes(location.hostname) &&
        <p>This address works on this computer. Use your shared server address when inviting other devices.</p>}
      <div className="dialog-actions">
        <button className="primary" disabled={!url} onClick={async()=>{
          try { await navigator.clipboard.writeText(url); setStatus('Copied') }
          catch {setStatus('Select and copy the link above')}
        }}><Copy/>{status || 'Copy link'}</button>
        <button onClick={()=>getLink(true)}>Replace link</button>
      </div>
    </>}
    <button className="logout" onClick={()=>logout().catch(e=>setError(message(e)))}><LogOut/>Sign out</button>
    {error && <p role="alert">{error}</p>}
  </Modal>
}

type OrderProps = {
  show:Show
  current:string|null
  tab:string
  close:()=>void
  refresh:()=>Promise<Show>
  open:(id:string|null,edit?:boolean)=>Promise<boolean>
  add:(title:string)=>Promise<void>
}

export function Order({show,current,tab,close,refresh,open,add}:OrderProps) {
  const [editing,setEditing] = useState<string|null>(null)
  const [title,setTitle] = useState('')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  async function perform(task:()=>Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await task() }
    catch (e) { setError(message(e)) }
    finally { setBusy(false) }
  }
  function rename(id:string,name:string) {
    setEditing(id)
    setTitle(name)
  }
  function patch(id:string, body:object) {
    return api('songs/'+id,'PATCH',{...body,tab})
  }
  function titleForm(id:string) {
    return <form className="inline-form" onSubmit={e=>{
      e.preventDefault()
      void perform(async()=>{
        if(id === 'new') await add(title.trim())
        else {
          if(id === 'show') await api('show','PATCH',{title})
          else await patch(id,{title})
          await refresh()
        }
        setEditing(null)
      })
    }}>
      <input aria-label={id==='show'?'Event title':'Song title'} value={title} maxLength={150} required
        onChange={e=>setTitle(e.target.value)} placeholder="Song title" autoFocus/>
      <button className="primary" disabled={busy || !title.trim()}>{id==='new'?'Create song':'Save'}</button>
      <button type="button" aria-label="Cancel" onClick={()=>setEditing(null)}><X/></button>
    </form>
  }
  return <Modal title="Running order" close={busy?undefined:close}>
    <div className="event-title">
      {editing==='show' ? titleForm('show') : <><b>{show.title}</b><button title="Rename event" aria-label="Rename event" onClick={()=>rename('show',show.title)}><Pencil/></button></>}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="song-list" inert={busy}>
      {show.songs.map((s,i)=>editing===s.id ? <div key={s.id}>{titleForm(s.id)}</div> :
        <div key={s.id} className="song-entry" data-current={s.id===current}>
          <button className="song-pick" onClick={()=>perform(()=>open(s.id))}>
            <strong>{i+1}</strong>
            <span>{s.title}{s.editor && <em><LockKeyhole/>{s.editor} is editing</em>}</span>
          </button>
          <button disabled={!i} aria-label={'Move '+s.title+' up'} onClick={()=>perform(async()=>{await patch(s.id,{direction:-1});await refresh()})}><ArrowUp/></button>
          <button disabled={i===show.songs.length-1} aria-label={'Move '+s.title+' down'} onClick={()=>perform(async()=>{await patch(s.id,{direction:1});await refresh()})}><ArrowDown/></button>
          <button aria-label={'Rename '+s.title} title="Rename song" onClick={()=>rename(s.id,s.title)}><Pencil/></button>
          <button aria-label={'Archive '+s.title} title="Archive song" onClick={()=>perform(async()=>{
            if(!confirm('Archive “'+s.title+'”? You can restore it from the running order.')) return
            if(s.id===current && !await open(null)) return
            await patch(s.id,{archived:true})
            await refresh()
          })}><Archive/></button>
        </div>)}
      {!show.songs.length && <p>Add the first song or act to start recording cues.</p>}
      {editing==='new' ? titleForm('new') :
        <button className="primary" onClick={()=>rename('new','')}><Plus/>Add song</button>}
      {!!show.archived.length && <details>
        <summary>Archived songs ({show.archived.length})</summary>
        {show.archived.map(s=><div key={s.id} className="song-entry"><span>{s.title}</span>
          <button onClick={()=>perform(async()=>{await patch(s.id,{archived:false});await refresh()})}><ArchiveRestore/>Restore</button>
        </div>)}
      </details>}
    </div>
  </Modal>
}

export function ExportDialog({show, song, flush, close}:{show:Show,song?:Song,flush:()=>Promise<boolean>,close:()=>void}) {
  const [status,setStatus] = useState('')
  const [error,setError] = useState('')
  const [complete,setComplete] = useState('')
  async function download(one:boolean) {
    setError('')
    setComplete('')
    setStatus('Reading saved cues…')
    try {
      if(!await flush()) throw Error('Wait for your draft to save, then retry.')
      const list = await api<Show>('show')
      const data = new Map<string,SongData>()
      for (const s of list.songs) {
        if(one && s.id!==song?.id) continue
        const remote = await api<Song & {data:SongData}>('songs/'+s.id)
        if(remote.revision !== s.revision) throw Error('The show changed. Try exporting again.')
        data.set(s.id,remote.data)
      }
      const {sheets,skipped}=selection(list,data,one?song?.id:undefined)
      if((await api<Show>('show')).version!==list.version) throw Error('The show changed. Try exporting again.')
      const {exportPDF} = await import('./export')
      await exportPDF(list.title,sheets,setStatus)
      setComplete(skipped.length ? 'PDF ready. Songs without recorded cues were skipped: '+skipped.join(', ') : 'PDF ready.')
    } catch(e) {
      const problem = message(e)
      setError(/dynamic.*module|module script|chunkloaderror/i.test(problem)
        ? 'The PDF exporter could not load. Wait for Saved, refresh the page, then retry.' : problem)
    } finally {setStatus('')}
  }
  return <Modal title="Export PDF" close={status?undefined:close}>
    <p>Each recorded cue includes the full stage, three isolated lighting views, performer positions, settings and changes from the previous cue.</p>
    <p>Draft changes are saved separately. Record or update a cue to include them.</p>
    <div className="dialog-actions">
      <button className="primary" disabled={!show.songs.length || !!status} onClick={()=>download(false)}><Download/>Full show</button>
      {song && <button disabled={!!status} onClick={()=>download(true)}>Current song</button>}
    </div>
    {error && <p role="alert">{error}</p>}
    <p role="status">{status || complete}</p>
  </Modal>
}
