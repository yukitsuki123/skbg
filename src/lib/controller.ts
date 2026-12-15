// Glues USB / simulator -> store. Lines are queued and flushed 10x per second
// so the UI never re-renders per packet.
import { useStore } from './store'
import { Simulator, Scenario } from './sim'
import { connectPort, disconnectPort, subscribe } from './bridge'

let queue: string[] = []
let sim: Simulator | null = null
let started = false

export async function initController() {
  if (started) return
  started = true
  setInterval(() => {
    if (!queue.length) return
    const q = queue; queue = []
    useStore.getState().ingestMany(q)
  }, 100)
  setInterval(() => useStore.getState().tick(), 500)
  await subscribe(
    (l) => { if (useStore.getState().mode === 'LIVE') queue.push(l) },
    (msg) => {
      const s = useStore.getState()
      s.addEvent('ERROR', 'USB', `USB disconnected / serial error: ${msg}`)
      s.setConn('IDLE')
    },
  )
}

export function stopSim() {
  sim?.stop(); sim = null; queue = []
}

export async function connectUsb(port: string, baud: number) {
  stopSim()
  await connectPort(port, baud)
  queue = []
  useStore.getState().setConn('LIVE', port)
}

export async function disconnectUsb() {
  await disconnectPort()
  const s = useStore.getState()
  if (s.mode === 'LIVE') s.addEvent('WARNING', 'USB', 'USB disconnected by user')
  s.setConn('IDLE')
}

export async function startSim(scn: Scenario, speed: number) {
  if (useStore.getState().mode === 'LIVE') await disconnectUsb()
  stopSim()
  useStore.getState().setConn('SIM')
  useStore.setState({ fake: true })
  sim = new Simulator((l) => queue.push(l), scn, speed)
  sim.start()
}

export function stopSimulation() {
  stopSim()
  const s = useStore.getState()
  if (s.mode === 'SIM') { s.addEvent('INFO', 'Simulation', 'Simulation stopped'); s.setConn('IDLE') }
}
