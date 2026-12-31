"use client";
// Sahip: A. İstek formu. PDF varsa tarayıcı onu doğrudan özel depoya yükler (tek kullanımlık adres).
import { useState, type FormEvent } from "react";
import { iletisimBaglantisi } from "@/app/(site)/site";
import { istekGonder } from "./eylemler";

const EN_COK_MB = 50;
const GIRDI =
  "block w-full min-h-11 rounded-md border border-[#7b8794] bg-white px-3 py-2 text-base text-[#1a2430] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2b5a86] aria-invalid:border-[#b3261e] dark:bg-[#12171c] dark:text-[#e6eaee] dark:focus-visible:outline-[#8db4dc]";

type Durum = { hata: string } | { no: string; dosya: "yok" | "yuklendi" | "olmadi" } | null;

/** İletişim girilmişse bağlantı; girilmemişse kullanıcının buradan yapabileceği şey (boş yönlendirme yok). */
export function DosyaOlmadi({ no }: { no: string }) {
  const yaz = iletisimBaglantisi(`İstek ${no}`, `Merhaba, ${no} numaralı isteğimizin PDF dosyası sayfadan yüklenemedi; dosyayı ekte gönderiyoruz.`);
  if (!yaz) return <> Dosya yüklenemedi; isteğiniz dosyasız ulaştı. PDF&apos;i seçip yeniden gönderin.</>;
  return (
    <>
      {" "}
      Dosya yüklenemedi; isteğiniz dosyasız ulaştı.{" "}
      <a href={yaz} className="inline-flex min-h-11 items-center underline">
        Dosyayı bize gönderin
      </a>
    </>
  );
}

export function IstekFormu({ jeton }: { jeton: string }) {
  const [durum, setDurum] = useState<Durum>(null);
  const [bekliyor, setBekliyor] = useState(false);
  async function gonder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const d = fd.get("dosya");
    const dosya = d instanceof File && d.size > 0 ? d : null;
    if (dosya && (dosya.type !== "application/pdf" || dosya.size > EN_COK_MB * 1024 * 1024))
      return setDurum({ hata: `Yalnızca PDF, en çok ${EN_COK_MB} MB. Word dosyasını PDF olarak kaydedip ekleyin.` });
    setBekliyor(true);
    setDurum(null);
    try {
      const s = await istekGonder(jeton, String(fd.get("not") ?? ""), dosya !== null);
      if ("hata" in s) return setDurum(s);
      let sonuc: "yok" | "yuklendi" | "olmadi" = "yok";
      if (dosya) {
        sonuc = "olmadi";
        if (s.yukleme) {
          const g = new FormData();
          g.append("cacheControl", "3600");
          g.append("", dosya);
          sonuc = await fetch(s.yukleme, { method: "PUT", body: g }).then((r) => (r.ok ? "yuklendi" : "olmadi"), () => "olmadi");
        }
      }
      setDurum({ no: s.no, dosya: sonuc });
      form.reset();
    } catch {
      setDurum({ hata: "İstek gönderilemedi. Bağlantınızı kontrol edip tekrar deneyin." });
    } finally {
      setBekliyor(false);
    }
  }
  return (
    <form onSubmit={gonder} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor="not" className="text-sm font-medium">
          İsteğiniz
        </label>
        <textarea id="not" name="not" rows={4} maxLength={2000} aria-invalid={durum && "hata" in durum ? true : undefined} aria-describedby={durum && "hata" in durum ? "istek-hata" : undefined} className={`${GIRDI} mt-1.5`} />
      </div>
      <div>
        <label htmlFor="dosya" className="text-sm font-medium">
          PDF dosyası (isteğe bağlı, en çok {EN_COK_MB} MB)
        </label>
        <input id="dosya" name="dosya" type="file" accept="application/pdf,.pdf" className={`${GIRDI} mt-1.5`} />
      </div>
      {durum && "hata" in durum && (
        <p id="istek-hata" role="alert" className="text-sm text-[#b3261e] dark:text-[#f2b8b5]">
          {durum.hata}
        </p>
      )}
      {durum && "no" in durum && (
        <p role="status" data-testid="istek-sonuc" className="text-sm font-medium">
          İsteğiniz kaydedildi: <span className="font-mono select-all">{durum.no}</span>.
          {durum.dosya === "olmadi" && <DosyaOlmadi no={durum.no} />}
          {durum.dosya === "yuklendi" && " Dosyanız da ulaştı."}
        </p>
      )}
      <button disabled={bekliyor} className="min-h-11 w-fit rounded-md bg-[#2b5a86] px-5 text-sm font-medium text-white disabled:opacity-60">
        {bekliyor ? "Gönderiliyor…" : "Gönder"}
      </button>
    </form>
  );
}
