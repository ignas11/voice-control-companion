import { createFileRoute } from '@tanstack/react-router';
import { windowsPackageBase64 } from '@/lib/windows-package.server';

export const Route = createFileRoute('/api/public/windows-package')({
  server: { handlers: { GET: () => {
    const bytes = Uint8Array.from(atob(windowsPackageBase64), character => character.charCodeAt(0));
    return new Response(bytes, { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="vox-windows.zip"', 'Cache-Control': 'no-store' } });
  } } },
});