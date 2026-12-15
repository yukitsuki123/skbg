export type Origin = { lat: number; lon: number }
const M_PER_DEG = 111320

/** lat/lon -> metres east / north of the origin (flat-earth, fine for a few km) */
export function toLocal(lat: number, lon: number, o: Origin) {
  return {
    e: (lon - o.lon) * M_PER_DEG * Math.cos((o.lat * Math.PI) / 180),
    n: (lat - o.lat) * M_PER_DEG,
  }
}

export const fmtDist = (m: number) => (Math.abs(m) >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${m.toFixed(0)} m`)
