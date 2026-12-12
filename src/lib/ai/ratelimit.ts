// Sahip: A. Basit kayan pencere hız sınırı (bellek içi; sunucusuz ortamda örnek başına, "elinden geleni yapar").
// Kalıcı/dağıtık sınır (ör. Cloudflare/Upstash) sonra; bkz. docs/durum.md.

export interface RateLimiter {
  limit: number;
  windowMs: number;
  hits: Map<string, number[]>;
  /** Süresi dolmuş anahtarların son toplu temizliği (ms). */
  sonTemizlik?: number;
}

const MAX_KEYS = 20_000;

export function createRateLimiter(opts: { limit: number; windowMs: number }): RateLimiter {
  return { ...opts, hits: new Map() };
}

/** true: izin ver ve say; false: limit aşıldı. */
export function allowRequest(rl: RateLimiter, key: string, now = Date.now()): boolean {
  const recent = (rl.hits.get(key) ?? []).filter((t) => now - t < rl.windowMs);
  if (recent.length >= rl.limit) {
    rl.hits.set(key, recent);
    return false;
  }
  recent.push(now);
  rl.hits.set(key, recent);
  // Toplu temizlik tüm tabloyu tarar: pencerenin onda birinde en çok bir kez. Önceden 10 binden çok anahtar varken HER istek
  // tabloyu tarıyordu (anahtar döndüren saldırıda karesel iş; 25 bin istek ~8 sn). Üst sınırı aşağıdaki eviction korur.
  if (rl.hits.size > MAX_KEYS / 2 && now - (rl.sonTemizlik ?? -Infinity) >= rl.windowMs / 10) {
    rl.sonTemizlik = now;
    for (const [k, v] of rl.hits) if (v.every((t) => now - t >= rl.windowMs)) rl.hits.delete(k);
  }
  // Anahtar döndürerek bellek şişirme: üst sınır aşılırsa en eski anahtarlar (Map ekleme sırası) atılır.
  // Toplu atılır (%10): tek tek atmak her istekte Map başındaki silinmiş girdileri yeniden geçiyordu.
  if (rl.hits.size > MAX_KEYS) {
    const hedef = Math.floor(MAX_KEYS * 0.9);
    for (const k of rl.hits.keys()) {
      if (rl.hits.size <= hedef) break;
      rl.hits.delete(k);
    }
  }
  return true;
}

/** Penceredeki sayılmış istek sayısı (saymadan okur). */
export function recentCount(rl: RateLimiter, key: string, now = Date.now()): number {
  return (rl.hits.get(key) ?? []).filter((t) => now - t < rl.windowMs).length;
}
