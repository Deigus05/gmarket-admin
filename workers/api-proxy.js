/**
 * Cloudflare Worker: proxy /api e /socket.io → Railway
 * + serve o painel a partir do GitHub Pages (fallback) ou responde API.
 *
 * Deploy: npx wrangler deploy
 */
const RAILWAY = 'https://gmarket-backend-production.up.railway.app';

export default {
  async fetch(request, _env, _ctx) {
    const url = new URL(request.url);
    const path = url.pathname + url.search;

    if (path.startsWith('/api/') || path.startsWith('/socket.io')) {
      const corsHeaders = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'Authorization, Content-Type, Idempotency-Key, Accept',
        'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      };
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders });
      }

      const target = new URL(path, RAILWAY);
      const headers = new Headers(request.headers);
      headers.delete('host');
      headers.delete('cf-connecting-ip');
      headers.delete('cf-ray');

      const init = {
        method: request.method,
        headers,
        redirect: 'manual',
      };
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        init.body = request.body;
        // @ts-ignore
        init.duplex = 'half';
      }

      const upstream = await fetch(target, init);
      const outHeaders = new Headers(upstream.headers);
      outHeaders.set('access-control-allow-origin', corsHeaders['access-control-allow-origin']);
      outHeaders.set('access-control-allow-headers', corsHeaders['access-control-allow-headers']);
      outHeaders.set('access-control-allow-methods', corsHeaders['access-control-allow-methods']);

      return new Response(upstream.body, {
        status: upstream.status,
        headers: outHeaders,
      });
    }

    return new Response(
      'GMarket API proxy. Use /api/* — painel em https://deigus05.github.io/gmarket-admin/',
      { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } },
    );
  },
};
