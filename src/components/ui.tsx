import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'

export function Panel({ title, icon: Icon, right, children, className = '', pad = true }: {
  title?: string; icon?: LucideIcon; right?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-3 px-4 pt-3.5">
          <div className="label flex items-center gap-2">
            {Icon && <Icon size={16} strokeWidth={1.6} className="text-cream" />}
            {title}
          </div>
          {right}
        </header>
      )}
      <div className={`min-h-0 flex-1 ${pad ? 'px-4 pb-4 pt-2.5' : ''}`}>{children}</div>
    </section>
  )
}

const SIZES = { xl: 'text-[120px]', lg: 'text-[68px]', md: 'text-[44px]', sm: 'text-[28px]' }
const fx = (v: number, d: number) => (Number(v.toFixed(d)) + 0).toFixed(d)
export function Readout({ v, unit, dec = 1, size = 'lg', className = '' }: {
  v?: number | null; unit?: string; dec?: number; size?: keyof typeof SIZES; className?: string
}) {
  const ok = v != null && Number.isFinite(v)
  return (
    <div className={`flex items-baseline gap-2 ${className}`}>
      <span className={`num ${SIZES[size]} ${ok ? '' : 'text-steel'}`}>{ok ? fx(v!, dec) : '—'}</span>
      {unit && <span className="text-sm font-medium text-mist">{unit}</span>}
    </div>
  )
}

const TONES = {
  ok: 'text-ok border-ok/30 bg-ok/10', warn: 'text-warn border-warn/30 bg-warn/10',
  err: 'text-err border-err/30 bg-err/10', info: 'text-lit border-lit/30 bg-lit/10', mute: 'text-mist border-mist/20 bg-white/[.03]',
}
export type Tone = keyof typeof TONES
export const Chip = ({ tone = 'mute', children, dot }: { tone?: Tone; children: React.ReactNode; dot?: boolean }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>
    {dot && <i className={`h-1.5 w-1.5 rounded-full bg-current ${tone === 'ok' ? 'live-dot' : ''}`} />}
    {children}
  </span>
)

export const KV = ({ k, v, tone }: { k: string; v: React.ReactNode; tone?: Tone }) => (
  <div className="flex items-center justify-between gap-3 border-b border-white/[.05] py-[7px] text-sm last:border-0">
    <span className="text-mist">{k}</span>
    <span className={`font-medium tabular-nums ${tone ? TONES[tone].split(' ')[0] : 'text-white'}`}>{v}</span>
  </div>
)

export const MinMax = ({ min, max, dec = 1, unit }: { min?: number; max?: number; dec?: number; unit: string }) => (
  <div className="flex gap-4 text-xs text-mist">
    <span>Min <b className="font-semibold text-cream">{min == null ? '—' : fx(min, dec)}</b> {unit}</span>
    <span>Max <b className="font-semibold text-cream">{max == null ? '—' : fx(max, dec)}</b> {unit}</span>
  </div>
)

export const SectionTitle = ({ children, sub }: { children: React.ReactNode; sub?: string }) => (
  <div className="col-span-12 mt-2 flex items-baseline gap-3">
    <h2 className="title text-3xl text-white">{children}</h2>
    {sub && <span className="text-sm text-steel">{sub}</span>}
  </div>
)

/** Drop your logo at public/logo.svg (or logo.png). Until then a dashed slot is shown. */
export function LogoSlot() {
  const [src, setSrc] = useState<string | null>('/logo.svg')
  if (!src) {
    return (
      <div className="grid h-11 w-11 place-items-center rounded-lg border border-dashed border-cream/40 text-[10px] font-semibold text-cream/60" title="Put your logo in public/logo.svg">
        LOGO
      </div>
    )
  }
  return <img src={src} alt="Team logo" className="h-11 w-11 object-contain" onError={() => setSrc(src === '/logo.svg' ? '/logo.png' : null)} />
}
