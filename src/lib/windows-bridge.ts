import type { Action, Playback } from './voice-commands';

export const windowsBridgeUrl = 'http://127.0.0.1:47653';
export const windowsTokenKey = 'vox.windows-token';

export type WindowsAudio = Pick<Playback, 'volume' | 'muted'>;
export type WindowsStatus = { releaseVersion: string; supportsUpdates: boolean };

export function parseWindowsToken(value: string): string | null {
  const token = value.trim();
  return /^[a-f0-9]{64}$/i.test(token) ? token.toLowerCase() : null;
}

export function loadWindowsToken(): string {
  try {
    return localStorage.getItem(windowsTokenKey) ?? '';
  } catch {
    return '';
  }
}

export function saveWindowsToken(token: string): void {
  try {
    if (token) localStorage.setItem(windowsTokenKey, token);
    else localStorage.removeItem(windowsTokenKey);
  } catch {
    // La conexión funciona durante esta sesión aunque el navegador bloquee el guardado.
  }
}

function headers(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

async function responseJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await response.json();
    return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function connectionError(error: unknown): Error {
  if (error instanceof DOMException && error.name === 'AbortError') return new Error('El ayudante de Windows no respondió. Comprobá que su ventana siga abierta.');
  if (error instanceof TypeError) return new Error('No encontré el ayudante de Windows. Descargalo, abrilo en esta computadora y volvé a intentar.');
  return error instanceof Error ? error : new Error('No se pudo conectar con Windows.');
}

async function request(path: string, token: string, init: RequestInit, fetcher: typeof fetch, timeoutMs = 4_000): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(`${windowsBridgeUrl}${path}`, { ...init, headers: headers(token), signal: controller.signal });
    if (response.status === 401) throw new Error('La clave ya no coincide. Copiá la clave que muestra ahora la ventana del ayudante de Windows.');
    return response;
  } catch (error) {
    throw connectionError(error);
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkWindowsConnection(token: string, fetcher: typeof fetch = fetch): Promise<WindowsStatus> {
  const response = await request('/status', token, { method: 'GET' }, fetcher);
  const data = await responseJson(response);
  if (!response.ok || data['application'] !== 'Vox Windows' || data['version'] !== 1) throw new Error('Hay otro servicio usando el puerto de Vox. Cerralo y volvé a abrir el ayudante de Windows.');
  const releaseVersion = data['releaseVersion'];
  return { releaseVersion: typeof releaseVersion === 'string' && /^\d+\.\d+\.\d+$/.test(releaseVersion) ? releaseVersion : '0.1.0', supportsUpdates: data['supportsUpdates'] === true };
}

export async function sendWindowsCommand(action: Action, token: string, fetcher: typeof fetch = fetch): Promise<WindowsAudio> {
  const response = await request('/command', token, { method: 'POST', body: JSON.stringify({ action }) }, fetcher);
  const data = await responseJson(response);
  if (!response.ok || data['ok'] !== true) throw new Error('Windows no pudo ejecutar el comando. Revisá el dispositivo de salida de sonido y volvé a intentar.');
  const volume = data['volume'];
  return {
    volume: typeof volume === 'number' && Number.isFinite(volume) ? Math.min(100, Math.max(0, Math.round(volume))) : 0,
    muted: data['muted'] === true,
  };
}

export async function updateWindows(version: string, token: string, fetcher: typeof fetch = fetch): Promise<void> {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('La versión de actualización no es válida.');
  const response = await request('/update', token, { method: 'POST', body: JSON.stringify({ version }) }, fetcher, 65_000);
  const data = await responseJson(response);
  if (!response.ok || data['ok'] !== true || data['releaseVersion'] !== version) throw new Error('No se pudo instalar la actualización de Windows. Dejá abierto el ayudante y comprobá tu conexión a internet. La versión debe estar publicada.');
}

export async function waitForWindowsVersion(version: string, token: string, fetcher: typeof fetch = fetch): Promise<WindowsStatus> {
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const status = await checkWindowsConnection(token, fetcher);
      if (status.releaseVersion === version) return status;
    } catch { /* The listener closes briefly while the updated helper starts. */ }
    if (attempt < 7) await new Promise(resolve => setTimeout(resolve, 1_000));
  }
  throw new Error('La actualización se instaló, pero no pude confirmar el reinicio. Revisá la ventana del ayudante y volvé a conectar.');
}
