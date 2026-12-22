export type Recognition = { lang: string; continuous: boolean; interimResults: boolean; onstart: (() => void) | null; onend: (() => void) | null; onerror: ((event: { error: string }) => void) | null; onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; [key: number]: { transcript: string } }> }) => void) | null; start: () => void; abort: () => void };
export const connectionTimeout = 10_000;
export const connectionTimeoutMessage = 'El micrófono no respondió. Permití el acceso en los permisos del sitio y volvé a intentar. Si no estás en Google Chrome, copiá el enlace y abrilo ahí.';
export const unsupportedBrowserMessage = 'Estás usando Opera, y Opera no puede reconocer comandos de voz aunque el micrófono funcione. Copiá el enlace de esta página y abrilo en Google Chrome; ahí tocá «Activar micrófono».';
export function voiceUnsupportedReason(userAgent: string, hasRecognition: boolean): string | null {
  if (/\bOPR\/|\bOpera\b/.test(userAgent)) return unsupportedBrowserMessage;
  if (!hasRecognition) return 'Este navegador no puede reconocer comandos de voz. Copiá el enlace de esta página y abrilo en Google Chrome.';
  return null;
}
export function createVoiceSession(instance: Recognition, callbacks: { state: (state: 'starting' | 'listening' | 'idle') => void; message: (message: string) => void; phrase: (phrase: string) => void; failed?: () => void }) {
  let stopped = false;
  let active = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  function clearTimer() { if (timer !== null) clearTimeout(timer); timer = null; }
  function stop() {
    stopped = true; clearTimer();
    instance.onstart = null; instance.onend = null; instance.onerror = null; instance.onresult = null;
    try { instance.abort(); } catch { /* El navegador puede haber cerrado la sesión. */ }
    callbacks.state('idle');
  }
  function fail(message: string) { stop(); callbacks.message(message); callbacks.failed?.(); }
  function start() {
    if (stopped) return;
    active = false; callbacks.state('starting'); clearTimer();
    timer = setTimeout(() => fail(connectionTimeoutMessage), connectionTimeout);
    try { instance.start(); } catch { fail('No se pudo iniciar el micrófono. Volvé a intentar.'); }
  }
  instance.onstart = () => { if (stopped) return; active = true; clearTimer(); callbacks.state('listening'); callbacks.message('Te escucho. Decí un comando del idioma seleccionado.'); };
  instance.onresult = event => {
    if (stopped || !active) return;
    for (let i = event.resultIndex; i < event.results.length; i++) { const result = event.results[i]; if (result?.isFinal && result[0]) callbacks.phrase(result[0].transcript); }
  };
  instance.onerror = event => {
    if (stopped) return;
    if (event.error === 'no-speech' && active) { callbacks.message('No escuché un comando. Acercate al micrófono y volvé a intentar.'); return; }
    fail(event.error === 'not-allowed' || event.error === 'service-not-allowed'
      ? 'No se permitió el micrófono. Permití el acceso en los permisos del sitio. Si estás en la vista previa, probá abrir la app en otra pestaña de Chrome o Edge.'
      : event.error === 'audio-capture' ? 'No se pudo capturar tu voz. Revisá que el micrófono esté conectado y probalo en Configuración.'
      : event.error === 'network' ? 'Falló la conexión del reconocimiento de voz. Revisá internet y volvé a intentar en Chrome o Edge.'
      : 'El reconocimiento no está disponible. Volvé a activar el micrófono en Chrome o Edge.');
  };
  instance.onend = () => { if (stopped) return; if (active) start(); else fail('El reconocimiento se cerró antes de empezar a escuchar. Probá el micrófono en Configuración: si ahí escuchás tu voz, la captura funciona y lo que falla es el reconocimiento. Abrí la app en otra pestaña de Chrome o Edge y volvé a intentar.'); };
  return { start, stop };
}
