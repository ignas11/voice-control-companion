import { createFileRoute } from '@tanstack/react-router';
import { currentRelease } from '@/lib/releases';
import { windowsPackageSha256 } from '@/lib/windows-package.server';

export const Route = createFileRoute('/api/public/windows-release')({
  server: { handlers: { GET: () => Response.json({ ...currentRelease.windows, sha256: windowsPackageSha256 }, { headers: { 'Cache-Control': 'no-store' } }) } },
});