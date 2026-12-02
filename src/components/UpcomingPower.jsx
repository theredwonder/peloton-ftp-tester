import React, { useLayoutEffect, useState } from 'react';
import { FRESH_MS } from '../utils/measuredPower';

const offsets = [-45, -30, -15, 0, 15, 30, 45];
const graduations = [0, 0.25, 0.5, 0.75, 1];

export default function UpcomingPower({ activeTime, running, samples, targetAt, watts, duration = Infinity }) {
  const [frame, setFrame] = useState(activeTime);
  useLayoutEffect(() => {
    if (!running) return;
    let id;
    function draw() {
      setFrame(activeTime());
      id = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(id);
  }, [activeTime, running]);

  const now = (running ? frame : activeTime()) / 1000;
  const start = Math.max(0, now - 45);
  const end = Math.min(duration, now + 45);
  const target = targetAt(Math.min(Math.floor(now), duration - 1));
  const low = target > 0 ? target * 0.8 : 0;
  const high = target > 0 ? target * 1.2 : 100;
  const x = seconds => seconds - now + 45;
  const y = power => 100 * (high - power) / (high - low);
  let previousTarget = targetAt(Math.floor(start));
  let steps = '';
  let nextStep;
  if (start < end) {
    steps = `M${x(start)} ${y(previousTarget)}`;
    for (let second = Math.floor(start) + 1; second <= end && second < duration; second++) {
      const value = targetAt(second);
      if (value !== previousTarget) {
        steps += ` H${x(second)} V${y(value)}`;
        if (!nextStep && second > now) nextStep = { second, value };
      }
      previousTarget = value;
    }
    steps += ` H${x(end)}`;
  }

  // Include one preceding point so a continuous segment enters at the left edge.
  let first = samples.length;
  while (first > 0 && samples[first - 1].time >= start * 1000) first--;
  let previous;
  let history = '';
  for (let i = Math.max(0, first - 1); i < samples.length; i++) {
    const sample = samples[i];
    if (sample.time > now * 1000) break;
    // The recorder's resume seed represents a held reading from before resume.
    if (sample.watts == null || sample.expires != null) {
      previous = null;
      continue;
    }
    const continuous = previous && sample.time - previous.time <= FRESH_MS;
    history += `${continuous ? 'L' : 'M'}${x(sample.time / 1000)} ${y(sample.watts)} `;
    previous = sample;
  }
  const cue = watts == null ? '' : watts < low ? 'Power too low' : watts > high ? 'Power too high' : '';

  return (
    <div className="upcoming-power" role="img" aria-label={`Power over 45 seconds before and after Now. Target ${Math.round(target)} watts. Current power: ${watts ?? 'unavailable'}. ${cue} ${nextStep ? `Next target: ${Math.round(nextStep.value)} watts.` : ''}`}>
      <div className="upcoming-scale" aria-hidden="true">
        {graduations.map(f => <span key={f} style={{ top: `${100 * f}%` }}>{Math.round(high - f * (high - low))} W</span>)}
      </div>
      <div className="upcoming-plot">
        <svg viewBox="0 0 90 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={steps} stroke="var(--target-ink)" strokeWidth="3" />
          <path d={history} stroke="var(--current-ink)" strokeWidth="2" />
        </svg>
        {nextStep && (
          <div className="step-label-row" aria-hidden="true" style={{
            '--edge': `${100 * x(nextStep.second) / 90}%`,
            bottom: `clamp(3px, calc(${100 - y(nextStep.value)}% + 3px), calc(100% - 1.5em))`
          }}>
            <span>{Math.round(nextStep.value)} W</span>
          </div>
        )}
        {watts != null && <span className="live-power-dot" style={{ top: `${Math.max(0, Math.min(100, y(watts)))}%` }} />}
        {cue && <span className={'range-cue ' + (watts < low ? 'low' : 'high')}>{cue}</span>}
      </div>
      <div className="upcoming-time" aria-hidden="true">
        {offsets.map(t => <span key={t} style={{ left: `${(t + 45) / 90 * 100}%` }}>{t === 0 ? 'Now' : (t > 0 ? '+' + t : '−' + -t) + ' s'}</span>)}
      </div>
    </div>
  );
}
