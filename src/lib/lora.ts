// Semtech SX127x LoRa time-on-air + sensitivity (SX1272/3/6/7/8 design guide).
export function airtime(sf: number, bwKhz: number, cr: number, payload: number, crc: boolean, preamble = 8) {
  const tsym = (Math.pow(2, sf) / (bwKhz * 1000)) * 1000 // ms
  const de = tsym > 16 ? 1 : 0
  const num = 8 * payload - 4 * sf + 28 + (crc ? 16 : 0)
  const nPayload = 8 + Math.max(Math.ceil(num / (4 * (sf - 2 * de))) * (cr + 4), 0)
  const ms = (preamble + 4.25) * tsym + nPayload * tsym
  const snrLim: Record<number, number> = { 6: -5, 7: -7.5, 8: -10, 9: -12.5, 10: -15, 11: -17.5, 12: -20 }
  const sens = -174 + 10 * Math.log10(bwKhz * 1000) + 6 + snrLim[sf]
  return { ms, tsym, sens }
}
