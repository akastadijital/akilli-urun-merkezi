"use client";
// Yedek yükleme: dosyayı seç, tek düğme. Sonuçta ne eklendi, ne zaten vardı, neyin sorunu çıktı yazılır.
import { startTransition, useActionState, type FormEvent } from "react";
import { ANA_DUGME, DOSYA } from "../kurulum/_bilesen/alanlar";
import { Uyari } from "../_panel/Parcalar";
import { MUREKKEP, SOLUK } from "../_panel/stil";
import { yedekYukle, type YuklemeDurumu } from "./eylemler";

const BOS: YuklemeDurumu = { adim: "bos" };

export function YuklemeFormu() {
  const [durum, gonder, bekliyor] = useActionState(yedekYukle, BOS);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => gonder(fd));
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
            <li>Kurulum taslağı: {durum.rapor.taslakYeni} eklendi</li>
          </ul>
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
