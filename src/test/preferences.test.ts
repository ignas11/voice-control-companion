import { expect, it } from 'vitest';
import { defaultPreferences, parsePreferences } from '../lib/preferences';

it('recupera el idioma, el micrófono y el volumen guardados', () => {
  expect(parsePreferences(JSON.stringify({ language: 'en', microphone: 'usb-mic', volume: 72 }))).toEqual({
    language: 'en',
    microphone: 'usb-mic',
    volume: 72,
  });
});

it('vuelve a los valores iniciales cuando no hay nada guardado', () => {
  expect(parsePreferences(null)).toEqual(defaultPreferences);
});

it('ignora un idioma que no existe en la app', () => {
  expect(parsePreferences(JSON.stringify({ language: 'fr', microphone: 'usb-mic', volume: 40 })).language).toBe('es');
});

it('mantiene el volumen dentro de 0 y 100', () => {
  expect(parsePreferences(JSON.stringify({ language: 'es', microphone: 'default', volume: 180 })).volume).toBe(100);
  expect(parsePreferences(JSON.stringify({ language: 'es', microphone: 'default', volume: -20 })).volume).toBe(0);
});

it('no se rompe si lo guardado no es un texto válido', () => {
  expect(parsePreferences('esto no es json')).toEqual(defaultPreferences);
  expect(parsePreferences('"una cadena"')).toEqual(defaultPreferences);
});
