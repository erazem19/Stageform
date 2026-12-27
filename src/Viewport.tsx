import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject, type CSSProperties } from 'react'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Vector3, PerspectiveCamera } from 'three'
import { Stage, type LightingProps } from './Stage'
import { rig, families, frontBar, stageBar, type Family } from './fixtures'

import Performer from './Performer'
import type { Person } from './People'

export type View = 'Perspective' | 'Front' | 'Top'
export type CameraActions = {
  view: (name: View) => void
  zoom: (factor: number) => void
}

type Props = LightingProps & {
  actions: RefObject<CameraActions | null>
  onOrbit: () => void
  selected: string | null
  onSelect: (id: string | null) => void
  people: Person[]
  editing: boolean
  activePerson?: string
  pickPerson: (id: string) => void
  labels: boolean
  hidden: Family[]
  grid: boolean
}

function Navigation({ actions, onOrbit, layer, people }: Pick<Props, 'actions' | 'onOrbit'> & {
  layer: RefObject<HTMLDivElement | null>
  people: Person[]
}) {
  const { camera, gl, size, invalidate } = useThree()
  // The label layer is HTML. Changes to its visibility also need a projection
  // pass when the scene itself is stationary and rendered on demand.
  useLayoutEffect(() => { invalidate() })

  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    const controls = new OrbitControls(camera, gl.domElement)
    controls.maxPolarAngle = Math.PI / 2
    controls.minDistance = 5
    controls.maxDistance = 70
    controls.addEventListener('change', () => invalidate())
    const orbit = () => onOrbit()
    gl.domElement.addEventListener('pointermove', orbitWhileDragging)
    function orbitWhileDragging(event: PointerEvent) {
      if (event.buttons === 1) orbit()
    }
    actions.current = {
      view(name) {
        const top = name === 'Top'
        const center = new Vector3(name === 'Perspective' ? -0.5 : 0, top ? 0 : 2.15, top ? 1.65 : 0.9)
        const offset = name === 'Perspective' ? new Vector3(0.28, 0.52, 1)
          : top ? new Vector3(0,1,0.001) : new Vector3(0,0,1)
        controls.target.copy(center)
        camera.position.copy(offset.setLength(24)).add(center)
        controls.update()
        invalidate()
      },
      zoom(factor) {
        camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
        controls.update()
      },
    }
    actions.current.view('Perspective')
    return () => {
      controls.dispose()
      gl.domElement.removeEventListener('pointermove', orbitWhileDragging)
      actions.current = null
    }
  }, [camera, gl, invalidate, actions, onOrbit])

  useLayoutEffect(() => {
    if (camera instanceof PerspectiveCamera) {
      const span = Math.max(13.45, 17.45 / (size.width / size.height))
      camera.fov = 2 * Math.atan(span / 48) * 180 / Math.PI
      camera.updateProjectionMatrix()
      invalidate()
    }
  }, [size, camera, invalidate])

  // Keep the text at screen scale and stagger crowded labels away from the bar.
  useFrame(() => {
    if (!layer.current) return
    camera.updateMatrixWorld()
    const occupied: {x: number, y: number, width: number}[] = []
    const anchors = [...rig, ...people.map(p => ({mount:new Vector3(p.x,0,p.z), family:'person'}))]
    anchors.forEach(({ mount, family }, i) => {
      const label = layer.current!.children[i] as HTMLElement
      const p = mount.clone().project(camera)
      const x = (1 + p.x) * size.width / 2
      const y = (1 - p.y) * size.height / 2
      label.hidden = Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || Math.abs(p.z) > 1 || label.dataset.visible === 'false'
      if (label.hidden) return
      const width = label.offsetWidth
      const audience = mount.z === frontBar.z
      const lookingDown = camera.position.y > stageBar.y
      const direction = family === 'person' ? 1 : audience === lookingDown ? 1 : -1
      const left = Math.min(size.width - width/2 - 4, Math.max(width/2 + 4, x))
      const topView = camera.position.y > 18
      const compact = size.width < 600
      const row = family === 'halogen' || family === 'person' ? 0 : 1
      const distance = family === 'person' ? 21 : topView || compact ? 28 : 52
      let offset = direction * ((direction < 0 ? 32 : distance) + row * (compact ? 24 : 32))
      const overlaps = () => occupied.some(other =>
        Math.abs(left - other.x) < (width + other.width)/2 + 4 && Math.abs(y + offset - other.y) < 28)
      while (overlaps()) offset += direction * 29
      occupied.push({x:left, y:y+offset, width})
      label.style.transform = `translate(${left}px,${y+offset}px) translate(-50%,-50%)`
      const line = label.firstElementChild as HTMLElement
      line.style.height = Math.hypot(offset,x-left) + 'px'
      line.style.transform = `rotate(${Math.atan2(left-x,-offset)}rad)`
    })
  })
  return null
}

