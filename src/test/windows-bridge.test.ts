import { describe, expect, it, vi } from 'vitest';
import { checkWindowsConnection, parseWindowsToken, sendWindowsCommand } from '../lib/windows-bridge';

const token = 'a'.repeat(64);

describe('conexión con Windows', () => {
  it('acepta únicamente una clave completa y la normaliza', () => {
    expect(parseWindowsToken(` ${'A'.repeat(64)} `)).toBe(token);
    expect(parseWindowsToken('1234')).toBeNull();
    expect(parseWindowsToken(`${'a'.repeat(63)}g`)).toBeNull();
  });

  it('comprueba la identidad del ayudante con la clave privada', async () => {
    const fetcher = vi.fn(async () => Response.json({ application: 'Vox Windows', version: 1 })) as typeof fetch;
    await checkWindowsConnection(token, fetcher);
    expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:47653/status', expect.objectContaining({ method: 'GET', headers: expect.objectContaining({ Authorization: `Bearer ${token}` }) }));
  });

  it('rechaza otro servicio aunque responda correctamente', async () => {
    const fetcher = vi.fn(async () => Response.json({ application: 'Otro servicio', version: 1 })) as typeof fetch;
    await expect(checkWindowsConnection(token, fetcher)).rejects.toThrow('otro servicio');
  });

  it.each(['pause', 'play', 'up', 'down', 'mute', 'unmute'] as const)('envía %s como una acción permitida', async action => {
    const fetcher = vi.fn(async () => Response.json({ ok: true, volume: 62.4, muted: false })) as typeof fetch;
    await expect(sendWindowsCommand(action, token, fetcher)).resolves.toEqual({ volume: 62, muted: false });
    expect(fetcher).toHaveBeenCalledWith('http://127.0.0.1:47653/command', expect.objectContaining({ method: 'POST', body: JSON.stringify({ action }) }));
  });

  it('explica cuándo hay que volver a copiar la clave', async () => {
    const fetcher = vi.fn(async () => Response.json({}, { status: 401 })) as typeof fetch;
    await expect(sendWindowsCommand('pause', token, fetcher)).rejects.toThrow('La clave ya no coincide');
  });

  it('explica cuándo el ayudante no está abierto', async () => {
    const fetcher = vi.fn(async () => { throw new TypeError('fetch failed'); }) as typeof fetch;
    await expect(checkWindowsConnection(token, fetcher)).rejects.toThrow('Descargalo, abrilo');
  });
});
