# GMarket Admin

Painel administrativo do GMarket (web + APK Android).

## Acesso online

**URL:** https://deigus05.github.io/gmarket-admin/

Liga à API: `https://gmarket-backend-production.up.railway.app`

## APK Android

1. Gerar de novo:
   ```bash
   npm run apk:debug
   ```
2. Ficheiro gerado:
   - `android/app/build/outputs/apk/debug/app-debug.apk`
   - cópia em `releases/GMarket-Admin-debug.apk`

Instala no telemóvel (permite fontes desconhecidas). É um build **debug** (não para Play Store).

## Desenvolvimento local

```bash
# terminal 1 — API
cd ../gmarket-backend && npm run dev

# terminal 2 — painel
npm run dev
```

Abre http://localhost:5173/ (`.env` com `VITE_API_BASE_URL=` vazio usa o proxy do Vite).

## Scripts

| Comando | Função |
|---------|--------|
| `npm run dev` | Dev local |
| `npm run build` | Build web (produção / Railway) |
| `npm run cap:sync` | Build + sync Capacitor |
| `npm run apk:debug` | Gerar APK debug |

## Publicar actualizações web

```bash
npm run build
npx gh-pages -d dist -m "Update admin"
```
