import { useState } from 'react'
import { Circle, Square, Pause, Play, FileDown, Braces } from 'lucide-react'
import { useStore, getCsv, getJson, recBytes } from '../lib/store'
import { saveText } from '../lib/bridge'
import { Panel, KV, Chip } from '../components/ui'

const fmtDur = (ms: number) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }

export default function Logger() {
  const { rec, paused, mode, now, fake, st } = useStore()
  const errors = st.SUS.errors + st.BOO.errors
  const { recStart, recStop, setPaused } = useStore.getState()
  const [msg, setMsg] = useState('')
  const dur = rec.startedAt ? (rec.endedAt ?? now) - rec.startedAt : 0
  const save = async (ext: 'csv' | 'json') => {
    const body = ext === 'csv' ? getCsv() : getJson()
    try { setMsg(`Saved to ${await saveText(`${rec.name || 'session'}.${ext}`, body, ext === 'csv' ? 'text/csv' : 'application/json')}`) }
    catch (e) { setMsg(`Save failed: ${e}`); useStore.getState().addEvent('ERROR', 'Logger', `Data logging failed: ${e}`) }
  }
  const stop = async () => { recStop(); await save('csv') }
  const hasRows = rec.startedAt != null

  return (
    <div className="grid grid-cols-12 gap-4 p-5">
      <Panel className="col-span-12 lg:col-span-5" title="Recording" right={rec.on ? <Chip tone="err" dot>Recording</Chip> : <Chip>Stopped</Chip>}>
        <div className="grid grid-cols-2 gap-3">
          <button className="btn btn-primary" disabled={rec.on || mode === 'IDLE'} onClick={recStart}><Circle size={16} />Start recording</button>
          <button className="btn btn-danger" disabled={!rec.on} onClick={stop}><Square size={16} />Stop and save</button>
          <button className="btn" onClick={() => setPaused(!paused)}>{paused ? <Play size={16} /> : <Pause size={16} />}{paused ? 'Resume display' : 'Pause display'}</button>
          <span />
          <button className="btn" disabled={!hasRows} onClick={() => save('csv')}><FileDown size={16} />Export CSV</button>
          <button className="btn" disabled={!hasRows} onClick={() => save('json')}><Braces size={16} />Export JSON</button>
        </div>
        <p className="mt-3 text-xs text-steel">Pausing the display never stops acquisition or recording. {mode === 'IDLE' && 'Connect a receiver or start the simulation to record.'}</p>
        {msg && <p className="mt-2 break-all text-xs text-lit">{msg}</p>}
      </Panel>
      <Panel className="col-span-12 lg:col-span-7" title="Session">
        <KV k="Name" v={rec.name || '—'} />
        <KV k="Data source" v={!hasRows ? '—' : fake ? 'Simulated (rows are marked SIM)' : 'Real receiver'} tone={fake ? 'warn' : undefined} />
        <KV k="Started" v={rec.startedAt ? new Date(rec.startedAt).toLocaleString() : '—'} />
        <KV k="Ended" v={rec.endedAt ? new Date(rec.endedAt).toLocaleString() : rec.on ? 'Recording…' : '—'} />
        <KV k="Duration" v={hasRows ? fmtDur(dur) : '—'} />
        <KV k="Rows recorded" v={hasRows ? rec.count : '—'} />
        <KV k="Invalid packets (app total)" v={errors} />
        <KV k="File size" v={hasRows ? `${(recBytes() / 1024).toFixed(1)} KB` : '—'} />
        <p className="mt-3 text-xs text-steel">Files go to Documents/RocketGS. One CSV row per valid TEL frame, tagged with its stage, sequence number and emitter time, plus the latest GPS, IMU and power values.</p>
      </Panel>
    </div>
  )
}
