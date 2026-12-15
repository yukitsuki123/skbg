import { MapPin } from 'lucide-react'
import { useStore, useSD, lastOf } from '../lib/store'
import { STAGE_NAME } from '../lib/parser'
import { C } from '../lib/theme'
import { Trajectory3D } from '../components/Trajectory3D'
import { Panel, KV, Readout, Chip } from '../components/ui'
import { fmtDist } from '../lib/geo'

export default function Trajectory() {
  const stage = useStore((s) => s.stage)
  const sus = useSD('SUS'), boo = useSD('BOO'), d = useSD()
  const g = lastOf(d.gps), p = lastOf(d.track)
  const down = p ? Math.hypot(p.e, p.n) : undefined
  const maxU = d.track.reduce((m, q) => Math.max(m, q.u), 0)
  const heading = p ? ((Math.atan2(p.e, p.n) * 180) / Math.PI + 360) % 360 : undefined
  const none = !sus.track.length && !boo.track.length
  return (
    <div className="grid h-full grid-cols-12 gap-4 p-5">
      <Panel className="col-span-12 min-h-[520px] xl:col-span-8" title="3D trajectory" icon={MapPin} pad={false}
        right={<span className="flex items-center gap-4 text-xs text-mist">
          <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 rounded" style={{ background: C.lit }} />Sustainer</span>
          <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 rounded bg-cream" />Booster</span></span>}>
        <div className="relative h-full">
          <Trajectory3D tracks={[sus.track, boo.track]} />
          {none && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="text-center"><div className="title text-4xl text-steel">GPS data not available</div>
                <div className="mt-1 text-sm text-steel">Each stage appears as soon as it sends valid positions. Height comes from the barometer.</div></div>
            </div>
          )}
        </div>
      </Panel>
      <div className="col-span-12 flex flex-col gap-4 xl:col-span-4">
        <Panel title={`Position — ${STAGE_NAME[stage]}`} right={g ? <Chip tone={g.fix ? 'ok' : 'warn'}>{g.fix ? 'GPS fix' : 'No fix'}</Chip> : undefined}>
          <div className="grid grid-cols-2 gap-4">
            <div><div className="hint mb-1">Downrange</div><Readout v={down} unit="m" size="md" dec={0} /></div>
            <div><div className="hint mb-1">Max height</div><Readout v={d.track.length ? maxU : undefined} unit="m" size="md" dec={0} /></div>
          </div>
          <div className="mt-3">
            <KV k="Latitude" v={g ? g.lat.toFixed(6) : '—'} /><KV k="Longitude" v={g ? g.lon.toFixed(6) : '—'} />
            <KV k="GPS altitude" v={g ? `${g.alt.toFixed(1)} m` : '—'} /><KV k="Ground speed" v={g ? `${g.speed.toFixed(1)} m/s` : '—'} />
            <KV k="Satellites" v={g ? g.sats : '—'} /><KV k="Bearing from pad" v={heading == null ? '—' : `${heading.toFixed(0)}°`} />
            <KV k="Distance from pad" v={p ? fmtDist(Math.hypot(p.e, p.n, p.u)) : '—'} />
          </div>
        </Panel>
        <Panel title="Recent positions" className="min-h-0 flex-1">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs text-steel"><tr><th className="pb-1.5 font-medium">Time</th><th className="font-medium">Latitude</th><th className="font-medium">Longitude</th><th className="text-right font-medium">Sats</th></tr></thead>
            <tbody>
              {d.gps.slice(-8).reverse().map((q, i) => (
                <tr key={i} className="border-t border-white/[.05] text-mist"><td className="py-1.5">{q.t.toFixed(1)} s</td><td>{q.lat.toFixed(5)}</td><td>{q.lon.toFixed(5)}</td><td className="text-right">{q.sats}</td></tr>
              ))}
            </tbody>
          </table>
          {!d.gps.length && <p className="py-4 text-sm text-steel">No positions received from this stage.</p>}
        </Panel>
      </div>
    </div>
  )
}