function Ground({ grid }: { grid: boolean }) {
  return <mesh position-y={-1.153} rotation-x={-Math.PI/2}>
    <planeGeometry args={[180,180]} />
    <shaderMaterial transparent depthWrite={false}
      uniforms={{ grid: { value: grid } }}
      vertexShader={`
        varying vec2 world;
        void main() {
          world = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }
      `}
      fragmentShader={`
        varying vec2 world;
        uniform bool grid;
        void main() {
          vec2 spacing = abs(fract(world - 0.5) - 0.5) / fwidth(world);
          float line = 1. - smoothstep(0., 1., min(spacing.x, spacing.y));
          float shadow = length(max(abs(world) - vec2(5.85, 2.85), 0.));
          float fade = 1. - smoothstep(4., 16., length(world));
          vec4 floorColor = vec4(.53, .59, .7, grid ? fade * line * .24 : 0.);
          float darkness = .85 * (1. - smoothstep(0.,1.5,shadow));
          gl_FragColor = vec4(floorColor.rgb * (1.-darkness), max(darkness, floorColor.a));
        }
      `} />
  </mesh>
}

export default function Viewport(props: Props) {
  const layer = useRef<HTMLDivElement>(null)
  return <>
    <Canvas frameloop="demand" dpr={[1, 2]} gl={{ antialias: true, alpha: true }}
      fallback={<p>Enable WebGL to view the 3D stage.</p>}
      onPointerMissed={() => props.onSelect(null)}>
      <Navigation people={props.people} actions={props.actions} onOrbit={props.onOrbit} layer={layer} />
      <Ground grid={props.grid} />
      <Stage selected={props.selected} look={props.look}
        blackout={props.blackout} haze={props.haze} workLight={props.workLight} />
      {props.people.map(p => <group key={p.id} position={[p.x,0,p.z]}>
        <Performer/>
        {props.editing && props.activePerson === p.id && <mesh rotation-x={-Math.PI/2} position-y={0.01}>
          <ringGeometry args={[0.38,0.42,48]}/>
          <meshBasicMaterial color="#60e2c3"/>
        </mesh>}
      </group>)}
    </Canvas>
    <div ref={layer} className="labels">
      {rig.map(({id, family}) => (
        <button key={id} className="marker" style={{'--color': families[family].color, '--tint': families[family].tint} as CSSProperties}
          aria-pressed={props.selected === id}
          data-visible={(props.labels && !props.hidden.includes(family)) || props.selected === id}
          onClick={() => props.onSelect(id)}>
          <span />{id}
        </button>
      ))}
      {props.people.map((p,i) =>
        <button key={p.id} className="marker name-tag"
          aria-pressed={props.editing && props.activePerson === p.id}
          data-visible={props.editing || props.people.length > 1 || p.name !== 'Performer 1'}
          onClick={() => props.pickPerson(p.id)}>
          <span/>{p.name || 'Performer ' + (i+1)}
        </button>)}
    </div>
  </>
}
