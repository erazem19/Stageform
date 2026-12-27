import { useState, useCallback, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Box, Square, Layers2, Info, RotateCcw, Maximize, Minimize, Plus, Minus, X,
  Orbit, Hand, Mouse, PersonStanding, Tags, Grid2x2, List, Settings2, Sun, Wind,
} from 'lucide-react'
import Viewport, { type CameraActions, type View } from './Viewport'
import { rig, families, type Family } from './fixtures'
import { Controls, FixtureIcon, Summary } from './Controls'
import { initialLook, updateLight } from './lighting'
import { People } from './People'
import { Users, ArrowLeft } from 'lucide-react'
import './style.css'
import './controls.css'
import Workspace from './Workspace'
import type { Scene } from './show'
import './workspace.css'

const views = { Perspective: Box, Front: Square, Top: Layers2 }
const features = { Performer: PersonStanding, 'Fixture labels': Tags, 'Floor grid': Grid2x2, 'Beam haze': Wind, 'Work light': Sun }

function Notes({ close }: { close: () => void }) {
  return <dialog ref={el => { if (el && !el.open) el.showModal() }} onClose={close}
    aria-labelledby="notes-title" onClick={e => { if (e.target === e.currentTarget) close() }}>
    <article>
      <button className="close" aria-label="Close notes" onClick={close}><X /></button>
      <h2 id="notes-title">Layout notes</h2>
      <p>This model uses approximate proportions from six audience photos. The stage is about twice as wide as it is deep. The performer represents a person about 1.75 m tall for scale.</p>
      <h3>Audience truss · H1–H6 and Jet Wash</h3>
      <p>Both trusses share the same height. From audience left to right, Jet Wash L hangs between H1 and H2, and Jet Wash R between H5 and H6. Their positions within those gaps and the distance between trusses are estimates.</p>
      <h3>Stage bar · H7–H12</h3>
      <p>H7 and H12 face the audience. H8 and H11 face the black curtain. H9 and H10 point down to the stage.</p>
      <h3>LED PAR · P1–P4</h3>
      <p>The green lights in the last photo give the order from audience left to right. Their spacing and the distance from the stage truss to the curtain are estimates.</p>
      <h3>Lighting preview</h3>
      <p>Beam widths, brightness and colors are visual estimates. The six warm front beams overlap. Each covers roughly a quarter of the deck. The PARs fan across the floor, with the outer pair aimed farther upstage.</p>
      <p>The moving heads start on the curtain. Drag across the aim pad to move left or right, and down onto the floor. Zoom sets an estimated full beam angle of 10° to 50°.</p>
      <p>The performer map uses relative model units. Shift + arrow keys move the selected marker in larger steps.</p>
      <p>Blackout mutes the 18 fixtures and keeps your settings. A dim fill keeps the room visible. Turn on Work light in Stage setup to inspect the model.</p>
    </article>
  </dialog>
}

