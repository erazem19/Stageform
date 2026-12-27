import { useState, useRef, useEffect } from 'react'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, CopyPlus, ImagePlus, Music2, Plus, Trash2, Undo2 } from 'lucide-react'
import { isDraft, loadCue, record, type SongData } from './show'
import { Modal } from './Dialogs'

type Props = {
  data: SongData
  writable:boolean
  number:number
  change:(data:SongData)=>void
  undo:()=>void
  canUndo:boolean
  busy:boolean
  capture:(update:boolean,nextId?:string)=>Promise<void>
  edit:()=>void
  locked:boolean
}

export function Timeline({data,writable,number,change,undo,canUndo,busy,capture,edit,locked}:Props) {
  const {cues,current,note} = data
  const index = cues.findIndex(c=>c.id === current)
  const cue = cues[index]
  const dirty = isDraft(data)
  const active = useRef<HTMLButtonElement>(null)
  const [pending,setPending] = useState<number|null>(null)
  useEffect(()=>{
    active.current?.scrollIntoView({block:'nearest',inline:'nearest'})
  },[current,index])

  function go(to:number) {
    if (!cues[to] || index===to) return
    if (writable && dirty) setPending(to)
    else change(loadCue(data,cues[to]))
  }
  function move(by:number) {
    const next = cues.slice()
    next.splice(index,1)
    next.splice(index+by,0,cue)
    change({...data,cues:next})
  }
  function remove() {
    if (!confirm('Remove step '+number+'.'+(index+1)+'?')) return
    const next = cues.filter(c=>c.id!==current)
    const neighbor = next[Math.min(index,next.length-1)]
    change(neighbor ? loadCue({...data,cues:next},neighbor) : {...data,cues:[],current:null,note:''})
  }

  return <section className="story" aria-label="Song sequence" inert={busy}>
    <div className="strip">
      <div className="strip-heading">
        <h3>Steps <small>{cues.length}</small></h3>
        <button aria-label="Previous step" title="Previous step" disabled={index<=0} onClick={()=>go(index-1)}><ChevronLeft/></button>
        <button aria-label="Next step" title="Next step" disabled={index>=cues.length-1} onClick={()=>go(index+1)}><ChevronRight/></button>
        {writable && <>
          <button title="Undo last edit" aria-label="Undo" disabled={!canUndo} onClick={undo}><Undo2/></button>
          {cue && <>
            <button title="Move step earlier" aria-label="Move step earlier" disabled={!index} onClick={()=>move(-1)}><ArrowLeft/></button>
            <button title="Move step later" aria-label="Move step later" disabled={index===cues.length-1} onClick={()=>move(1)}><ArrowRight/></button>
            <button title="Duplicate step" aria-label="Duplicate step" disabled={dirty}
              onClick={()=>change(record(data,cue.thumbnail,false))}><CopyPlus/></button>
            <button title="Delete step" aria-label="Delete step" onClick={remove}><Trash2/></button>
          </>}
        </>}
      </div>
      <div className="cue-list">
        {cues.map((step,i)=><button key={step.id} ref={i===index?active:null} className="cue"
          aria-pressed={i===index} title={step.note || 'Step '+(i+1)} onClick={()=>go(i)}>
          {step.thumbnail && <img alt="" src={step.thumbnail}/>}
          <span>{number}.{i+1}</span>
        </button>)}
        {!cues.length && <div className="empty-strip"><ImagePlus/>
          <span>{writable?'Set the stage and record your first step.':'No steps recorded yet.'}</span>
        </div>}
      </div>
    </div>
    <div className="cue-description">
      <label htmlFor="note">{cue ? 'Step '+number+'.'+(index+1) : 'Opening step'}
        {dirty && <span title="Autosaved separately. Record or update to include it in the PDF.">Unrecorded draft</span>}
      </label>
      <textarea id="note" readOnly={!writable} value={note} maxLength={5000} placeholder={writable ?
        'What happens here? Describe the moment and the lighting you want.' : 'No description.'}
        onChange={e=>change({...data,note:e.target.value})}/>
      {writable && <div className="cue-actions">
        {cue && <button className="secondary" disabled={!dirty} onClick={()=>capture(true)}>Update step</button>}
        <button className="primary" onClick={()=>capture(false)}><Plus/>{cue?'Record next step':'Record first step'}</button>
      </div>}
      {!writable && !locked && <button className="secondary" onClick={edit}>Edit song</button>}
    </div>
    {pending !== null && <Modal title="Keep your changes?" close={()=>setPending(null)}>
      <p>Your draft includes changes to the current step. Choose what to do before switching.</p>
      <div className="dialog-actions">
        {cue && <button className="primary" onClick={async()=>{setPending(null);await capture(true,cues[pending].id)}}>Update current step</button>}
        <button onClick={async()=>{setPending(null);await capture(false,cues[pending].id)}}>Record as new step</button>
        <button onClick={()=>{change(loadCue(data,cues[pending]));setPending(null)}}>Discard draft and switch</button>
      </div>
    </Modal>}
  </section>
}

export function StartSong({create,order}:{create:()=>void,order:()=>void}) {
  return <section className="start-song">
    <div className="start-icon"><Music2/></div>
    <div><h2>Start your first song</h2><p>Try the lights, position the performers, then save this setup as your opening step.</p></div>
    <button className="primary" onClick={create}><Plus/>Add song</button>
    <button className="secondary" onClick={order}>Running order</button>
  </section>
}
