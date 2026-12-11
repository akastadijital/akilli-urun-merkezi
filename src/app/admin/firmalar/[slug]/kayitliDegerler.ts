// Kayıt başarılıysa alanlarda gösterilecek değerler: veritabanına yazılan sade biçim (boşsa "").
// Hata ya da ilk durumda null: alanlar kullanıcının yazdığıyla kalır.
import type { IletisimKayitDurumu } from "./eylemler";

export function kayitliDegerler(durum: IletisimKayitDurumu): { whatsapp: string; eposta: string } | null {
  if (durum.adim !== "tamam") return null;
  return { whatsapp: durum.whatsapp ?? "", eposta: durum.eposta ?? "" };
}
