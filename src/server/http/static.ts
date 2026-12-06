import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import type { MiddlewareHandler } from 'hono';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

async function readIfFile(path: string): Promise<Buffer | null> {
  try {
    return (await stat(path)).isFile() ? await readFile(path) : null;
  } catch {
    return null;
  }
}

/**
 * 画面ファイルの配信（01 6-2）。/api/ 以外の GET でファイルがあれば返し、なければ index.html を返す（SPA）。
 * /assets/ はファイル名にハッシュが付くため長くキャッシュさせる。index.html はキャッシュさせない。
 */
export function serveClient(clientDir: string): MiddlewareHandler {
  const root = resolve(clientDir);
  return async (c, next) => {
    if ((c.req.method !== 'GET' && c.req.method !== 'HEAD') || c.req.path.startsWith('/api/')) return next();

    let decoded: string;
    try {
      decoded = decodeURIComponent(c.req.path);
    } catch {
      return next();
    }
    const target = resolve(join(root, decoded));
    const inRoot = target === root || target.startsWith(root + sep);
    const file = inRoot && extname(target) !== '' ? await readIfFile(target) : null;
    if (file) {
      const immutable = decoded.startsWith('/assets/');
      return c.body(new Uint8Array(file), 200, {
        'Content-Type': CONTENT_TYPES[extname(target)] ?? 'application/octet-stream',
        'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
    }
    if (extname(decoded) !== '') return next(); // 存在しないファイル（画像など）は 404

    const index = await readIfFile(join(root, 'index.html'));
    if (!index) return next();
    return c.body(new Uint8Array(index), 200, { 'Content-Type': CONTENT_TYPES['.html'] as string, 'Cache-Control': 'no-cache' });
  };
}
