// Serial line parser (protocol v2, per telm_GS spec): every line is tagged with its stage.
//   <STG>,TEL,seq,t_ms,temp,press,alt,rssi,snr        STG = SUS (Sustainer) | BOO (Booster)
//   <STG>,IMU,seq,t_ms,ax,ay,az,gx,gy,gz,roll,pitch,yaw   (BNO055)
//   <STG>,ACC,seq,t_ms,ax,ay,az                         (ADXL345, g)
//   <STG>,MAG,seq,t_ms,mx,my,mz                         (GY-271, uT)
//   <STG>,GPS,seq,t_ms,lat,lon,alt,speed,sats,fix
//   <STG>,PWR,seq,t_ms,bus_v,shunt_mv,current_ma        (INA3221)
//   <STG>,SD,seq,t_ms,OK|FAIL|NONE                      (microSD status)
//   ERR,<STG>,CRC                                       frame ignored by the receiver
//   FLT,<STG>,PHASE,t_s,SIM                             simulator only
//   TEL,temp,press,alt,rssi,snr                         legacy 5-field line -> Sustainer
// Bad lines never crash the app and a missing value is never turned into 0.

export type Stage = 'SUS' | 'BOO'
export const STAGES: Stage[] = ['SUS', 'BOO']
export const STAGE_NAME: Record<Stage, string> = { SUS: 'Sustainer', BOO: 'Booster' }
export type Phase = 'PAD' | 'BOOST' | 'STAGING' | 'SUSTAIN' | 'COAST' | 'DROGUE' | 'MAIN' | 'LANDED'
export const PHASES: Phase[] = ['PAD', 'BOOST', 'STAGING', 'SUSTAIN', 'COAST', 'DROGUE', 'MAIN', 'LANDED']
export type SdState = 'OK' | 'FAIL' | 'NONE'

type H = { stage: Stage; seq?: number; tms?: number }
export type Parsed =
  | (H & { kind: 'TEL'; temp: number; press: number; alt: number; rssi: number; snr: number })
  | (H & { kind: 'IMU'; ax: number; ay: number; az: number; gx: number; gy: number; gz: number; roll: number; pitch: number; yaw: number })
  | (H & { kind: 'ACC'; ax: number; ay: number; az: number })
  | (H & { kind: 'MAG'; mx: number; my: number; mz: number })
  | (H & { kind: 'GPS'; lat: number; lon: number; alt: number; speed: number; sats: number; fix: number })
  | (H & { kind: 'PWR'; v: number; mv: number; ma: number })
  | (H & { kind: 'SD'; state: SdState })
  | { kind: 'ERR'; stage: Stage; reason: string }
  | { kind: 'FLT'; stage: Stage; phase: Phase; t: number; fake: boolean }
  | { kind: 'BAD'; reason: string; stage?: Stage }

type R = [number, number]
const PAY: Record<string, { names: string[]; ranges: R[] }> = {
  TEL: { names: ['temperature', 'pressure', 'altitude', 'rssi', 'snr'], ranges: [[-60, 125], [100, 1100], [-500, 40000], [-160, 0], [-30, 40]] },
  IMU: { names: ['ax', 'ay', 'az', 'gx', 'gy', 'gz', 'roll', 'pitch', 'yaw'], ranges: [[-60, 60], [-60, 60], [-60, 60], [-4000, 4000], [-4000, 4000], [-4000, 4000], [-360, 360], [-360, 360], [-360, 360]] },
  ACC: { names: ['ax', 'ay', 'az'], ranges: [[-200, 200], [-200, 200], [-200, 200]] },
  MAG: { names: ['mx', 'my', 'mz'], ranges: [[-2000, 2000], [-2000, 2000], [-2000, 2000]] },
  GPS: { names: ['lat', 'lon', 'alt', 'speed', 'sats', 'fix'], ranges: [[-90, 90], [-180, 180], [-1000, 60000], [0, 3000], [0, 60], [0, 3]] },
  PWR: { names: ['bus voltage', 'shunt voltage', 'current'], ranges: [[0, 60], [-1000, 1000], [-20000, 20000]] },
}

