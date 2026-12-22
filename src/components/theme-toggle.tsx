import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let saved = false;
    try { saved = localStorage.getItem('vox.theme') === 'dark'; } catch { /* Device preferences may be unavailable. */ }
    document.documentElement.classList.toggle('dark', saved);
    setDark(saved);
    setReady(true);
  }, []);

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    setDark(next);
    try { localStorage.setItem('vox.theme', next ? 'dark' : 'light'); } catch { /* The selected mode still works in this session. */ }
  }

  return <button className="icon-button theme-toggle" disabled={!ready} onClick={toggle} aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'} title={dark ? 'Activar modo claro' : 'Activar modo oscuro'}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>;
}