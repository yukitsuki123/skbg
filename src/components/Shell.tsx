import { Gauge, Activity, Box, RadioTower, Bell, Database, Usb, Pause } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { Chip, LogoSlot, Tone } from './ui'
import { STAGES, STAGE_NAME } from '../lib/parser'

export type PageId = 'dashboard' | 'telemetry' | 'trajectory' | 'link' | 'events' | 'logger' | 'connect'
export const NAV: { id: PageId; label: string; icon: typeof Gauge }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: Gauge },
  { id: 'telemetry', label: 'Telemetry', icon: Activity },
  { id: 'trajectory', label: 'Trajectory', icon: Box },
  { id: 'link', label: 'Link', icon: RadioTower },
  { id: 'events', label: 'Events', icon: Bell },
  { id: 'logger', label: 'Logger', icon: Database },
  { id: 'connect', label: 'Connect', icon: Usb },
]

export function Sidebar({ page, go }: { page: PageId; go: (p: PageId) => void }) {
  const unread = useStore((s) => s.events.filter((e) => e.sev === 'ERROR').length)
  return (
    <nav className="flex w-[88px] shrink-0 flex-col items-center gap-1 border-r border-white/[.06] bg-deep/60 py-4" aria-label="Pages">
      <div className="mb-3"><LogoSlot /></div>
      {NAV.map(({ id, label, icon: Icon }) => {
        const on = page === id
        return (
          <button key={id} onClick={() => go(id)} aria-current={on ? 'page' : undefined}
            className={`group relative flex w-[72px] flex-col items-center gap-1.5 rounded-xl py-2.5 text-[12px] font-medium transition-colors ${on ? 'bg-white/[.06] text-white' : 'text-mist hover:bg-white/[.03] hover:text-white'}`}>
            {on && <i className="absolute -left-[8px] top-3 h-7 w-[3px] rounded-r bg-signal" />}
            <Icon size={24} strokeWidth={1.5} className={on ? 'text-cream' : ''} />
            {label}
            {id === 'events' && unread > 0 && <b className="absolute right-2 top-1.5 rounded-full bg-err px-1.5 text-[10px] text-deep">{unread > 99 ? '99+' : unread}</b>}
          </button>
        )
      })}
    </nav>
  )
}

const LINK: Record<string, { text: string; tone: Tone }> = {
  DISCONNECTED: { text: 'no link', tone: 'mute' },
  WAITING: { text: 'waiting', tone: 'warn' },
  ACTIVE: { text: 'live', tone: 'ok' },
  STALE: { text: 'stale', tone: 'warn' },
}

export function StageSwitch() {
  const stage = useStore((s) => s.stage)
  return (
    <div className="flex rounded-lg border border-cream/20 p-0.5" role="group" aria-label="Stage shown on the pages">
      {STAGES.map((k) => (
        <button key={k} onClick={() => useStore.getState().setStage(k)} aria-pressed={stage === k}
          className={`rounded-md px-3 py-1 text-sm font-semibold transition-colors ${stage === k ? 'bg-cream text-deep' : 'text-mist hover:text-white'}`}>
          {STAGE_NAME[k]}
        </button>
      ))}
    </div>
  )
}

export function Header() {
  const mode = useStore((s) => s.mode)
  const port = useStore((s) => s.port)
  const paused = useStore((s) => s.paused)
  const rec = useStore((s) => s.rec.on)
  const t0 = useStore((s) => s.t0)
  const now = useStore((s) => s.now)
  const sus = useStore((s) => s.st.SUS.link)
  const boo = useStore((s) => s.st.BOO.link)
  const [clock, setClock] = useState(new Date())
  useEffect(() => { const i = setInterval(() => setClock(new Date()), 1000); return () => clearInterval(i) }, [])
  const met = mode === 'IDLE' ? null : Math.max(0, Math.floor((now - t0) / 1000))
  const mm = met == null ? '--:--' : `${String(Math.floor(met / 60)).padStart(2, '0')}:${String(met % 60).padStart(2, '0')}`
  const links = { SUS: sus, BOO: boo }

  return (
    <header className="relative flex h-[68px] shrink-0 items-center justify-between gap-4 border-b border-white/[.06] px-6">
      <div className="flex min-w-0 items-baseline gap-4">
        <h1 className="title text-[34px] leading-none tracking-wide text-white">SKYBRIDGE</h1>
        <span className="truncate text-sm text-mist">CIAA Rocketry 2026 — Rocket Telemetry Ground Station</span>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {rec && <Chip tone="err" dot>Recording</Chip>}
        {paused && <Chip tone="info"><Pause size={12} /> Display paused</Chip>}
        <Chip tone={mode === 'SIM' ? 'warn' : mode === 'LIVE' ? 'info' : 'mute'}>{mode === 'LIVE' ? `Live · ${port}` : mode === 'SIM' ? 'Simulation' : 'Idle'}</Chip>
        {STAGES.map((k) => <Chip key={k} tone={LINK[links[k]].tone} dot>{STAGE_NAME[k]} {LINK[links[k]].text}</Chip>)}
        <StageSwitch />
        <div className="text-right leading-none">
          <div className="num text-[26px]">{mm}</div>
          <div className="mt-1 text-[11px] text-steel">session time</div>
        </div>
        <div className="text-right leading-none">
          <div className="num text-[26px]">{clock.toLocaleTimeString([], { hour12: false })}</div>
          <div className="mt-1 text-[11px] text-steel">{clock.toLocaleDateString()}</div>
        </div>
      </div>
    </header>
  )
}

export function FakeBanner() {
  const mode = useStore((s) => s.mode)
  const fake = useStore((s) => s.fake)
  if (mode === 'IDLE' || !fake) return null
  return (
    <div className="flex h-8 shrink-0 items-center justify-center bg-warn/90 text-[13px] font-semibold text-deep">
      Simulation mode — fake data, not a real measurement {mode === 'LIVE' && '(ESP32 simulator firmware)'}
    </div>
  )
}
