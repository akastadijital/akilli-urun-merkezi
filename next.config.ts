import type { NextConfig } from "next";
import { cspBaslik } from "./src/lib/csp";

const nextConfig: NextConfig = {
  /* config options here */
  // Masaüstü paketi ve barındırma imajı (Dockerfile) bağımsız sunucu çıktısı kullanır.
  output: process.env.MASAUSTU_DERLEME === "1" || process.env.KONTEYNER_DERLEME === "1" ? "standalone" : undefined,
  // Yerel (native) paketler paketlenmez; yalnızca derlenen işletim sisteminin dosyaları taşınır (hepsi ~300 MB).
  serverExternalPackages: ["onnxruntime-node", "sharp"],
  // Kütüphanenin yanındaki .dll/.so dosyalarını izleyici göremez. Eksik kalırsa Windows System32'deki eski sürümü yükler ve sunucu çöker.
  outputFileTracingIncludes: {
    "/*": [
      `node_modules/onnxruntime-node/bin/napi-v6/${process.platform}/${process.arch}/**`,
      // sharp eksik kitaplıkta sessizce WASM sürümüne düşer: yavaştır ve çıktısı Storage'a bozuk yüklenir.
      `node_modules/@img/sharp*-${process.platform}*-${process.arch}/**`,
    ],
  },
  outputFileTracingExcludes: {
    "/*": ["darwin", "linux", "win32"].filter((p) => p !== process.platform).map((p) => `node_modules/onnxruntime-node/bin/napi-v6/${p}/**`),
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Firma kur sihirbazı kılavuz PDF'ini (≤ 50 MB) sunucu eylemiyle yükler. Varsayılan 1 MB; multipart payı için 60 MB.
    serverActions: { bodySizeLimit: "60mb" },
    // src/proxy.ts (/admin Basic Auth) varken gövde bellekte kopyalanır; varsayılan 10 MB'ı aşan gövde sessizce
    // kesilir ve eylem bozuk dosya alır. Sunucu eylemi sınırıyla aynı tutulur.
    proxyClientMaxBodySize: "60mb",
  },
  // Güvenlik başlıkları (denetim bulgusu): /admin yayın/onay formları başka sitede çerçevelenemez (clickjacking),
  // tarayıcı içerik türü tahmini kapalı, Referer ve cihaz izinleri kısıtlı. CSP ve istisnalarının gerekçesi:
  // src/lib/csp.ts.
  async headers() {
    return [
      {
        // Hizmet çalışanı (çevrimdışı kılavuz): tarayıcı her seferinde yeniden denetlesin; sürüm değişince hemen devralınır.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: cspBaslik(process.env.NODE_ENV !== "production") },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
            : []),
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
