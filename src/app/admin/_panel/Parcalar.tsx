// Sahip: B. Panel ekranlarının ortak küçük parçaları: "yok" nedeni, boş durum, uzun metni kısaltan açılır kutu, uyarı.
import { ODAK, SOLUK, VURGU } from "./stil";

export { SOLUK } from "./stil";

export function Yok({ neden }: { neden: string }) {
  return (
    <p className={`mt-3 flex items-baseline gap-2 text-sm ${SOLUK}`}>
      <span aria-hidden className="size-1.5 shrink-0 translate-y-[-1px] rounded-full bg-current opacity-60" />
      {neden}
    </p>
  );
}

export const Bos = ({ children }: { children: React.ReactNode }) => <p className={`mt-3 text-sm ${SOLUK}`}>{children}</p>;

/**
 * Uzun metni 3 satırda keser; "Devamını göster" ile açılır (yerel <details>, JS yok).
 * Kısa metin olduğu gibi gösterilir (sunucu uzunluğa bakar; taşmayı ölçmez).
 */
export function Kisalt({ metin, sinir = 160, sinif = "" }: { metin: string; sinir?: number; sinif?: string }) {
  if (metin.length <= sinir) return <p className={sinif}>{metin}</p>;
  return (
    <details className="group">
      <summary className={`cursor-pointer list-none rounded-[2px] [&::-webkit-details-marker]:hidden ${ODAK}`}>
        <span className={`line-clamp-3 group-open:line-clamp-none ${sinif}`}>{metin}</span>
        <span className={`mt-1 inline-block text-xs font-medium ${VURGU}`}>
          <span className="group-open:hidden">Devamını göster</span>
          <span className="hidden group-open:inline">Daha az göster</span>
        </span>
      </summary>
    </details>
  );
}

/** Sakin uyarı kutusu: yumuşak kehribar yüzey, solda ince şerit. Başlık metni her zaman var. */
export function Uyari({ baslik, children, rol = "status" }: { baslik: string; children: React.ReactNode; rol?: "status" | "alert" }) {
  return (
    <div
      role={rol}
      className="rounded-lg border-l-[3px] border-[#c99a1e] bg-[#fbf6e9] px-5 py-4 text-sm text-[#4a3a0a] dark:border-[#b38a24] dark:bg-[#252012] dark:text-[#eedfb4]"
    >
      <p className="font-semibold">{baslik}</p>
      <div className="mt-1 max-w-prose leading-relaxed">{children}</div>
    </div>
  );
}
