"use client";
// Adım adım kontrol (kararlar.md 2026-12-14): kılavuzun bir arıza için saydığı olası nedenler kılavuzdaki sırayla TEK TEK
// gösterilir. Kullanıcı "Düzeldi" ya da "Sorun sürüyor" der; sunucuya istek gitmez. Hepsi denenince yetkili servise
// yönlendirilir. Kontrol metinleri sunucuda cümle cümle kılavuza dayandırılmıştır (ChatAnswer.checks); burada yalnızca gösterilir.
import { useState } from "react";
import type { ChatAnswer } from "@/lib/contracts";
import type { ChatStrings } from "./chat-strings";

type Kontroller = NonNullable<ChatAnswer["checks"]>;

export interface KontrolKartiProps {
  checks: Kontroller;
  t: ChatStrings;
  /** Bütün kontroller denendi, sorun sürüyor: ölçüm (servise aktarma) burada sayılır. */
  onTukendi: () => void;
  /** Kontroller tükenince gösterilecek servis bağlantısı (yoksa null). */
  servis: React.ReactNode;
  /** Riskli cevap: düğmelerin üstünde, her adımdan önce şeritteki kılavuz uyarısına uyulması hatırlatılır. */
  risk?: boolean;
}

/** Denenen kontrollerin servis mesajına giden özeti: kaç kontrol, hangi sayfalar (kişisel veri yok). */
export function denenenOzeti(checks: Kontroller, t: ChatStrings): string {
  // Birden çok sayfaya yayılan kaynak parçanın bütün sayfaları sayılır ("sayfa 59, 60").
  const sayfalar = [
    ...new Set(
      checks.items.flatMap((m) =>
        m.sources.flatMap((s) => {
          const son = s.pageEnd !== undefined && s.pageEnd > s.pageStart ? Math.min(s.pageEnd, s.pageStart + 20) : s.pageStart;
          return Array.from({ length: son - s.pageStart + 1 }, (_, i) => s.pageStart + i);
        }),
      ),
    ),
  ].sort((a, b) => a - b);
  return t.checksTriedSummary(checks.items.length, sayfalar);
}

export function KontrolKarti({ checks, t, onTukendi, servis, risk }: KontrolKartiProps) {
  const [sira, setSira] = useState(0);
  const [durum, setDurum] = useState<"devam" | "cozuldu" | "bitti">("devam");
  const toplam = checks.items.length;
  const gorunen = checks.items.slice(0, durum === "bitti" ? toplam : sira + 1);

  function devam() {
    if (sira + 1 < toplam) setSira(sira + 1);
    else {
      setDurum("bitti");
      onTukendi();
    }
  }

  return (
    <div data-testid="sohbet-kontroller" className="flex flex-col gap-2">
      {checks.intro && <p className="whitespace-pre-line break-words">{checks.intro}</p>}
      <ol className="flex flex-col gap-2">
        {gorunen.map((m, k) => {
          const denendi = k < sira || durum === "bitti";
          // Aynı sayfa aralığı bir kez yazılır ("Kaynak: sayfa 59–60").
          const sayfalar = [...new Map(m.sources.map((s) => [`${s.pageStart}-${s.pageEnd ?? ""}`, s])).values()];
          return (
            <li
              key={k}
              data-testid="sohbet-kontrol"
              // Denenmiş madde soluk görünür ama opaklıkla değil: küçük yazıda kontrast WCAG AA'nın altına düşüyordu.
              className={
                denendi
                  ? "rounded-lg border border-neutral-200 px-3 py-2 text-neutral-600 dark:border-neutral-800 dark:text-neutral-400"
                  : "rounded-lg border border-neutral-400 px-3 py-2 dark:border-neutral-500"
              }
            >
              <p className="text-xs font-semibold">
                {t.checkLabel(k + 1, toplam)}
                {denendi ? ` · ${t.checkTried}` : ""}
              </p>
              <p className="whitespace-pre-line break-words">{m.text}</p>
              {sayfalar.length > 0 && (
                <p className={denendi ? "mt-1 text-xs" : "mt-1 text-xs opacity-80"}>{sayfalar.map((s) => t.source(s.pageStart, s.pageEnd)).join(" · ")}</p>
              )}
            </li>
          );
        })}
      </ol>
      {durum === "devam" && risk && (
        <p data-testid="sohbet-kontrol-uyari" className="text-sm font-semibold text-red-700 dark:text-red-300">
          {t.checkRiskReminder}
        </p>
      )}
      {durum === "devam" && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDurum("cozuldu")}
            className="min-h-11 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium dark:border-neutral-700"
          >
            {t.checkSolved}
          </button>
          <button
            type="button"
            onClick={devam}
            className="min-h-11 rounded-lg bg-neutral-900 px-3 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-900"
          >
            {t.checkNext}
          </button>
        </div>
      )}
      {durum === "cozuldu" && (
        <p data-testid="sohbet-kontrol-sonuc" className="text-sm">
          {t.checksSolved}
        </p>
      )}
      {durum === "bitti" && (
        <>
          <p data-testid="sohbet-kontrol-sonuc" className="text-sm font-medium">
            {t.checksExhausted}
          </p>
          {servis}
        </>
      )}
    </div>
  );
}
