import { useState, type CSSProperties, type PointerEvent } from 'react'
import { Crosshair, Eye, EyeOff, Moon, RotateCcw, Sun, X } from 'lucide-react'
import { families, rig, type Family, type Fixture } from './fixtures'
import { type Look, type Setting } from './lighting'

export function FixtureIcon({ family }: { family: Family }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
    {family === 'halogen' && <g transform="rotate(32 12 12)">
      <path d="M12 2v3M5 10V6h14v4M7 9h10v9H7zM5 18h14M8 21h8" />
    </g>}
    {family === 'par' && <>
      <circle cx="12" cy="12" r="9" />
      {[[12,12],[12,7],[12,17],[7.6,9.5],[16.4,9.5],[7.6,14.5],[16.4,14.5]].map(([x,y]) =>
        <circle key={x+','+y} cx={x} cy={y} r="1.45" fill="currentColor" stroke="none"/>)}
    </>}
    {family === 'wash' && <>
      <rect x="4" y="17" width="16" height="4" rx="1" />
      <path d="M3 8v4q0 3 4 3h10q4 0 4-3V8M12 15v2" />
      <rect x="6" y="3" width="12" height="9" rx="3" transform="rotate(-20 12 8)" />
    </>}
  </svg>
}


type Change = (patch: Partial<Setting>) => void
const palette = ['#ffffff', '#ffbc68', '#ff4747', '#ff509d', '#ac79ff', '#425eff', '#40caff', '#32ff91']

function Fader({ name, value, onChange, zoom = false }: {
  name: string, value: number, onChange: (value: number) => void, zoom?: boolean
}) {
  const min = zoom ? 10 : 0
  const max = zoom ? 50 : 100
  const unit = zoom ? '°' : '%'
  return <label className="fader">
    <input type="range" min={min} max={max} value={value}
      aria-label={name} aria-valuetext={value + unit}
      style={{'--progress': (value - min) / (max - min) * 100 + '%'} as CSSProperties}
      onChange={event => onChange(event.currentTarget.valueAsNumber)} />
    <output>{value}{unit}</output>
  </label>
}

function Aim({ id, setting, change }: { id: string, setting: Setting, change: Change }) {
  const { pan, tilt } = setting
  function aim(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const percent = (n: number) => Math.min(100, Math.max(0, Math.round(n * 100)))
    change({pan: percent((e.clientX - rect.left) / rect.width), tilt: percent((e.clientY - rect.top) / rect.height)})
  }
  return <div className="aim">
    <div className="pad" role="group" tabIndex={0} aria-label={id + ' pan and tilt'}
      title="Drag to aim or use the arrow keys"
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        aim(event)
      }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) aim(event) }}
      onKeyDown={event => {
        if (!event.key.startsWith('Arrow')) return
        event.preventDefault()
        const step = event.shiftKey ? 5 : 1
        const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
        const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
        change({ pan: Math.min(100, Math.max(0, pan + dx * step)), tilt: Math.min(100, Math.max(0, tilt + dy * step)) })
      }}>
      <span>Curtain</span>
      <span>Floor</span>
      <i style={{left:pan+'%',top:tilt+'%'}} />
    </div>
    <div className="coordinates">
      <b><Crosshair/>Pan / tilt</b>
      <span>Pan <output>{pan}%</output></span>
      <span>Tilt <output>{tilt}%</output></span>
    </div>
  </div>
}

function ColorPicker({ id, color, change }: {id: string, color: string, change: Change}) {
  return <div className="colors">
    <label className="custom" title="Custom color" style={{backgroundColor:color}}>
      <input type="color" aria-label={id + ' color'} value={color}
        onChange={event => change({color:event.currentTarget.value})} />
    </label>
    {palette.map(swatch => <button key={swatch} style={{backgroundColor:swatch}}
      aria-pressed={swatch === color} aria-label={id + ' ' + swatch}
      title={swatch} onClick={() => change({color:swatch})} />)}
  </div>
}

function Channel({ fixture, setting, selected, select, change }: {
  fixture: Fixture, setting: Setting, selected: boolean, select: () => void, change: Change
}) {
  const { id, family, placement } = fixture
  const wash = family === 'wash'
  return <div className={'channel ' + family} data-id={id} onPointerDown={select} onFocus={select}>
    <div className="level">
      <button title={placement} className="identifier" aria-pressed={selected} onClick={select}>{id}</button>
      <Fader name={id + ' intensity'} value={setting.intensity} onChange={intensity => change({intensity})} />
    </div>
    {family !== 'halogen' && <ColorPicker id={id} color={setting.color} change={change}/>}
    {wash && <>
      <div className="level"><span>Zoom</span>
        <Fader zoom name={id + ' zoom'} value={setting.zoom} onChange={zoom => change({zoom})} />
      </div>
      <Aim id={id} setting={setting} change={change}/>
    </>}
  </div>
}

