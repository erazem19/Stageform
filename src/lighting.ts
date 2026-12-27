import { Color, MathUtils, Vector3 } from 'three'
import type { Fixture } from './fixtures'

export type Setting = {
  intensity: number
  color: string
  zoom: number
  pan: number
  tilt: number
}
export type Look = Record<string, Setting>

// The upper half of the pad maps to the curtain, the lower half to the deck.
// Both meet at the curtain hem, so dragging through the midpoint is continuous.
const back = -2.83
const edge = 3
const halfWidth = 5.85
const height = 4.6

export function padTarget(pan: number, tilt: number) {
  const x = (pan / 50 - 1) * halfWidth
  const y = Math.max(0, 1 - tilt / 50) * height
  const z = back + Math.max(0, tilt / 50 - 1) * (edge - back)
  return new Vector3(x, y, z)
}

export function initialLook(rig: Fixture[]): Look {
  const look: Look = {}
  for (const { id, family, aim } of rig) {
    const number = Number(id.slice(1))
    const wash = family === 'wash'
    const par = family === 'par'
    const curtain = aim.z < -2
    const intensity = wash ? 86 : par ? 64 : aim.z > 3 ? 0 : curtain ? 15 : number <= 6 ? 36 : 28
    const color = wash ? '#ac79ff' : par ? '#40caff' : '#ffc47d'
    const zoom = wash ? 25 : par ? 40 : number <= 6 ? 28 : curtain ? 42 : 34
    look[id] = {
      intensity, color, zoom,
      pan: Math.round(50 + aim.x / halfWidth * 50),
      tilt: Math.round(50 - aim.y / height * 50),
    }
  }
  return look
}

export function updateLight(look: Look, id: string, patch: Partial<Setting>): Look {
  return { ...look, [id]: { ...look[id], ...patch } }
}

export function lightModel(fixture: Fixture, setting: Setting, blackout: boolean) {
  const wash = fixture.family === 'wash'
  const pivot = fixture.mount.clone()
  pivot.y -= wash ? 0.5 : 0.35
  const target = wash ? padTarget(setting.pan, setting.tilt) : fixture.aim
  const direction = target.clone().sub(pivot).normalize()
  const yaw = Math.atan2(direction.x, direction.z)
  const pitch = Math.atan2(-direction.y, Math.hypot(direction.x, direction.z))
  const angle = MathUtils.degToRad(setting.zoom / 2)
  const level = blackout ? 0 : setting.intensity / 100
  // Artist-tuned gains compensate for the dark cloth and wood in the model.
  const gain = wash ? 23 : fixture.family === 'par' ? 13 : target.y > 0 ? 26 : 9
  const light = new Color(setting.color)
  const color = light.clone().multiplyScalar(level)
  const length = pivot.distanceTo(target)
  return {
    pivot, target, yaw, pitch, angle, length,
    power: gain * level,
    color: light, lens: color.clone().multiplyScalar(3),
    haze: color.multiplyScalar(wash ? 0.38 : 0.21),
    radius: Math.tan(angle) * length,
  }
}
export type LightModel = ReturnType<typeof lightModel>
