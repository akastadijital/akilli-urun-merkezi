"use client";
// Geçici bir hata (örn. veritabanına ulaşılamadı) QR sayfasında "ürün bulunamadı" gibi görünmesin.
// Dil: bu sınırda sunucu başlığına erişilemediği için üç dil birlikte gösterilir.
// "Tekrar dene" retry() çağırır: sunucu bileşenini yeniden çeker. reset() yalnızca hata durumunu temizler,
// sunucu bileşeni hatasından (veritabanı zaman aşımı) kurtarmaz (Next 16 error.js belgesi).
export default function ErrorPage({ retry }: { error: unknown; retry: () => void; reset: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-3 px-4 py-12 text-center">
      <p className="text-lg font-semibold">Geçici bir sorun oluştu. · A temporary problem occurred. · Es ist ein vorübergehendes Problem aufgetreten.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="rounded-lg bg-neutral-900 px-4 py-3 font-medium text-white dark:bg-white dark:text-neutral-900"
      >
        Tekrar dene · Retry · Erneut versuchen
      </button>
    </main>
  );
}
