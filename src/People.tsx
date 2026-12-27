import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import './people.css'

export type Person = { id: string, name: string, x: number, z: number }
export const initialPeople: Person[] = [{ id: 'performer-1', name: 'Performer 1', x: 0, z: 0 }]

type Props = {
  people: Person[]
  setPeople: (people: Person[]) => void
  selected: string | null
  onSelect: (id: string | null) => void
}

// Keep figure centers inside the proscenium, clear of the drapes and deck edge.
const halfWidth = 4
const back = -2.4
const front = 2.7
const depth = front - back

function coordinate(value: number, min: number, max: number) {
  return Math.round(10 * Math.max(min, Math.min(max, value))) / 10
}

function positionText({x,z}: Person) {
  const across = x === 0 ? 'Center' : Math.abs(x) + (x < 0 ? ' left' : ' right')
  const along = z === 0 ? 'midstage' : Math.abs(z) + (z < 0 ? ' back' : ' forward')
  return across + ' · ' + along
}

// Fill from center out, preferring marks that are clear of other performers.
function newMark(people: Person[]) {
  for (const z of [0, -1.2, 1.2, -2.2, 2.3]) {
    for (const x of [0, -1, 1, -2, 2, -3, 3, -4, 4]) {
      if (people.every(p => Math.hypot(p.x - x, p.z - z) >= 0.75)) return {x,z}
    }
  }
  return {x: 0, z: 0}
}

export function People({ people, setPeople, selected, onSelect }: Props) {
  const active = people.find(p => p.id === selected) ?? people[0]
  const drag = useRef<string | null>(null)

  function add() {
    let number = people.length + 1
    while (people.some(p => p.name === 'Performer ' + number || p.id === 'performer-' + number)) number++
    const person = { id: 'performer-' + number, name: 'Performer ' + number, ...newMark(people) }
    setPeople([...people, person])
    onSelect(person.id)
  }

  function remove(id: string) {
    const remaining = people.filter(p => p.id !== id)
    setPeople(remaining)
    if (active.id === id) onSelect(remaining[0]?.id ?? null)
  }

  function move(id: string, x: number, z: number) {
    setPeople(people.map(person => person.id === id ? {
      ...person,
      x: coordinate(x, -halfWidth, halfWidth),
      z: coordinate(z, back, front),
    } : person))
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    const {left, top, width, height} = event.currentTarget.getBoundingClientRect()
    move(drag.current, ((event.clientX - left) / width * 2 - 1) * halfWidth,
      (event.clientY - top) / height * depth + back)
  }

  function nudge(event: KeyboardEvent, person: Person) {
    const step = event.shiftKey ? 0.5 : 0.1
    const { x, z, id } = person
    switch (event.key) {
      case 'ArrowLeft': move(id, x - step, z); break
      case 'ArrowRight': move(id, x + step, z); break
      case 'ArrowUp': move(id, x, z - step); break
      case 'ArrowDown': move(id, x, z + step); break
      default: return
    }
    event.preventDefault()
    onSelect(id)
  }

  return <section className="people" aria-label="Performer controls">
    <div className="people-heading">
      <h2>Performers <small>{people.length}</small></h2>
      <button disabled={people.length>=100} onClick={add} aria-label="Add performer"><Plus/>Add</button>
    </div>
    {active ? <>
      <div className="blocking">
        <div className="people-orientation">Back curtain</div>
        <div className="people-map" role="group" aria-label="Stage positions"
          onPointerDown={event => {
            if (event.button !== 0 || !event.isPrimary) return
            const handle = (event.target as HTMLElement).closest('button')
            drag.current = handle?.dataset.id ?? active.id
            onSelect(drag.current)
            event.currentTarget.setPointerCapture(event.pointerId)
            if (!handle) point(event)
          }}
          onPointerMove={event => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event)
          }}
          onLostPointerCapture={() => { drag.current = null }}>
          {people.map((person, i) => <button key={person.id} data-id={person.id}
            style={{left:(person.x / halfWidth + 1)*50+'%', top:(person.z - back)/depth*100+'%'}}
            title={person.name + ' · ' + positionText(person)}
            aria-label={'Move ' + person.name}
            aria-pressed={active.id === person.id}
            aria-describedby="people-guide"
            onClick={() => onSelect(person.id)} onKeyDown={event => nudge(event, person)}>
            {i + 1}
          </button>)}
        </div>
        <div className="people-orientation">Audience</div>
      </div>
      <p id="people-guide">Drag a marker or use the arrow keys to move it. Positions are relative to center stage, viewed from the audience.</p>
      <label className="people-name">Performer name
        <input key={active.id} type="text" maxLength={32} value={active.name} placeholder="Enter name"
          onChange={event => setPeople(people.map(p => p.id === active.id ? {...p, name:event.target.value} : p))}
          onBlur={() => setPeople(people.map((p,i) => p.id === active.id
            ? {...p, name:p.name.trim() || 'Performer ' + (i+1)} : p))}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}/>
      </label>
      <ul className="people-list">
        {people.map((person,i) => <li key={person.id}>
          <button aria-pressed={person.id === active.id} onClick={() => onSelect(person.id)}>
            <b>{i + 1}</b>
            <span><strong>{person.name || 'Performer ' + (i+1)}</strong>{positionText(person)}</span>
          </button>
          <button title="Remove performer" aria-label={'Remove ' + person.name} onClick={() => remove(person.id)}>
            <Trash2/>
          </button>
        </li>)}
      </ul>
    </> : <p>Add a performer to place them on stage.</p>}
  </section>
}
