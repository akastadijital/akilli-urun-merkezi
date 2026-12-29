"use client";
// Sahip: A. Karne formu ve raporu. Otomatik sonuç taslaktır: her maddenin durumu ve notu elle değişir, yazdırılan belge elle
// verilen kararı gösterir. Kararlar yalnızca bu sayfada durur (kaydedilmez).
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { bentYaz, KARNE_ETIKETI, KARNE_NOTU, type KarneDurumu, type KarneMaddesi } from "@/lib/manual/karne";
import { bugunTr } from "@/lib/tarih";
import { Alan, ANA_DUGME, DOSYA, GIRDI } from "../../kurulum/_bilesen/alanlar";
import { CIZGI, H2, SOLUK } from "../../_panel/stil";
import { Yazdir } from "../../rapor/Yazdir";
import { karneHazirla, type KarneDurum } from "./eylem";

const NOKTA: Record<KarneDurumu, string> = { bulundu: "bg-[#2f7d4f]", kontrol: "bg-[#c99a1e]", yok: "bg-[#b3261e]", gecerliyse: "bg-[#5a6672]" };
const DURUMLAR = Object.keys(KARNE_ETIKETI) as KarneDurumu[];
/** Raporda önce eksikler. */
const SIRA: Record<KarneDurumu, number> = { yok: 0, kontrol: 1, gecerliyse: 2, bulundu: 3 };

export function KarneEkrani() {
  const [durum, gonder, bekliyor] = useActionState<KarneDurum, FormData>(karneHazirla, { adim: "bos" });
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => gonder(fd));
  };
  return (
    <>
      <form onSubmit={onSubmit} aria-busy={bekliyor} data-testid="karne-formu" className="mt-8 grid max-w-3xl gap-5 sm:grid-cols-2 print:hidden">
        <div className="sm:col-span-2">
          <Alan ad="pdf" etiket="Kılavuz (PDF)" ipucu="En çok 50 MB.">
            <input id="pdf" name="pdf" type="file" accept="application/pdf" required aria-describedby="pdf-ipucu" className={DOSYA} />
          </Alan>
        </div>
        <Alan ad="firma" etiket="Firma" ipucu="İsteğe bağlı; raporun başında yazar.">
          <input id="firma" name="firma" maxLength={120} autoComplete="off" aria-describedby="firma-ipucu" className={GIRDI} />
        </Alan>
        <Alan ad="model" etiket="Etiketteki model" ipucu="Makinenin üzerindeki gibi yazın; kılavuzda aynısı aranır.">
          <input id="model" name="model" maxLength={120} autoComplete="off" aria-describedby="model-ipucu" className={GIRDI} />
        </Alan>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
            {bekliyor ? "Taranıyor…" : "Karneyi çıkar"}
          </button>
          <p role="status" className="text-sm text-[#b3261e] dark:text-[#f2b8b5]">
            {durum.adim === "hata" && !bekliyor ? durum.neden : ""}
          </p>
        </div>
      </form>
      {durum.adim === "tamam" && !bekliyor && <Rapor key={durum.kimlik} d={durum} />}
    </>
  );
}

function Rapor({ d }: { d: Extract<KarneDurum, { adim: "tamam" }> }) {
  const [karar, setKarar] = useState<Record<string, KarneDurumu>>({});
  const [not, setNot] = useState<Record<string, string>>({});
  // Sıra otomatik sonuçtan gelir: elle değiştirilen satır yerinden oynamaz.
  const maddeler = [...d.sonuc.maddeler].sort((a, b) => SIRA[a.durum] - SIRA[b.durum]);
  const son = (m: KarneMaddesi) => karar[m.kod] ?? m.durum;
  const say = (x: KarneDurumu) => maddeler.filter((m) => son(m) === x).length;
  return (
    <article data-testid="karne" className="mt-12 max-w-3xl print:mt-0 print:max-w-none">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className={H2}>Kılavuz karnesi{d.firma || d.makine ? `: ${[d.firma, d.makine].filter(Boolean).join(" · ")}` : ""}</h2>
          <p className={`mt-1 text-sm break-words ${SOLUK}`}>
            {d.dosya} · {d.sonuc.sayfaSayisi} sayfa · {bugunTr()} · Dayanak: 2023/1230 EK III, 1.7.4.2
          </p>
        </div>
        <div className="print:hidden">
          <Yazdir />
        </div>
      </div>
      <p className="mt-4 text-[15px]" data-testid="karne-ozet">
        {maddeler.length} madde tarandı: {say("bulundu")} madde bulundu, {say("yok")} madde bulunamadı, {say("kontrol")} madde kontrol edilmeli,{" "}
        {say("gecerliyse")} madde makineye göre gerekebilir.
      </p>
      {d.sonuc.metinsizSayfalar.length > 0 && (
        <p className="mt-2 text-sm">Metni okunamayan sayfalar: {d.sonuc.metinsizSayfalar.join(", ")}. Bu sayfalara elle bakın.</p>
      )}
      <ul className="mt-6 flex flex-col">
        {maddeler.map((m) => (
          <Madde
            key={m.kod}
            m={m}
            durum={son(m)}
            not={not[m.kod] ?? ""}
            durumSec={(x) => setKarar((k) => ({ ...k, [m.kod]: x }))}
            notYaz={(x) => setNot((n) => ({ ...n, [m.kod]: x }))}
          />
        ))}
      </ul>
      <p className={`mt-6 text-xs ${SOLUK}`}>{KARNE_NOTU}</p>
    </article>
  );
}

function Madde({ m, durum, not, durumSec, notYaz }: { m: KarneMaddesi; durum: KarneDurumu; not: string; durumSec: (d: KarneDurumu) => void; notYaz: (n: string) => void }) {
  const elle = durum !== m.durum;
  return (
    <li data-testid={`karne-${m.kod}`} data-durum={durum} className={`break-inside-avoid border-b ${CIZGI} py-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-[15px] font-medium">
          {m.baslik} <span className={`text-xs font-normal ${SOLUK}`}>{bentYaz(m)}</span>
        </h3>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
          <span aria-hidden className={`size-2 rounded-full ${NOKTA[durum]}`} />
          {KARNE_ETIKETI[durum]}
        </span>
      </div>
      {/* Karar elle değiştiyse otomatik açıklama artık doğru olmayabilir. */}
      {!elle && <p className={`mt-1 text-sm ${SOLUK}`}>{m.aciklama}</p>}
      {m.kanit.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {m.kanit.map((k) => (
            <li key={k.sayfa} className="break-words">
              <span className="font-medium">Sayfa {k.sayfa}:</span> “{k.alinti}”
            </li>
          ))}
        </ul>
      )}
      {durum !== "bulundu" && (
        <p className="mt-2 text-sm">
          <span className="font-medium">Gereken:</span> {m.istenecek}
        </p>
      )}
      {not && <p className="mt-2 hidden text-sm print:block">Not: {not}</p>}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row print:hidden">
        <select aria-label={`${m.baslik}: karar`} value={durum} onChange={(e) => durumSec(e.target.value as KarneDurumu)} className={`${GIRDI} sm:w-56 sm:flex-none`}>
          {DURUMLAR.map((x) => (
            <option key={x} value={x}>
              {KARNE_ETIKETI[x]}
            </option>
          ))}
        </select>
        <input aria-label={`${m.baslik}: not`} value={not} onChange={(e) => notYaz(e.target.value)} maxLength={300} placeholder="Not (raporda yazar)" className={GIRDI} />
      </div>
    </li>
  );
}
