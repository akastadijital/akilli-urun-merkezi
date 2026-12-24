"use client";
// Sahip: A. Sihirbaz adım 3 dosya alanı: PDF ya da Word (.docx). Word seçilince masaüstü uygulaması PDF'e çevirir ve alana PDF'i koyar;
// form ve sunucu yalnızca PDF görür.
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { WORD_HATASI, wordDenetle, wordMu } from "@/modules/kurulum/word";
import { masaustu } from "../../_panel/masaustu";
import { BAGLANTI, SOLUK } from "../../_panel/stil";
import { alanAria, DOSYA } from "./alanlar";

type Durum = { tur: "bos" } | { tur: "ceviriyor" } | { tur: "hata"; neden: string } | { tur: "hazir"; ad: string; sayfa: number; adres: string };

export function KilavuzDosyasi({ hata, mesgul }: { hata: string | undefined; mesgul: (m: boolean) => void }) {
  const [durum, setDurum] = useState<Durum>({ tur: "bos" });
  const sira = useRef(0);
  const adres = durum.tur === "hazir" ? durum.adres : null;
  useEffect(() => () => void (adres && URL.revokeObjectURL(adres)), [adres]);

  async function sec(e: ChangeEvent<HTMLInputElement>) {
    const alan = e.currentTarget;
    const dosya = alan.files?.[0];
    // Çevrilirken başka dosya seçilirse eski çevirinin sonucu yenisini ezmesin.
    const no = ++sira.current;
    if (!dosya || !wordMu(dosya.name)) {
      setDurum({ tur: "bos" });
      mesgul(false);
      return;
    }
    const bitir = (d: Durum) => {
      if (no !== sira.current) return;
      if (d.tur !== "hazir") alan.value = "";
      setDurum(d);
      mesgul(false);
    };
    setDurum({ tur: "ceviriyor" });
    mesgul(true);
    try {
      const b = new Uint8Array(await dosya.arrayBuffer());
      const neden = wordDenetle(dosya.name, b);
      if (neden) return bitir({ tur: "hata", neden });
      const cevir = masaustu()?.word;
      if (!cevir) return bitir({ tur: "hata", neden: WORD_HATASI.tarayici });
      const r = await cevir(b);
      if (!r.tamam) return bitir({ tur: "hata", neden: WORD_HATASI[r.neden] ?? WORD_HATASI.acilamadi });
      if (no !== sira.current) return;
      const pdf = new File([r.pdf], dosya.name.replace(/\.docx$/i, ".pdf"), { type: "application/pdf" });
      const tasiyici = new DataTransfer();
      tasiyici.items.add(pdf);
      alan.files = tasiyici.files;
      bitir({ tur: "hazir", ad: pdf.name, sayfa: r.sayfa, adres: URL.createObjectURL(pdf) });
    } catch {
      bitir({ tur: "hata", neden: WORD_HATASI.acilamadi });
    }
  }

  return (
    <>
      <input
        {...alanAria("pdf", hata, true)}
        type="file"
        accept="application/pdf,.docx,.doc"
        onChange={(e) => void sec(e)}
        className={DOSYA}
      />
      {durum.tur === "ceviriyor" && (
        <p role="status" className={`mt-2 text-sm ${SOLUK}`}>
          Word belgesi PDF&apos;e çevriliyor…
        </p>
      )}
      {durum.tur === "hata" && (
        <p role="alert" className="mt-2 text-sm text-[#b3261e] dark:text-[#f2b8b5]">
          {durum.neden}
        </p>
      )}
      {durum.tur === "hazir" && (
        <p role="status" className="mt-2 text-sm">
          PDF hazır, {durum.sayfa} sayfa. Müşteri bu PDF&apos;i indirecek:{" "}
          <a href={durum.adres} download={durum.ad} className={`${BAGLANTI} underline`}>
            kaydedip Word belgesiyle karşılaştırın
          </a>
          .
        </p>
      )}
    </>
  );
}
