import { useEffect, useId, useRef, useState } from 'react'

export type Pt = { x: number; y: number }
export type Series = { name: string; color: string; pts: Pt[]; fill?: boolean; width?: number }
export const pts = <T extends { t: number }>(a: T[], f: (d: T) => number): Pt[] => a.map((d) => ({ x: d.t, y: f(d) }))

type Props = { series: Series[]; height?: number; minimal?: boolean; decimals?: number; yMin?: number; yMax?: number; legend?: boolean }

function niceStep(range: number) {
  const p = Math.pow(10, Math.floor(Math.log10(range)))
  const f = range / p
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p
}

export function Chart({ series, height = 150, minimal, decimals = 1, yMin, yMax, legend }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(300)
  const gid = useId().replace(/:/g, '')
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((e) => setW(Math.max(80, e[0].contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const all = series.flatMap((s) => s.pts)
  const padL = minimal ? 2 : 46, padR = minimal ? 6 : 10, padT = 8, padB = minimal ? 4 : 20
  const iw = w - padL - padR, ih = height - padT - padB

  let body: React.ReactNode
  if (!all.length) {
    body = <text x={w / 2} y={height / 2} textAnchor="middle" fill="#5C6787" fontSize="12">No data yet</text>
  } else {
    const xs = all.map((p) => p.x), ys = all.map((p) => p.y)
    const x0 = Math.min(...xs), x1 = Math.max(...xs, x0 + 1)
    let lo = yMin ?? Math.min(...ys), hi = yMax ?? Math.max(...ys)
    if (hi - lo < 1e-6) { lo -= 0.5; hi += 0.5 }
    if (yMin == null) lo -= (hi - lo) * 0.08
    if (yMax == null) hi += (hi - lo) * 0.08
    const X = (x: number) => padL + ((x - x0) / (x1 - x0)) * iw
    const Y = (y: number) => padT + (1 - (y - lo) / (hi - lo)) * ih
    const step = niceStep((hi - lo) / 4)
    const ticks: number[] = []
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v)

    body = (
      <>
        {!minimal && ticks.map((v) => (
          <g key={v}>
            <line x1={padL} x2={w - padR} y1={Y(v)} y2={Y(v)} stroke="#AEB8D6" strokeOpacity=".09" />
            <text x={padL - 8} y={Y(v) + 4} textAnchor="end" fill="#5C6787" fontSize="11">{v.toFixed(decimals)}</text>
          </g>
        ))}
        {!minimal && (
          <>
            <text x={padL} y={height - 4} fill="#5C6787" fontSize="11">{x0.toFixed(0)} s</text>
            <text x={w - padR} y={height - 4} textAnchor="end" fill="#5C6787" fontSize="11">{x1.toFixed(0)} s</text>
          </>
        )}
        {series.map((s, si) => {
          if (!s.pts.length) return null
          const stride = Math.ceil(s.pts.length / 320)
          const p = s.pts.filter((_, i) => i % stride === 0 || i === s.pts.length - 1)
          const d = p.map((q, i) => `${i ? 'L' : 'M'}${X(q.x).toFixed(1)} ${Y(q.y).toFixed(1)}`).join('')
          const lastP = p[p.length - 1]
          return (
            <g key={si}>
              {s.fill && (
                <>
                  <defs>
                    <linearGradient id={`${gid}${si}`} x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0" stopColor={s.color} stopOpacity=".32" />
                      <stop offset="1" stopColor={s.color} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d={`${d}L${X(lastP.x).toFixed(1)} ${padT + ih}L${X(p[0].x).toFixed(1)} ${padT + ih}Z`} fill={`url(#${gid}${si})`} />
                </>
              )}
              <path d={d} fill="none" stroke={s.color} strokeWidth={s.width ?? 1.8} strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={X(lastP.x)} cy={Y(lastP.y)} r="3.2" fill={s.color} />
            </g>
          )
        })}
      </>
    )
  }

  return (
    <div ref={ref} className="w-full">
      {legend && (
        <div className="mb-1 flex gap-4 text-xs text-mist">
          {series.map((s) => (
            <span key={s.name} className="flex items-center gap-1.5">
              <i className="inline-block h-0.5 w-3.5 rounded" style={{ background: s.color }} />{s.name}
            </span>
          ))}
        </div>
      )}
      <svg width={w} height={height} role="img" aria-label={series.map((s) => s.name).join(', ')}>{body}</svg>
    </div>
  )
}
