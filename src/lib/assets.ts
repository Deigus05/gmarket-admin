/** Ficheiros em `public/` com o `base` do Vite (funciona no GitHub Pages). */
export function publicAsset(file: string) {
  const base = import.meta.env.BASE_URL || './';
  const name = String(file || '').replace(/^\//, '');
  return `${base.endsWith('/') ? base : `${base}/`}${name}`;
}

export const GMARKET_LOGO = publicAsset('gmarket-logo.png');
