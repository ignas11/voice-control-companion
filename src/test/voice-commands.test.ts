import { describe, expect, it } from 'vitest';
import { applyCommand, commands, languages, matchCommand } from '../lib/voice-commands';
const initial = { playing: true, volume: 50, muted: false };
describe('comandos de voz', () => {
  it.each([['PAUSAR.', 'es', 'pause'], ['volume up', 'en', 'up'], ['diminuir o volume', 'pt', 'down']] as const)('reconoce %s en %s', (phrase, language, action) => expect(matchCommand(phrase, language)).toBe(action));
  it('usa portugués de Brasil y muestra frases naturales', () => {
    expect(languages.pt).toEqual({ label: 'Português (Brasil)', locale: 'pt-BR' });
    expect(commands.find(command => command.action === 'up')?.phrases.pt[0]).toBe('aumentar o volume');
    expect(commands.find(command => command.action === 'down')?.phrases.pt[0]).toBe('diminuir o volume');
    expect(commands.find(command => command.action === 'unmute')?.phrases.pt[0]).toBe('ativar o som');
  });
  it.each(commands.flatMap(command => (['es', 'en', 'pt'] as const).flatMap(language => command.phrases[language].map(phrase => [phrase, language, command.action] as const))))('acepta la variante revisada %s', (phrase, language, action) => expect(matchCommand(phrase, language)).toBe(action));
  it('no ejecuta frases ajenas ni de otro idioma', () => { expect(matchCommand('no quiero pausar', 'es')).toBeNull(); expect(matchCommand('pause', 'es')).toBeNull(); });
  it('pausa', () => expect(applyCommand(initial, 'pause').playing).toBe(false));
  it('reanuda', () => expect(applyCommand({ ...initial, playing: false }, 'play').playing).toBe(true));
  it('sube volumen sin superar cien', () => { expect(applyCommand(initial, 'up').volume).toBe(60); expect(applyCommand({ ...initial, volume: 95 }, 'up').volume).toBe(100); });
  it('baja volumen sin bajar de cero', () => { expect(applyCommand(initial, 'down').volume).toBe(40); expect(applyCommand({ ...initial, volume: 5 }, 'down').volume).toBe(0); });
  it('silencia sin perder el volumen', () => expect(applyCommand(initial, 'mute')).toEqual({ ...initial, muted: true }));
  it('activa sonido', () => expect(applyCommand({ ...initial, muted: true }, 'unmute')).toEqual(initial));
});
