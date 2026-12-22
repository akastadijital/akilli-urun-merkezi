// Sahip: A. İstek gövdesini bayt sınırıyla okur: sınırı aşan gövde belleğe tamamen alınmadan kesilir.
// Content-Length bildirilmişse okumadan reddedilir; bildirilmemişse (chunked) akış sayılarak okunur.

/**
 * /api/chat gövde sınırı. Geçerli en büyük istek (2000 karakter soru + 10 × 500 karakter geçmiş, validate.ts) her karakteri
 * `\uXXXX` kaçışlı yazılsa bile ~43 KB'tır; sınır bunun üstünde (govde.test.ts sınar).
 */
export const AZAMI_SOHBET_GOVDE = 64 * 1024;

/** /api/foto gövde sınırı: tarayıcı fotoğrafı 1568 px JPEG'e küçültür (≲1 MB); base64 ile pay bırakılır. */
export const AZAMI_FOTO_GOVDE = 3 * 1024 * 1024;

export type GovdeSonucu = { tur: "tamam"; metin: string } | { tur: "buyuk" } | { tur: "hata" };

export async function sinirliGovdeOku(request: Request, azamiBayt: number): Promise<GovdeSonucu> {
  const bildirilen = Number(request.headers.get("content-length"));
  if (Number.isFinite(bildirilen) && bildirilen > azamiBayt) return { tur: "buyuk" };
  if (!request.body) return { tur: "tamam", metin: "" };

  const okuyucu = request.body.getReader();
  const parcalar: Uint8Array[] = [];
  let toplam = 0;
  try {
    for (;;) {
      const { done, value } = await okuyucu.read();
      if (done) break;
      toplam += value.byteLength;
      if (toplam > azamiBayt) {
        await okuyucu.cancel().catch(() => {});
        return { tur: "buyuk" };
      }
      parcalar.push(value);
    }
  } catch {
    return { tur: "hata" };
  }
  const birlesik = new Uint8Array(toplam);
  let konum = 0;
  for (const p of parcalar) {
    birlesik.set(p, konum);
    konum += p.byteLength;
  }
  try {
    return { tur: "tamam", metin: new TextDecoder("utf-8", { fatal: true }).decode(birlesik) };
  } catch {
    return { tur: "hata" };
  }
}
