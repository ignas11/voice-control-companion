import { microphoneConstraints, setMicrophoneMonitoring } from '@/lib/microphone';
import { useEffect, useRef, useState } from 'react';
import { Mic, Square, RefreshCw } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function MicrophoneSettings({ selected, onSelect, onTestStart }: { selected: string; onSelect: (id: string) => void; onTestStart: () => void }) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [monitoring, setMonitoring] = useState(false);
  const [level, setLevel] = useState(0);
  const [notice, setNotice] = useState('Permití el acceso para ver los nombres de tus micrófonos.');
  const [recordingUrl, setRecordingUrl] = useState('');
  const session = useRef<{ stream: MediaStream; context: AudioContext; monitor: GainNode; recorder: MediaRecorder | null; frame: number; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  const monitoringEnabled = useRef(false);
  const generation = useRef(0);
  const url = useRef('');
  const mounted = useRef(true);
  function clearRecording() { if (url.current) URL.revokeObjectURL(url.current); url.current = ''; setRecordingUrl(''); }
  function dispose(keepRecording: boolean) {
    generation.current++;
    const current = session.current; session.current = null;
    if (current) {
      setMicrophoneMonitoring(current.monitor.gain, false);
      current.monitor.disconnect();
      cancelAnimationFrame(current.frame);
      if (current.timer) clearTimeout(current.timer);
      if (current.recorder && current.recorder.state !== 'inactive') {
        if (!keepRecording) current.recorder.onstop = null;
        current.recorder.stop();
      }
      current.stream.getTracks().forEach(track => track.stop());
      void current.context.close();
    }
    if (mounted.current) { setTesting(false); setBusy(false); setLevel(0); }
  }
  async function listDevices() {
    const entries = await navigator.mediaDevices.enumerateDevices();
    if (mounted.current) setDevices(entries.filter(device => device.kind === 'audioinput' && device.deviceId && device.deviceId !== 'default'));
  }
  useEffect(() => {
    mounted.current = true;
    const media = navigator.mediaDevices;
    if (!media?.getUserMedia) { setNotice('Este navegador no permite acceder al micrófono. Abrí la app en Google Chrome.'); return; }
    const refresh = () => { void listDevices().catch(() => { if (mounted.current) setNotice('No se pudo actualizar la lista de micrófonos.'); }); };
    refresh(); media.addEventListener('devicechange', refresh);
    return () => { mounted.current = false; dispose(false); if (url.current) URL.revokeObjectURL(url.current); media.removeEventListener('devicechange', refresh); };
  }, []);
  function report(error: unknown) {
    const name = error instanceof Error ? error.name : '';
    setNotice(name === 'NotAllowedError' ? 'Acceso denegado. Permití el micrófono en los permisos del sitio y volvé a intentar.' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'No se encontró ese micrófono. Conectalo o elegí otro dispositivo.' : 'No se pudo abrir el micrófono. Revisá que esté conectado y que otra app no lo esté bloqueando.');
  }
  async function requestAccess() {
    if (!navigator.mediaDevices?.getUserMedia) { setNotice('El acceso al micrófono no está disponible en este navegador.'); return; }
    setBusy(true); const token = ++generation.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      if (!mounted.current || token !== generation.current) return;
      await listDevices(); setNotice('Acceso permitido. Elegí un micrófono y probá tu voz.');
    } catch (error) { if (mounted.current && token === generation.current) report(error); }
    finally { if (mounted.current && token === generation.current) setBusy(false); }
  }
  async function startTest() {
    if (!navigator.mediaDevices?.getUserMedia) { setNotice('El acceso al micrófono no está disponible en este navegador.'); return; }
    onTestStart(); dispose(false); clearRecording(); setBusy(true);
    const token = ++generation.current;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia(microphoneConstraints(selected));
      if (!mounted.current || token !== generation.current) { stream.getTracks().forEach(track => track.stop()); return; }
      context = new AudioContext(); await context.resume();
      if (!mounted.current || token !== generation.current) { stream.getTracks().forEach(track => track.stop()); void context.close(); return; }
      const source = context.createMediaStreamSource(stream); const analyser = context.createAnalyser(); analyser.fftSize = 1024; source.connect(analyser);
      const monitor = context.createGain(); setMicrophoneMonitoring(monitor.gain, monitoringEnabled.current);
      source.connect(monitor); monitor.connect(context.destination);
      const data = new Float32Array(analyser.fftSize);
      const recorder = typeof MediaRecorder === 'undefined' ? null : new MediaRecorder(stream);
      const current = { stream, context, monitor, recorder, frame: 0, timer: null as ReturnType<typeof setTimeout> | null }; session.current = current;
      const chunks: Blob[] = [];
      if (recorder) {
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.onstop = () => {
          if (!mounted.current || session.current || !chunks.length) return;
          if (url.current) URL.revokeObjectURL(url.current);
          url.current = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType })); setRecordingUrl(url.current);
        };
        recorder.start();
      }
      const measure = () => {
        if (session.current !== current) return;
        analyser.getFloatTimeDomainData(data);
        const rms = Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
        setLevel(Math.min(100, Math.round(rms * 400))); current.frame = requestAnimationFrame(measure);
      };
      current.frame = requestAnimationFrame(measure);
      current.timer = setTimeout(() => { dispose(true); setNotice('Prueba terminada. Escuchá la grabación para comprobar cómo suena tu voz.'); }, 8000);
      setBusy(false); setTesting(true); setNotice(recorder ? 'Hablá unos segundos. La prueba termina automáticamente a los 8 segundos.' : 'Hablá para ver el nivel. Este navegador no permite grabar la prueba.');
      await listDevices();
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop()); if (context && session.current?.context !== context) void context.close();
      if (mounted.current && token === generation.current) { dispose(false); report(error); }
    }
  }
  return <section className="microphone-settings" aria-label="Prueba del micrófono">
    <h3><Mic size={18} />Tu micrófono</h3>
    <label htmlFor="microphone-choice">Micrófono para la prueba</label>
    <Select value={selected} onValueChange={id => { dispose(false); clearRecording(); onSelect(id); setNotice('Micrófono seleccionado. Iniciá una nueva prueba.'); }} disabled={busy}>
      <SelectTrigger id="microphone-choice" aria-label="Micrófono para la prueba"><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="default">Predeterminado del sistema</SelectItem>{devices.map((device, i) => <SelectItem key={device.deviceId} value={device.deviceId}>{device.label || `Micrófono ${i + 1}`}</SelectItem>)}</SelectContent>
    </Select>
    <button className="mic-refresh" disabled={busy || testing} onClick={() => void requestAccess()}><RefreshCw size={14} />Permitir acceso y actualizar lista</button>
    <label className="mic-live-choice"><input type="checkbox" checked={monitoring} onChange={event => {
      const enabled = event.target.checked;
      monitoringEnabled.current = enabled; setMonitoring(enabled);
      if (session.current) setMicrophoneMonitoring(session.current.monitor.gain, enabled);
    }} />Escucharme en vivo</label>
    <p className="mic-limit">Usá auriculares antes de activarlo para evitar eco o acoples. Durante la prueba vas a escuchar el micrófono elegido a volumen bajo; puede haber un pequeño retraso. Se apaga al detener la prueba o cerrar esta ventana.</p>
    {testing && monitoring && <p role="status">Escucha en vivo activa. Hablá para escuchar cómo te capta el micrófono.</p>}
    <div className="mic-meter-heading"><span>Nivel de entrada</span><span>{level}%</span></div>
    <div className="mic-meter" role="meter" aria-label="Nivel de entrada del micrófono" aria-valuemin={0} aria-valuemax={100} aria-valuenow={level}><span style={{ width: `${level}%` }} /></div>
    <p role="status">{notice}</p>
    <button className="secondary-button" disabled={busy} onClick={() => testing ? (dispose(true), setNotice('Prueba terminada. Escuchá la grabación para comprobar cómo suena tu voz.')) : void startTest()}>{testing ? <Square size={15} /> : <Mic size={15} />}{busy ? 'Abriendo micrófono…' : testing ? 'Detener prueba' : 'Probar micrófono'}</button>
    {recordingUrl && <div className="mic-recording"><label>Escuchá tu prueba</label><audio aria-label="Grabación de prueba del micrófono" controls src={recordingUrl} /><button className="text-button" onClick={clearRecording}>Borrar grabación</button></div>}
    <p className="mic-limit">La prueba usa el micrófono elegido. Los comandos de voz del navegador usan el micrófono predeterminado de Windows; para cambiarlos, elegilo también en Windows. La grabación se mantiene solo en esta ventana y se descarta al cerrar la configuración.</p>
  </section>;
}
