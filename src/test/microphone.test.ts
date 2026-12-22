import { expect, it } from 'vitest';
import { microphoneConstraints, setMicrophoneMonitoring } from '../lib/microphone';
it('usa exactamente el micrófono elegido para la prueba', () => {
  expect(microphoneConstraints('usb-microphone')).toEqual({ audio: { deviceId: { exact: 'usb-microphone' } } });
});
it('usa el micrófono del sistema cuando se elige predeterminado', () => {
  expect(microphoneConstraints('default')).toEqual({ audio: true });
});
it('reproduce el micrófono a volumen bajo cuando se activa la escucha en vivo', () => {
  const gain = { value: 0 };
  setMicrophoneMonitoring(gain, true);
  expect(gain.value).toBe(0.25);
});
it('silencia la salida del micrófono cuando se desactiva la escucha en vivo', () => {
  const gain = { value: 0.25 };
  setMicrophoneMonitoring(gain, false);
  expect(gain.value).toBe(0);
});
