import { useStore, useSD, lastOf } from '../lib/store'
import { STAGE_NAME } from '../lib/parser'
import { C } from '../lib/theme'
import { Chart, pts } from '../components/Chart'
import { Panel, Readout, SectionTitle, KV, Chip } from '../components/ui'

export default function Telemetry() {
  const stage = useStore((s) => s.stage)
  const d = useSD()
  const t = lastOf(d.tel), i = lastOf(d.imu), a = lastOf(d.acc), m = lastOf(d.mag), w = lastOf(d.pwr)
  const gnd = d.tel[0]?.alt
  const mag3 = (x: { ax: number; ay: number; az: number }) => Math.hypot(x.ax, x.ay, x.az)
  const sd = d.sd
  return (
    <div className="grid grid-cols-12 gap-4 p-5">
      <div className="col-span-12 flex items-center gap-3">
        <h2 className="title text-4xl">{STAGE_NAME[stage]}</h2>
        <span className="text-sm text-steel">Use the stage switch in the header to change stage. Every value is labelled with its source sensor.</span>
      </div>

      <SectionTitle sub="GY-63 (MS5611): measures pressure and temperature">Barometer</SectionTitle>
      <Panel className="col-span-12 lg:col-span-4" title="Temperature (measured)">
        <Readout v={t?.temp} unit="°C" size="md" dec={2} />
        <Chart series={[{ name: 'Temperature', color: C.cream, pts: pts(d.tel, (x) => x.temp), fill: true }]} height={150} decimals={1} />
      </Panel>
      <Panel className="col-span-12 lg:col-span-4" title="Pressure (measured)">
        <Readout v={t?.press} unit="hPa" size="md" dec={2} />
        <Chart series={[{ name: 'Pressure', color: C.cream, pts: pts(d.tel, (x) => x.press), fill: true }]} height={150} decimals={1} />
      </Panel>
      <Panel className="col-span-12 lg:col-span-4" title="Altitude (calculated)" right={<Chip tone="info">Estimate</Chip>}>
        <Readout v={t?.alt} unit="m" size="md" dec={1} />
        <Chart series={[{ name: 'Altitude', color: C.lit, pts: pts(d.tel, (x) => x.alt), fill: true }]} height={150} decimals={0} />
        <KV k="Reference pressure" v="1013.25 hPa (sea level)" />
        <KV k="Ground reading (first packet)" v={gnd == null ? '—' : `${gnd.toFixed(1)} m`} />
        <KV k="Height above ground" v={t && gnd != null ? `${(t.alt - gnd).toFixed(1)} m` : '—'} />
      </Panel>

      <SectionTitle sub="BNO055: orientation computed by the sensor. Axis convention to confirm with the electronics team.">Inertial</SectionTitle>
      <Panel className="col-span-12 lg:col-span-4" title="Acceleration (g)">
        <Chart legend height={180} decimals={1} series={[{ name: 'X', color: C.lit, pts: pts(d.imu, (x) => x.ax) }, { name: 'Y', color: C.cream, pts: pts(d.imu, (x) => x.ay) }, { name: 'Z', color: C.mist, pts: pts(d.imu, (x) => x.az) }]} />
        <div className="mt-2 text-xs text-mist">Magnitude <b className="text-cream">{i ? mag3(i).toFixed(2) : '—'}</b> g</div>
      </Panel>
      <Panel className="col-span-12 lg:col-span-4" title="Angular velocity (°/s)">
        <Chart legend height={180} decimals={0} series={[{ name: 'X', color: C.lit, pts: pts(d.imu, (x) => x.gx) }, { name: 'Y', color: C.cream, pts: pts(d.imu, (x) => x.gy) }, { name: 'Z', color: C.mist, pts: pts(d.imu, (x) => x.gz) }]} />
      </Panel>
      <Panel className="col-span-12 lg:col-span-4" title="Orientation (°)">
        <Chart legend height={180} decimals={0} series={[{ name: 'Roll', color: C.lit, pts: pts(d.imu, (x) => x.roll) }, { name: 'Pitch', color: C.cream, pts: pts(d.imu, (x) => x.pitch) }, { name: 'Yaw', color: C.mist, pts: pts(d.imu, (x) => x.yaw) }]} />
        <div className="mt-2 text-xs text-steel">Calibration status is not part of the current frame.</div>
      </Panel>

      <SectionTitle sub="ADXL345 against BNO055 on the same axis">Accelerometer</SectionTitle>
      <Panel className="col-span-12 lg:col-span-4" title="ADXL345 (g)">
        <Chart legend height={170} decimals={1} series={[{ name: 'X', color: C.lit, pts: pts(d.acc, (x) => x.ax) }, { name: 'Y', color: C.cream, pts: pts(d.acc, (x) => x.ay) }, { name: 'Z', color: C.mist, pts: pts(d.acc, (x) => x.az) }]} />
        <div className="mt-2 text-xs text-mist">Magnitude <b className="text-cream">{a ? mag3(a).toFixed(2) : '—'}</b> g · range ±16 g</div>
      </Panel>
      <Panel className="col-span-12 lg:col-span-8" title="Comparison on X axis (g)">
        <Chart legend height={190} decimals={1} series={[{ name: 'BNO055', color: C.lit, pts: pts(d.imu, (x) => x.ax) }, { name: 'ADXL345', color: C.cream, pts: pts(d.acc, (x) => x.ax), width: 1.3 }]} />
      </Panel>

      <SectionTitle sub="GY-271: magnetic reference">Magnetometer</SectionTitle>
      <Panel className="col-span-12 lg:col-span-8" title="Magnetic field (µT)">
        <Chart legend height={170} decimals={0} series={[{ name: 'X', color: C.lit, pts: pts(d.mag, (x) => x.mx) }, { name: 'Y', color: C.cream, pts: pts(d.mag, (x) => x.my) }, { name: 'Z', color: C.mist, pts: pts(d.mag, (x) => x.mz) }]} />
      </Panel>
      <Panel className="col-span-12 lg:col-span-4" title="Latest field">
        <KV k="X" v={m ? `${m.mx.toFixed(1)} µT` : '—'} /><KV k="Y" v={m ? `${m.my.toFixed(1)} µT` : '—'} /><KV k="Z" v={m ? `${m.mz.toFixed(1)} µT` : '—'} />
        <KV k="Magnitude" v={m ? `${Math.hypot(m.mx, m.my, m.mz).toFixed(1)} µT` : '—'} />
      </Panel>

      <SectionTitle sub="INA3221: channel names must match the real wiring">Power and storage</SectionTitle>
      <Panel className="col-span-12 lg:col-span-4" title="Bus voltage">
        <Readout v={w?.v} unit="V" size="md" dec={2} />
        <Chart height={140} decimals={2} series={[{ name: 'Voltage', color: C.cream, pts: pts(d.pwr, (x) => x.v), fill: true }]} />
      </Panel>
      <Panel className="col-span-12 lg:col-span-4" title="Current">
        <Readout v={w?.ma} unit="mA" size="md" dec={0} />
        <Chart height={140} decimals={0} series={[{ name: 'Current', color: C.lit, pts: pts(d.pwr, (x) => x.ma), fill: true }]} />
      </Panel>
      <Panel className="col-span-12 lg:col-span-4" title="Power and microSD">
        <Readout v={w ? (w.v * w.ma) / 1000 : undefined} unit="W (calculated)" size="md" dec={2} />
        <div className="mt-2">
          <KV k="Shunt voltage" v={w ? `${w.mv.toFixed(1)} mV` : '—'} />
          <KV k="microSD" v={sd == null ? 'Not reported' : sd === 'OK' ? 'Logging' : sd === 'FAIL' ? 'Init failed' : 'Not fitted'} tone={sd === 'FAIL' ? 'err' : sd === 'OK' ? 'ok' : undefined} />
        </div>
        <p className="mt-2 text-xs text-steel">The microSD is still being validated on the real hardware. It is not shown as working until the stage reports it.</p>
      </Panel>
    </div>
  )
}
