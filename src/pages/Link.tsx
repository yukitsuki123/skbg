import { useMemo, useState } from 'react'
import { useStore, useSD, lastOf } from '../lib/store'
import { STAGES, STAGE_NAME, Stage } from '../lib/parser'
import { hs } from '../lib/health'
import { airtime } from '../lib/lora'
import { STAGE_COLOR } from '../lib/theme'
import { Chart, pts } from '../components/Chart'
import { Panel, KV, Chip, SectionTitle, Tone } from '../components/ui'

const tone = (s: string): Tone => (s === 'ONLINE' ? 'ok' : s === 'DATA STALE' ? 'warn' : 'mute')
const lab = (s: string) => (s === 'ONLINE' ? 'Online' : s === 'DATA STALE' ? 'Data stale' : 'Waiting data')

function Airtime() {
  const [sf, setSf] = useState(7), [bw, setBw] = useState(125), [cr, setCr] = useState(1), [pl, setPl] = useState(64), [crc, setCrc] = useState(true), [hz, setHz] = useState(5)
  const r = useMemo(() => airtime(sf, bw, cr, pl, crc), [sf, bw, cr, pl, crc])
  const occ = (r.ms / 1000) * hz * 2 * 100 // two stages sharing one channel
  const sel = 'field w-full'
  return (
    <Panel className="col-span-12 lg:col-span-7" title="LoRa airtime calculator" right={<button className="btn !py-1 text-xs" onClick={() => { setSf(10); setBw(125); setCr(2); setPl(10); setCrc(false) }}>Semtech example (SF10, 125 kHz)</button>}>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        <label className="hint">Spreading factor<select className={sel} value={sf} onChange={(e) => setSf(+e.target.value)}>{[6, 7, 8, 9, 10, 11, 12].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="hint">Bandwidth kHz<select className={sel} value={bw} onChange={(e) => setBw(+e.target.value)}>{[7.8, 10.4, 15.6, 20.8, 31.25, 41.7, 62.5, 125, 250, 500].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="hint">Coding rate<select className={sel} value={cr} onChange={(e) => setCr(+e.target.value)}>{[1, 2, 3, 4].map((x) => <option key={x} value={x}>4/{x + 4}</option>)}</select></label>
        <label className="hint">Frame bytes<input className={sel} type="number" min={1} max={255} value={pl} onChange={(e) => setPl(Math.max(1, Math.min(255, +e.target.value || 1)))} /></label>
        <label className="hint">Frames/s per stage<input className={sel} type="number" min={0.1} step={0.5} value={hz} onChange={(e) => setHz(Math.max(0.1, +e.target.value || 0.1))} /></label>
        <label className="hint flex flex-col justify-end gap-2"><span>CRC</span><input type="checkbox" className="h-5 w-5 accent-[#1E48FF]" checked={crc} onChange={(e) => setCrc(e.target.checked)} /></label>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-4">
        <div><div className="hint">Time on air</div><div className="num text-[40px]">{r.ms.toFixed(1)}<span className="ml-1 text-sm font-medium text-mist">ms</span></div></div>
        <div><div className="hint">Sensitivity (est.)</div><div className="num text-[40px]">{r.sens.toFixed(0)}<span className="ml-1 text-sm font-medium text-mist">dBm</span></div></div>
        <div><div className="hint">Channel use, both stages</div><div className={`num text-[40px] ${occ > 100 ? 'text-err' : occ > 50 ? 'text-warn' : ''}`}>{occ.toFixed(0)}<span className="ml-1 text-sm font-medium text-mist">%</span></div></div>
      </div>
      <p className="mt-3 text-xs text-steel">
        {occ > 100 ? 'The two stages cannot fit on one channel at this rate: use time slots, a lower rate, shorter frames, or separate channels. ' : ''}
        Shorter frames and lower spreading factors cut the time on air. Final values must come from link tests and the local radio rules.
      </p>
    </Panel>
  )
}

export default function Link() {
  const stage = useStore((s) => s.stage)
  const now = useStore((s) => s.now)
  const bad = useStore((s) => s.badLines)
  const d = useSD(), sus = useSD('SUS'), boo = useSD('BOO')
  const t = lastOf(d.tel)
  const total = d.packets + d.seq.lost
  const by = { SUS: sus, BOO: boo }
  const sensors: [string, (x: Stage) => string, string][] = [
    ['GY-63 (MS5611)', (k) => hs(by[k].last.TEL, now), 'TEL'], ['BNO055', (k) => hs(by[k].last.IMU, now), 'IMU'], ['ADXL345', (k) => hs(by[k].last.ACC, now), 'ACC'],
    ['GY-271', (k) => hs(by[k].last.MAG, now), 'MAG'], ['GPS', (k) => hs(by[k].last.GPS, now), 'GPS'], ['INA3221', (k) => hs(by[k].last.PWR, now), 'PWR'],
  ]
  return (
    <div className="grid grid-cols-12 gap-4 p-5">
      <Panel className="col-span-12 lg:col-span-4" title={`LoRa monitoring — ${STAGE_NAME[stage]}`}>
        <KV k="Frequency" v="433 MHz" /><KV k="SF / BW / CR" v="To confirm" tone="warn" /><KV k="Frame integrity" v="CRC on frame" />
        <KV k="RSSI" v={t ? `${t.rssi.toFixed(1)} dBm` : '—'} /><KV k="SNR" v={t ? `${t.snr.toFixed(2)} dB` : '—'} />
        <KV k="Received frames" v={d.packets} />
        <KV k="Lost (sequence gaps)" v={d.seq.lost} tone={d.seq.lost ? 'warn' : undefined} />
        <KV k="Duplicates / reordered" v={`${d.seq.dup} / ${d.seq.ooo}`} />
        <KV k="CRC errors / invalid" v={d.errors} tone={d.errors ? 'warn' : undefined} />
        <KV k="Delivery ratio" v={total ? `${((d.packets / total) * 100).toFixed(1)} %` : '—'} />
        <KV k="Reception rate" v={`${d.rate.toFixed(1)} frames/s`} />
        <KV k="Emitter clock" v={d.lastTms == null ? '—' : `${(d.lastTms / 1000).toFixed(1)} s`} />
        {bad > 0 && <KV k="Unattributed bad lines" v={bad} tone="warn" />}
        <p className="mt-3 text-xs text-steel">Each stage is judged on its own silence. A quiet stage is reported as stale, never as a cause.</p>
      </Panel>
      <Panel className="col-span-12 lg:col-span-4" title="RSSI (dBm)"><Chart legend height={225} decimals={0} series={STAGES.map((k) => ({ name: STAGE_NAME[k], color: STAGE_COLOR[k], pts: pts(by[k].tel, (x) => x.rssi) }))} /></Panel>
      <Panel className="col-span-12 lg:col-span-4" title="SNR (dB)"><Chart legend height={225} decimals={1} series={STAGES.map((k) => ({ name: STAGE_NAME[k], color: STAGE_COLOR[k], pts: pts(by[k].tel, (x) => x.snr) }))} /></Panel>
      <Panel className="col-span-12 lg:col-span-4" title="Received frames per second"><Chart legend height={150} decimals={0} yMin={0} series={STAGES.map((k) => ({ name: STAGE_NAME[k], color: STAGE_COLOR[k], pts: by[k].comm.map((c) => ({ x: c.t, y: c.rate })) }))} /></Panel>
      <Panel className="col-span-12 lg:col-span-4" title="Lost frames (cumulative)"><Chart legend height={150} decimals={0} yMin={0} series={STAGES.map((k) => ({ name: STAGE_NAME[k], color: STAGE_COLOR[k], pts: by[k].comm.map((c) => ({ x: c.t, y: c.lost })) }))} /></Panel>
      <Panel className="col-span-12 lg:col-span-4" title="CRC and invalid frames (cumulative)"><Chart legend height={150} decimals={0} yMin={0} series={STAGES.map((k) => ({ name: STAGE_NAME[k], color: STAGE_COLOR[k], pts: by[k].comm.map((c) => ({ x: c.t, y: c.errors })) }))} /></Panel>

      <SectionTitle sub="Status comes only from frames actually received">Stages and sensors</SectionTitle>
      {STAGES.map((k) => {
        const lk = by[k].link
        return (
          <Panel key={k} className="col-span-12 md:col-span-6 lg:col-span-3" title={`${STAGE_NAME[k]} unit (ESP32)`} right={<Chip tone={lk === 'ACTIVE' ? 'ok' : lk === 'STALE' ? 'warn' : 'mute'} dot={lk === 'ACTIVE'}>{lk === 'ACTIVE' ? 'Online' : lk === 'STALE' ? 'Data stale' : 'Waiting data'}</Chip>}>
            <KV k="Last frame" v={by[k].lastRx ? `${((now - by[k].lastRx!) / 1000).toFixed(1)} s ago` : '—'} />
            <KV k="Flight phase" v={by[k].phase ?? '—'} />
            <KV k="Station LED" v={<span className="flex items-center gap-2"><i className={`h-2.5 w-2.5 rounded-full ${lk === 'ACTIVE' ? 'bg-ok' : lk === 'STALE' ? 'bg-err' : 'bg-steel'}`} />{lk === 'ACTIVE' ? 'Green' : lk === 'STALE' ? 'Red + buzzer' : 'Off'}</span>} />
            <KV k="microSD" v={by[k].sd == null ? 'Not reported' : by[k].sd === 'OK' ? 'Logging' : by[k].sd === 'FAIL' ? 'Init failed' : 'Not fitted'} tone={by[k].sd === 'FAIL' ? 'err' : by[k].sd === 'OK' ? 'ok' : undefined} />
            <p className="mt-2 text-xs text-steel">Silence does not tell whether power is lost or the radio is blocked.</p>
          </Panel>
        )
      })}
      <Panel className="col-span-12 lg:col-span-6" title="Sensor monitoring">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-steel"><tr><th className="pb-2 font-medium">Sensor</th><th className="font-medium">Line</th><th className="font-medium">Sustainer</th><th className="font-medium">Booster</th></tr></thead>
          <tbody>
            {sensors.map(([n, f, line]) => (
              <tr key={n} className="border-t border-white/[.05]"><td className="py-2 font-medium">{n}</td><td className="text-mist">{line}</td>
                {STAGES.map((k) => { const s = f(k); return <td key={k}><Chip tone={tone(s)}>{lab(s)}</Chip></td> })}</tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <SectionTitle sub="Ra-02 / SX1278 reference">Radio planning</SectionTitle>
      <Airtime />
      <Panel className="col-span-12 lg:col-span-5" title="Ground station radio setup">
        <KV k="Receiver" v="ESP32 DevKit V1, 2 × Ra-02" /><KV k="Carrier" v="433 MHz (410–525 MHz module)" />
        <KV k="Booster module" v="CS 5 · RST 14 · DIO0 26" /><KV k="Sustainer module" v="CS 17 · RST 16 · DIO0 27" />
        <KV k="SPI (shared)" v="SCK 18 · MISO 19 · MOSI 23" /><KV k="Max frame size" v="256 bytes" />
        <KV k="Station indicators" v="LED green 25 · LED red 32* · buzzer 21" />
        <p className="mt-2 text-xs text-warn">* The document lists GPIO 35 for the red LED, but GPIO 34–39 are input-only on the ESP32 and cannot drive a LED. Use an output pin such as 32 or 33.</p>
      </Panel>
    </div>
  )
}
