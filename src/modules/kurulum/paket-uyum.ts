// Sahip: B. Yüklenen kılavuz paketi sihirbazın 1–3. adımlarıyla uyuşuyor mu (saf; istemci ve sunucu kullanır).
import type { Paket } from "@/lib/manual/paket";
import type { KurulumVeri, UrunTaslagi } from "./taslak";

/** Farklı alanlar için Türkçe satırlar; boş dizi = uyumlu (aktarılabilir). */
export function paketUyumu(p: Paket, firma: KurulumVeri["firma"], urun: UrunTaslagi): string[] {
  if (!urun.kilavuz) return ["Kılavuz bilgisi yok: önce 3. adımı tamamlayın."];
  const satirlar: string[] = [];
  const karsilastir = (ad: string, pakette: string, sihirbazda: string) => {
    if (pakette !== sihirbazda) satirlar.push(`${ad} farklı: pakette ${pakette}, sihirbazda ${sihirbazda}`);
  };
  karsilastir("Firma adresi", p.firma.slug, firma.slug);
  karsilastir("Ürün adresi", p.urun.slug, urun.slug);
  karsilastir("Kılavuz dili", p.kilavuz.dil, urun.kilavuz.dil);
  karsilastir("Revizyon", p.kilavuz.revizyon, urun.kilavuz.revizyon);
  return satirlar;
}
