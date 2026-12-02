import { scoreMeasured, measuredSeries } from './measuredPower';
import { cyclingPowerDecoder } from './dfc';

const ride = (seconds, power) => Array.from({ length: seconds }, (_, i) => ({
  time: i * 1000, watts: power(i)
}));

test('best rolling minute can start between stages and before the last minute', () => {
  const samples = ride(470, i => i < 300 ? 900 : i >= 325 && i < 385 ? 302 : 50);
  expect(scoreMeasured(samples, 470000, 'ramp', 0.70)).toEqual({ average: 302, ftp: 211, multiplier: 0.70 });
});
test('requires 60 full seconds after warm-up', () => {
  expect(scoreMeasured(ride(360, () => 200), 359999, 'ramp', .72).ftp).toBeNull();
});
test('separate partial windows cannot bridge missing power', () => {
  const samples = ride(400, () => 200).filter(s => s.time < 348000 || s.time > 352000);
  expect(scoreMeasured(samples, 400000, 'ramp', .72).ftp).toBeNull();
});
test('20 minutes weights by duration, includes zero and excludes overtime', () => {
  const samples = ride(1210, i => i < 600 ? 0 : i < 1200 ? 200 : 900);
  samples.splice(601, 0, { time: 600500, watts: 200 });
  expect(scoreMeasured(samples, 1210000, '20min', .72).ftp).toBe(95);
  expect(scoreMeasured(samples, 1199999, '20min', .72).ftp).toBeNull();
});
test('disconnect breaks full coverage even if brief', () => {
  const samples = ride(1200, () => 0);
  samples.splice(4, 0, { time: 3500, watts: null });
  expect(scoreMeasured(samples, 1200000, '20min', .72).ftp).toBeNull();
});
test('freshness at resume expires on original deadline', () => {
  expect(measuredSeries([{ time: 10, watts: 0, expires: 50 }], 3000)).toEqual([{ start: 10, end: 50, watts: 0 }]);
});
test('decodes optional fields, counter and event-time rollover, and coasting', () => {
  const read = cyclingPowerDecoder();
  const v = new DataView(new ArrayBuffer(17));
  v.setUint16(0, 1 | 4 | 16 | 32, true);
  v.setInt16(2, 123, true);
  v.setUint16(13, 65535, true);
  v.setUint16(15, 65000, true);
  expect(read(v, 0)).toEqual({ watts: 123, rpm: null });
  v.setUint16(13, 0, true);
  v.setUint16(15, 488, true);
  expect(read(v, 1000).rpm).toBeNull();
  v.setUint16(13, 2, true);
  v.setUint16(15, 2536, true);
  expect(read(v, 3000).rpm).toBe(60);
  expect(read(v, 4000).rpm).toBe(60);
  expect(read(v, 5000).rpm).toBe(0);
  expect(read(new DataView(v.buffer, 0, 15), 4000)).toBeNull();
});

test('half-second DFC packets give steady cadence across rollover and zero while coasting', () => {
  const read = cyclingPowerDecoder();
  const view = new DataView(new ArrayBuffer(8));
  view.setUint16(0, 32, true);
  for (let i = 0; i <= 20; i++) {
    view.setUint16(4, 65533 + Math.min(8, Math.floor(i / 2)), true);
    view.setUint16(6, 64512 + i * 512, true);
    const { rpm } = read(view, i * 500);
    if (i >= 6 && i < 20) expect(rpm).toBe(60);
    if (i === 20) expect(rpm).toBe(0);
  }
});

test('cadence responds on the next crank advance when speed doubles', () => {
  const read = cyclingPowerDecoder();
  const view = new DataView(new ArrayBuffer(8));
  view.setUint16(0, 32, true);
  function packet(rev, ms) {
    view.setUint16(4, rev, true);
    view.setUint16(6, ms * 1024 / 1000, true);
    return read(view, ms).rpm;
  }
  packet(0, 0);
  packet(1, 1000);
  expect(packet(2, 2000)).toBe(60);
  expect(packet(3, 2500)).toBe(120);
  expect(packet(3, 3000)).toBe(120);
});
