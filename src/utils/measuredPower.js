// A notification describes current power until the next update, for at most 2 s.
export const FRESH_MS = 2000;

export function measuredSeries(samples, end) {
  const spans = [];
  for (let i = 0; i < samples.length; i++) {
    const { time, watts } = samples[i];
    const stop = Math.min(end, samples[i + 1]?.time ?? end, samples[i].expires ?? time + FRESH_MS);
    if (watts != null && stop > time) spans.push({ start: time, end: stop, watts });
  }
  return spans;
}

export function scoreMeasured(samples, end, type, rampPercentage) {
  const ramp = type === 'ramp';
  const length = ramp ? 60000 : 1200000;
  const start = ramp ? 300000 : 0;
  const multiplier = ramp ? rampPercentage : 0.95;
  let best = null;
  let run = [];
  let energy = 0;

  function scoreRun() {
    if (!run.length || run[run.length - 1].end - run[0].start < length) return;
    // The rolling integral changes slope when either window edge crosses a sample.
    const area = time => {
      let lo = 0, hi = run.length - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (run[mid].end < time) lo = mid + 1;
        else hi = mid;
      }
      const span = run[lo];
      return span.energy + (time - span.start) * span.watts;
    };
    for (const span of run) {
      for (const left of [span.start, span.end - length]) {
        if (left < run[0].start || left + length > run[run.length - 1].end) continue;
        const average = (area(left + length) - area(left)) / length;
        best = best === null ? average : Math.max(best, average);
      }
    }
  }

  for (const span of measuredSeries(samples, ramp ? end : Math.min(end, length))) {
    if (span.end <= start) continue;
    if (run.length && span.start > run[run.length - 1].end) {
      scoreRun();
      run = [];
      energy = 0;
    }
    span.start = Math.max(span.start, start);
    run.push({ ...span, energy });
    energy += (span.end - span.start) * span.watts;
  }
  scoreRun();
  return { average: best, multiplier, ftp: best === null ? null : Math.round(best * multiplier) };
}
