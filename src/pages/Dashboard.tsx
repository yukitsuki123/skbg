import { Rocket, Wind, Thermometer, RadioTower, BatteryCharging, MapPin, Cpu, Bell, Box } from 'lucide-react'
import { useStore, useSD, lastOf } from '../lib/store'
import { PHASES, STAGES, STAGE_NAME } from '../lib/parser'
import { hs } from '../lib/health'
import { C, STAGE_COLOR } from '../lib/theme'
import { Chart, pts } from '../components/Chart'
import { Trajectory3D } from '../components/Trajectory3D'
import { Panel, Readout, Chip, KV, MinMax, Tone } from '../components/ui'
import type { PageId } from '../components/Shell'

const tone = (s: string): Tone => (s === 'ONLINE' ? 'ok' : s === 'DATA STALE' ? 'warn' : 'mute')
const label = (s: string) => (s === 'WAITING DATA' ? 'Waiting data' : s === 'DATA STALE' ? 'Data stale' : 'Online')

function PhaseRail({ phase }: { phase: string | null }) {
  const idx = phase ? PHASES.indexOf(phase as never) : -1
  return (
    <div className="flex gap-1.5" aria-label={`Flight phase ${phase ?? 'unknown'}`}>
      {PHASES.map((p, i) => (
        <div key={p} className="flex-1">
          <div className={`h-1.5 rounded-full ${i === idx ? 'bg-signal' : i < idx ? 'bg-cream/55' : 'bg-white/10'}`} />
          <div className={`mt-1.5 truncate text-[11px] font-semibold ${i === idx ? 'text-white' : 'text-steel'}`}>{p.charAt(0) + p.slice(1).toLowerCase()}</div>
        </div>
      ))}
    </div>
  )
}

