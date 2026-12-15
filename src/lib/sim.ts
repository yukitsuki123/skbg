// Built-in simulator: same two-stage flight model and same text lines as the ESP32 firmware.
import type { Phase, Stage } from './parser'

export type Scenario = 'FLIGHT' | 'STATIC' | 'DROPOUT' | 'NO_GPS'
export const SCENARIOS: { id: Scenario; name: string; desc: string }[] = [
  { id: 'FLIGHT', name: 'Two-stage flight', desc: 'Boost, staging, sustainer burn, parachutes, landing' },
  { id: 'STATIC', name: 'Static test', desc: 'Both stages stay on the pad, stable values' },
  { id: 'DROPOUT', name: 'Sustainer link lost', desc: '8 s of silence on one stage; the other keeps going' },
  { id: 'NO_GPS', name: 'GPS unavailable', desc: 'Flight without any GPS packet' },
]

const G = 9.81, LAT0 = 36.8065, LON0 = 10.1815
const rnd = (a: number) => (Math.random() * 2 - 1) * a
const f = (n: number, d = 2) => n.toFixed(d)

class Model {
  tf = 0; z = 0; vz = 0; x = 0; y = 0; vx = 0; vy = 0; aNet = 0
  roll = 0; rollRate = 0; pitch = 0; pitchPrev = 0; yaw = 0
  tB = 0; tS = 0; tB2 = 0; tE = 0; tL = 0
  ph: Phase = 'PAD'
  constructor(public role: Stage) {}

  step(dt: number, hold: boolean) {
    const boo = this.role === 'BOO'
    this.tf += dt
    const v0 = this.vz
    const k = boo && this.ph === 'COAST' ? 0.0012 : 0.0006
    const drag = k * this.vz * Math.abs(this.vz)
    const move = () => { this.z += this.vz * dt }
    switch (this.ph) {
      case 'PAD': if (!hold && this.tf >= 4) { this.ph = 'BOOST'; this.tB = this.tf } break
      case 'BOOST':
        this.vz += (62 - G - drag) * dt; move(); this.vx += 2 * dt; this.vy += 0.8 * dt
        if (this.tf - this.tB >= 3.2) { this.ph = 'STAGING'; this.tS = this.tE = this.tf }
        break
      case 'STAGING':
        this.vz += (-G - drag) * dt; move()
        if (this.tf - this.tS >= 1.5) {
          if (boo) { this.ph = 'COAST'; this.vx -= 1.5; this.vy += 1 } else { this.ph = 'SUSTAIN'; this.tB2 = this.tf }
        }
        break
      case 'SUSTAIN':
        this.vz += (52 - G - drag) * dt; move()
        if (this.tf - this.tB2 >= 3) { this.ph = 'COAST'; this.tE = this.tf }
        break
      case 'COAST':
        this.vz += (-G - drag) * dt; move()
        if (this.vz <= 0) this.ph = 'DROGUE'
        break
      case 'DROGUE': {
        const vt = boo ? 32 : 28
        this.vz += (-G + (G / (vt * vt)) * this.vz * this.vz) * dt; move()
        if (this.z < 350) this.ph = 'MAIN'
        break
      }
      case 'MAIN':
        this.vz += (-(boo ? 8 : 6) - this.vz) * Math.min(1, 1.2 * dt); move()
        if (this.z <= 0) { this.z = 0; this.vz = 0; this.vx = 0; this.vy = 0; this.ph = 'LANDED'; this.tL = this.tf }
        break
      case 'LANDED': return
    }
    if (this.ph !== 'PAD') {
      const w = this.ph === 'DROGUE' || this.ph === 'MAIN' ? 1 : Math.min(1, this.z / 200)
      this.vx += (4 * w - this.vx) * 0.25 * dt; this.vy += (1.5 * w - this.vy) * 0.25 * dt
      this.x += this.vx * dt; this.y += this.vy * dt
    }
    this.aNet = (this.vz - v0) / dt
    const hs = Math.hypot(this.vx, this.vy)
    const burning = this.ph === 'BOOST' || this.ph === 'SUSTAIN'
    this.rollRate = burning ? 140 : this.ph === 'STAGING' || this.ph === 'COAST' ? 90 * Math.exp(-(this.tf - this.tE) * 0.15) : this.ph === 'PAD' ? 0 : 12
    this.roll += this.rollRate * dt
    if (this.roll > 180) this.roll -= 360
    this.pitchPrev = this.pitch
    this.pitch = burning || this.ph === 'STAGING' || this.ph === 'COAST' ? (Math.atan2(hs, Math.max(this.vz, 5)) * 180) / Math.PI : this.ph === 'PAD' ? 0 : 10 * Math.sin(0.9 * this.tf + (boo ? 2 : 0))
    this.yaw = hs > 0.5 ? (Math.atan2(this.vx, this.vy) * 180) / Math.PI : 0
  }
}

