/**
 * Proxy same-origin /api/* → Railway.
 * O browser nunca fala com *.up.railway.app (bloqueado em algumas redes).
 */
const UPSTREAM = 'https://gmarket-backend-production.up.railway.app';

export default async function handler(req, res) {
  const pathParam = req.query.path;
  const suffix = Array.isArray(pathParam) ? pathParam.join('/') : String(pathParam || '');
  const qsIndex = req.url.indexOf('?');
  const qs = qsIndex >= 0 ? req.url.slice(qsIndex) : '';
  const target = `${UPSTREAM}/api/${suffix}${qs}`;

  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (!value) continue;
    const lower = key.toLowerCase();
    if (lower === 'host' || lower === 'connection' || lower === 'content-length') continue;
    headers[key] = Array.isArray(value) ? value.join(',') : value;
  }

  const init = {
    method: req.method,
    headers,
  };

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (typeof req.body === 'string') {
      init.body = req.body;
    } else if (Buffer.isBuffer(req.body)) {
      init.body = req.body;
    } else if (req.body != null) {
      init.body = JSON.stringify(req.body);
      headers['content-type'] = headers['content-type'] || 'application/json';
    }
  }

  try {
    const upstream = await fetch(target, init);
    const buffer = Buffer.from(await upstream.arrayBuffer());

    res.status(upstream.status);
    upstream.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower === 'transfer-encoding' || lower === 'content-encoding') return;
      res.setHeader(key, value);
    });
    res.send(buffer);
  } catch (error) {
    res.status(502).json({
      success: false,
      message: 'Falha no proxy para a API.',
      detail: error instanceof Error ? error.message : String(error),
    });
  }
}
