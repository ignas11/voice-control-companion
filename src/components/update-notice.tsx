import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, Check, RefreshCw } from 'lucide-react';
import { currentRelease, fetchRelease, isNewerVersion, type Release } from '@/lib/releases';
import { checkWindowsConnection, updateWindows, waitForWindowsVersion, type WindowsStatus } from '@/lib/windows-bridge';

export function UpdateNotice({ token, connected, onBeforeUpdate, onConnectionChange }: {
  token: string;
  connected: boolean;
  onBeforeUpdate: () => void;
  onConnectionChange: (connected: boolean) => void;
}) {
  const [release, setRelease] = useState<Release | null>(null);
  const [installed, setInstalled] = useState<WindowsStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [postponed, setPostponed] = useState<{ web?: string; windows?: string }>({});
  const [feedback, setFeedback] = useState('');
  const busy = useRef(false);
  const mounted = useRef(false);

  const check = useCallback(async (manual = false) => {
    if (busy.current) return;
    busy.current = true;
    if (manual) { setChecking(true); setPostponed({}); setFeedback(''); }
    try {
      const latest = await fetchRelease();
      if (!mounted.current) return;
      setRelease(latest);
      let status: WindowsStatus | null = null;
      if (connected) {
        status = await checkWindowsConnection(token);
        if (!mounted.current) return;
        setInstalled(status);
      } else setInstalled(null);
      if (manual && !isNewerVersion(latest.web.version, currentRelease.web.version) && (!status || !isNewerVersion(latest.windows.version, status.releaseVersion))) {
        setFeedback(connected ? 'La página y el ayudante están actualizados.' : 'La página está actualizada. Conectá Windows para comprobar el ayudante.');
      }
    } catch {
      if (manual && mounted.current) setFeedback('No se pudieron comprobar las actualizaciones. Revisá tu conexión y que el ayudante esté abierto.');
    } finally {
      busy.current = false;
      if (mounted.current) setChecking(false);
    }
  }, [connected, token]);

  useEffect(() => {
    mounted.current = true;
    void check();
    const onFocus = () => { if (!document.hidden) void check(); };
    const timer = window.setInterval(onFocus, 60_000);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [check]);

  async function installWindows() {
    if (!release || !installed?.supportsUpdates || busy.current) return;
    busy.current = true;
    setInstalling(true); setFeedback('Actualizando Windows… Dejá abierto el ayudante.');
    onBeforeUpdate();
    try {
      await updateWindows(release.windows.version, token);
      const status = await waitForWindowsVersion(release.windows.version, token);
      if (!mounted.current) return;
      setInstalled(status);
      onConnectionChange(true);
      setFeedback('Windows actualizado. Ya podés volver a activar el micrófono.');
    } catch (error) {
      if (!mounted.current) return;
      setFeedback(error instanceof Error ? error.message : 'No se pudo actualizar Windows.');
      // Recheck rather than sending commands to an unconfirmed restarted helper.
      try { await checkWindowsConnection(token); } catch { onConnectionChange(false); }
    } finally {
      busy.current = false;
      if (mounted.current) setInstalling(false);
    }
  }

  const webUpdate = release && isNewerVersion(release.web.version, currentRelease.web.version) && postponed.web !== release.web.version;
  const windowsUpdate = connected && installed && release && isNewerVersion(release.windows.version, installed.releaseVersion) && postponed.windows !== release.windows.version;

  return <section className="updates-area" aria-label="Actualizaciones de Vox">
    <div className="updates-toolbar"><span>Vox web {currentRelease.web.version}{connected && installed ? ` · Windows ${installed.releaseVersion}` : ''}</span><button disabled={checking || installing} onClick={() => void check(true)}><RefreshCw size={13} />{checking ? 'Comprobando…' : 'Buscar actualizaciones'}</button></div>
    {webUpdate && <div className="update-banner" role="status">
      <span className="update-symbol"><ArrowDownToLine size={21} /></span><div className="update-copy"><h2>¿Actualizar la página?</h2><p>Nueva versión {release.web.version}</p><ul>{release.web.notes.map(note => <li key={note}>{note}</li>)}</ul><small>Se recarga la página y se desactiva el micrófono. Tus ajustes guardados se conservan.</small></div>
      <div className="update-actions"><button className="secondary-button" disabled={installing} onClick={() => { onBeforeUpdate(); window.location.reload(); }}>Actualizar página</button><button className="update-later" disabled={installing} onClick={() => setPostponed(state => ({ ...state, web: release.web.version }))}>Más tarde</button></div>
    </div>}
    {windowsUpdate && <div className="update-banner" role="status">
      <span className="update-symbol"><ArrowDownToLine size={21} /></span><div className="update-copy"><h2>¿Actualizar el ayudante de Windows?</h2><p>Versión {installed.releaseVersion} → {release.windows.version}</p><ul>{release.windows.notes.map(note => <li key={note}>{note}</li>)}</ul><small>{installed.supportsUpdates ? 'El ayudante se reinicia. Dejá su ventana abierta; después volvé a activar el micrófono.' : 'Tu ayudante anterior todavía no puede actualizarse solo. Descargá esta versión una vez, cerrá el anterior, extraé el ZIP, abrí Iniciar-Vox.cmd y conectá con su nueva clave.'}</small></div>
      <div className="update-actions">{installed.supportsUpdates ? <button className="secondary-button" disabled={installing || checking} onClick={() => void installWindows()}>{installing ? 'Actualizando Windows…' : 'Actualizar Windows'}</button> : <a className="secondary-button" href="/downloads/vox-windows.zip" download="vox-windows.zip">Descargar actualización</a>}<button className="update-later" disabled={installing} onClick={() => setPostponed(state => ({ ...state, windows: release.windows.version }))}>Más tarde</button></div>
    </div>}
    {feedback && <p className="update-feedback" role="status"><Check size={14} />{feedback}</p>}
  </section>;
}