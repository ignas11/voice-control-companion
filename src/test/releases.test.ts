import { describe, expect, it, vi } from 'vitest';
import { fetchRelease, isNewerVersion, releaseSchema } from '../lib/releases';
import { checkWindowsConnection, updateWindows, waitForWindowsVersion } from '../lib/windows-bridge';

describe('versiones de Vox', () => {
  it.each([
    ['0.2.0', '0.1.0', true], ['0.10.0', '0.9.0', true], ['1.0.0', '0.99.99', true],
    ['0.2.1', '0.2.0', true], ['0.2.0', '0.2.0', false], ['0.1.9', '0.2.0', false],
    ['invalid', '0.2.0', false], ['0.2.0', 'invalid', false],
  ])('compara %s contra %s: nueva=%s', (next, old, expected) => {
    expect(isNewerVersion(next, old)).toBe(expected);
  });
  it('exige el resumen de cada actualización', () => {
    expect(releaseSchema.safeParse({ web: { version: '0.2.1', notes: [] }, windows: { version: '0.2.0', notes: ['Mejora'] } }).success).toBe(false);
  });
  it('consulta versiones sin usar una respuesta almacenada', async () => {
    const release = { web: { version: '0.2.1', notes: ['Nuevo aviso'] }, windows: { version: '0.2.0', notes: ['Actualizador'] } };
    const fetcher = vi.fn(async () => Response.json(release)) as typeof fetch;
    await expect(fetchRelease(fetcher)).resolves.toEqual(release);
    expect(fetcher).toHaveBeenCalledWith('/api/public/release', expect.objectContaining({ cache: 'no-store' }));
  });
  it('identifica el ayudante anterior sin actualización automática', async () => {
    const fetcher = vi.fn(async () => Response.json({ application: 'Vox Windows', version: 1 })) as typeof fetch;
    await expect(checkWindowsConnection('a'.repeat(64), fetcher)).resolves.toEqual({ releaseVersion: '0.1.0', supportsUpdates: false });
  });
  it('envía solamente la versión aceptada y la clave, nunca una URL o código', async () => {
    const fetcher = vi.fn(async () => Response.json({ ok: true, releaseVersion: '0.2.1' })) as typeof fetch;
    await updateWindows('0.2.1', 'a'.repeat(64), fetcher);
    expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:47653/update', expect.objectContaining({ method: 'POST', body: JSON.stringify({ version: '0.2.1' }), headers: expect.objectContaining({ Authorization: `Bearer ${'a'.repeat(64)}` }) }));
  });
  it('no anuncia éxito si Windows informa otra versión', async () => {
    const fetcher = vi.fn(async () => Response.json({ ok: true, releaseVersion: '0.2.0' })) as typeof fetch;
    await expect(updateWindows('0.2.1', 'a'.repeat(64), fetcher)).rejects.toThrow('No se pudo instalar');
  });
  it('rechaza una versión inválida sin contactar al ayudante', async () => {
    const fetcher = vi.fn() as typeof fetch;
    await expect(updateWindows('https://example.com', '', fetcher)).rejects.toThrow('no es válida');
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('confirma la versión instalada después de reiniciar', async () => {
    const fetcher = vi.fn(async () => Response.json({ application: 'Vox Windows', version: 1, releaseVersion: '0.2.1', supportsUpdates: true })) as typeof fetch;
    await expect(waitForWindowsVersion('0.2.1', 'a'.repeat(64), fetcher)).resolves.toEqual({ releaseVersion: '0.2.1', supportsUpdates: true });
  });
});