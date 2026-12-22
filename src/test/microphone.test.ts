import { expect, it } from 'vitest';
import { microphoneConstraints } from '../lib/microphone';
it('usa exactamente el micrófono elegido para la prueba', () => {
  expect(microphoneConstraints('usb-microphone')).toEqual({ audio: { deviceId: { exact: 'usb-microphone' } } });
});
it('usa el micrófono del sistema cuando se elige predeterminado', () => {
  expect(microphoneConstraints('default')).toEqual({ audio: true });
});
