import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from '../src/server/createApiApp.js';

// Disable Next/Vercel default body parser where applicable so Express JSON & Multer streams work cleanly.
export const config = {
  api: {
    bodyParser: false,
  },
  maxDuration: 60,
};

const app = createApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  // Restore original /api/<route> path when invoked via Vercel's rewrite (?__path=...)
  if (req.url && req.url.startsWith('/api/index')) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const rewrittenPath = parsed.searchParams.get('__path');
      if (rewrittenPath) {
        parsed.searchParams.delete('__path');
        const remainingQuery = parsed.searchParams.toString();
        const cleanPath = rewrittenPath.replace(/^\/+/, '');
        req.url = `/api/${cleanPath}${remainingQuery ? `?${remainingQuery}` : ''}`;
      }
    } catch {
      // Keep original req.url if URL parsing fails
    }
  }

  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
