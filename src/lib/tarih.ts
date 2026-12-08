// Takvim günü Türkiye saatiyle (Europe/Istanbul) hesaplanır: demo süresi gece yarısında, UTC'ye göre 3 saat erken kapanmasın.

/** YYYY-AA-GG, Türkiye saatine göre bugün. */
export function bugunTr(simdi: Date = new Date()): string {
  return simdi.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
}

/** YYYY-AA-GG tarihine gün ekler (takvim aritmetiği, saat dilimi yok). */
export function gunEkle(tarih: string, gun: number): string {
  const d = new Date(`${tarih}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + gun);
  return d.toISOString().slice(0, 10);
}

/** Satış demosu bitişi: geçerli tarih, bugünden önce değil, en geç bugün + 30 gün (docs/kararlar.md 2026-12-08). Hata metni ya da null. */
export function demoBitisDenetle(bitis: string, simdi: Date = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bitis) || gunEkle(bitis, 0) !== bitis) return "--demo-bitis YYYY-AA-GG biçiminde geçerli bir tarih olmalı.";
  const bugun = bugunTr(simdi);
  if (bitis < bugun) return "--demo-bitis geçmişte olamaz.";
  if (bitis > gunEkle(bugun, 30)) return "--demo-bitis en geç bugünden 30 gün sonrası olabilir.";
  return null;
}
