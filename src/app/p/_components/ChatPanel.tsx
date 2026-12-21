"use client";
// Sahip: A. Servis asistanı paneli. Demo sayfası (B) da bunu import eder (docs/sozlesmeler.md bölüm 5); prop imzası değişirse B'ye haber.
// Kişisel veri: soru metni yalnızca /api/chat'e gider; ölçüme (track) metin GİTMEZ.
import { useEffect, useId, useRef, useState } from "react";
import type { ChatAnswer, PartTag } from "@/lib/contracts";
import type { Locale } from "@/lib/types";
import { track } from "@/modules/olcum";
import { chatStrings } from "./chat-strings";
import { ozetBirlestir, servisBaglantisi } from "./servis-mesaji";
import { cevapGovdesi, uyariMetni } from "./uyari";
import { denenenOzeti, KontrolKarti } from "./KontrolKarti";
import { gecmisKur } from "./gecmis";
import { oturumKimligi } from "@/lib/oturum";

export interface ChatPanelProps {
  productSlug: string;
  /** Yalnızca demo sayfası true verir (docs/kararlar.md: demo kılavuz istisnası) */
  demo?: boolean;
  locale: Locale;
  /** 3D'de seçilen parça (parts.tag); sohbete bağlam olur */
  partContext?: PartTag | null;
  /** Seçili parça etiketini göstermek için (yoksa tag okunur hale getirilir) */
  partLabel?: string | null;
  onClearPart?: () => void;
  /** Servise ulaş bağlantısı (WhatsApp vb.); bilmiyor/hata durumunda gösterilir */
  serviceHref?: string | null;
  /** Boş sohbette tek dokunuşla sorulan hazır sorular (yalnızca tanıtım demosu) */
  ornekSorular?: string[];
}

/** Kullanıcı mesajında `parca`: soru sorulurken seçili parçanın görünen adı (servis özetine girer; sunucuya gitmez). */
type Msg =
  | { role: "user"; text: string; parca?: string }
  | { role: "assistant"; text: string; answer?: ChatAnswer; failed?: boolean };

// Sunucu takılırsa "Kılavuz taranıyor…" sonsuza kadar kalmasın. Sunucunun en uzun yolu (sorgu yeniden yazma 20 sn +
// cevap 30 sn, src/lib/ai/provider.ts) bunun altında kalmalı; yoksa geçerli cevap kesilir.
export const SOHBET_ZAMAN_ASIMI_MS = 120_000;

// Ölçümle aynı oturum kimliği (src/lib/oturum.ts; http yerel ağda da çalışır).
const sessionId = (): string => oturumKimligi();

/** Servis bağlantısı: dokunma hedefi en az 44 px (min-h-11; A'nın denetimi 2026-12-15: 36 px'ti). */
export function ServisDugmesi({ href, etiket }: { href: string; etiket: string }) {
  return (
    <a
      href={href}
      data-testid="sohbet-servis"
      className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium dark:border-neutral-700"
    >
      {etiket}
    </a>
  );
}

