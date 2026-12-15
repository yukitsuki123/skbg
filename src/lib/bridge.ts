// Thin wrapper around the Tauri side. In a plain browser (npm run dev) USB is
// unavailable and only the simulator works.
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

export type PortInfo = { name: string; kind: string }
export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export async function listPorts(): Promise<PortInfo[]> {
  return isTauri() ? invoke<PortInfo[]>('list_ports') : []
}
export const connectPort = (port: string, baud: number) => invoke<void>('connect', { port, baud })
export const disconnectPort = () => (isTauri() ? invoke<void>('disconnect') : Promise.resolve())

export async function saveText(filename: string, content: string, mime = 'text/plain'): Promise<string> {
  if (isTauri()) return invoke<string>('save_text', { filename, content })
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
  return 'Downloads folder'
}

export async function subscribe(onLine: (l: string) => void, onError: (m: string) => void) {
  if (!isTauri()) return
  await listen<string>('serial-line', (e) => onLine(e.payload))
  await listen<string>('serial-error', (e) => onError(e.payload))
}
