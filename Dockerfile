# Barındırma imajı (herhangi bir AB sunucusu ya da konteyner barındırması). Kurulum: docs/canliya-gecis.md
# NEXT_PUBLIC_* ve SITE_URL derlemede gömülür: her ortam (TEST/CANLI) için ayrı imaj. Gizli anahtarlar (servis rolü, LLM, /admin)
# YALNIZCA çalıştırırken verilir; derleme argümanı yapılmaz (imaj katmanında kalır).
FROM node:24-bookworm-slim AS derleme
WORKDIR /uygulama
COPY package.json package-lock.json ./
# Yalnızca işlemciyle çalışır: ekran kartı (CUDA) dosyaları indirilmez
ENV ONNXRUNTIME_NODE_INSTALL=skip
RUN npm ci --no-audit --no-fund
COPY . .
ARG SITE_URL=""
ARG NEXT_PUBLIC_SUPABASE_URL=""
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=""
ENV KONTEYNER_DERLEME=1 NEXT_TELEMETRY_DISABLED=1 SITE_URL=$SITE_URL \
    NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
RUN node scripts/canli/acik-anahtar.mjs && npm run parca-model && npm run build

FROM node:24-bookworm-slim
WORKDIR /uygulama
ARG SITE_URL=""
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 UYGULAMA_ORTAMI=canli SITE_URL=$SITE_URL
COPY --from=derleme --chown=node:node /uygulama/.next/standalone ./
COPY --from=derleme --chown=node:node /uygulama/.next/static ./.next/static
COPY --from=derleme --chown=node:node /uygulama/public ./public
# Parça tanıma ve yüzey ayırma modelleri; dosyası olmayan özellik kapalıdır
COPY --from=derleme --chown=node:node /uygulama/model ./model
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/saglik').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.js"]
