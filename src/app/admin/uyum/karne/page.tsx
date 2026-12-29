// Sahip: A. Kılavuz karnesi: PDF yükle, 2023/1230 EK III 1.7.4.2'nin istediği bilgilerden hangisi var, hangisi eksik gör,
// elle düzelt, yazdırıp üreticiye ver. Satış görüşmesinin ve "Hazır Kılavuz" işinin ilk adımı. Müşteri kaydı gerekmez.
import type { Metadata } from "next";
import { ACIKLAMA, H1, SAYFA } from "../../_panel/stil";
import { KarneEkrani } from "./KarneEkrani";

export const metadata: Metadata = { title: "Panel · Kılavuz karnesi", robots: { index: false, follow: false } };

export default function KilavuzKarnesi() {
  return (
    <div className={`${SAYFA} print:max-w-none print:p-0`}>
      <header className="print:hidden">
        <a href="/admin/uyum" className="text-sm underline underline-offset-4">
          ← Uyum ekranı
        </a>
        <h1 className={`${H1} mt-4`}>Kılavuz karnesi</h1>
        <p className={ACIKLAMA}>
          Kılavuz PDF&apos;ini yükleyin; yönetmeliğin istediği bilgilerden hangileri var, hangi sayfada, hangileri eksik görün.
          Dosya kaydedilmez. Tarama Türkçe, İngilizce ve Almanca kılavuzda çalışır.
        </p>
      </header>
      <KarneEkrani />
    </div>
  );
}
