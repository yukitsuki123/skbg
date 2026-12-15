import { create } from 'zustand'
import { parseLine, Phase, Stage, STAGES, STAGE_NAME, SdState } from './parser'
import { toLocal, Origin } from './geo'

export type Tel = { t: number; temp: number; press: number; alt: number; rssi: number; snr: number }
export type Imu = { t: number; ax: number; ay: number; az: number; gx: number; gy: number; gz: number; roll: number; pitch: number; yaw: number }
export type Acc = { t: number; ax: number; ay: number; az: number }
export type Mag = { t: number; mx: number; my: number; mz: number }
export type Gps = { t: number; lat: number; lon: number; alt: number; speed: number; sats: number; fix: number }
export type Pwr = { t: number; v: number; mv: number; ma: number }
export type V3 = { e: number; u: number; n: number; t: number }
export type Sev = 'INFO' | 'WARNING' | 'ERROR'
export type Ev = { id: number; at: number; sev: Sev; src: string; msg: string }
export type LinkState = 'DISCONNECTED' | 'WAITING' | 'ACTIVE' | 'STALE'
export type Mode = 'IDLE' | 'LIVE' | 'SIM'
export type Range = { min: number; max: number }
export type Comm = { t: number; rate: number; errors: number; lost: number }
type Kind = 'TEL' | 'IMU' | 'ACC' | 'MAG' | 'GPS' | 'PWR' | 'SD'

export type StageData = {
  tel: Tel[]; imu: Imu[]; acc: Acc[]; mag: Mag[]; gps: Gps[]; pwr: Pwr[]; track: V3[]
  phase: Phase | null; flightT: number | null; sd: SdState | null
  ext: { alt: Range | null; press: Range | null; temp: Range | null; rssi: Range | null; snr: Range | null }
  packets: number; errors: number; lastRx: number | null; rate: number
  seq: { last: number | null; lost: number; dup: number; ooo: number }
  last: Partial<Record<Kind, number>>
  link: LinkState; comm: Comm[]; lastTms: number | null
}

const CAP = { tel: 2000, imu: 2000, acc: 1200, mag: 800, gps: 1000, pwr: 400, track: 4000, ev: 500, comm: 700 }
const cap = <T,>(a: T[], v: T, n: number) => { const b = a.length >= n ? a.slice(a.length - n + 1) : a.slice(); b.push(v); return b }
const ext = (r: Range | null, v: number): Range => (r ? { min: Math.min(r.min, v), max: Math.max(r.max, v) } : { min: v, max: v })

const emptyStage = (): StageData => ({
  tel: [], imu: [], acc: [], mag: [], gps: [], pwr: [], track: [], phase: null, flightT: null, sd: null,
  ext: { alt: null, press: null, temp: null, rssi: null, snr: null },
  packets: 0, errors: 0, lastRx: null, rate: 0, seq: { last: null, lost: 0, dup: 0, ooo: 0 },
  last: {}, link: 'DISCONNECTED', comm: [], lastTms: null,
})
const emptySt = (): Record<Stage, StageData> => ({ SUS: emptyStage(), BOO: emptyStage() })

let evId = 0
const rxTimes: Record<Stage, number[]> = { SUS: [], BOO: [] }
const gpsOk: Record<Stage, boolean> = { SUS: true, BOO: true }
let recRows: string[] = []
const REC_HEADER = 'timestamp,source,stage,seq,t_ms,temperature,pressure,altitude,rssi,snr,lat,lon,gps_sats,ax,ay,az,bus_v,current_ma'
const mkEv = (sev: Sev, src: string, msg: string, at = Date.now()): Ev => ({ id: ++evId, at, sev, src, msg })

interface S {
  st: Record<Stage, StageData>
  stage: Stage
  mode: Mode; port: string; fake: boolean; t0: number; now: number
  origin: Origin | null; badLines: number
  events: Ev[]
  paused: boolean; frozen: Record<Stage, StageData> | null
  rec: { on: boolean; name: string; startedAt: number | null; endedAt: number | null; count: number }

  setStage: (s: Stage) => void
  setConn: (mode: Mode, port?: string) => void
  ingestMany: (lines: string[]) => void
  tick: () => void
  addEvent: (sev: Sev, src: string, msg: string) => void
  resetSession: () => void
  setPaused: (p: boolean) => void
  recStart: () => void
  recStop: () => void
}

