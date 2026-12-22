"use client";
// Sahip: A. Servise aktarma kartı: konuşma hangi dilde olursa olsun servise 10 saniyede okunan TÜRKÇE özet (/api/servis-ozeti) gider.
// Mesaj kullanıcının KENDİ WhatsApp'ında/e-postasında açılır; kullanıcı görür ve kendisi gönderir. Özet hazırlanamazsa
// (ağ, hız sınırı) sabit bağlantı (`yedekHref`) kalır: servis yolu asla kapanmaz.
import { useEffect, useRef, useState } from "react";
import type { ChatTurn, HandoffReason } from "@/lib/contracts";
import { oturumKimligi } from "@/lib/oturum";
import type { ChatStrings } from "./chat-strings";

const ZAMAN_ASIMI_MS = 30_000;
const DUGME = "inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium";
const IKINCIL = `${DUGME} border border-neutral-300 dark:border-neutral-700`;

export interface ServisKartiProps {
  t: ChatStrings;
  productSlug: string;
  demo?: boolean;
  neden: HandoffReason;
  gecmis: ChatTurn[];
  denenen?: string[];
  parca?: string;
  /** Firmanın WhatsApp bağlantısı (https://wa.me/<numara>?text=…) */
  serviceHref?: string | null;
  serviceEmail?: string | null;
  /** Özet hazır değilken / hazırlanamazsa WhatsApp düğmesinin bağlantısı (soru + arıza özeti ekli) */
  yedekHref?: string | null;
  /** Özet hazırlanamazsa gösterilen kısa arıza özeti */
  yedekOzet?: string;
}

/** WhatsApp ve e-posta bağlantıları. Demo'da firmanın numarası yoktur: kişi seçme ekranı açılır. */
export function servisYollari(o: { metin: string; serviceHref?: string | null; serviceEmail?: string | null; demo?: boolean; konu: string }) {
  let whatsapp: string | null = null;
  try {
    const u = o.serviceHref ? new URL(o.serviceHref) : o.demo ? new URL("https://wa.me/") : null;
    if (u && u.protocol === "https:" && u.hostname === "wa.me") {
      u.search = "";
      u.searchParams.set("text", o.metin);
      whatsapp = u.toString();
    }
  } catch {
    // bozuk adres: WhatsApp düğmesi çıkmaz
  }
  // mailto'da boşluk %20 olmalı (URLSearchParams "+" yazar, e-posta uygulamaları olduğu gibi gösterir).
  const eposta =
    o.serviceEmail || o.demo ? `mailto:${o.serviceEmail ?? ""}?subject=${encodeURIComponent(o.konu)}&body=${encodeURIComponent(o.metin.replace(/\n/g, "\r\n"))}` : null;
  return { whatsapp, eposta };
}

export function ServisKarti({ t, productSlug, demo, neden, gecmis, denenen, parca, serviceHref, serviceEmail, yedekHref, yedekOzet }: ServisKartiProps) {
  const [ozet, setOzet] = useState<string | null>(null);
  const [durum, setDurum] = useState<"hazirlaniyor" | "hazir" | "olmadi">("hazirlaniyor");
  const [kopyalandi, setKopyalandi] = useState(false);
  // Özet kartın açıldığı andaki konuşmadan bir kez hazırlanır; sonraki mesajlar onu değiştirmez.
  const govde = useRef({ productSlug, sessionId: "", history: gecmis, neden, denenen, parca, demo });

  useEffect(() => {
    const iptal = new AbortController();
    const sure = setTimeout(() => iptal.abort(), ZAMAN_ASIMI_MS);
    let birakildi = false;
    fetch("/api/servis-ozeti", {
      method: "POST",
      signal: iptal.signal,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...govde.current, sessionId: oturumKimligi() }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { metin?: unknown } | null) => {
        if (birakildi) return;
        if (typeof j?.metin === "string" && j.metin) {
          setOzet(j.metin);
          setDurum("hazir");
        } else setDurum("olmadi");
      })
      .catch(() => !birakildi && setDurum("olmadi"))
      .finally(() => clearTimeout(sure));
    return () => {
      birakildi = true;
      clearTimeout(sure);
      iptal.abort();
    };
  }, []);

  if (durum === "hazirlaniyor") {
    return (
      <p data-testid="servis-karti" role="status" className="mt-2 rounded-lg bg-neutral-100 px-3 py-3 text-sm dark:bg-neutral-900">
        {t.summaryPreparing}
      </p>
    );
  }
  if (durum === "olmadi" || !ozet) {
    return (
      <div data-testid="servis-karti" className="mt-2 flex flex-col items-start gap-2">
        {yedekOzet && (
          <p data-testid="sohbet-ozet" className="text-xs break-words opacity-80 [overflow-wrap:anywhere]">
            {t.summary}: {yedekOzet}
          </p>
        )}
        {yedekHref && (
          <a href={yedekHref} data-testid="sohbet-servis" className={IKINCIL}>
            {t.contactService}
          </a>
        )}
      </div>
    );
  }

  const adres = `${window.location.origin}${window.location.pathname}`;
  const metin = `Servis talebi (konuşmadan yapay zekâ özeti)\n${ozet}\nÜrün sayfası: ${adres}`;
  const konu = `Servis talebi: ${ozet.split("\n")[0].replace(/^Makine:\s*/, "")}`;
  const { whatsapp, eposta } = servisYollari({ metin, serviceHref, serviceEmail, demo, konu });
  return (
    <section data-testid="servis-karti" aria-label={t.summaryTitle} className="mt-2 flex flex-col gap-2 rounded-lg bg-neutral-100 px-3 py-3 dark:bg-neutral-900">
      <p className="text-xs font-semibold">{t.summaryTitle}</p>
      {/* Servis Türkçe okur: metin sayfa dilinden bağımsız Türkçedir. */}
      <p lang="tr" dir="ltr" data-testid="servis-ozeti" className="text-sm whitespace-pre-line break-words [overflow-wrap:anywhere]">
        {ozet}
      </p>
      <div className="flex flex-wrap gap-2">
        {whatsapp && (
          <a
            href={whatsapp}
            target="_blank"
            rel="noreferrer"
            data-testid="sohbet-servis"
            className={`${DUGME} bg-green-800 text-white`}
          >
            {t.sendWhatsapp}
          </a>
        )}
        {eposta && (
          <a href={eposta} data-testid="servis-eposta" className={IKINCIL}>
            {t.sendEmail}
          </a>
        )}
        <button
          type="button"
          onClick={() => {
            navigator.clipboard
              ?.writeText(metin)
              .then(() => setKopyalandi(true))
              .catch(() => {});
          }}
          className={IKINCIL}
        >
          {kopyalandi ? t.copied : t.copy}
        </button>
      </div>
    </section>
  );
}
