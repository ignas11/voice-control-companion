import { z } from 'zod';

// Each published release has its own version and a short, current summary.
export const currentRelease = {
  web: {
    version: '0.2.1',
    notes: ['Nuevo modo oscuro para usar Vox con menos brillo.', 'Botón de sol o luna arriba para cambiar de apariencia.', 'Tu elección de modo se conserva al volver a abrir la página.'],
  },
  windows: {
    version: '0.2.0',
    notes: ['Actualizaciones desde Vox después de tu confirmación.', 'Verificación de la descarga antes de reemplazar archivos.', 'Conserva la conexión durante el reinicio de actualización.'],
  },
};

const version = z.string().regex(/^\d+\.\d+\.\d+$/);
const part = z.object({ version, notes: z.array(z.string().min(1).max(300)).min(1).max(8) });
export const releaseSchema = z.object({ web: part, windows: part });
export type Release = z.infer<typeof releaseSchema>;

export function isNewerVersion(available: string, installed: string): boolean {
  if (!version.safeParse(available).success || !version.safeParse(installed).success) return false;
  const next = available.split('.').map(Number);
  const old = installed.split('.').map(Number);
  for (let index = 0; index < 3; index++) {
    const difference = (next[index] ?? 0) - (old[index] ?? 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

export async function fetchRelease(fetcher: typeof fetch = fetch): Promise<Release> {
  const response = await fetcher('/api/public/release', { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error('No se pudieron comprobar las actualizaciones. Volvé a intentar.');
  return releaseSchema.parse(await response.json());
}