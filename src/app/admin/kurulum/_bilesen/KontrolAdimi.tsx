"use client";
// Sahip: B. Sihirbaz adım 5 (ürün başına): aktarılan taslak kılavuzda uyarısız tehlikeli adımlar (uyarı ekle ya da
// "gerek yok"), risk işaretli bölümler, paket uyarıları ("üreticiye sor") ve hata kodları. Her madde işaretlenmeden
// (ya da uyarısı eklenmeden) Devam kapalı.
import { useId, useState } from "react";
import type { KontrolMaddesi } from "@/modules/kurulum/akis";
import { Kisalt } from "../../_panel/Parcalar";
import { AYRAC, H2, MUREKKEP, ODAK, SOLUK, YUZEY } from "../../_panel/stil";
import { kontrolKaydet } from "../eylemler";
import { ANA_DUGME, GenelHata, IKINCIL_DUGME, useFormGonder } from "./alanlar";
import { EksikUyariMaddesi, OneriAl } from "./EksikUyari";

const GRUPLAR: { tur: KontrolMaddesi["tur"]; baslik: string; aciklama: string }[] = [
  { tur: "risk", baslik: "Risk işaretli bölümler", aciklama: "Uyarı metni doğru ve eksiksiz mi; asistan bunlarda kırmızı uyarı verir." },
  { tur: "uyari", baslik: "Üreticiye sor", aciklama: "Paketteki belirsiz ya da eksik işaretli yerler." },
  { tur: "kod", baslik: "Hata kodları", aciklama: "Kod, anlamı ve sayfası kılavuzla aynı mı." },
];

export function KontrolAdimi({
  firma,
  urun,
  guncelleme,
  maddeler,
  isaretli,
}: {
  firma: string;
  urun: string;
  guncelleme: string;
  maddeler: KontrolMaddesi[];
  isaretli: string[];
}) {
  const { durum, bekliyor, onSubmit } = useFormGonder(kontrolKaydet);
  const [secili, setSecili] = useState(() => new Set(isaretli.filter((a) => maddeler.some((m) => m.anahtar === a))));
  const hepsi = maddeler.every((m) => secili.has(m.anahtar));
  const degistir = (a: string, acik: boolean) =>
    setSecili((s) => {
      const y = new Set(s);
      if (acik) y.add(a);
      else y.delete(a);
      return y;
    });

  const formId = useId();
  const eksik = maddeler.filter((m) => m.tur === "eksik");
  const eksikTamam = eksik.filter((m) => secili.has(m.anahtar)).length;

  return (
    <>
      {eksik.length > 0 && (
        <section aria-label="Uyarısız tehlikeli adımlar" className="mt-8 max-w-2xl">
          <h2 className={H2}>
            Uyarısız tehlikeli adımlar{" "}
            <span className={`text-sm font-normal ${SOLUK}`}>
              {eksikTamam}/{eksik.length}
            </span>
          </h2>
          <p className={`mt-1 text-sm ${SOLUK}`}>
            Kılavuz bu adımları yakınında uyarı olmadan anlatıyor; asistan bunlarda kılavuza dayanan bir uyarı gösteremez.
            Uyarı eklerseniz kılavuza “⚠ EK UYARI” satırıyla girer ve üretici onay sayfasında ayrıca görür. Gerekmiyorsa
            “Gerek yok” işaretleyin.
          </p>
          <OneriAl firma={firma} urun={urun} guncelleme={guncelleme} var={eksik.some((m) => m.eksik?.oneri)} />
          <ul className={`mt-3 divide-y rounded-xl px-5 ${AYRAC} ${YUZEY}`}>
            {eksik.map((m) => (
              <EksikUyariMaddesi
                key={m.anahtar}
                firma={firma}
                urun={urun}
                guncelleme={guncelleme}
                madde={m}
                formId={formId}
                secili={secili.has(m.anahtar)}
                degistir={(acik) => degistir(m.anahtar, acik)}
              />
            ))}
          </ul>
        </section>
      )}
      <form id={formId} onSubmit={onSubmit} noValidate className="mt-8 flex max-w-2xl flex-col gap-8">
        <input type="hidden" name="firma" value={firma} />
        <input type="hidden" name="urun" value={urun} />
        <input type="hidden" name="guncelleme" value={guncelleme} />
        <GenelHata durum={durum} />

        {maddeler.length === eksik.length && <p className={`text-[15px] ${SOLUK}`}>Gözden geçirilecek madde yok.</p>}
        {GRUPLAR.map((g) => {
          const liste = maddeler.filter((m) => m.tur === g.tur);
          if (liste.length === 0) return null;
          const tamam = liste.filter((m) => secili.has(m.anahtar)).length;
          return (
            <section key={g.tur} aria-label={g.baslik}>
              <h2 className={H2}>
                {g.baslik}{" "}
                <span className={`text-sm font-normal ${SOLUK}`}>
                  {tamam}/{liste.length}
                </span>
              </h2>
              <p className={`mt-1 text-sm ${SOLUK}`}>{g.aciklama}</p>
              <ul className={`mt-3 divide-y rounded-xl px-5 ${AYRAC} ${YUZEY}`}>
                {liste.map((m) => (
                  <li key={m.anahtar} className="min-w-0 py-4">
                    <p className={`font-medium break-words ${MUREKKEP}`}>
                      {m.tur === "risk" && (
                        <span className="mr-2 rounded bg-[#b3261e] px-1.5 py-0.5 text-xs font-semibold text-white">RİSK</span>
                      )}
                      {m.baslik}
                      {m.sayfa && <span className={`ml-2 text-sm font-normal ${SOLUK}`}>s. {m.sayfa}</span>}
                    </p>
                    <Kisalt metin={m.ayrinti} sinif={`mt-1 text-sm break-words ${SOLUK}`} />
                    <label className={`mt-2 inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm ${MUREKKEP}`}>
                      <input
                        type="checkbox"
                        name="kontrol"
                        value={m.anahtar}
                        checked={secili.has(m.anahtar)}
                        onChange={(e) => degistir(m.anahtar, e.target.checked)}
                        className={`size-5 shrink-0 accent-[#2b5a86] ${ODAK}`}
                      />
                      Gözden geçirildi
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" name="islem" value="devam" disabled={bekliyor || !hepsi} className={ANA_DUGME}>
            {bekliyor ? "Kaydediliyor…" : "Devam"}
          </button>
          <button type="submit" name="islem" value="kaydet" disabled={bekliyor} className={IKINCIL_DUGME}>
            İşaretleri kaydet
          </button>
          <button type="submit" name="islem" value="geri" disabled={bekliyor} className={IKINCIL_DUGME}>
            Kaydet ve geri dön
          </button>
        </div>
        {!hepsi && (
          <p className={`-mt-4 text-sm ${SOLUK}`}>
            Devam için her maddeyi işaretleyin ({secili.size}/{maddeler.length}).
          </p>
        )}
      </form>
    </>
  );
}