export class Simulator {
  private m: Record<Stage, Model> = { SUS: new Model('SUS'), BOO: new Model('BOO') }
  private n = 0
  private frame: Record<Stage, number> = { SUS: 0, BOO: 0 }
  private timer = 0
  constructor(private emit: (line: string) => void, private scenario: Scenario, private speed: number) {}

  start() { this.timer = window.setInterval(() => this.tick(), 100 / this.speed) }
  stop() { window.clearInterval(this.timer) }

  private tick() {
    const hold = this.scenario === 'STATIC'
    this.m.SUS.step(0.1, hold); this.m.BOO.step(0.1, hold)
    if (this.m.SUS.ph === 'LANDED' && this.m.BOO.ph === 'LANDED' && this.m.SUS.tf - this.m.SUS.tL > 8) {
      this.m = { SUS: new Model('SUS'), BOO: new Model('BOO') }; this.frame = { SUS: 0, BOO: 0 }
    }
    this.n++
    this.send(this.n % 2 === 0 ? 'SUS' : 'BOO') // alternate time slots: the two stages never overlap
  }

  private send(r: Stage) {
    const m = this.m[r]
    const fr = ++this.frame[r]
    const seq = fr & 0xffff, tms = Math.round(m.tf * 1000)
    const p = `${r},`, h = `,${seq},${tms},`
    if (this.scenario === 'DROPOUT' && r === 'SUS' && m.tf > 12 && m.tf < 20) return
    if (Math.random() < 0.005) return // lost packet (counter still advanced)
    if (Math.random() < 0.008) { this.emit(`ERR,${r},CRC`); return }

    const dist = Math.hypot(m.x, m.y, m.z), off = r === 'BOO' ? 2 : 0
    const press = 1013.25 * Math.pow(1 - m.z / 44330, 5.255) + rnd(0.03)
    const alt = 44330 * (1 - Math.pow(press / 1013.25, 0.1903))
    this.emit(`${p}TEL${h}${f(21.75 - 0.0065 * m.z + rnd(0.05))},${f(press)},${f(alt)},${f(-45 - off - 18 * Math.log10(1 + dist / 20) + rnd(1.5))},${f(11 - off / 2 - 3.5 * Math.log10(1 + dist / 20) + rnd(0.6))}`)
    const ax = (m.aNet + G) / G
    this.emit(`${p}IMU${h}${f(ax + rnd(0.03), 3)},${f(rnd(0.04), 3)},${f(rnd(0.04), 3)},${f(m.rollRate + rnd(2))},${f((m.pitch - m.pitchPrev) / 0.1 + rnd(1.5))},${f(rnd(2))},${f(m.roll + rnd(0.1))},${f(m.pitch + rnd(0.1))},${f(m.yaw + rnd(0.1))}`)
    this.emit(`${p}ACC${h}${f(Math.max(-16, Math.min(16, ax + rnd(0.06))), 3)},${f(rnd(0.07), 3)},${f(rnd(0.07), 3)}`)
    if (fr % 2 === 0) {
      const a = (m.roll * Math.PI) / 180
      this.emit(`${p}MAG${h}${f(25 * Math.cos(a) + rnd(0.6), 1)},${f(25 * Math.sin(a) + rnd(0.6), 1)},${f(-38 + rnd(0.6), 1)}`)
      if (this.scenario !== 'NO_GPS') {
        this.emit(`${p}GPS${h}${(LAT0 + m.y / 111320).toFixed(6)},${(LON0 + m.x / (111320 * Math.cos((LAT0 * Math.PI) / 180))).toFixed(6)},${f(40 + m.z + rnd(1.5), 1)},${f(Math.hypot(m.vx, m.vy))},${9 + Math.floor(Math.random() * 3)},1`)
      }
    }
    if (fr % 5 === 0) {
      const boost = m.ph === 'BOOST' || m.ph === 'SUSTAIN'
      const ma = 185 + rnd(20) + (boost ? 120 : 0)
      this.emit(`${p}PWR${h}${f(8.38 + rnd(0.01) - (boost ? 0.15 : 0))},${f(ma * 0.1, 1)},${ma.toFixed(0)}`)
      this.emit(`${p}SD${h}${r === 'SUS' ? 'OK' : 'FAIL'}`)
      this.emit(`FLT,${r},${m.ph},${f(m.tf, 1)},SIM`)
    }
  }
}