type PanelProps = {
  readOnly: boolean
  look: Look
  selected: string | null
  select: (id: string | null) => void
  family: Family
  setFamily: (family: Family) => void
  change: (id: string, patch: Partial<Setting>) => void
  blackout: boolean
  toggle: () => void
  reset: () => void
  labels: boolean
  hidden: Family[]
  toggleLabels: () => void
}

export function Controls(props: PanelProps) {
  const { family, look, blackout, selected, select } = props
  const group = rig.filter(f => f.family === family)
  const { name, color, tint } = families[family]
  const count = rig.filter(f => look[f.id].intensity > 0).length
  const muted = props.hidden.includes(family)
  return <aside style={{'--color':color,'--tint':tint} as CSSProperties}>
    <div className="console">
      <div className="console-title">
        <h2>Lighting</h2>
        <button disabled={props.readOnly} className="blackout" aria-pressed={blackout} onClick={props.toggle}>
          {blackout ? <Sun/> : <Moon/>}{blackout ? 'Restore lights' : 'Blackout'}
        </button>
      </div>
      <nav className="banks" aria-label="Fixture groups">
        {(Object.keys(families) as Family[]).map(key =>
          <button key={key} aria-pressed={key === family}
            onClick={() => { props.setFamily(key); select(null) }}>
            <FixtureIcon family={key}/>{families[key].name}
          </button>)}
      </nav>
    </div>
    <div className="channels" key={family}>
      <div className="bank-heading">
        <h3>{name}<small>{group.length}</small></h3>
        <button title={muted ? 'Show labels' : 'Hide labels'} aria-label={'Show ' + name + ' labels'}
          disabled={!props.labels} aria-pressed={!muted} onClick={props.toggleLabels}>
          {muted ? <EyeOff/> : <Eye/>}
        </button>
      </div>
      <p className="model">{family === 'halogen' ? 'Generic 1 kW dimmer' : family === 'par' ? 'Stairville Retro Flat PAR 18×12W RGBW' : 'Jet Wash 7'}</p>
      {group.map(f => <div key={f.id}>
        {family === 'halogen' && (f.id === 'H1' || f.id === 'H7') &&
          <h4>{f.id === 'H1' ? 'Audience truss' : 'Stage truss'}</h4>}
        <div inert={props.readOnly}><Channel fixture={f} setting={look[f.id]} selected={selected === f.id}
          select={() => select(f.id)} change={patch => props.change(f.id, patch)} /></div>
      </div>)}
    </div>
    <div className="console-footer">
      <span className={blackout ? 'muted' : ''}>{blackout ? 'Blackout active' : count + ' of 18 on'}</span>
      <button disabled={props.readOnly} onClick={props.reset}><RotateCcw/>Reset lights</button>
    </div>
  </aside>
}

export function Summary({ look, blackout, close }: { look: Look, blackout: boolean, close: () => void }) {
  const [copyState, setCopyState] = useState('Copy settings')
  const rows = (Object.keys(families) as Family[]).flatMap(family => rig.filter(f => f.family === family)).map(f => {
    const { intensity, color, zoom, pan, tilt } = look[f.id]
    const aim = f.family === 'wash' ? `Pan ${pan}% · Tilt ${tilt}%` : f.placement.split('·').pop()?.trim()
    return [f.id, intensity + '%', color.toUpperCase(), aim, f.family === 'wash' ? zoom + '°' : '—']
  })
  const titles = ['Fixture','Level','Color','Aim','Zoom']
  async function copy() {
    try {
      await navigator.clipboard.writeText(['Blackout ' + (blackout ? 'on' : 'off'), ...[titles,...rows].map(row => row.join('\t'))].join('\n'))
      setCopyState('Copied')
    } catch { setCopyState('Select the table to copy manually') }
  }
  return <dialog className="summary" ref={el => { if (el && !el.open) el.showModal() }} onClose={close}
    aria-labelledby="summary-title" onClick={e => { if (e.target === e.currentTarget) close() }}>
    <article>
      <button className="close" aria-label="Close settings summary" onClick={close}><X /></button>
      <h2 id="summary-title">Settings summary</h2>
      <p>{blackout ? 'Blackout is active. All outputs are off. These levels will return when restored.' : 'Current levels for all 18 fixtures.'} Pan and tilt use pad percentages.</p>
      <table>
        <thead><tr>{titles.map(t => <th key={t}>{t}</th>)}</tr></thead>
        <tbody>{rows.map(([id,level,color,aim,zoom]) =>
          <tr key={id}><th>{id}</th><td>{level}</td>
            <td><i style={{backgroundColor:color}}/>{color}</td><td>{aim}</td><td>{zoom}</td></tr>)}</tbody>
      </table>
      <button className="copy" onClick={copy}>{copyState}</button>
    </article>
  </dialog>
}