export const useStore = create<S>()((set, get) => ({
  st: emptySt(), stage: 'SUS', mode: 'IDLE', port: '', fake: false, t0: Date.now(), now: Date.now(),
  origin: null, badLines: 0,
  events: [mkEv('INFO', 'App', 'Application started')],
  paused: false, frozen: null,
  rec: { on: false, name: '', startedAt: null, endedAt: null, count: 0 },

  setStage: (stage) => set({ stage }),
  addEvent: (sev, src, msg) => set((s) => ({ events: cap(s.events, mkEv(sev, src, msg), CAP.ev) })),

  setConn: (mode, port = '') => {
    STAGES.forEach((k) => { rxTimes[k] = []; gpsOk[k] = true })
    if (mode === 'IDLE') {
      set((s) => ({ mode, port: '', st: { SUS: { ...s.st.SUS, link: 'DISCONNECTED' }, BOO: { ...s.st.BOO, link: 'DISCONNECTED' } } }))
      return
    }
    const st = emptySt(); st.SUS.link = st.BOO.link = 'WAITING'
    set({ st, mode, port, fake: false, origin: null, badLines: 0, t0: Date.now(), paused: false, frozen: null })
    get().addEvent('INFO', mode === 'LIVE' ? 'USB' : 'Simulation', mode === 'LIVE' ? `Receiver connected on ${port}` : 'Simulation started (fake data)')
  },

  resetSession: () => {
    STAGES.forEach((k) => { rxTimes[k] = []; gpsOk[k] = true })
    const idle = get().mode === 'IDLE'
    const st = emptySt(); st.SUS.link = st.BOO.link = idle ? 'DISCONNECTED' : 'WAITING'
    set({ st, origin: null, badLines: 0, t0: Date.now(), paused: false, frozen: null })
  },

  setPaused: (p) => set((s) => ({ paused: p, frozen: p ? s.st : null })),

  ingestMany: (lines) => {
    const s = get(); const now = Date.now(); const t = (now - s.t0) / 1000
    const st: Record<Stage, StageData> = { SUS: { ...s.st.SUS }, BOO: { ...s.st.BOO } }
    let { origin, fake, badLines } = s
    const evs: Ev[] = []
    const ev = (sev: Sev, stage: Stage | null, src: string, msg: string) => evs.push(mkEv(sev, stage ? `${src} - ${STAGE_NAME[stage]}` : src, msg, now))

    for (const line of lines) {
      const p = parseLine(line)
      if (!p) continue
      if (p.kind === 'BAD') {
        if (p.stage) { st[p.stage].errors++; ev('ERROR', p.stage, 'LoRa', `Invalid telemetry packet - ${p.reason}`) }
        else { badLines++; ev('ERROR', null, 'LoRa', `Invalid telemetry packet - ${p.reason}`) }
        continue
      }
      const d = st[p.stage]
      if (p.kind === 'ERR') { d.errors++; ev('ERROR', p.stage, 'LoRa', `CRC error - frame ignored`); continue }
      if (p.kind === 'FLT') {
        if (p.phase !== d.phase) ev('INFO', p.stage, 'Flight', `Phase: ${p.phase}`)
        d.phase = p.phase; d.flightT = p.t; fake = p.fake
        continue
      }
      d.lastRx = now; d.last = { ...d.last, [p.kind]: now }
      if (p.tms != null) d.lastTms = p.tms

      if (p.kind === 'TEL') {
        if (d.packets === 0) ev('INFO', p.stage, 'LoRa', 'First telemetry packet received')
        d.packets++; rxTimes[p.stage].push(now)
        if (p.seq != null) {                       // sequence counter: losses, duplicates, reordering
          const q = { ...d.seq }
          if (q.last == null) q.last = p.seq
          else {
            const diff = (p.seq - q.last + 65536) % 65536
            if (diff === 0) q.dup++
            else if (diff === 1) q.last = p.seq
            else if (diff < 32768) { q.lost += diff - 1; q.last = p.seq; ev('WARNING', p.stage, 'LoRa', `${diff - 1} packet${diff > 2 ? 's' : ''} lost (sequence gap)`) }
            else if (p.seq <= 5) { q.last = p.seq; ev('INFO', p.stage, 'LoRa', 'Sequence counter restarted') }
            else q.ooo++
          }
          d.seq = q
        }
        d.tel = cap(d.tel, { t, temp: p.temp, press: p.press, alt: p.alt, rssi: p.rssi, snr: p.snr }, CAP.tel)
        d.ext = { alt: ext(d.ext.alt, p.alt), press: ext(d.ext.press, p.press), temp: ext(d.ext.temp, p.temp), rssi: ext(d.ext.rssi, p.rssi), snr: ext(d.ext.snr, p.snr) }
        if (get().rec.on) {
          const g = d.gps[d.gps.length - 1], i = d.imu[d.imu.length - 1], w = d.pwr[d.pwr.length - 1]
          recRows.push([new Date(now).toISOString(), fake ? 'SIM' : 'REAL', p.stage, p.seq ?? '', p.tms ?? '', p.temp, p.press, p.alt, p.rssi, p.snr,
            g?.lat ?? '', g?.lon ?? '', g?.sats ?? '', i?.ax ?? '', i?.ay ?? '', i?.az ?? '', w?.v ?? '', w?.ma ?? ''].join(','))
        }
      } else if (p.kind === 'IMU') d.imu = cap(d.imu, { t, ax: p.ax, ay: p.ay, az: p.az, gx: p.gx, gy: p.gy, gz: p.gz, roll: p.roll, pitch: p.pitch, yaw: p.yaw }, CAP.imu)
      else if (p.kind === 'ACC') d.acc = cap(d.acc, { t, ax: p.ax, ay: p.ay, az: p.az }, CAP.acc)
      else if (p.kind === 'MAG') d.mag = cap(d.mag, { t, mx: p.mx, my: p.my, mz: p.mz }, CAP.mag)
      else if (p.kind === 'PWR') d.pwr = cap(d.pwr, { t, v: p.v, mv: p.mv, ma: p.ma }, CAP.pwr)
      else if (p.kind === 'SD') {
        if (p.state !== d.sd && p.state === 'FAIL') ev('ERROR', p.stage, 'microSD', 'Data logging failed - SD card not initialised')
        d.sd = p.state
      } else if (p.kind === 'GPS') {
        d.gps = cap(d.gps, { t, lat: p.lat, lon: p.lon, alt: p.alt, speed: p.speed, sats: p.sats, fix: p.fix }, CAP.gps)
        if (p.fix > 0) {
          if (!gpsOk[p.stage]) ev('INFO', p.stage, 'GPS', 'GPS fix acquired')
          gpsOk[p.stage] = true
          origin = origin ?? { lat: p.lat, lon: p.lon }
          const { e, n } = toLocal(p.lat, p.lon, origin)
          const ground = d.tel[0]?.alt ?? 0
          d.track = cap(d.track, { e, n, u: (d.tel[d.tel.length - 1]?.alt ?? ground) - ground, t }, CAP.track)
        } else if (gpsOk[p.stage]) { gpsOk[p.stage] = false; ev('WARNING', p.stage, 'GPS', 'GPS fix lost') }
      }
    }
    const patch: Partial<S> = { st, origin, fake, badLines }
    if (evs.length) patch.events = [...s.events, ...evs].slice(-CAP.ev)
    if (s.rec.on) patch.rec = { ...s.rec, count: recRows.length - 1 }
    set(patch)
  },

  tick: () => {
    const s = get(); const now = Date.now()
    const evs: Ev[] = []
    const st = { ...s.st }
    for (const k of STAGES) {
      const d = s.st[k]
      while (rxTimes[k].length && now - rxTimes[k][0] > 3000) rxTimes[k].shift()
      const rate = rxTimes[k].length / 3
      let link: LinkState
      if (s.mode === 'IDLE') link = 'DISCONNECTED'
      else if (!d.lastRx) link = 'WAITING'
      else link = now - d.lastRx > 2500 ? 'STALE' : 'ACTIVE'
      if (d.link === 'ACTIVE' && link === 'STALE') evs.push(mkEv('WARNING', `LoRa - ${STAGE_NAME[k]}`, 'No recent packet - telemetry data stale'))
      if (d.link === 'STALE' && link === 'ACTIVE') evs.push(mkEv('INFO', `LoRa - ${STAGE_NAME[k]}`, 'Communication restored'))
      const comm = s.mode === 'IDLE' ? d.comm : cap(d.comm, { t: (now - s.t0) / 1000, rate, errors: d.errors, lost: d.seq.lost }, CAP.comm)
      st[k] = { ...d, rate, link, comm }
    }
    set({ now, st, ...(evs.length ? { events: [...s.events, ...evs].slice(-CAP.ev) } : {}) })
  },

  recStart: () => {
    recRows = [REC_HEADER]
    set({ rec: { on: true, name: `session_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`, startedAt: Date.now(), endedAt: null, count: 0 } })
    get().addEvent('INFO', 'Logger', 'Recording started')
  },
  recStop: () => {
    set((s) => ({ rec: { ...s.rec, on: false, endedAt: Date.now() } }))
    get().addEvent('INFO', 'Logger', 'Recording completed')
  },
}))

export const getCsv = () => recRows.join('\n') + '\n'
export const getJson = () => {
  const [h, ...rows] = recRows
  const keys = (h ?? REC_HEADER).split(',')
  return JSON.stringify(rows.map((r) => Object.fromEntries(r.split(',').map((v, i) => [keys[i], v === '' ? null : isNaN(Number(v)) ? v : Number(v)]))), null, 2)
}
export const recBytes = () => recRows.reduce((a, r) => a + r.length + 1, 0)

/** Data of one stage (defaults to the selected one). Honors "pause display". */
export function useSD(stage?: Stage): StageData {
  const sel = useStore((s) => s.stage)
  const k = stage ?? sel
  return useStore((s) => (s.paused && s.frozen ? s.frozen[k] : s.st[k]))
}
export const lastOf = <T,>(a: T[]): T | undefined => a[a.length - 1]
