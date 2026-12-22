import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, AudioLines, Check, ChevronRight, CircleHelp, Command, Globe2, Headphones, LayoutDashboard, Mic, MicOff, Monitor, MoreHorizontal, Pause, Play, Settings2, ShieldCheck, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { MicrophoneSettings } from '@/components/microphone-settings';
import { WindowsSettings } from '@/components/windows-settings';
import { UpdateNotice } from '@/components/update-notice';
import { ThemeToggle } from '@/components/theme-toggle';
import { currentRelease } from '@/lib/releases';
import { loadPreferences, savePreferences } from '@/lib/preferences';
import { loadWindowsToken, sendWindowsCommand } from '@/lib/windows-bridge';
import { createVoiceSession, voiceUnsupportedReason, type Recognition } from '@/lib/voice-session';
import { applyCommand, commands, languages, matchCommand, type Action, type Language, type Playback } from '@/lib/voice-commands';

export const Route = createFileRoute('/')({
  head: () => ({ meta: [ { title: 'Vox — Tu voz tiene el control' }, { name: 'description', content: 'Probá el control por voz de audio: pausá, reanudá y ajustá el volumen con comandos en español, inglés y portugués.' }, { property: 'og:title', content: 'Vox — Tu voz tiene el control' }, { property: 'og:description', content: 'Tu espacio para probar comandos de voz, sin tocar el teclado.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' } ] }),
  component: Index,
});
type VoiceWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
const actionIcons = { pause: Pause, play: Play, up: ArrowUp, down: ArrowDown, mute: VolumeX, unmute: Volume2 };
function Index() {
  const [language, setLanguage] = useState<Language>('es');
  const [ready, setReady] = useState(false);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [starting, setStarting] = useState(false);
  const [voiceFailed, setVoiceFailed] = useState(false);
  const [message, setMessage] = useState('Activá el micrófono y decí tu primer comando.');
  const [playback, setPlayback] = useState<Playback>({ playing: false, volume: 50, muted: false });
  const [history, setHistory] = useState<{ phrase: string; label: string; time: string }[]>([]);
  const [panel, setPanel] = useState<'commands' | 'settings' | 'help' | 'windows' | null>(null);
  const [input, setInput] = useState('');
  const [selectedMicrophone, setSelectedMicrophone] = useState('default');
  const [windowsToken, setWindowsToken] = useState('');
  const [windowsConnected, setWindowsConnected] = useState(false);
  const session = useRef<ReturnType<typeof createVoiceSession> | null>(null);
  const audio = useRef<{ context: AudioContext; gain: GainNode } | null>(null);
  const firstSave = useRef(true);
  useEffect(() => {
    setReady(true);
    const w = window as VoiceWindow;
    setSupported(voiceUnsupportedReason(navigator.userAgent, Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition)) === null);
    const saved = loadPreferences();
    setLanguage(saved.language);
    setSelectedMicrophone(saved.microphone);
    setWindowsToken(loadWindowsToken());
    setPlayback(state => ({ ...state, volume: saved.volume }));
    return () => { session.current?.stop(); session.current = null; void audio.current?.context.close(); };
  }, []);
  useEffect(() => {
    if (audio.current) audio.current.gain.gain.setTargetAtTime(playback.playing && !playback.muted ? playback.volume / 100 * 0.07 : 0, audio.current.context.currentTime, 0.08);
  }, [playback]);
  useEffect(() => {
    if (firstSave.current) { firstSave.current = false; return; }
    savePreferences({ language, microphone: selectedMicrophone, volume: playback.volume });
  }, [language, selectedMicrophone, playback.volume]);
  async function ensureAudio() {
    if (!audio.current) {
      const context = new AudioContext();
      const gain = context.createGain(); gain.gain.value = 0; gain.connect(context.destination);
      [174.61, 261.63, 349.23].forEach(frequency => { const oscillator = context.createOscillator(); oscillator.frequency.value = frequency; oscillator.connect(gain); oscillator.start(); });
      audio.current = { context, gain };
    }
    await audio.current.context.resume();
  }
  async function execute(action: Action, phrase: string) {
    const label = commands.find(c => c.action === action)?.label ?? '';
    if (windowsConnected) {
      try {
        const windowsAudio = await sendWindowsCommand(action, windowsToken);
        setPlayback(state => ({ ...state, ...windowsAudio }));
        setHistory(items => [{ phrase, label: `${label} · Windows`, time: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) }, ...items].slice(0, 20));
        setMessage(`Comando enviado a Windows: ${label.toLowerCase()}.`);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Windows no pudo ejecutar el comando.');
      }
      return;
    }
    setPlayback(state => applyCommand(state, action));
    setHistory(items => [{ phrase, label, time: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) }, ...items].slice(0, 20));
    setMessage(`Comando reconocido: ${label.toLowerCase()}.`);
  }
  function process(phrase: string) {
    const action = matchCommand(phrase, language);
    if (action) void execute(action, phrase);
    else setMessage(`No reconocí «${phrase}». Probá uno de los comandos de abajo.`);
  }
  function toggleMic() {
    setVoiceFailed(false);
    if (listening || starting) { session.current?.stop(); session.current = null; setMessage('Micrófono desactivado. Podés volver a activarlo cuando quieras.'); return; }
    const w = window as VoiceWindow; const Constructor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    const unsupported = voiceUnsupportedReason(navigator.userAgent, Boolean(Constructor));
    if (unsupported || !Constructor) { setMessage(unsupported ?? ''); setVoiceFailed(true); return; }
    session.current?.stop();
    try {
      const instance = new Constructor(); instance.lang = languages[language].locale; instance.continuous = true; instance.interimResults = false;
      session.current = createVoiceSession(instance, {
        state: state => { setStarting(state === 'starting'); setListening(state === 'listening'); },
        message: setMessage, phrase: process, failed: () => setVoiceFailed(true),
      });
      setMessage('Permití el acceso al micrófono en tu navegador. Si no aparece el permiso, revisá los permisos del sitio.');
      session.current.start();
    } catch { setStarting(false); setListening(false); setMessage('No se pudo iniciar el micrófono. Volvé a intentar en Google Chrome.'); }
  }
  function changeLanguage(value: string) { if (value !== 'es' && value !== 'en' && value !== 'pt') return; session.current?.stop(); session.current = null; setListening(false); setStarting(false); setLanguage(value); setMessage('Idioma actualizado. Activá el micrófono para probar los nuevos comandos.'); }
  async function demoAction(action: Action) { try { if (!windowsConnected) await ensureAudio(); await execute(action, commands.find(c => c.action === action)?.phrases[language][0] ?? action); } catch { setMessage(windowsConnected ? 'No se pudo enviar el comando a Windows.' : 'No se pudo reproducir el audio de prueba.'); } }
  const languagePicker = <Select value={language} onValueChange={changeLanguage}><SelectTrigger aria-label="Idioma de los comandos" className="language-select"><Globe2 size={16} /><SelectValue /></SelectTrigger><SelectContent>{Object.entries(languages).map(([key, item]) => <SelectItem key={key} value={key}>{item.label}</SelectItem>)}</SelectContent></Select>;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Vox inicio"><AudioLines size={30} strokeWidth={2.7} /><span>vox<span className="brand-dot">.</span></span></a>
        <span className="sidebar-label">TU ESPACIO</span>
        <nav aria-label="Navegación principal">
          <button className={!panel ? 'nav-item active' : 'nav-item'} onClick={() => setPanel(null)}><LayoutDashboard size={19} />Panel de control<span className="nav-dot" /></button>
          <button className="nav-item" onClick={() => setPanel('commands')}><Command size={19} />Comandos de voz</button>
          <button className="nav-item" onClick={() => setPanel('settings')}><Settings2 size={19} />Configuración</button>
        </nav>
        <div className="sidebar-bottom">
          <div className="desktop-promo"><div className="promo-icon"><Monitor size={20} /><span>WINDOWS</span></div><h3>Más allá del navegador.</h3><p>Tu voz, al mando de Windows.</p><button onClick={() => setPanel('windows')}>Conectar con Windows<ArrowRight size={15} /></button></div>
          <button className="nav-item help-nav" onClick={() => setPanel('help')}><CircleHelp size={19} />Ayuda y primeros pasos<ArrowUp size={14} /></button>
          <div className="sidebar-footer"><span className="mini-brand">vox.</span><span>Versión web · {currentRelease.web.version}</span></div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar"><div className="breadcrumb">Tu espacio <ChevronRight size={13} /><span>Panel de control</span></div><div className="topbar-right"><ThemeToggle /><button className="icon-button" aria-label="Abrir configuración de audio" onClick={() => setPanel('settings')}><Settings2 size={20} /></button><span className="web-badge"><span />{windowsConnected ? 'Windows conectado' : 'Prueba web'}</span><button className="icon-button" aria-label="Abrir ayuda" onClick={() => setPanel('help')}><CircleHelp size={20} /></button><div className="avatar">IG</div></div></header>
        <UpdateNotice token={windowsToken} connected={windowsConnected} onConnectionChange={setWindowsConnected} onBeforeUpdate={() => { session.current?.stop(); session.current = null; setListening(false); setStarting(false); setPlayback(state => ({ ...state, playing: false })); }} />
        <main>
          <div className="page-heading"><div><div className="eyebrow">MENOS TECLADO. MÁS COMODIDAD.</div><h1>Tu voz tiene el control<span>.</span></h1><p>Ponete cómodo. Nosotros escuchamos.</p></div>{languagePicker}</div>
          <section className={`voice-card ${listening ? 'is-listening' : ''}`} aria-label="Control del micrófono">
            <div className="voice-top"><span className="voice-tag"><span />{listening ? 'ESCUCHA ACTIVADA' : 'LISTO CUANDO VOS ESTÉS'}</span><span className="voice-version">CONTROL POR VOZ <AudioLines size={15} /></span></div>
            <div className="voice-center"><div className="mic-orbit"><div className="mic-core">{listening ? <Mic size={36} /> : <MicOff size={33} />}</div></div><h2>{starting ? 'Conectando micrófono…' : listening ? 'Te estamos escuchando.' : voiceFailed ? 'No se pudo activar la escucha.' : 'Todo empieza con tu voz.'}</h2><p>{listening ? `Probá decir «${commands[0]?.phrases[language][0]}».` : voiceFailed ? message : 'Activá el micrófono. Decí un comando. Así de simple.'}</p><button className="mic-button" disabled={!ready} onClick={() => void toggleMic()}>{listening ? <MicOff size={17} /> : <Mic size={17} />}{starting ? 'Cancelar conexión' : listening ? 'Desactivar micrófono' : 'Activar micrófono'}</button><span className="permission-note"><ShieldCheck size={13} />Vos decidís cuándo te escuchamos.</span>{voiceFailed && <button className="mic-diagnose" onClick={() => setPanel('settings')}>Probar micrófono en Configuración</button>}</div>
            <div className="voice-bottom"><div className="wave" aria-hidden="true">{Array.from({ length: 39 }, (_, i) => <i key={i} style={{ height: `${5 + ((i * 17 + 9) % 24)}px`, animationDelay: `${i * .06}s` }} />)}</div><span>{listening ? 'Micrófono activo' : 'Micrófono en espera'}</span><span className="status-dot" /></div>
          </section>
          <div className="status-message" role="status">{message}</div>
          <div className="content-grid">
            <section className="commands-section"><div className="section-heading"><div><h2>Decilo. Y listo.</h2><p>Pequeñas palabras, grandes comodidades.</p></div><span className="count-badge">6 comandos</span></div><div className="command-grid">{commands.map(command => { const Icon = actionIcons[command.action]; return <button className="command-card" key={command.action} onClick={() => void demoAction(command.action)} aria-label={`Probar ${command.label.toLowerCase()}`}><div className="command-card-top"><span className="command-icon"><Icon size={18} /></span><ArrowRight className="command-arrow" size={16} /></div><h3>“{command.phrases[language][0]}”</h3><p>{command.description}</p><span className="command-type">{command.action === 'up' || command.action === 'down' || command.action === 'mute' || command.action === 'unmute' ? 'VOLUMEN' : 'REPRODUCCIÓN'}</span></button>; })}</div><p className="command-footnote"><Sparkles size={14} />También podés hacer clic en un comando para probarlo.</p></section>
            <section className="demo-card"><div className="demo-heading"><h2>Probá cómo se siente</h2><Headphones size={18} /></div><p>Un espacio de prueba, antes de dar el salto.</p><div className={`audio-art ${playback.playing ? 'playing' : ''}`}><div className="art-ring ring-one"/><div className="art-ring ring-two"/><div className="art-ring ring-three"/><AudioLines size={38} /><span>A LITTLE MOMENT OF CALM</span></div><div className="track-title">Un momento de calma<span>Audio de prueba · Tono ambiental</span></div><div className="player-controls"><button className="play-button" aria-label={playback.playing ? 'Pausar audio de prueba' : 'Reproducir audio de prueba'} onClick={() => void demoAction(playback.playing ? 'pause' : 'play')}>{playback.playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button><span className="play-state">{playback.playing ? 'Reproduciendo' : 'En pausa'}</span><button className="icon-button" aria-label={playback.muted ? 'Activar sonido de prueba' : 'Silenciar audio de prueba'} onClick={() => void demoAction(playback.muted ? 'unmute' : 'mute')}>{playback.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button></div><div className="volume-control"><input aria-label="Volumen de prueba" type="range" min="0" max="100" value={playback.volume} onChange={e => setPlayback(state => ({ ...state, volume: Number(e.target.value) }))} /><span data-testid="volume-value">{playback.muted ? 'Silencio' : `${playback.volume}%`}</span></div><div className="demo-note"><span /><p>{windowsConnected ? <>Los comandos controlan Windows.<br />Este audio queda solo como referencia.</> : <>Los comandos controlan este audio.<br />No otras apps de tu computadora.</>}</p></div></section>
          </div>
          <section className="activity"><div className="section-heading"><h2>Tu voz, en acción</h2><button className="text-button" disabled={!history.length} onClick={() => setHistory([])}>Limpiar historial</button></div>{history.length ? <div className="activity-list">{history.slice(0, 4).map((item, i) => <div className="activity-row" key={`${item.time}-${i}`}><span className="activity-check"><Check size={14} /></span><strong>“{item.phrase}”</strong><span>{item.label}</span><time>{item.time}</time></div>)}</div> : <div className="empty-activity"><span className="empty-icon"><AudioLines size={22} /></span><div><h3>Tu primer comando está por llegar.</h3><p>Cuando uses tu voz, vas a ver la actividad acá.</p></div><MoreHorizontal size={21} /></div>}</section>
          <div className="bottom-note"><Monitor size={17} /><p>{windowsConnected ? 'Windows está conectado. Los comandos ajustan el sonido y la reproducción multimedia de tu computadora. No controlan los juegos.' : 'Ya podés conectar el primer ayudante para Windows: controla el sonido y la reproducción multimedia de tu computadora. No controla los juegos.'}</p><button onClick={() => setPanel('windows')} aria-label="Más sobre la versión de escritorio"><ArrowRight size={18} /></button></div>
          <footer className="main-footer"><span>Hecho para que no tengas que levantarte.</span><span>Tu comodidad, en tus palabras.</span></footer>
        </main>
      </div>
      <Dialog open={panel !== null} onOpenChange={open => !open && setPanel(null)}><DialogContent className="info-dialog"><DialogTitle>{panel === 'commands' ? 'Comandos de voz' : panel === 'settings' ? 'Configuración de audio' : panel === 'windows' ? 'Vox para Windows' : 'Empezá con tu voz'}</DialogTitle><DialogDescription>{panel === 'commands' ? 'Decí la frase exacta en el idioma seleccionado. Los comandos afectan solo el audio de prueba.' : panel === 'settings' ? 'Tu idioma, tu micrófono y tu volumen quedan guardados en esta computadora. Podés cambiar los permisos del micrófono desde tu navegador.' : panel === 'windows' ? 'Descargá el primer ayudante, dejalo abierto y conectalo con una clave privada. Es una versión de prueba, todavía no un instalador definitivo.' : 'Usá Google Chrome en Windows, permití el micrófono y mantené esta pestaña abierta. El reconocimiento puede necesitar conexión a internet.'}</DialogDescription>{panel === 'commands' ? <><div className="dialog-commands">{commands.map(c => <div key={c.action}><span>{c.label}</span><strong>“{c.phrases[language][0]}”</strong></div>)}</div><form className="text-test" onSubmit={e => { e.preventDefault(); if (input.trim()) { process(input); setPanel(null); setInput(''); } }}><label htmlFor="phrase">¿Sin micrófono? Probá escribir un comando.</label><div><input id="phrase" value={input} onChange={e => setInput(e.target.value)} placeholder={commands[0]?.phrases[language][0]} /><button type="submit" aria-label="Probar comando escrito"><ArrowRight size={18} /></button></div></form></> : panel === 'settings' ? <div className="settings-content"><MicrophoneSettings selected={selectedMicrophone} onSelect={setSelectedMicrophone} onTestStart={() => { session.current?.stop(); session.current = null; setListening(false); setStarting(false); setPlayback(state => ({ ...state, playing: false })); }} /><label>Idioma de los comandos</label>{languagePicker}<p>{ready && !supported ? 'Este navegador no puede reconocer comandos de voz, aunque el micrófono funcione. Abrí la app en Google Chrome.' : 'Activá el micrófono desde el panel para comprobar su disponibilidad.'}</p><button className="secondary-button" onClick={() => { session.current?.stop(); session.current = null; setListening(false); setStarting(false); setPlayback({ playing: false, volume: 50, muted: false }); setHistory([]); setPanel(null); setMessage('Prueba reiniciada. El micrófono está desactivado.'); }}>Reiniciar prueba</button></div> : panel === 'windows' ? <WindowsSettings token={windowsToken} connected={windowsConnected} onTokenChange={setWindowsToken} onConnected={setWindowsConnected} /> : <ol className="help-steps"><li><strong>1. Iniciá el audio de prueba.</strong><p>Tocá el botón de reproducción en la tarjeta de audio.</p></li><li><strong>2. Activá el micrófono.</strong><p>Aceptá el permiso que muestra tu navegador. Si lo bloqueaste, revisá los permisos del sitio.</p></li><li><strong>3. Decí “pausar” o “bajar volumen”.</strong><p>Elegí el idioma correcto y usá las frases de las tarjetas. Si falla el reconocimiento, podés probarlas con un clic.</p></li><li><strong>4. Desactivá el micrófono al terminar.</strong><p>No se escuchan comandos cuando lo desactivás o cerrás esta página.</p></li></ol>}</DialogContent></Dialog>
    </div>
  );
}
