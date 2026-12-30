// Sahip: A. İçerik güvenlik politikası (CSP). next.config.ts bütün yanıtlara ekler.
//
// Neden nonce yok: Next.js nonce'u yalnızca her istekte işlenen sayfaya koyabilir. `cacheComponents` ile sayfaların
// durağan kabuğu derlemede üretilir; nonce zorunlu olsaydı kabuktaki betikler engellenir ya da her sayfa dinamik
// olurdu (QR sayfası yavaşlar, çevrimdışı kayıt değişir). Bu yüzden betik kaynağı yalnızca kendi alan adımız:
// dışarıdan betik, eklenti (object), <base> ele geçirme, başka siteye form gönderimi ve çerçeveleme engellenir.
// 'unsafe-inline' Next'in satır içi hidrasyon verisi için gerekir; satır içi betik açığına karşı koruma React'in
// kaçışlamasına ve sunucu tarafı denetimlere dayanır.
//
// İstisnalar ve gerekçeleri:
//  - img-src https: üretici logosu / ürün görseli başka alan adında olabilir (Storage, üreticinin sitesi).
//  - connect-src https: 3D model (GLB) Storage ya da R2'den <model-viewer> ile çekilir. blob: modelin içindeki doku
//    görselleri bellekten okunur; yoksa dokulu model renksiz kalır.
//  - script-src 'wasm-unsafe-eval': model-viewer/three.js WebAssembly derleyebilir (eval değil).
//  - worker-src blob: three.js çözücüleri blob işçisinde çalışabilir; 'self': çevrimdışı hizmet çalışanı.
//  - style-src 'unsafe-inline': React style niteliği ve model-viewer'ın gölge DOM stilleri.
//  - Geliştirmede 'unsafe-eval' (React hata ayıklama) ve ws: (sıcak yenileme). Üretimde yok.
//  - upgrade-insecure-requests YOK: masaüstü paneli http://localhost'ta çalışır, yükseltme onu bozar.

export function cspBaslik(gelistirme: boolean): string {
  const yonergeler: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", ...(gelistirme ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", "https:"]],
    ["font-src", ["'self'", "data:"]],
    ["connect-src", ["'self'", "blob:", "https:", ...(gelistirme ? ["ws:"] : [])]],
    ["media-src", ["'self'"]],
    ["worker-src", ["'self'", "blob:"]],
    ["manifest-src", ["'self'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-src", ["'none'"]],
    ["frame-ancestors", ["'none'"]],
  ];
  return yonergeler.map(([ad, degerler]) => `${ad} ${degerler.join(" ")}`).join("; ");
}