export default function Dashboard({ go }: { go: (p: PageId) => void }) {
  const stage = useStore((s) => s.stage)
  const now = useStore((s) => s.now)
  const events = useStore((s) => s.events)
  const d = useSD(), sus = useSD('SUS'), boo = useSD('BOO')
  const t = lastOf(d.tel), g = lastOf(d.gps), w = lastOf(d.pwr)

  const a = d.tel[d.tel.length - 6]
  const vs = t && a && t.t > a.t ? (t.alt - a.alt) / (t.t - a.t) : undefined
  const apogee = d.ext.alt?.max ?? 0
  const fill = t && apogee > 5 ? Math.max(0, Math.min(1, t.alt / apogee)) : 0
  const sensors: [string, string][] = [
    ['GY-63 barometer', hs(d.last.TEL, now)], ['BNO055 IMU', hs(d.last.IMU, now)], ['ADXL345', hs(d.last.ACC, now)],
    ['GY-271 magnetometer', hs(d.last.MAG, now)], ['GPS', hs(d.last.GPS, now)], ['INA3221 power', hs(d.last.PWR, now)],
  ]
  const lost = d.seq.lost
  const total = d.packets + lost

  return (
    <div className="grid grid-cols-12 gap-4 p-5">
      <Panel className="col-span-12 xl:col-span-5" title={`Barometric altitude — ${STAGE_NAME[stage]}`} icon={Rocket} right={<Chip tone="mute">{d.phase ?? 'No phase'}</Chip>}>
        <PhaseRail phase={d.phase} />
        <div className="mt-4 flex items-end gap-5">
          <div className="relative h-[132px] w-2.5 shrink-0 overflow-hidden rounded-full bg-white/[.08]" title="Height vs stage apogee">
            <div className="absolute bottom-0 w-full rounded-full bg-signal transition-[height] duration-300" style={{ height: `${fill * 100}%` }} />
          </div>
          <div className="min-w-0 flex-1">
            <Readout v={t?.alt} unit="m" size="xl" dec={0} />
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
              <MinMax min={d.ext.alt?.min} max={d.ext.alt?.max} dec={0} unit="m" />
              <span className="text-xs text-mist">Vertical speed <b className="font-semibold text-cream">{vs == null ? '—' : vs.toFixed(1)}</b> m/s</span>
            </div>
          </div>
        </div>
        <div className="mt-3">
          <Chart legend height={170} decimals={0} series={STAGES.map((k) => ({ name: STAGE_NAME[k], color: STAGE_COLOR[k], pts: pts(k === 'SUS' ? sus.tel : boo.tel, (x) => x.alt), fill: k === stage, width: k === stage ? 2 : 1.3 }))} />
        </div>
        <p className="mt-1 text-xs text-steel">Altitude is estimated from pressure and a reference pressure. It is not a direct sensor reading.</p>
      </Panel>

      <Panel className="col-span-12 min-h-[420px] md:col-span-7 xl:col-span-4" title="Trajectory cube" icon={Box} pad={false}
        right={<button className="text-xs font-semibold text-lit hover:underline" onClick={() => go('trajectory')}>Open full view</button>}>
        <div className="h-full"><Trajectory3D tracks={[sus.track, boo.track]} /></div>
      </Panel>

      <Panel className="col-span-12 md:col-span-5 xl:col-span-3" title={`Communication — ${STAGE_NAME[stage]}`} icon={RadioTower}>
        <KV k="USB" v={d.link === 'DISCONNECTED' ? 'Disconnected' : 'Connected'} tone={d.link === 'DISCONNECTED' ? 'err' : 'ok'} />
        <KV k="LoRa" v={d.link === 'ACTIVE' ? 'Receiving' : d.link === 'STALE' ? 'Stale' : 'No packets'} tone={d.link === 'ACTIVE' ? 'ok' : d.link === 'STALE' ? 'warn' : undefined} />
        <KV k="Last packet" v={d.lastRx ? `${((now - d.lastRx) / 1000).toFixed(1)} s ago` : '—'} />
        <KV k="Received" v={d.packets} />
        <KV k="Lost (sequence gaps)" v={lost} tone={lost ? 'warn' : undefined} />
        <KV k="CRC / invalid" v={d.errors} tone={d.errors ? 'warn' : undefined} />
        <KV k="Delivery" v={total ? `${((d.packets / total) * 100).toFixed(1)} %` : '—'} />
        <KV k="RSSI / SNR" v={t ? `${t.rssi.toFixed(0)} dBm / ${t.snr.toFixed(1)} dB` : '—'} />
      </Panel>

      <Panel className="col-span-6 xl:col-span-3" title="Pressure" icon={Wind}>
        <Readout v={t?.press} unit="hPa" size="md" dec={1} />
        <div className="mt-2"><Chart minimal series={[{ name: 'Pressure', color: C.cream, pts: pts(d.tel, (x) => x.press), fill: true }]} height={64} /></div>
        <div className="mt-1"><MinMax min={d.ext.press?.min} max={d.ext.press?.max} unit="hPa" /></div>
      </Panel>
      <Panel className="col-span-6 xl:col-span-3" title="Temperature" icon={Thermometer}>
        <Readout v={t?.temp} unit="°C" size="md" dec={1} />
        <div className="mt-2"><Chart minimal series={[{ name: 'Temperature', color: C.cream, pts: pts(d.tel, (x) => x.temp), fill: true }]} height={64} /></div>
        <div className="mt-1"><MinMax min={d.ext.temp?.min} max={d.ext.temp?.max} unit="°C" /></div>
      </Panel>
      <Panel className="col-span-6 xl:col-span-3" title="Radio signal (RSSI)" icon={RadioTower}>
        <div className="flex gap-6">
          <Readout v={lastOf(sus.tel)?.rssi} unit="dBm" size="md" dec={0} />
          <Readout v={lastOf(boo.tel)?.rssi} unit="dBm" size="md" dec={0} />
        </div>
        <div className="mt-2"><Chart minimal series={STAGES.map((k) => ({ name: STAGE_NAME[k], color: STAGE_COLOR[k], pts: pts(k === 'SUS' ? sus.tel : boo.tel, (x) => x.rssi) }))} height={64} /></div>
        <div className="mt-1 text-xs text-mist"><b style={{ color: C.lit }}>Sustainer</b> · <b className="text-cream">Booster</b></div>
      </Panel>
      <Panel className="col-span-6 xl:col-span-3" title={`Power — ${STAGE_NAME[stage]}`} icon={BatteryCharging}>
        <div className="flex gap-6">
          <Readout v={w?.v} unit="V" size="md" dec={2} />
          <Readout v={w?.ma} unit="mA" size="md" dec={0} />
        </div>
        <div className="mt-2"><Chart minimal series={[{ name: 'Current', color: C.cream, pts: pts(d.pwr, (x) => x.ma) }]} height={64} /></div>
        <div className="mt-1 text-xs text-mist">{w ? 'INA3221 reporting' : 'No power packets received'}</div>
      </Panel>

      <Panel className="col-span-12 md:col-span-6 xl:col-span-4" title={`GPS — ${STAGE_NAME[stage]}`} icon={MapPin} right={g ? <Chip tone={g.fix ? 'ok' : 'warn'}>{g.fix ? 'Fix' : 'No fix'}</Chip> : <Chip>Waiting</Chip>}>
        {g ? (
          <>
            <KV k="Latitude" v={g.lat.toFixed(6)} /><KV k="Longitude" v={g.lon.toFixed(6)} />
            <KV k="GPS altitude" v={`${g.alt.toFixed(1)} m`} /><KV k="Ground speed" v={`${g.speed.toFixed(1)} m/s`} />
            <KV k="Satellites" v={g.sats} />
          </>
        ) : <p className="py-6 text-sm text-steel">GPS data not available. Position stays empty until a GPS packet arrives.</p>}
      </Panel>
      <Panel className="col-span-12 md:col-span-6 xl:col-span-4" title={`Stage health — ${STAGE_NAME[stage]}`} icon={Cpu}>
        {sensors.map(([k, s]) => <KV key={k} k={k} v={<Chip tone={tone(s)}>{label(s)}</Chip>} />)}
        <KV k="microSD" v={d.sd == null ? 'Not reported' : d.sd === 'OK' ? 'Logging' : d.sd === 'FAIL' ? 'Init failed' : 'Not fitted'} tone={d.sd === 'FAIL' ? 'err' : d.sd === 'OK' ? 'ok' : undefined} />
      </Panel>
      <Panel className="col-span-12 xl:col-span-4" title="Latest events" icon={Bell} right={<button className="text-xs font-semibold text-lit hover:underline" onClick={() => go('events')}>All events</button>}>
        <ul className="space-y-1.5 text-sm">
          {events.slice(-6).reverse().map((e) => (
            <li key={e.id} className="flex items-start gap-2.5">
              <i className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${e.sev === 'ERROR' ? 'bg-err' : e.sev === 'WARNING' ? 'bg-warn' : 'bg-lit'}`} />
              <span className="shrink-0 tabular-nums text-steel">{new Date(e.at).toLocaleTimeString([], { hour12: false })}</span>
              <span className="truncate text-mist" title={`${e.src}: ${e.msg}`}>{e.src.includes(' - ') ? `${e.src.split(' - ')[1]}: ` : ''}{e.msg}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}
