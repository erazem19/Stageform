import type { Person } from './People'
import { initialPeople } from './People'
import { rig } from './fixtures'
import { initialLook, type Look } from './lighting'

export type Scene = {
  look: Look
  blackout: boolean
  people: Person[]
  performer: boolean
  haze: boolean
  workLight: boolean
}
export type Cue = Scene & { id: string, note: string, thumbnail: string }
export type SongData = { cues: Cue[], draft: Scene, note: string, current: string | null }
export type Song = { id: string, title: string, editor: string | null, revision: number }
export type Show = { title: string, songs: Song[], archived: Song[], version: number }
export type Session = { name: string, host: boolean }

export function newSong(): SongData {
  return {
    cues: [], current: null, note: '',
    draft: { look: initialLook(rig), people: initialPeople, blackout: false, performer:true, haze:true, workLight:false },
  }
}

export function sceneOf({look, blackout, people, performer, haze, workLight}: Scene): Scene {
  return { look, blackout, people, performer, haze, workLight }
}

export function loadCue(data: SongData, cue: Cue): SongData {
  return { ...data, current: cue.id, note: cue.note, draft: structuredClone(sceneOf(cue)) }
}

export function isDraft(data: SongData) {
  const cue = data.cues.find(c => c.id === data.current)
  return cue ? data.note !== cue.note || JSON.stringify(data.draft) !== JSON.stringify(sceneOf(cue))
    : data.note !== '' || JSON.stringify(data.draft) !== JSON.stringify(newSong().draft)
}

export function record(data: SongData, thumbnail: string, update: boolean) {
  const cue: Cue = {
    ...structuredClone(data.draft), thumbnail, note:data.note,
    id: update && data.current ? data.current : Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
  }
  const cues = data.cues.slice()
  const index = cues.findIndex(c => c.id === data.current)
  if (index < 0) cues.push(cue)
  else cues.splice(index + Number(!update), Number(update), cue)
  return loadCue({...data,cues}, cue)
}
