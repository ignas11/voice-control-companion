import { useState } from 'react';
import { Check, Download, KeyRound, Monitor, ShieldCheck, Unplug } from 'lucide-react';
import { checkWindowsConnection, parseWindowsToken, saveWindowsToken } from '@/lib/windows-bridge';

export function WindowsSettings({ token, connected, onTokenChange, onConnected }: { token: string; connected: boolean; onTokenChange: (token: string) => void; onConnected: (connected: boolean) => void }) {
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function connect() {
    const parsed = parseWindowsToken(token);
    if (!parsed) { setFeedback('Pegá la clave completa de 64 caracteres que muestra el ayudante.'); return; }
    setChecking(true); setFeedback('');
    try {
      await checkWindowsConnection(parsed);
      saveWindowsToken(parsed); onTokenChange(parsed); onConnected(true);
      setFeedback('Windows conectado. Los comandos de voz ya se envían al ayudante.');
    } catch (error) {
      onConnected(false);
      setFeedback(error instanceof Error ? error.message : 'No se pudo conectar con Windows.');
    } finally {
      setChecking(false);
    }
  }

  function disconnect() {
    onConnected(false);
    setFeedback('Desconectado. Los comandos vuelven a controlar solo el audio de prueba.');
  }

  function forget() {
    saveWindowsToken(''); onTokenChange(''); onConnected(false);
    setFeedback('Clave borrada de este navegador.');
  }

  return <div className="windows-settings">
    <a className="secondary-button windows-download" href="/downloads/vox-windows.zip" download="vox-windows.zip"><Download size={17} />Descargar ayudante para Windows</a>
    <p className="windows-update-note">Esta versión incluye actualizaciones desde la app. Cuando publiquemos mejoras, vas a ver arriba qué cambió y podrás aceptar o dejarlo para después. Dejá abierto el ayudante.</p>
    <ol className="windows-steps">
      <li><span>1</span><p><strong>Descargá y extraé el archivo.</strong> En Windows, usá «Extraer todo» antes de abrirlo.</p></li>
      <li><span>2</span><p><strong>Abrí Iniciar-Vox.cmd.</strong> Dejá abierta la ventana que muestra tu clave.</p></li>
      <li><span>3</span><p><strong>Copiá la clave y conectá.</strong> La app y el ayudante deben estar en la misma computadora.</p></li>
    </ol>
    <label className="windows-key-label" htmlFor="windows-key">Clave de conexión</label>
    <div className="windows-key-input"><KeyRound size={16} /><input id="windows-key" value={token} onChange={event => onTokenChange(event.target.value)} placeholder="Pegá acá la clave de 64 caracteres" autoComplete="off" spellCheck={false} /></div>
    {connected ? <button className="secondary-button windows-connect" onClick={disconnect}><Unplug size={16} />Desconectar Windows</button> : <button className="secondary-button windows-connect" disabled={checking} onClick={() => void connect()}><Monitor size={16} />{checking ? 'Buscando el ayudante…' : 'Conectar con Windows'}</button>}
    {feedback && <p className={`windows-feedback ${connected ? 'connected' : ''}`} role="status">{connected && <Check size={15} />}{feedback}</p>}
    <div className="windows-security"><ShieldCheck size={17} /><p>Solo acepta conexiones de esta computadora y exige tu clave. No compartas esa clave ni abras puertos del firewall.</p></div>
    {token && <button className="windows-forget" onClick={forget}>Borrar la clave guardada</button>}
  </div>;
}
