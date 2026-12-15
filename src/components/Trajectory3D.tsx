import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import type { V3 } from '../lib/store'
import { fmtDist } from '../lib/geo'

// A unit cube that auto-scales to the flight. Floor = ground, up = altitude.
// Line = trajectory (GPS position + barometric height), blue ring = launch pad.

function labelSprite(text: string) {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#AEB8D6'; g.font = '600 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText(text, 32, 34)
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))
  s.scale.set(0.09, 0.09, 1)
  return s
}

// tracks[0] = Sustainer, tracks[1] = Booster
const HEX = [0x6f8cff, 0xf2e6d6]
export function Trajectory3D({ tracks }: { tracks: V3[][] }) {
  const host = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLDivElement>(null)
  const api = useRef<{ update: (t: V3[][]) => void } | null>(null)
  const latest = useRef(tracks)
  latest.current = tracks

  useEffect(() => {
    const el = host.current!
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 50)
    camera.position.set(2.0, 1.15, 2.0)
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    el.appendChild(renderer.domElement)
    renderer.domElement.style.display = 'block'

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enablePan = false; controls.enableDamping = true
    controls.autoRotate = true; controls.autoRotateSpeed = 0.7
    controls.minDistance = 1.3; controls.maxDistance = 5
    controls.addEventListener('start', () => { controls.autoRotate = false })

    // the cube
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x16296e, transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false })))
    scene.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xaeb8d6, transparent: true, opacity: 0.5 })))
    const grid = new THREE.GridHelper(1, 10, 0x5c6787, 0x2a3558)
    grid.position.y = -0.5
    ;(grid.material as THREE.Material).transparent = true
    ;(grid.material as THREE.Material).opacity = 0.7
    scene.add(grid)
    const north = labelSprite('N'); north.position.set(0, -0.5, -0.58); scene.add(north)

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.03, 32), new THREE.MeshBasicMaterial({ color: 0x1e48ff, side: THREE.DoubleSide }))
    ring.rotation.x = -Math.PI / 2; scene.add(ring)

    const mats: LineMaterial[] = []
    const objs = [0, 1].map((i) => {
      const mat = new LineMaterial({ color: 0xffffff, linewidth: 3, vertexColors: true })
      const shMat = new LineMaterial({ color: HEX[i], linewidth: 1.4, transparent: true, opacity: 0.45 })
      mats.push(mat, shMat)
      const line = new Line2(new LineGeometry(), mat), shadow = new Line2(new LineGeometry(), shMat)
      line.frustumCulled = shadow.frustumCulled = false
      const marker = new THREE.Mesh(new THREE.SphereGeometry(0.022, 20, 20), new THREE.MeshBasicMaterial({ color: 0xffffff }))
      marker.add(new THREE.Mesh(new THREE.SphereGeometry(0.046, 20, 20), new THREE.MeshBasicMaterial({ color: HEX[i], transparent: true, opacity: 0.4, depthWrite: false })))
      const dropGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])
      const drop = new THREE.Line(dropGeo, new THREE.LineBasicMaterial({ color: 0x5c6787, transparent: true, opacity: 0.8 }))
      line.visible = shadow.visible = marker.visible = drop.visible = false
      scene.add(line, shadow, marker, drop)
      return { line, shadow, marker, drop, dropGeo }
    })
    ring.visible = false

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h, false)
      renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'
      camera.aspect = w / h; camera.updateProjectionMatrix()
      mats.forEach((m) => m.resolution.set(w, h))
    }
    const ro = new ResizeObserver(resize); ro.observe(el); resize()

    const lo = new THREE.Color(0x5c6787), tmp = new THREE.Color()

    api.current = {
      update(trs) {
        const all = trs.flat()
        if (!all.length) { objs.forEach((o) => { o.line.visible = o.shadow.visible = o.marker.visible = o.drop.visible = false }); ring.visible = false; return }
        let minE = 0, maxE = 0, minN = 0, maxN = 0, maxU = 0
        for (const p of all) { minE = Math.min(minE, p.e); maxE = Math.max(maxE, p.e); minN = Math.min(minN, p.n); maxN = Math.max(maxN, p.n); maxU = Math.max(maxU, p.u) }
        const s = Math.max(maxE - minE, maxN - minN, maxU, 100) * 1.15
        const cE = (minE + maxE) / 2, cN = (minN + maxN) / 2
        const X = (e: number) => (e - cE) / s, Z = (n: number) => -(n - cN) / s, Y = (u: number) => u / s - 0.5

        trs.forEach((tr, i) => {
          const o = objs[i]
          if (!tr.length) { o.line.visible = o.shadow.visible = o.marker.visible = o.drop.visible = false; return }
          const hi = new THREE.Color(HEX[i])
          const pos: number[] = [], flr: number[] = [], col: number[] = []
          const top = Math.max(...tr.map((q) => q.u), 1)
          for (const q of tr) {
            pos.push(X(q.e), Y(q.u), Z(q.n)); flr.push(X(q.e), -0.499, Z(q.n))
            tmp.copy(lo).lerp(hi, Math.min(1, Math.max(0, q.u / top))); col.push(tmp.r, tmp.g, tmp.b)
          }
          if (tr.length === 1) { pos.push(...pos); flr.push(...flr); col.push(...col) }
          const g1 = new LineGeometry(); g1.setPositions(pos); g1.setColors(col)
          const g2 = new LineGeometry(); g2.setPositions(flr)
          o.line.geometry.dispose(); o.shadow.geometry.dispose()
          o.line.geometry = g1; o.shadow.geometry = g2
          const last = tr[tr.length - 1]
          o.marker.position.set(X(last.e), Y(last.u), Z(last.n))
          o.dropGeo.setFromPoints([o.marker.position.clone(), new THREE.Vector3(o.marker.position.x, -0.499, o.marker.position.z)])
          o.line.visible = o.shadow.visible = o.marker.visible = o.drop.visible = true
        })
        ring.position.set(X(0), -0.498, Z(0)); ring.visible = true
        if (label.current) label.current.textContent = `Cube edge ${fmtDist(s)}`
      },
    }
    api.current.update(latest.current)

    let raf = 0
    const loop = () => { raf = requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera) }
    loop()

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose()
      objs.forEach((o) => { o.line.geometry.dispose(); o.shadow.geometry.dispose() }); renderer.dispose()
      el.removeChild(renderer.domElement); api.current = null
    }
  }, [])

  useEffect(() => { api.current?.update(tracks) }, [tracks[0], tracks[1]])

  return (
    <div className="relative h-full min-h-[240px] w-full">
      <div ref={host} className="absolute inset-0" />
      <div ref={label} className="pointer-events-none absolute bottom-2 left-3 text-xs text-steel" />
      <div className="pointer-events-none absolute bottom-2 right-3 text-xs text-steel">Drag to rotate</div>
    </div>
  )
}
