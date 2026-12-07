import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: process.env.MASAUSTU_DERLEME === "1" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Firma kur sihirbazı kılavuz PDF'ini (≤ 50 MB) sunucu eylemiyle yükler. Varsayılan 1 MB; multipart payı için 60 MB.
    serverActions: { bodySizeLimit: "60mb" },
    // src/proxy.ts (/admin Basic Auth) varken gövde bellekte kopyalanır; varsayılan 10 MB'ı aşan gövde sessizce
    // kesilir ve eylem bozuk dosya alır. Sunucu eylemi sınırıyla aynı tutulur.
    proxyClientMaxBodySize: "60mb",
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
