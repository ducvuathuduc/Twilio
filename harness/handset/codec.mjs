// G.711 µ-law with signed 16-bit PCM in the browser.
export function decode(byte) {
  const bits=~byte & 255
  const magnitude=(((bits & 15) * 8 + 132) << ((bits >> 4) & 7)) - 132
  return bits & 128 ? -magnitude : magnitude
}

export function encode(sample) {
  const value=Math.min(32635,Math.abs(sample))+132
  const exponent=Math.floor(Math.log2(value))-7
  const mantissa=(value >> (exponent+3)) & 15
  return ~((sample<0 ? 128 : 0) | (exponent << 4) | mantissa) & 255
}