const bad = (reason: string, stage?: Stage): Parsed => ({ kind: 'BAD', reason, stage })
const isStage = (s: string): s is Stage => s === 'SUS' || s === 'BOO'

function numbers(tag: string, vals: string[], stage?: Stage): number[] | Parsed {
  const spec = PAY[tag]
  if (vals.length !== spec.names.length) return bad(`${tag}: expected ${spec.names.length} values, got ${vals.length}`, stage)
  const v: number[] = []
  for (let i = 0; i < vals.length; i++) {
    const n = vals[i] === '' ? NaN : Number(vals[i])
    if (!Number.isFinite(n)) return bad(`${tag}: ${spec.names[i]} is not a number`, stage)
    if (n < spec.ranges[i][0] || n > spec.ranges[i][1]) return bad(`${tag}: ${spec.names[i]} out of range (${n})`, stage)
    v.push(n)
  }
  return v
}

export function parseLine(raw: string): Parsed | null {
  const line = raw.trim()
  if (!line || line.startsWith('#')) return null
  const f = line.split(',').map((s) => s.trim())
  const head = f[0]

  if (head === 'ERR') return isStage(f[1]) ? { kind: 'ERR', stage: f[1], reason: f[2] || 'frame error' } : bad('ERR: unknown stage')
  if (head === 'FLT') {
    const t = Number(f[3])
    if (!isStage(f[1]) || !PHASES.includes(f[2] as Phase) || !Number.isFinite(t)) return bad('FLT: malformed')
    return { kind: 'FLT', stage: f[1], phase: f[2] as Phase, t, fake: f[4] === 'SIM' }
  }
  if (head === 'TEL') { // legacy 5-field line from the first protocol
    if (f.length !== 6) return bad(`TEL: expected 5 values, got ${f.length - 1}`)
    const v = numbers('TEL', f.slice(1))
    return Array.isArray(v) ? { kind: 'TEL', stage: 'SUS', temp: v[0], press: v[1], alt: v[2], rssi: v[3], snr: v[4] } : v
  }
  if (!isStage(head)) return null // boot logs etc.
  const stage = head
  const tag = f[1]
  if (!(tag in PAY) && tag !== 'SD') return null
  const seq = Number(f[2]), tms = Number(f[3])
  if (!Number.isInteger(seq) || seq < 0 || seq > 65535) return bad(`${tag}: invalid sequence number`, stage)
  if (!Number.isFinite(tms) || tms < 0) return bad(`${tag}: invalid timestamp`, stage)
  const h = { stage, seq, tms }

  if (tag === 'SD') return ['OK', 'FAIL', 'NONE'].includes(f[4]) ? { kind: 'SD', ...h, state: f[4] as SdState } : bad('SD: unknown status', stage)
  const v = numbers(tag, f.slice(4), stage)
  if (!Array.isArray(v)) return v
  switch (tag) {
    case 'TEL': return { kind: 'TEL', ...h, temp: v[0], press: v[1], alt: v[2], rssi: v[3], snr: v[4] }
    case 'IMU': return { kind: 'IMU', ...h, ax: v[0], ay: v[1], az: v[2], gx: v[3], gy: v[4], gz: v[5], roll: v[6], pitch: v[7], yaw: v[8] }
    case 'ACC': return { kind: 'ACC', ...h, ax: v[0], ay: v[1], az: v[2] }
    case 'MAG': return { kind: 'MAG', ...h, mx: v[0], my: v[1], mz: v[2] }
    case 'GPS': return { kind: 'GPS', ...h, lat: v[0], lon: v[1], alt: v[2], speed: v[3], sats: v[4], fix: v[5] }
    default: return { kind: 'PWR', ...h, v: v[0], mv: v[1], ma: v[2] }
  }
}
