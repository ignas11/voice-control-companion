import { createFileRoute } from '@tanstack/react-router';
import { currentRelease } from '@/lib/releases';

export const Route = createFileRoute('/api/public/release')({
  server: { handlers: { GET: () => Response.json(currentRelease, { headers: { 'Cache-Control': 'no-store' } }) } },
});