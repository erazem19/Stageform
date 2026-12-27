/// <reference types="vite/client" />
import regular from '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf?url'
import bold from '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf?url'
import { jsPDF } from 'jspdf'
import { drawPages } from './pages'
import type { Cue } from '../show'
import { photograph } from './camera'

export { thumbnail } from './camera'
export type ExportSong = { title: string, cues: Cue[], number?: number }

// Embed a subset of Inter so names and notes keep their diacritics on other PCs.
async function loadFont(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not load the PDF font. Check your connection.')
  const bytes = new Uint8Array(await response.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(binary)
}

function installFont(pdf: jsPDF, data: string, style: string) {
  const filename = 'Inter-' + style + '.ttf'
  pdf.addFileToVFS(filename, data)
  pdf.addFont(filename, 'Inter', style)
}

export async function exportPDF(title: string, songs: ExportSong[], progress: (text: string) => void) {
  progress('Preparing the lighting sheets…')
  const [normal, heavy] = await Promise.all([loadFont(regular), loadFont(bold)])
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true, putOnlyUsedFonts: true })
  installFont(pdf, normal, 'normal')
  installFont(pdf, heavy, 'bold')
  pdf.setProperties({ title, subject:'Lighting cue sheets', creator:'Stageform' })
  await drawPages(pdf, title, songs, progress, photograph)
  progress('Saving PDF…')
  const filename = title.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim().slice(0, 100)
  await pdf.save((filename || 'Stageform') + ' - lighting.pdf', { returnPromise: true })
}
