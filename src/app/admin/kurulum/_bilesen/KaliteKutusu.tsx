// Sahip: A. Sihirbaz 5. adım: kılavuz kalite özeti (puan + bulgular). Bilgi amaçlıdır; "Devam" kapısını değiştirmez:
// kritik bulgu üreticiyle konuşulacak bir liste, kilit değil (örn. içindekiler sayfası bilinçli atlanmış olabilir).
import type { KaliteSonucu } from "@/lib/manual/kalite";
import { AYRAC, H2, MUREKKEP, SOLUK, YUZEY } from "../../_panel/stil";

const DERECE = { iyi: "İyi", "gozden-gecir": "Gözden geçirin", zayif: "Zayıf" } as const;
const ONEM = {
  kritik: { yazi: "Kritik", sinif: "bg-[#b3261e] text-white" },
  dikkat: { yazi: "Dikkat", sinif: "bg-[#c99a1e] text-[#1a2430]" },
  bilgi: { yazi: "Bilgi", sinif: "bg-[#e9edf1] text-[#1a2430] dark:bg-[#26303a] dark:text-[#e6eaee]" },
} as const;

export function KaliteKutusu({ kalite }: { kalite: KaliteSonucu }) {
  const o = kalite.ozet;
  return (
    <section aria-label="Kılavuz kalitesi" data-testid="kalite-kutusu" className="max-w-2xl">
      <h2 className={H2}>
        Kılavuz kalitesi{" "}
        <span className={`text-sm font-normal ${SOLUK}`} data-testid="kalite-puan">
          {kalite.puan}/100 · {DERECE[kalite.derece]}
        </span>
      </h2>
      <p className={`mt-1 text-sm ${SOLUK}`}>
        {o.bolum} bölüm · sayfa {o.sayfaAraligi[0]}–{o.sayfaAraligi[1]} ({o.kapsananSayfa}/{o.toplamSayfa} sayfa kapsanıyor) ·{" "}
        {o.riskli} riskli · {o.hataKodu} hata kodu. Bilgi amaçlıdır: üreticiyle konuşulacak noktaları gösterir, devam etmeyi engellemez.
      </p>
      {kalite.bulgular.length === 0 ? (
        <p className={`mt-3 text-sm ${MUREKKEP}`}>Bulgu yok.</p>
      ) : (
        <ul className={`mt-3 divide-y rounded-xl px-5 ${AYRAC} ${YUZEY}`}>
          {kalite.bulgular.map((b, i) => (
            <li key={`${b.kod}-${i}`} className="py-3 text-sm break-words">
              <span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-semibold ${ONEM[b.onem].sinif}`}>{ONEM[b.onem].yazi}</span>
              <span className={MUREKKEP}>{b.mesaj}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
