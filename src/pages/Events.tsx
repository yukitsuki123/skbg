import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { useStore, Sev } from '../lib/store'
import { saveText } from '../lib/bridge'
import { Panel, Chip, Tone } from '../components/ui'

const TONE: Record<Sev, Tone> = { INFO: 'info', WARNING: 'warn', ERROR: 'err' }

export default function Events() {
  const events = useStore((s) => s.events)
  const [f, setF] = useState<'ALL' | Sev>('ALL')
  const [q, setQ] = useState('')
  const [saved, setSaved] = useState('')
  const rows = useMemo(() => events.filter((e) => (f === 'ALL' || e.sev === f) && (`${e.src} ${e.msg}`.toLowerCase().includes(q.toLowerCase()))).slice().reverse(), [events, f, q])

  const exportLog = async () => {
    const csv = 'time,source,event,severity\n' + events.map((e) => `${new Date(e.at).toISOString()},${e.src},"${e.msg.replace(/"/g, "'")}",${e.sev}`).join('\n')
    setSaved(await saveText(`events_${Date.now()}.csv`, csv, 'text/csv'))
  }
  return (
    <div className="p-5">
      <Panel title="Events and alerts" right={<div className="flex items-center gap-3">{saved && <span className="text-xs text-steel">Saved: {saved}</span>}<button className="btn" onClick={exportLog}><Download size={16} />Export log</button></div>}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {(['ALL', 'INFO', 'WARNING', 'ERROR'] as const).map((k) => (
            <button key={k} onClick={() => setF(k)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${f === k ? 'border-cream bg-cream text-deep' : 'border-cream/25 text-mist hover:bg-white/5'}`}>{k === 'ALL' ? 'All' : k[0] + k.slice(1).toLowerCase()}</button>
          ))}
          <input className="field ml-auto w-64" placeholder="Search events" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search events" />
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-steel"><tr><th className="w-28 pb-2 font-medium">Time</th><th className="w-32 font-medium">Source</th><th className="font-medium">Event</th><th className="w-28 text-right font-medium">Severity</th></tr></thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className="border-t border-white/[.05]"><td className="py-2 tabular-nums text-mist">{new Date(e.at).toLocaleTimeString([], { hour12: false })}</td><td className="text-mist">{e.src}</td><td>{e.msg}</td><td className="text-right"><Chip tone={TONE[e.sev]}>{e.sev[0] + e.sev.slice(1).toLowerCase()}</Chip></td></tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="py-8 text-center text-sm text-steel">No events match this filter.</p>}
        <p className="mt-3 text-xs text-steel">Events describe the radio link and the data received. They are not flight-safety checks.</p>
      </Panel>
    </div>
  )
}
