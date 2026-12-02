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
        previous = { rev, moved: now, rpm: null };
      } else if (rev !== previous.rev) {
        // Timestamp only observed crank advances. DFC may advance its clock
        // on packets with no new revolution.
        const ticks = (tick - previous.tick) & 0xffff;
        const revolutions = (rev - previous.rev) & 0xffff;
        const rpm = previous.tick !== undefined && ticks > 0
          ? Math.round(revolutions * 60 * 1024 / ticks)
          : null;
        previous = { rev, tick, moved: now, rpm };
      } else if (now - previous.moved >= FRESH_MS) {
        previous.tick = undefined;
        previous.rpm = 0;
      }
      previous.seen = now;
      rpm = previous.rpm;
    } else previous = null;
    return { watts, rpm };
  };
}
