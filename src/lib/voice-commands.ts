export type Language = 'es' | 'en' | 'pt';
export type Action = 'pause' | 'play' | 'up' | 'down' | 'mute' | 'unmute';
export const languages = { es: { label: 'Español', locale: 'es-AR' }, en: { label: 'English', locale: 'en-US' }, pt: { label: 'Português (Brasil)', locale: 'pt-BR' } };
export const commands: { action: Action; label: string; description: string; phrases: Record<Language, string[]> }[] = [
  { action: 'pause', label: 'Pausar', description: 'Un descanso, sin tocar el teclado.', phrases: { es: ['pausar', 'pausa'], en: ['pause'], pt: ['pausar', 'pausa'] } },
  { action: 'play', label: 'Reanudar', description: 'Seguí justo donde lo dejaste.', phrases: { es: ['reanudar', 'reproducir'], en: ['play', 'resume'], pt: ['continuar', 'retomar', 'reproduzir'] } },
  { action: 'up', label: 'Subir volumen', description: 'Un poco más de sonido.', phrases: { es: ['subir volumen', 'subí el volumen', 'sube el volumen'], en: ['volume up', 'turn up the volume'], pt: ['aumentar o volume', 'aumentar volume'] } },
  { action: 'down', label: 'Bajar volumen', description: 'Bajá el sonido, no la comodidad.', phrases: { es: ['bajar volumen', 'bajá el volumen', 'baja el volumen'], en: ['volume down', 'turn down the volume'], pt: ['diminuir o volume', 'baixar o volume', 'diminuir volume'] } },
  { action: 'mute', label: 'Silenciar', description: 'Silencio en una sola palabra.', phrases: { es: ['silenciar', 'silencio'], en: ['mute'], pt: ['silenciar'] } },
  { action: 'unmute', label: 'Activar sonido', description: 'Volvé a escuchar.', phrases: { es: ['activar sonido', 'activar el sonido'], en: ['unmute'], pt: ['ativar o som', 'ativar som', 'restaurar o som'] } },
];
export function matchCommand(text: string, language: Language): Action | null {
  const normalized = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.,!?¿¡]/g, '').trim().replace(/\s+/g, ' ');
  return commands.find(c => c.phrases[language].some(p => p.normalize('NFD').replace(/[\u0300-\u036f]/g, '') === normalized))?.action ?? null;
}
export type Playback = { playing: boolean; volume: number; muted: boolean };
export function applyCommand(state: Playback, action: Action): Playback {
  switch (action) {
    case 'pause': return { ...state, playing: false };
    case 'play': return { ...state, playing: true };
    case 'up': return { ...state, volume: Math.min(100, state.volume + 10) };
    case 'down': return { ...state, volume: Math.max(0, state.volume - 10) };
    case 'mute': return { ...state, muted: true };
    case 'unmute': return { ...state, muted: false };
  }
}
