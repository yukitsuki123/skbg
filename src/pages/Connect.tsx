import { useEffect, useState } from 'react'
import { RefreshCw, Usb, Unplug, Play, Square, RotateCcw } from 'lucide-react'
import { useStore } from '../lib/store'
import { listPorts, isTauri, PortInfo } from '../lib/bridge'
import { connectUsb, disconnectUsb, startSim, stopSimulation } from '../lib/controller'
import { SCENARIOS, Scenario } from '../lib/sim'
import { Panel, Chip, KV } from '../components/ui'

export default function Connect() {
  const mode = useStore((s) => s.mode)
  const [ports, setPorts] = useState<PortInfo[]>([])
  const [port, setPort] = useState('')
  const [baud, setBaud] = useState(115200)
  const [err, setErr] = useState('')
  const [scn, setScn] = useState<Scenario>('FLIGHT')
  const [speed, setSpeed] = useState(1)
  const tauri = isTauri()

  const refresh = async () => { try { const p = await listPorts(); setPorts(p); if (p.length && !p.find((x) => x.name === port)) setPort(p[0].name) } catch (e) { setErr(String(e)) } }
  useEffect(() => { refresh() }, [])

  const connect = async () => { setErr(''); try { await connectUsb(port, baud) } catch (e) { setErr(String(e)); useStore.getState().addEvent('ERROR', 'USB', `USB connection failed: ${e}`) } }

  return (
    <div className="grid grid-cols-12 gap-4 p-5">
      <Panel className="col-span-12 lg:col-span-6" title="USB receiver" icon={Usb} right={mode === 'LIVE' ? <Chip tone="ok" dot>Connected</Chip> : <Chip>Not connected</Chip>}>
        {!tauri && <p className="mb-3 rounded-lg border border-warn/30 bg-warn/10 p-3 text-sm text-warn">Running in a browser: USB is only available in the desktop app. The simulator works everywhere.</p>}
        <label className="hint">Port</label>
        <div className="mb-3 mt-1 flex gap-2">
          <select className="field flex-1" value={port} onChange={(e) => setPort(e.target.value)} disabled={mode === 'LIVE'}>
            {!ports.length && <option value="">No port found</option>}
            {ports.map((p) => <option key={p.name} value={p.name}>{p.name} — {p.kind}</option>)}
          </select>
          <button className="btn" onClick={refresh} aria-label="Refresh ports"><RefreshCw size={16} />Refresh</button>
        </div>
        <div className="grid grid-cols-4 gap-3">
          <div><label className="hint">Baud rate</label>
            <select className="field mt-1 w-full" value={baud} onChange={(e) => setBaud(Number(e.target.value))} disabled={mode === 'LIVE'}>{[9600, 57600, 115200, 230400, 460800, 921600].map((b) => <option key={b}>{b}</option>)}</select></div>
          <div><label className="hint">Data bits</label><div className="field mt-1 text-steel">8</div></div>
          <div><label className="hint">Parity</label><div className="field mt-1 text-steel">None</div></div>
          <div><label className="hint">Stop bits</label><div className="field mt-1 text-steel">1</div></div>
        </div>
        <div className="mt-4 flex gap-3">
          <button className="btn btn-primary" disabled={!tauri || !port || mode === 'LIVE'} onClick={connect}><Usb size={16} />Connect</button>
          <button className="btn btn-danger" disabled={mode !== 'LIVE'} onClick={disconnectUsb}><Unplug size={16} />Disconnect</button>
        </div>
        {err && <p className="mt-3 text-sm text-err">{err}</p>}
        <p className="mt-3 text-xs text-steel">Receive only. The app never sends anything to the ESP32.</p>
      </Panel>

      <Panel className="col-span-12 lg:col-span-6" title="Built-in simulator" right={mode === 'SIM' ? <Chip tone="warn" dot>Running</Chip> : <Chip>Stopped</Chip>}>
        <div className="grid grid-cols-2 gap-2">
          {SCENARIOS.map((s) => (
            <button key={s.id} onClick={() => setScn(s.id)} className={`rounded-xl border p-3 text-left transition-colors ${scn === s.id ? 'border-lit bg-lit/10' : 'border-cream/15 hover:bg-white/[.04]'}`}>
              <div className="text-sm font-semibold">{s.name}</div><div className="mt-0.5 text-xs text-mist">{s.desc}</div>
            </button>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2">
          <span className="hint mr-1">Speed</span>
          {[1, 2, 4].map((x) => <button key={x} onClick={() => setSpeed(x)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${speed === x ? 'border-cream bg-cream text-deep' : 'border-cream/25 text-mist'}`}>{x}×</button>)}
        </div>
        <div className="mt-4 flex gap-3">
          <button className="btn btn-primary" disabled={mode === 'SIM'} onClick={() => startSim(scn, speed)}><Play size={16} />Start simulation</button>
          <button className="btn btn-danger" disabled={mode !== 'SIM'} onClick={stopSimulation}><Square size={16} />Stop</button>
          <button className="btn" onClick={() => useStore.getState().resetSession()}><RotateCcw size={16} />Reset data</button>
        </div>
        <div className="mt-4"><KV k="Source" v="Same text lines as the ESP32 firmware" /><KV k="Recording" v="Rows are marked SIM, never as real" /></div>
      </Panel>
    </div>
  )
}
