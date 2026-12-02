import { useEffect, useRef, useState } from 'react';
import { cyclingPowerDecoder } from '../utils/dfc';
import { FRESH_MS } from '../utils/measuredPower';

export default function useDfc(clock) {
  const [status, setStatus] = useState('');
  const [live, setLive] = useState(null);
  const [instrumented, setInstrumented] = useState(false);
  const samples = useRef([]);
  const last = useRef(null);
  const session = useRef(null);
  const record = (watts, now) => {
    const { started, elapsed } = clock.current;
    if (started !== null) samples.current.push({ time: elapsed + (now - started), watts });
  };

  useEffect(() => () => session.current?.close(), []);

  async function connect() {
    if (session.current) return;
    let device, characteristic, expiry;
    const decode = cyclingPowerDecoder();
    const clear = () => {
      clearTimeout(expiry);
      last.current = null;
      setLive(null);
    };
    const receive = event => {
      const now = performance.now();
      const reading = decode(event.target.value, now);
      if (!reading) return;
      clearTimeout(expiry);
      setInstrumented(true);
      last.current = { ...reading, now };
      setLive(reading);
      record(reading.watts, now);
      expiry = setTimeout(clear, FRESH_MS);
    };
    const close = () => {
      session.current = null;
      characteristic?.removeEventListener('characteristicvaluechanged', receive);
      device?.removeEventListener('gattserverdisconnected', disconnected);
      device?.gatt.disconnect();
      clearTimeout(expiry);
    };
    const disconnected = () => {
      record(null, performance.now());
      close();
      clear();
      setStatus('DFC disconnected');
    };
    const attempt = { close };
    session.current = attempt;
    setStatus('Connecting…');
    try {
      device = await navigator.bluetooth.requestDevice({ filters: [{ services: ['cycling_power'] }] });
      if (session.current !== attempt) return;
      device.addEventListener('gattserverdisconnected', disconnected);
      const server = await device.gatt.connect();
      if (session.current !== attempt) { device.gatt.disconnect(); return; }
      const service = await server.getPrimaryService('cycling_power');
      characteristic = await service.getCharacteristic('cycling_power_measurement');
      if (session.current !== attempt) return;
      characteristic.addEventListener('characteristicvaluechanged', receive);
      await characteristic.startNotifications();
      if (session.current !== attempt) return;
      setInstrumented(true);
      setStatus('DFC connected');
    } catch (error) {
      if (session.current !== attempt) return;
      close();
      clear();
      setStatus(error.name === 'NotFoundError' ? '' : 'Unable to connect to DFC');
    }
  }

  function start(now) {
    const reading = last.current;
    // A paused or pre-start reading can cover only its remaining freshness.
    if (reading && now - reading.now < FRESH_MS) {
      const time = clock.current.elapsed;
      samples.current.push({ time, watts: reading.watts, expires: time + FRESH_MS - (now - reading.now) });
    }
  }
  return { status, live, instrumented, connect, samples, start, record };
}
