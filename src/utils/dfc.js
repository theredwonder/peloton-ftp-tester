import { FRESH_MS } from './measuredPower';

export function cyclingPowerDecoder() {
  let previous;
  let turns = [];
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
        turns = [];
        previous = { rev, moved: now, rpm: null };
      } else if (rev !== previous.rev) {
        // Timestamp only observed crank advances. DFC may advance its clock
        // on packets with no new revolution.
        turns.push({ rev, tick, now });
        while (turns[0].now < now - 4000) turns.shift();
        const first = turns[0];
        const ticks = (tick - first.tick) & 0xffff;
        const revolutions = (rev - first.rev) & 0xffff;
        const rpm = ticks >= 2048 ? Math.round(revolutions * 60 * 1024 / ticks) : null;
        previous = { rev, moved: now, rpm };
      } else if (now - previous.moved >= FRESH_MS) {
        turns = [];
        previous.rpm = 0;
      }
      previous.seen = now;
      rpm = previous.rpm;
    } else previous = null;
    return { watts, rpm };
  };
}
