"use client";
// Geçici bir hata (örn. veritabanına ulaşılamadı) QR sayfasında "ürün bulunamadı" gibi görünmesin.
// "Tekrar dene" retry() çağırır: sunucu bileşenini yeniden çeker. reset() yalnızca hata durumunu temizler,
// sunucu bileşeni hatasından (veritabanı zaman aşımı) kurtarmaz (Next 16 error.js belgesi).
import { SistemMesaji, SistemSozcugu } from "./_components/SistemMesaji";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void; reset: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-3 px-4 py-12 text-center">
      <SistemMesaji metin="gecici" />
      <button
        type="button"
        onClick={() => retry()}
        className="rounded-lg bg-neutral-900 px-4 py-3 font-medium text-white dark:bg-white dark:text-neutral-900"
      >
        <SistemSozcugu metin="tekrar" />
      </button>
    </main>
  );
}
