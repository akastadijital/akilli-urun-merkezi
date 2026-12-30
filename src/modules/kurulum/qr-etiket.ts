// Sahip: B. Sihirbaz adım 8: ürün QR etiketinin PNG'si (GET /admin/kurulum/<firma>/qr/<urun>, Basic Auth).
// Adresler kalıpla denetlenir. Anahtar varsa ürün bu firmanın olmalı (taslakta yayında ya da çekirdekte);
// anahtarsız (yerel/e2e) yalnızca kalıp denetlenir: QR herkese açık kalıcı adresi taşır, gizli veri yok.
import { qrPng } from "@/modules/demo/qr-png";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { SLUG_KALIBI } from "./adres";
import { cekirdekUrun, cekirdekUrunFirmasi, servisVar } from "./cekirdek";
import { firmaKoku } from "@/modules/panel/firma-koku";
import { qrMetni } from "./onay";
import { taslakOku } from "./taslak";

/** TEST ortamının QR'ı test adresini taşır: dosya adı matbaaya gitmeden söyler. */
export const qrDosyaAdi = (urun: string) => `${ortamBilgisi().ortam === "CANLI" ? "" : "TEST-BASMAYIN-"}${urun}-qr.png`;

const metinYanit = (durum: number, metin: string) =>
  new Response(metin, { status: durum, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export async function qrYaniti(firma: string, urun: string, site: string | null): Promise<Response> {
  if (!SLUG_KALIBI.test(firma) || !SLUG_KALIBI.test(urun)) return metinYanit(400, "Geçersiz adres.");
  if (servisVar()) {
    const t = await taslakOku(firma);
    if (t.durum === "yok") return metinYanit(503, t.neden);
    const taslaktaki = t.veri?.veri.urunler.find((u) => u.slug === urun);
    // Taslaktaki ürün: QR yalnızca yayından sonra. Yeni sürümü süren ürün zaten yayındadır; veritabanı bilir.
    if (taslaktaki && !taslaktaki.yayinda) {
      const c = await cekirdekUrun(firma, urun);
      if (c.durum === "yok") return metinYanit(503, c.neden);
      if (!c.veri?.yayinda) return metinYanit(404, "Ürün henüz yayında değil.");
    }
    if (!taslaktaki) {
      const sahip = await cekirdekUrunFirmasi(urun);
      if (sahip.durum === "yok") return metinYanit(503, sahip.neden);
      if (sahip.veri !== firma) return metinYanit(404, "Bu firmada böyle bir ürün yok.");
    }
  }
  const kok = await firmaKoku(firma, site);
  if (!kok) return metinYanit(409, "Site adresi tanımlı değil: bu QR telefonda açılmaz, verilmedi.");
  const png = qrPng(qrMetni(kok, urun), { olcek: 12, kenar: 4 });
  return new Response(new Uint8Array(png), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="${qrDosyaAdi(urun)}"`,
      "Cache-Control": "no-store",
    },
  });
}
