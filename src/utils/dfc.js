import { FRESH_MS } from './measuredPower';

export function cyclingPowerDecoder() {
  let previous;
  return (view, now) => {
    if (view.byteLength < 4) return null;
    const flags = view.getUint16(0, true);
    const watts = view.getInt16(2, true);
    let rpm = null;
    if (flags & 32) {
      const offset = 4 + ((flags & 1) ? 1 : 0) + ((flags & 4) ? 2 : 0) + ((flags & 16) ? 6 : 0);
      if (view.byteLength < offset + 4) return null;
      const rev = view.getUint16(offset, true);
      const tick = view.getUint16(offset + 2, true);
      if (!previous || now - previous.seen > FRESH_MS) {
        previous = { rev, tick, moved: now, rpm: null };
      } else if (tick !== previous.tick) {
        const turns = (rev - previous.rev) & 0xffff;
        const ticks = (tick - previous.tick) & 0xffff;
        previous = { rev, tick, moved: now, rpm: Math.round(turns * 60 * 1024 / ticks) };
      }
      previous.seen = now;
      rpm = now - previous.moved >= FRESH_MS ? 0 : previous.rpm;
    } else previous = null;
    return { watts, rpm };
  };
}
