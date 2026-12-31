"use client";
// Yedek yükleme: dosyayı seç, tek düğme. Sonuçta ne eklendi, ne zaten vardı, neyin sorunu çıktı yazılır.
import { useState, type FormEvent } from "react";
import { ANA_DUGME, DOSYA } from "../kurulum/_bilesen/alanlar";
import { Uyari } from "../_panel/Parcalar";
import { MUREKKEP, SOLUK } from "../_panel/stil";
import { bosRapor, type Rapor } from "@/modules/yedek/bicim";
import { parcala, TEK_SEFERDE } from "@/modules/yedek/parcala";
import { yedekYukle, type YuklemeDurumu } from "./eylemler";

const BOS: YuklemeDurumu = { adim: "bos" };

const topla = (a: number | string[], b: number | string[]) => (Array.isArray(a) ? [...a, ...(b as string[])] : a + (b as number));

export function YuklemeFormu() {
  const [durum, setDurum] = useState<YuklemeDurumu>(BOS);
  const [ilerleme, setIlerleme] = useState<string | null>(null);
  const bekliyor = ilerleme !== null;
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (bekliyor) return;
    const d = new FormData(e.currentTarget).get("yedek");
    if (!(d instanceof File) || d.size === 0) return setDurum({ adim: "hata", neden: "Bir yedek dosyası seçin." });
    setDurum(BOS);
    setIlerleme("Yükleniyor…");
    let basladi = false;
    try {
      const rapor = bosRapor();
      const parcalar = d.size > TEK_SEFERDE ? parcala(new Uint8Array(await d.arrayBuffer())) : [{ zip: d, sira: 1, toplam: 1 }];
      for (const p of parcalar) {
        if (p.toplam > 1) setIlerleme(`Yükleniyor: ${p.sira}/${p.toplam}. Bu sayfayı kapatmayın.`);
        basladi = true;
        const fd = new FormData();
        fd.set("yedek", new Blob([p.zip as BlobPart], { type: "application/zip" }), "yedek.zip");
        const s = await yedekYukle(BOS, fd);
        if (s.adim !== "tamam") return setDurum(s);
        for (const k of Object.keys(rapor) as (keyof Rapor)[]) Object.assign(rapor, { [k]: topla(rapor[k], s.rapor[k]) });
      }
      setDurum({ adim: "tamam", rapor });
    } catch {
      setDurum({ adim: "hata", neden: basladi ? "Yükleme yarıda kaldı. Aynı yedeği yeniden yükleyin; gelenler atlanır." : "Dosya geçerli bir yedek değil." });
    } finally {
      setIlerleme(null);
    }
  };
  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4" aria-busy={bekliyor}>
      <div>
        <label htmlFor="yedek" className={`block text-sm font-medium ${MUREKKEP}`}>
          Yedek dosyası (.zip)
        </label>
        <input id="yedek" name="yedek" type="file" accept=".zip,application/zip" required className={`${DOSYA} mt-2`} />
      </div>
      <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
        {bekliyor ? "Yükleniyor…" : "Yedeği yükle"}
      </button>
      {ilerleme && (
        <p role="status" className={`text-sm ${SOLUK}`}>
          {ilerleme}
        </p>
      )}
      {durum.adim === "hata" && (
        <Uyari baslik="Yüklenemedi" rol="alert">
          {durum.neden}
        </Uyari>
      )}
      {durum.adim === "tamam" && (
        <div role="status" className={`text-[15px] ${MUREKKEP}`}>
          <p className="font-medium">Yükleme bitti.</p>
          <ul className={`mt-2 list-disc space-y-1 pl-5 ${SOLUK}`}>
            <li>
              Yeni firma: {durum.rapor.firmaYeni}, yeni ürün: {durum.rapor.urunYeni}
            </li>
            <li>
              Kılavuz: {durum.rapor.kilavuzYeni} eklendi, {durum.rapor.kilavuzVar} zaten vardı (dokunulmadı)
            </li>
            <li>
              Dosya: {durum.rapor.dosyaYeni} yüklendi, {durum.rapor.dosyaVar} zaten vardı
            </li>
            <li>
              Kurulum taslağı: {durum.rapor.taslakYeni} eklendi, talep: {durum.rapor.talepYeni} eklendi
            </li>
          </ul>
          {durum.rapor.eksikDosyalar.length > 0 && (
            <Uyari baslik={`Eksik dosyalar (${durum.rapor.eksikDosyalar.length})`}>
              <p>Bu dosyalar yüklenen yedekte ve bu ortamda yok; bağlantıları açılmaz. Dosyaları içeren yedeği yükleyin.</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 break-all">
                {durum.rapor.eksikDosyalar.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </Uyari>
          )}
          {durum.rapor.sorunlar.length > 0 && (
            <Uyari baslik="Atlanan ya da sorunlu işler">
              <ul className="list-disc space-y-1 pl-5 break-words">
                {durum.rapor.sorunlar.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </Uyari>
          )}
        </div>
      )}
    </form>
  );
}
