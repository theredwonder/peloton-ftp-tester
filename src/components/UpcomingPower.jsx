import React from 'react';

const horizon = 90;

export default function UpcomingPower({ elapsed, targetAt, watts, duration = Infinity }) {
  const end = Math.max(0, Math.min(horizon, duration - elapsed));
  const steps = [];
  for (let offset = 0; offset < end; offset++) {
    const target = targetAt(elapsed + offset);
    if (!steps.length || target !== steps[steps.length - 1].target) steps.push({ offset, target });
  }

  const values = steps.map(step => step.target);
  if (watts != null) values.push(watts);
  const low = Math.min(0, ...values);
  const high = Math.max(100, Math.ceil((Math.max(0, ...values) + 20) / 50) * 50);
  const y = power => 100 * (high - power) / (high - low);
  const line = steps.map(({ offset, target }, i) => (
    i === 0 ? `M0 ${y(target)}` : `H${offset} V${y(target)}`
  )).join(' ');

  return (
    <div className="upcoming-power" role="img" aria-label={`Upcoming target power, next 90 seconds. Current power: ${watts == null ? 'unavailable' : watts + ' watts'}.`}>
      <div className="upcoming-scale" aria-hidden="true"><span>{high} W</span><span>{low} W</span></div>
      <div className="upcoming-plot">
        <svg viewBox="0 0 90 100" preserveAspectRatio="none" aria-hidden="true">
          {line && <path d={`${line} H${end}`} fill="none" stroke="var(--target-ink)" strokeWidth="4" vectorEffect="non-scaling-stroke" />}
        </svg>
        {watts != null && <span className="live-power-dot" style={{ top: `${y(watts)}%` }} />}
      </div>
      <div className="upcoming-time" aria-hidden="true"><strong>Now</strong><span>+30 s</span><span>+60 s</span><span>+90 s</span></div>
    </div>
  );
}
