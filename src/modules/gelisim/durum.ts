// docs/durum.md ve docs/kararlar.md'den panelin "Gelişim" ekranı için özet çıkarır (saf; dosya okumaz, fırlatmaz).

export interface IstekSatiri {
  tarih: string;
  yon: string;
  istek: string;
  durum: string;
}
export interface DurumOzeti {
  istekler: IstekSatiri[] | null;
  engeller: string[] | null;
  kararlar: { tarih: string; baslik: string }[] | null;
}

const satirlaraAyir = (md: string) => md.replace(/\r\n?/g, "\n").split("\n");

/** "## <önek>" ile başlayan bölümün satırları (sonraki başlığa kadar); yoksa null. */
function bolum(md: string, onek: string): string[] | null {
  const satirlar = satirlaraAyir(md);
  const bas = satirlar.findIndex((s) => s.startsWith(`## ${onek}`));
  if (bas < 0) return null;
  const sonra = satirlar.slice(bas + 1);
  const son = sonra.findIndex((s) => /^#{1,2} /.test(s));
  return son < 0 ? sonra : sonra.slice(0, son);
}

/** İlk tablonun veri satırları (başlık ve ayırıcı hariç), hücre dizisi olarak. */
function tabloSatirlari(satirlar: string[]): string[][] {
  return satirlar
    .map((s) => s.trim())
    .filter((s) => s.startsWith("|"))
    .slice(2)
    .map((s) =>
      s
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((h) => h.trim()),
    );
}

/** Markdown vurgu işaretlerini atar. Kod aralıkları (`...`) önce: yalnızca ters tırnak atılır, içerik (core_*, _id) aynen kalır.
 *  Aralık dışında * atılır; _ yalnızca sözcük sınırında atılır (chat_logs gibi adlar korunur). */
const vurguyuAt = (s: string) =>
  s.replace(/\*/g, "").replace(/(^|[\s(])_+(?=\S)|(?<=\S)_+(?=$|[\s.,;:!?)])/g, "$1");
export const temizle = (s: string) =>
  s
    .split(/(`[^`]*`)/)
    .map((parca, i) => (i % 2 === 1 ? parca.slice(1, -1) : vurguyuAt(parca.replace(/`/g, ""))))
    .join("")
    .trim();

/** İstek hâlâ açık mı: durum hücresi (işaretler atılınca) "açık" ile başlar. */
export const istekAcikMi = (i: IstekSatiri) => temizle(i.durum).toLowerCase().startsWith("açık");

export function durumAyristir(durumMd: string, kararlarMd: string, kararSayisi = 5): DurumOzeti {
  const istekBolumu = bolum(durumMd, "İstekler");
  const istekler = istekBolumu
    ? tabloSatirlari(istekBolumu)
        .filter((h) => h.length >= 4)
        .map((h) => ({ tarih: h[0], yon: h[1], istek: h[2], durum: h.slice(3).join("|") }))
    : null;
  if (istekler) istekler.sort((a, b) => Number(istekAcikMi(b)) - Number(istekAcikMi(a))); // kararlı: açıklar başa

  const engelBolumu = bolum(durumMd, "Engeller");
  const engeller = engelBolumu
    ? engelBolumu
        .map((s) => s.trim())
        .filter((s) => s.startsWith("- "))
        .map((s) => temizle(s.slice(2)))
    : null;

  // kararlar.md: ilk tablo ("## Açık kararlar" madde listesidir, tablo değil; yine de orada kesilir)
  const k = satirlaraAyir(kararlarMd);
  const tabloBas = k.findIndex((s) => /^\|\s*Tarih\s*\|/.test(s));
  const acikIdx = k.findIndex((s) => s.startsWith("## Açık kararlar"));
  const kararlar =
    tabloBas < 0
      ? null
      : tabloSatirlari(k.slice(tabloBas, acikIdx > tabloBas ? acikIdx : undefined))
          .filter((h) => h.length >= 2)
          .slice(0, kararSayisi)
          .map((h) => ({ tarih: h[0], baslik: h[1] }));

  return { istekler, engeller, kararlar };
}