export function ChatPanel({ productSlug, demo, locale, partContext, partLabel, onClearPart, serviceHref, ornekSorular }: ChatPanelProps) {
  const t = chatStrings[locale];
  const inputId = useId();
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Boş sohbette kaydırma yok: açılışta sayfa (3D görünümü) sohbetin sonuna kaymasın (A'nın denetimi 2026-12-15).
  useEffect(() => {
    if (messages.length === 0 && !busy) return;
    endRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages, busy]);

  // Yavaş telefonda kullanıcı sayfa etkileşimli olmadan yazmaya başlayabilir. Giriş denetimsiz (defaultValue):
  // hidrasyon yazılanı silmez; burada state'e alınır, Gönder düğmesi açılır.
  useEffect(() => {
    const erken = inputRef.current?.value ?? "";
    if (erken) setQuestion(erken);
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void ask(question);
  }

  /** `choiceChunkId`: kullanıcı bir seçeneğe dokunduysa o seçeneğin kılavuz parçası (sunucuya ipucu, docs/sozlesmeler.md). */
  async function ask(text: string, choiceChunkId?: string) {
    const q = text.trim();
    if (!q || busy) return;
    setQuestion("");
    if (inputRef.current) inputRef.current.value = "";
    // Geçmiş yalnızca tarayıcıda tutulur, her istekte gönderilir (sunucu saklamaz). Kuralları: gecmis.ts.
    const history = gecmisKur(messages);
    const parca = partContext ? (partLabel ?? partContext.replace(/_/g, " ")) : undefined;
    setMessages((m) => [...m, { role: "user", text: q, ...(parca ? { parca } : {}) }]);
    setBusy(true);
    track({ event: "chat_question", productSlug, locale });

    let reply: Msg;
    const iptal = new AbortController();
    const sure = setTimeout(() => iptal.abort(), SOHBET_ZAMAN_ASIMI_MS);
    try {
      // Çevrimdışı: istek atmadan açıkla (asistan uydurmaz; servis/kayıtlı kılavuz yolu gösterilir).
      if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("cevrimdisi");
      const res = await fetch("/api/chat", {
        method: "POST",
        signal: iptal.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productSlug,
          locale,
          sessionId: sessionId(),
          question: q,
          ...(history.length > 0 ? { history } : {}),
          ...(partContext ? { partContext } : {}),
          ...(demo ? { demo: true } : {}),
          ...(choiceChunkId ? { choiceChunkId } : {}),
        }),
      });
      if (res.status === 429) {
        // Riskli soruda sunucu uyarıyı hız sınırı cevabında da gönderir: şeritle gösterilir (geçmişe girmez).
        const data = (await res.json().catch(() => null)) as ChatAnswer | null;
        reply =
          data?.risk === true && typeof data.answer === "string" && Array.isArray(data.sources)
            ? { role: "assistant", text: data.answer, answer: data, failed: true }
            : { role: "assistant", text: t.rateLimited, failed: true };
      } else {
        const data = (await res.json().catch(() => null)) as ChatAnswer | null;
        if (data && typeof data.answer === "string" && Array.isArray(data.sources)) {
          reply = { role: "assistant", text: data.answer, answer: data };
          if (data.handoff) track({ event: "chat_escalation", productSlug, locale });
        } else {
          reply = { role: "assistant", text: t.error, failed: true };
        }
      }
    } catch {
      // fetch yalnızca ağ hatasında ya da zaman aşımında düşer (HTTP hatası cevaptır): sunucuya ulaşılamadı.
      const cevrimdisi = typeof navigator !== "undefined" && navigator.onLine === false;
      reply = { role: "assistant", text: cevrimdisi ? t.offline : t.unreachable, failed: true };
    } finally {
      clearTimeout(sure);
    }
    setMessages((m) => [...m, reply]);
    setBusy(false);
  }

  // Servis bağlantısı: servise aktarılan cevapta (ve kılavuzdaki kontrollerin hepsi denenince) WhatsApp mesajına o cevabın
  // sorusu, arıza özeti ve ürün sayfası eklenir. `kontrolOzeti`: denenen kontrollerin özeti (kaç kontrol, hangi sayfalar).
  /** i. cevaptan önceki kullanıcı mesajı (cevabın sorusu ve o sırada seçili parça). */
  function oncekiSoru(i: number) {
    return messages
      .slice(0, i)
      .reverse()
      .find((x): x is Extract<Msg, { role: "user" }> => x.role === "user");
  }

  function service(i: number, kontrolOzeti?: string) {
    const m = messages[i];
    let href = serviceHref ?? null;
    if (href && m.role === "assistant" && (m.answer?.handoff || kontrolOzeti)) {
      const soru = oncekiSoru(i);
      const adres = typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}` : undefined;
      const ozet = ozetBirlestir(soru?.parca, kontrolOzeti ?? m.answer?.serviceSummary, t.summaryPart);
      href = servisBaglantisi(href, { soru: soru?.text, ozet, adres, etiket: t.serviceLines });
    }
    if (!href) return null;
    return <ServisDugmesi href={href} etiket={t.contactService} />;
  }

  return (
    <div className="flex flex-col gap-3">
      {partContext && (
        <p data-testid="sohbet-parca" className="flex items-center justify-between gap-2 rounded-lg bg-neutral-100 px-3 py-2 text-sm dark:bg-neutral-900">
          <span>
            {t.selectedPart}: <strong>{partLabel ?? partContext.replace(/_/g, " ")}</strong>
          </span>
          {onClearPart && (
            <button type="button" onClick={onClearPart} aria-label={t.clearPart} className="min-h-11 min-w-11 text-lg leading-none">
              ×
            </button>
          )}
        </p>
      )}

      {ornekSorular && messages.length === 0 && (
        <div data-testid="sohbet-ornek-sorular" className="flex flex-col gap-2">
          {ornekSorular.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => void ask(q)}
              className="min-h-11 rounded-lg border border-neutral-300 px-3 py-2 text-left text-sm font-medium disabled:opacity-40 dark:border-neutral-700"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <div aria-live="polite" className="flex flex-col gap-3">
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div
              key={i}
              className="ml-8 max-w-full self-end rounded-lg bg-neutral-900 px-3 py-2 text-sm break-words text-white [overflow-wrap:anywhere] dark:bg-white dark:text-neutral-900"
            >
              <span className="sr-only">{t.you}: </span>
              {m.text}
            </div>
          ) : (
            <div
              key={i}
              className={
                m.answer?.risk
                  ? "mr-4 overflow-hidden rounded-lg border border-red-700 text-sm dark:border-red-400"
                  : "mr-4 rounded-lg border border-neutral-200 px-3 py-2 text-sm dark:border-neutral-800"
              }
            >
              {m.answer?.risk && (
                // Uyarı cevabın ÜSTÜNDE: tehlikeli adımdan önce okunur (ISO/IEC 82079-1, ANSI Z535.6). Balonun geri
                // kalanı normal renkte kalır ki uzun cevap okunabilsin.
                <p
                  role="alert"
                  data-testid="sohbet-risk"
                  className="bg-red-700 px-3 py-2 leading-snug font-semibold break-words text-white dark:bg-red-800"
                >
                  {uyariMetni(m.answer)}
                </p>
              )}
              <div className={m.answer?.risk ? "px-3 py-2" : undefined}>
              <span className="sr-only">{t.assistant}: </span>
              {m.answer?.checks && !m.answer.handoff ? (
                // Adım adım kontrol: maddeler tek tek açılır (her biri kendi sayfasıyla); genel kaynak listesi gösterilmez.
                <KontrolKarti
                  checks={m.answer.checks}
                  t={t}
                  onTukendi={() => track({ event: "chat_escalation", productSlug, locale })}
                  servis={service(i, denenenOzeti(m.answer.checks, t))}
                  risk={m.answer.risk}
                />
              ) : (
                <p className="whitespace-pre-line break-words [overflow-wrap:anywhere]">{m.answer ? cevapGovdesi(m.answer, m.text) : m.text}</p>
              )}
              {m.answer && !m.answer.checks && m.answer.sources.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1 text-xs opacity-80">
                  {m.answer.sources.map((s) => (
                    <li key={s.chunkId}>
                      {t.source(s.pageStart, s.pageEnd)}
                      {s.sectionTitle ? ` · ${s.sectionTitle}` : ""}
                    </li>
                  ))}
                </ul>
              )}
              {m.answer?.choices && m.answer.choices.length > 0 && i === messages.length - 1 && (
                <div data-testid="sohbet-secenekler" className="mt-2 flex flex-col gap-2">
                  {m.answer.choices.map((c, k) => {
                    // Seçeneğin dayandığı kılavuz sayfası (yoksa "Hiçbiri" gibi kılavuz dışı seçenek): seçilince parça sunucuya gider.
                    const kaynak = m.answer?.choiceSources?.[k] ?? null;
                    return (
                      <button
                        key={c}
                        type="button"
                        disabled={busy}
                        onClick={() => void ask(c, kaynak?.chunkId)}
                        className="min-h-11 rounded-lg border border-neutral-300 px-3 py-2 text-left text-sm font-medium disabled:opacity-40 dark:border-neutral-700"
                      >
                        {c}
                        {kaynak && <span className="ml-2 text-xs font-normal opacity-70">{t.choicePage(kaynak.pageStart, kaynak.pageEnd)}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
              {m.answer?.handoff && ozetBirlestir(oncekiSoru(i)?.parca, m.answer.serviceSummary, t.summaryPart) && (
                <p data-testid="sohbet-ozet" className="mt-2 text-xs break-words opacity-80 [overflow-wrap:anywhere]">
                  {t.summary}: {ozetBirlestir(oncekiSoru(i)?.parca, m.answer.serviceSummary, t.summaryPart)}
                </p>
              )}
              {(m.failed || m.answer?.handoff) && service(i)}
              </div>
            </div>
          ),
        )}
        {busy && <p className="text-sm text-neutral-500">{t.sending}</p>}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm font-medium">
          {t.label}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            ref={inputRef}
            defaultValue=""
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            placeholder={t.placeholder}
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-neutral-300 bg-transparent px-3 text-base dark:border-neutral-700"
          />
          <button
            type="submit"
            disabled={busy || question.trim() === ""}
            className="min-h-11 rounded-lg bg-neutral-900 px-4 font-medium text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900"
          >
            {t.send}
          </button>
        </div>
        <p className="text-xs text-neutral-500">{demo ? t.privacyDemo : t.privacy}</p>
      </form>
    </div>
  );
}
