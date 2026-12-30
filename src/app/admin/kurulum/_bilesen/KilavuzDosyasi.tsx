"use client";
// Sahip: A. Sihirbaz adım 3 dosya alanı: PDF ya da Word (.docx). Word seçilince masaüstü uygulaması PDF'e çevirir ve alana PDF'i koyar;
// form ve sunucu yalnızca PDF görür. Taranmış PDF'te metin tanıma önerilir (MetinTanima); sonuç yine bir PDF'tir.
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { PDF_KUCULTME, PDF_SINIRI } from "@/modules/kurulum/sinir";
import { WORD_HATASI, wordDenetle, wordMu } from "@/modules/kurulum/word";
import { masaustu } from "../../_panel/masaustu";
import { BAGLANTI, SOLUK } from "../../_panel/stil";
import { alanAria, DOSYA, IKINCIL_DUGME } from "./alanlar";
import { MetinTanima } from "./MetinTanima";
import { metinDurumuOku } from "./tanima-motoru";

type Tarama = { dosya: File; sayfalar: number[]; toplam: number; tamami: boolean; dil: string };
type Durum = { tur: "bos" } | { tur: "inceliyor" } | ({ tur: "taranmis" | "taniyor" } & Tarama) | { tur: "tanindi"; sayfa: number } | { tur: "ceviriyor" } | { tur: "hata"; neden: string } | { tur: "hazir"; ad: string; sayfa: number; adres: string };

export function KilavuzDosyasi({ hata, mesgul }: { hata: string | undefined; mesgul: (m: boolean) => void }) {
  const [durum, setDurum] = useState<Durum>({ tur: "bos" });
  const sira = useRef(0);
  const giris = useRef<HTMLInputElement>(null);
  const adres = durum.tur === "hazir" ? durum.adres : null;
  useEffect(() => () => void (adres && URL.revokeObjectURL(adres)), [adres]);

  function yerlestir(alan: HTMLInputElement, pdf: File) {
    const tasiyici = new DataTransfer();
    tasiyici.items.add(pdf);
    alan.files = tasiyici.files;
  }

  async function sec(e: ChangeEvent<HTMLInputElement>) {
    const alan = e.currentTarget;
    const dosya = alan.files?.[0];
    // Çevrilirken başka dosya seçilirse eski çevirinin sonucu yenisini ezmesin.
    const no = ++sira.current;
    if (!dosya) {
      setDurum({ tur: "bos" });
      mesgul(false);
      return;
    }
    if (!wordMu(dosya.name)) {
      if (dosya.size > PDF_SINIRI) {
        // Metin tanıma ve karşılaştırma saatler sürebilir: kabul edilmeyecek dosyada hiç başlamasın.
        alan.value = "";
        mesgul(false);
        setDurum({ tur: "hata", neden: `Bu PDF ${Math.ceil(dosya.size / 1024 / 1024)} MB; sınır 50 MB. ${PDF_KUCULTME}` });
        return;
      }
      setDurum({ tur: "inceliyor" });
      mesgul(true);
      const m = await metinDurumuOku(dosya);
      if (no !== sira.current) return;
      mesgul(false);
      setDurum(m?.metinsiz.length ? { tur: "taranmis", dosya, sayfalar: m.metinsiz, toplam: m.sayfa, tamami: m.taranmis, dil: "" } : { tur: "bos" });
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
      yerlestir(alan, pdf);
      bitir({ tur: "hazir", ad: pdf.name, sayfa: r.sayfa, adres: URL.createObjectURL(pdf) });
    } catch {
      bitir({ tur: "hata", neden: WORD_HATASI.acilamadi });
    }
  }

  return (
    <>
      <input
        ref={giris}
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
      {durum.tur === "inceliyor" && (
        <p role="status" className={`mt-2 text-sm ${SOLUK}`}>
          PDF inceleniyor…
        </p>
      )}
      {durum.tur === "taranmis" && (
        <div role="status" className="mt-3 text-sm">
          <p>
            {durum.tamami
              ? "Bu PDF taranmış: içinde seçilebilir metin yok, asistan okuyamaz."
              : `${durum.toplam} sayfanın ${durum.sayfalar.length} tanesinde seçilebilir metin yok (sayfa ${durum.sayfalar.slice(0, 8).join(", ")}${durum.sayfalar.length > 8 ? " …" : ""}). Bunlar yalnızca resimse bir şey yapmayın; yazı varsa metnini tanıyın.`}
          </p>
          <p className={`mt-1 ${SOLUK}`}>Önce kılavuz dilini seçin. Tanıma bu bilgisayarda yapılır, dosya dışarı gönderilmez.</p>
          <button
            type="button"
            className={`mt-2 border border-current ${IKINCIL_DUGME}`}
            onClick={() => {
              const dil = giris.current?.form?.elements.namedItem("dil");
              mesgul(true);
              setDurum({ ...durum, tur: "taniyor", dil: dil instanceof HTMLSelectElement ? dil.value : "tr" });
            }}
          >
            Metni tanı
          </button>
        </div>
      )}
      {durum.tur === "taniyor" && (
        <MetinTanima
          dosya={durum.dosya}
          sayfalar={durum.sayfalar}
          dil={durum.dil}
          hazir={(pdf) => {
            if (giris.current) yerlestir(giris.current, pdf);
            setDurum({ tur: "tanindi", sayfa: durum.sayfalar.length });
            mesgul(false);
          }}
          vazgec={() => {
            setDurum({ ...durum, tur: "taranmis" });
            mesgul(false);
          }}
        />
      )}
      {durum.tur === "tanindi" && (
        <p role="status" className="mt-2 text-sm">
          {durum.sayfa} sayfanın metni PDF&apos;e eklendi; sayfaların görünüşü değişmedi. Şimdi kaydedin.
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
