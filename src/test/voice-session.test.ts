import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectionTimeout, connectionTimeoutMessage, createVoiceSession, type Recognition } from '../lib/voice-session';
function setup() {
  vi.useFakeTimers();
  const instance: Recognition = { lang: 'es-AR', continuous: true, interimResults: false, onstart: null, onend: null, onerror: null, onresult: null, start: vi.fn(), abort: vi.fn() };
  const callbacks = { state: vi.fn(), message: vi.fn(), phrase: vi.fn(), failed: vi.fn() };
  const session = createVoiceSession(instance, callbacks); session.start();
  return { instance, callbacks, session };
}
afterEach(() => vi.useRealTimers());
describe('conexión del micrófono', () => {
  it('deja de esperar y permite reintentar si el navegador no responde', () => {
    const { instance, callbacks } = setup(); vi.advanceTimersByTime(connectionTimeout);
    expect(callbacks.state).toHaveBeenLastCalledWith('idle'); expect(callbacks.message).toHaveBeenLastCalledWith(connectionTimeoutMessage); expect(instance.abort).toHaveBeenCalledOnce();
  });
  it('permite cancelar e ignora una activación tardía', () => {
    const { instance, callbacks, session } = setup(); const lateStart = instance.onstart; session.stop(); lateStart?.(); vi.advanceTimersByTime(connectionTimeout);
    expect(callbacks.state).toHaveBeenLastCalledWith('idle'); expect(callbacks.message).not.toHaveBeenCalled();
  });
  it('escucha y procesa comandos al recibir la confirmación', () => {
    const { instance, callbacks } = setup(); instance.onstart?.(); vi.advanceTimersByTime(connectionTimeout);
    instance.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'pausar' } }] });
    expect(callbacks.state).toHaveBeenLastCalledWith('listening'); expect(callbacks.phrase).toHaveBeenCalledWith('pausar'); expect(instance.abort).not.toHaveBeenCalled();
  });
  it('no reintenta indefinidamente cuando termina sin conectarse', () => {
    const { instance, callbacks } = setup(); instance.onend?.();
    expect(instance.start).toHaveBeenCalledOnce(); expect(callbacks.state).toHaveBeenLastCalledWith('idle');
    expect(callbacks.failed).toHaveBeenCalledOnce();
    expect(callbacks.message).toHaveBeenLastCalledWith(expect.stringContaining('El reconocimiento se cerró antes de empezar a escuchar.'));
  });
  it.each(['not-allowed', 'service-not-allowed', 'network', 'audio-capture'])('libera el botón cuando ocurre %s', error => {
    const { instance, callbacks } = setup(); instance.onerror?.({ error });
    expect(callbacks.state).toHaveBeenLastCalledWith('idle'); expect(instance.abort).toHaveBeenCalledOnce();
  });
  it('también limita la espera al reconectar una escucha que terminó', () => {
    const { instance, callbacks } = setup(); instance.onstart?.(); instance.onend?.(); vi.advanceTimersByTime(connectionTimeout);
    expect(instance.start).toHaveBeenCalledTimes(2); expect(callbacks.state).toHaveBeenLastCalledWith('idle');
  });
  it('libera el botón si iniciar arroja un error', () => {
    const { instance, callbacks, session } = setup(); vi.mocked(instance.start).mockImplementation(() => { throw new Error('failed'); }); session.start();
    expect(callbacks.state).toHaveBeenLastCalledWith('idle'); expect(callbacks.message).toHaveBeenLastCalledWith('No se pudo iniciar el micrófono. Volvé a intentar.');
  });
});
