export type Hs = 'ONLINE' | 'WAITING DATA' | 'DATA STALE'
/** Status is derived only from packets actually received (no packets != power off). */
export const hs = (last: number | undefined, now: number, staleMs = 2500): Hs =>
  last == null ? 'WAITING DATA' : now - last > staleMs ? 'DATA STALE' : 'ONLINE'
