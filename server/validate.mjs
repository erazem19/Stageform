import { rig } from '../src/fixtures.ts'

export class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function requireInput(valid, message) {
  if (!valid) throw new RequestError(400, message)
}

export function title(value, maxLength = 150) {
  requireInput(typeof value === 'string' && value.trim() && value.length <= maxLength,
    `Enter a name between 1 and ${maxLength} characters.`)
  return value.trim()
}

function validId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
}

function inRange(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max
}

function checkScene(scene) {
  requireInput(scene && typeof scene.blackout === 'boolean' &&
    typeof scene.performer === 'boolean' && typeof scene.haze === 'boolean' &&
    typeof scene.workLight === 'boolean', 'Missing stage options.')
  requireInput(typeof scene.look === 'object' && scene.look && Object.keys(scene.look).length === rig.length,
    'Include all 18 fixtures.')
  for (const { id } of rig) {
    const light = scene.look[id]
    requireInput(light && inRange(light.intensity, 0, 100) &&
      typeof light.color === 'string' && /^#[0-9a-f]{6}$/i.test(light.color) &&
      inRange(light.pan, 0, 100) && inRange(light.tilt, 0, 100) &&
      inRange(light.zoom, 10, 50), `Check the settings for ${id}.`)
  }
  requireInput(Array.isArray(scene.people) && scene.people.length <= 100, 'Check the performer list.')
  const ids = new Set()
  for (const person of scene.people) {
    // A name can be temporarily blank during autosave while editing it.
    requireInput(person && validId(person.id) && !ids.has(person.id) &&
      typeof person.name === 'string' && person.name.length <= 100 &&
      inRange(person.x, -6, 6) && inRange(person.z, -3, 3), 'Check performer positions and names.')
    ids.add(person.id)
  }
}

export function checkSong(data) {
  requireInput(data && Array.isArray(data.cues), 'Missing song data.')
  checkScene(data.draft)
  const ids = new Set()
  for (const cue of data.cues) {
    requireInput(cue && validId(cue.id) && !ids.has(cue.id), 'Check the step IDs.')
    ids.add(cue.id)
    checkScene(cue)
    requireInput(typeof cue.thumbnail === 'string' && (cue.thumbnail === '' ||
      (cue.thumbnail.length <= 136560 && /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/.test(cue.thumbnail))),
      'Each thumbnail must be a JPEG up to 100 KB.')
  }
  for (const scene of [data, ...data.cues]) {
    requireInput(typeof scene.note === 'string' && scene.note.length <= 5000,
      'Keep each note within 5,000 characters.')
  }
  requireInput(data.current === null || ids.has(data.current), 'The selected step is missing.')
}
