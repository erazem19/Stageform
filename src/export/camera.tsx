import { createRoot, extend, useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import * as THREE from 'three'
import { rig, type Family } from '../fixtures'
import type { Scene } from '../show'
import { Stage } from '../Stage'
import Performer from '../Performer'

// A repeatable audience view keeps different cues comparable, regardless of the
// editor's orbit, label visibility, or screen size. All shots are 2:1.
const camera = new THREE.PerspectiveCamera(2 * Math.atan(8.15 / 48) * 180 / Math.PI, 2, 0.1, 100)
camera.position.set(0, 2.1, 24)
camera.lookAt(0, 2.38, 0)
camera.updateMatrixWorld()

export function projectTarget(target: THREE.Vector3) {
  const point = target.clone().project(camera)
  return { u: (point.x + 1) / 2, v: (1 - point.y) / 2 }
}

export function isolate(scene: Scene, family?: Family) {
  if (!family) return scene.look
  const look = { ...scene.look }
  for (const fixture of rig) {
    if (fixture.family !== family) look[fixture.id] = { ...look[fixture.id], intensity: 0 }
  }
  return look
}

// This effect runs after React has committed the new settings AND figure meshes.
// Reading the canvas immediately after root.render() could capture the last cue.
function Exposure({ width, resolve, reject }: {
  width: number
  resolve: (value: string) => void
  reject: (error: unknown) => void
}) {
  const { gl, scene } = useThree()
  useLayoutEffect(() => {
    try {
      if (gl.getContext().isContextLost()) throw new Error('The preview lost its WebGL context.')
      gl.setSize(width, width / 2, false)
      gl.render(scene, camera)
      const jpg = gl.domElement.toDataURL('image/jpeg', width <= 400 ? 0.78 : 0.91)
      if (!jpg.startsWith('data:image/jpeg;base64,')) throw new Error('Unable to capture the stage.')
      resolve(jpg)
    } catch (error) {
      reject(error)
    }
  }, [gl, scene, width, resolve, reject])
  return null
}

async function createStudio() {
  // Exports can be requested before the interactive Canvas mounts.
  extend({
    Color: THREE.Color, Group: THREE.Group, Mesh: THREE.Mesh,
    MeshBasicMaterial: THREE.MeshBasicMaterial, MeshStandardMaterial: THREE.MeshStandardMaterial,
    ShaderMaterial: THREE.ShaderMaterial, CylinderGeometry: THREE.CylinderGeometry,
    PlaneGeometry: THREE.PlaneGeometry, BoxGeometry: THREE.BoxGeometry, CircleGeometry: THREE.CircleGeometry,
    SpotLight: THREE.SpotLight, HemisphereLight: THREE.HemisphereLight,
    DirectionalLight: THREE.DirectionalLight, PointLight: THREE.PointLight,
  })
  const canvas = document.createElement('canvas')
  const root = createRoot(canvas)
  try {
    await root.configure({
      gl: { antialias: true, alpha: false },
      camera, frameloop: 'never', dpr: 1,
      size: { width: 320, height: 160, top: 0, left: 0 },
    })
  } catch (error) {
    root.unmount()
    throw error
  }
  return root
}

let studio: Awaited<ReturnType<typeof createStudio>> | undefined
let closeTimer: number
let queue = Promise.resolve()

// Serialize thumbnail and handoff requests. A batch reuses one WebGL context,
// one curtain mesh and one plank texture, then releases the root when idle.
export function photograph(scene: Scene, width: number, family?: Family): Promise<string> {
  const job = queue.then(async () => {
    window.clearTimeout(closeTimer)
    studio ??= await createStudio()
    const root = studio
    try {
      return await new Promise<string>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('Stage capture timed out.')), 30000)
        const done = (jpg: string) => {
          window.clearTimeout(timer)
          resolve(jpg)
        }
        const fail = (error: unknown) => {
          window.clearTimeout(timer)
          reject(error)
        }
        root.render(<>
          <color attach="background" args={['#171d29']} />
          <Stage look={isolate(scene, family)} haze={scene.haze} selected={null}
            blackout={scene.blackout} workLight={!family && scene.workLight} />
          {scene.performer && scene.people.map(p =>
            <group key={p.id} position={[p.x,0,p.z]}><Performer/></group>)}
          <Exposure width={width} resolve={done} reject={fail} />
        </>)
      })
    } catch (error) {
      root.unmount()
      studio = undefined
      throw error
    } finally {
      closeTimer = window.setTimeout(() => {
        studio?.unmount()
        studio = undefined
      }, 20000)
    }
  })
  queue = job.then(() => {}, () => {})
  return job
}

export function thumbnail(scene: Scene) {
  return photograph(scene, 320)
}
