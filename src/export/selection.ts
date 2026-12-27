import type { SongData, Show } from '../show'
import type { ExportSong } from './index'

// Preserve the running order number even for a single song or skipped acts.
export function selection(show:Show, songs:Map<string, SongData>, only?:string) {
  const sheets:ExportSong[] = []
  const skipped:string[] = []
  for (const [i,s] of show.songs.entries()) {
    if (only && s.id!==only) continue
    const song = songs.get(s.id)
    if (!song) throw Error('This song is no longer available. Reopen the running order.')
    if (song.cues.length) sheets.push({title:s.title,number:i+1,cues:song.cues})
    else skipped.push(s.title)
  }
  if (!sheets.length) throw Error('Record a cue before exporting.')
  return {sheets,skipped}
}
