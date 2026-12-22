"use client";
// Panel "Kılavuz çevirisi": terim listesi. Karşılık değişince terimin geçtiği makine çevirileri silinir, çeviri sürdürülünce yenilenir.
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { UrunTerimi } from "@/lib/ceviri/terim-listesi";
import { yon } from "@/lib/i18n";
import { GIRDI, IKINCIL_DUGME } from "../../../../kurulum/_bilesen/alanlar";
import { MUREKKEP, SOLUK } from "../../../../_panel/stil";
import { terimKaydet, type CeviriAdresi } from "./eylemler";

export function TerimFormu({ adres, terimler }: { adres: CeviriAdresi; terimler: UrunTerimi[] }) {
  const router = useRouter();
  const [liste, setListe] = useState(terimler);
  const [bekliyor, setBekliyor] = useState(false);
  const [sonuc, setSonuc] = useState<{ metin: string; hata: boolean } | null>(null);
  const degisti = liste.some((t, i) => t.hedef !== terimler[i]?.hedef);

  async function kaydet(e: FormEvent) {
    e.preventDefault();
    setBekliyor(true);
    setSonuc(null);
    try {
      const r = await terimKaydet(adres, liste);
      if (!r.tamam) return setSonuc({ metin: r.neden, hata: true });
      const elle = r.elle > 0 ? ` Elle onayladığınız ${r.elle} bölümde bu terim geçiyor; onları kendiniz düzeltin.` : "";
      setSonuc({ metin: `Kaydedildi. ${r.yeniden > 0 ? `${r.yeniden} bölüm yeniden çevrilecek; yukarıdan sürdürün.` : "Yeniden çevrilecek bölüm yok."}${elle}`, hata: false });
      router.refresh();
    } catch {
      setSonuc({ metin: "Kaydedilemedi; bağlantıyı denetleyin.", hata: true });
    } finally {
      setBekliyor(false);
    }
  }

  return (
    <details className="mt-2">
      <summary className={`min-h-11 cursor-pointer py-2.5 text-[15px] ${MUREKKEP}`}>Listeyi aç</summary>
      <form onSubmit={(e) => void kaydet(e)} className="flex flex-col gap-4 pt-1">
        <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {liste.map((t, i) => (
            <li key={t.kaynak} className="min-w-0">
              <label htmlFor={`terim-${i}`} lang={adres.kaynak} className={`text-sm break-words ${SOLUK}`}>
                {t.kaynak}
              </label>
              <input
                id={`terim-${i}`}
                lang={adres.dil}
                dir={yon(adres.dil)}
                maxLength={60}
                value={t.hedef}
                onChange={(e) => {
                  setListe(liste.map((x, n) => (n === i ? { ...x, hedef: e.target.value } : x)));
                  setSonuc(null);
                }}
                className={`mt-1 ${GIRDI}`}
              />
            </li>
          ))}
        </ul>
        {sonuc && (
          <p role={sonuc.hata ? "alert" : "status"} className={`text-sm ${sonuc.hata ? "text-[#b3261e] dark:text-[#f2b8b5]" : MUREKKEP}`}>
            {sonuc.metin}
          </p>
        )}
        <div>
          <button type="submit" disabled={bekliyor || !degisti} className={`${IKINCIL_DUGME} border`}>
            {bekliyor ? "Kaydediliyor…" : "Terimleri kaydet"}
          </button>
        </div>
      </form>
    </details>
  );
}
