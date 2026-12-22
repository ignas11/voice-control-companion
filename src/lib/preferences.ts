import { languages, type Language } from './voice-commands';

export type Preferences = { language: Language; microphone: string; volume: number };

export const preferencesKey = 'vox.preferences';

export const defaultPreferences: Preferences = { language: 'es', microphone: 'default', volume: 50 };

function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(languages, value);
}

export function parsePreferences(raw: string | null): Preferences {
  if (!raw) return defaultPreferences;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaultPreferences;
  }
  if (typeof parsed !== 'object' || parsed === null) return defaultPreferences;
  const saved = parsed as Record<string, unknown>;
  const volume = saved['volume'];
  return {
    language: isLanguage(saved['language']) ? saved['language'] : defaultPreferences.language,
    microphone: typeof saved['microphone'] === 'string' && saved['microphone'].length > 0 ? saved['microphone'] : defaultPreferences.microphone,
    volume: typeof volume === 'number' && Number.isFinite(volume) ? Math.min(100, Math.max(0, Math.round(volume))) : defaultPreferences.volume,
  };
}

export function loadPreferences(): Preferences {
  try {
    return parsePreferences(localStorage.getItem(preferencesKey));
  } catch {
    return defaultPreferences;
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(preferences));
  } catch {
    // El navegador bloqueó el guardado: la prueba sigue funcionando con los valores de esta sesión.
  }
}