export function Studio({ scene, change, writable, top, songBar, timeline, userMenu }: {
  scene: Scene
  change: (patch: Partial<Scene>) => void
  writable: boolean
  top: ReactNode
  songBar: ReactNode
  timeline: ReactNode
  userMenu: ReactNode
}) {
  const { look, blackout, people } = scene
  const [view, setView] = useState<View | null>('Perspective')
  const [expanded, setExpanded] = useState(false)
  const [notes, setNotes] = useState(false)
  const [display, setDisplay] = useState(() => ({
    'Fixture labels': window.matchMedia('(min-width: 761px)').matches,
    'Floor grid': true,
  }))
  const options = {...display, Performer:scene.performer, 'Beam haze':scene.haze, 'Work light':scene.workLight}
  function setOptions(next: typeof options) {
    setDisplay({'Fixture labels':next['Fixture labels'], 'Floor grid':next['Floor grid']})
    if (writable) change({ performer:next.Performer, haze:next['Beam haze'], workLight:next['Work light'] })
  }
  const [family, setFamily] = useState<Family>('halogen')
  const [summary, setSummary] = useState(false)
  const [blocking, setBlocking] = useState(false)
  const [person, setPerson] = useState<string | null>(null)
  const [setup, setSetup] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [hidden, setHidden] = useState<Family[]>([])
  const actions = useRef<CameraActions | null>(null)
  const onOrbit = useCallback(() => setView(null), [])
  const fixture = rig.find(f => f.id === selected)
  function chooseView(next: View) {
    actions.current?.view(next)
    setView(next)
  }
  function select(id: string | null) {
    setSelected(id)
  }
  function selectMarker(id: string | null) {
    const next = rig.find(f => f.id === id)
    if (next && id !== selected) {
      setBlocking(false)
      setFamily(next.family)
      setExpanded(false)
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.channel[data-id="' + next.id + '"]')?.scrollIntoView({block:'nearest'})
      })
    }
    setSelected(id === selected ? null : id)
  }
  return <main className={expanded ? 'expanded' : ''}>
    <header>
      <div className="brand">
        <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" aria-hidden>
          <path d="M3 26 18 19 33 26 18 33Z" fill="currentColor" fillOpacity=".14" />
          <path d="M9 19 15 4H21L27 19M18 10v5" strokeLinecap="round" />
        </svg>Stageform
      </div>
      {top}
      <button className="notes" aria-label="Layout notes" title="Layout notes" onClick={() => setNotes(true)}><Info />Layout notes</button>
      <button className="cast" title="Performers" aria-label="Performers" aria-pressed={blocking} onClick={() => {
        setBlocking(!blocking)
        setSelected(null)
        setExpanded(false)
        if (!blocking && !scene.performer) setOptions({...options,Performer:true})
      }}><Users/><span>Performers</span></button>
      <button className="setup" title="Stage setup" aria-label="Stage setup" onClick={() => setSetup(true)}><Settings2/><span>Stage setup</span></button>
      <button className="settings" aria-label="Summary" title="Settings summary" onClick={() => setSummary(true)}><List/>Summary</button>
      {userMenu}
    </header>
    {songBar}
    <section className="viewport" aria-label="3D stage">
      <button className="reset floating" aria-label="Reset view" title="Reset view" onClick={() => chooseView('Perspective')}><RotateCcw />Reset view</button>
      <Viewport people={options.Performer ? people : []} editing={blocking}
        activePerson={person ?? people[0]?.id} pickPerson={id => {
          setPerson(id)
          setBlocking(true)
          setExpanded(false)
          setSelected(null)
        }} labels={!blocking && options['Fixture labels']} grid={options['Floor grid']}
        actions={actions} onOrbit={onOrbit} selected={selected} onSelect={selectMarker} hidden={hidden}
        look={look} blackout={blackout} haze={options['Beam haze']} workLight={options['Work light']} />
      <nav className="views floating" aria-label="Camera">
        {Object.entries(views).map(([name, Icon]) =>
          <button key={name} onClick={() => chooseView(name as View)} aria-pressed={name === view}><Icon/>{name}</button>)}
      </nav>
      <button className="expand floating" aria-label={expanded ? 'Show panel' : 'Expand viewport'}
        title={expanded ? 'Show panel' : 'Expand viewport'} onClick={() => setExpanded(!expanded)}>
        {expanded ? <Minimize/> : <Maximize/>}
      </button>
      <div className="zoom floating">
        <button aria-label="Zoom in" title="Zoom in" onClick={() => actions.current?.zoom(0.85)}><Plus/></button>
        <button aria-label="Zoom out" title="Zoom out" onClick={() => actions.current?.zoom(1/0.85)}><Minus/></button>
      </div>
      {fixture && <div role="status" className="detail floating" style={{color:families[fixture.family].color}}>
        <FixtureIcon family={fixture.family}/>
        <b>{fixture.id}</b><span>{fixture.family === 'wash' ? 'Audience truss · ' + (look[fixture.id].tilt < 50 ? 'Back curtain' : 'Stage floor') : fixture.placement}</span>
        <button aria-label="Deselect fixture" onClick={() => setSelected(null)}><X/></button>
      </div>}
      <div className="hints"><span><Orbit/>Drag to orbit</span><span><Hand/>Right-drag to pan</span><span><Mouse/>Scroll to zoom</span></div>
    </section>
    <div className="inspector">
    {blocking ? <aside className="cast-panel">
      <button className="back" onClick={() => setBlocking(false)}><ArrowLeft/>Back to lighting</button>
      <div inert={!writable}>
      <People people={people} selected={person} onSelect={setPerson} setPeople={next => {
        change({people:next, performer:true})
      }}/>
      </div>
    </aside> : <Controls readOnly={!writable} family={family} setFamily={setFamily} selected={selected} select={select}
      look={look} blackout={blackout} toggle={() => change({blackout:!blackout})}
      change={(id, patch) => change({look:updateLight(look,id,patch)})}
      reset={() => change({look:initialLook(rig),blackout:false})}
      labels={options['Fixture labels']} hidden={hidden} toggleLabels={() => {
        setHidden(hidden.includes(family) ? hidden.filter(f => f !== family) : [...hidden, family])
        setSelected(null)
      }}/>}
    </div>
    {!expanded && timeline}
    {summary && <Summary look={look} blackout={blackout} close={() => setSummary(false)} />}
    {setup && <dialog ref={el => { if (el && !el.open) el.showModal() }} onClose={() => setSetup(false)}
      aria-label="Stage setup" onClick={e => { if (e.target === e.currentTarget) setSetup(false) }}>
      <article className="display">
        <button className="close" aria-label="Close setup" onClick={() => setSetup(false)}><X/></button>
        <h2>Stage setup</h2>
        {Object.entries(features).map(([text,Icon]) => {
          const key = text as keyof typeof features
          return <button key={key} role="switch" aria-checked={options[key]} disabled={!writable && key !== 'Floor grid' && key !== 'Fixture labels'}
            onClick={() => {
              setOptions({...options,[key]:!options[key]})
              if (key === 'Fixture labels') setSelected(null)
              if (key === 'Performer' && options.Performer) setBlocking(false)
            }}>
            <Icon />{key === 'Performer' ? 'Show performers' : text}<span className="switch" />
          </button>
        })}
      </article>
    </dialog>}
    {notes && <Notes close={() => setNotes(false)} />}
  </main>
}

createRoot(document.getElementById('root')!).render(<Workspace Studio={Studio}/>)
