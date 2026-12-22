"use client";
// Sahip: A. Servis asistanı paneli. Demo sayfası (B) da bunu import eder (docs/sozlesmeler.md bölüm 5); prop imzası değişirse B'ye haber.
// Kişisel veri: soru metni yalnızca /api/chat'e gider; ölçüme (track) metin GİTMEZ.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { ChatAnswer, HandoffReason, PartTag } from "@/lib/contracts";
import type { Locale } from "@/lib/types";
import { track } from "@/modules/olcum";
import { chatStrings, type ChatStrings } from "./chat-strings";
import { FotoSor, okumadanSoru } from "./FotoSor";
import { ServisKarti } from "./ServisKarti";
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
  /** Firmanın servis e-postası: Türkçe servis özeti WhatsApp yanında e-postayla da gönderilebilir */
  serviceEmail?: string | null;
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

/** Sayfa dilleri dışında arayüz metni olan diller (chat-strings-ek.ts; gerekince indirilir). */
const EK_ARAYUZ = ["fr", "es", "it", "pl", "ru", "ar"];
const abonelikYok = () => () => {};
/** Telefonun dili ek dillerden biriyse kodu, değilse null (sunucuda bilinmez). */
const telefonEkDili = (): string | null => {
  const ilk = (navigator.language ?? "").slice(0, 2).toLowerCase();
  return EK_ARAYUZ.includes(ilk) ? ilk : null;
};
const yon = (dil: string) => (["ar", "fa", "he", "ur"].includes(dil) ? "rtl" : "ltr");

/** Cevap beklenirken ne yapıldığı: uzun bekleyişte durum satırı ilerler (operatör donduğunu sanmasın). */
function Bekleyis({ t }: { t: ChatStrings }) {
  const [adim, setAdim] = useState(0);
  useEffect(() => {
    const z = [setTimeout(() => setAdim(1), 4000), setTimeout(() => setAdim(2), 12_000)];
    return () => z.forEach(clearTimeout);
  }, []);
  return (
    <div className="text-sm text-neutral-500">
      <p>{t.sending}</p>
      {adim > 0 && <p>{t.sendingLong[adim - 1]}</p>}
    </div>
  );
}

export function ChatPanel({ productSlug, demo, locale, partContext, partLabel, onClearPart, serviceHref, serviceEmail, ornekSorular }: ChatPanelProps) {
  // Arayüz dili: telefonun dili ek dillerden biriyse o; kullanıcı başka dilde yazarsa son cevabın dili. İlk çizim sayfa dilinde.
  const [ek, setEk] = useState<Record<string, ChatStrings> | null>(null);
  const telefonDili = useSyncExternalStore(abonelikYok, telefonEkDili, () => null);
  /** "Servise aktar"a basıldığında konuşmanın uzunluğu; yeni soru sorulunca kapanır. */
  const [talep, setTalep] = useState<number | null>(null);
  const metinler = (dil: string | null | undefined): ChatStrings =>
    dil && Object.hasOwn(chatStrings, dil) ? chatStrings[dil as Locale] : ((dil && ek?.[dil]) || chatStrings[locale]);
  const inputId = useId();
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const sonDil = [...messages].reverse().find((m): m is Extract<Msg, { role: "assistant" }> => m.role === "assistant" && !!m.answer?.lang)?.answer?.lang;
  const dil = sonDil ?? telefonDili ?? locale;
  const t = metinler(dil);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Boş sohbette kaydırma yok: açılışta sayfa (3D görünümü) sohbetin sonuna kaymasın (A'nın denetimi 2026-12-15).
  useEffect(() => {
    if (messages.length === 0 && !busy) return;
    endRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [messages, busy]);

  useEffect(() => {
    if (ek || !EK_ARAYUZ.includes(dil)) return;
    let birakildi = false;
    // İndirilemezse (zayıf ağ) panel sayfa dilinde kalır; cevabın dili bundan etkilenmez.
    import("./chat-strings-ek").then((m) => !birakildi && setEk(m.ekChatStrings)).catch(() => {});
    return () => {
      birakildi = true;
    };
  }, [dil, ek]);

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
  /** `ozgun`: çevrilmiş seçeneğe dokunulduysa kılavuz dilindeki seçenek metni ve cevabın dili (sunucuya o gider). */
  async function ask(text: string, choiceChunkId?: string, ozgun?: { metin: string; dil: string }) {
    const q = text.trim();
    if (!q || busy) return;
    setQuestion("");
    if (inputRef.current) inputRef.current.value = "";
    // Geçmiş yalnızca tarayıcıda tutulur, her istekte gönderilir (sunucu saklamaz). Kuralları: gecmis.ts.
    const history = gecmisKur(messages);
    const parca = partContext ? (partLabel ?? partContext.replace(/_/g, " ")) : undefined;
    setMessages((m) => [...m, { role: "user", text: q, ...(parca ? { parca } : {}) }]);
    setTalep(null);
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
          question: ozgun?.metin ?? q,
          ...(ozgun ? { lang: ozgun.dil } : {}),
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

  /** Sabit servis bağlantısı: soru, arıza özeti ve ürün sayfası ekli (Türkçe özet hazırlanamazsa kullanılır). */
  function sabitBaglanti(i: number, ozetMetni?: string): string | null {
    const soru = oncekiSoru(i);
    const adres = typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}` : undefined;
    return servisBaglantisi(serviceHref, { soru: soru?.text, ozet: ozetMetni, adres, etiket: t.serviceLines });
  }

  /** Servise aktarma kartı: konuşmanın o ana kadarki Türkçe özeti, WhatsApp ve e-posta düğmesi. `i`: hangi cevaba kadar. */
  function servis(i: number, neden: HandoffReason, ek?: { denenen?: string[]; sabitOzet?: string }) {
    const m = messages[i];
    const soru = oncekiSoru(i + 1);
    const yedekOzet = ozetBirlestir(soru?.parca, ek?.sabitOzet ?? (m?.role === "assistant" ? m.answer?.serviceSummary : undefined), t.summaryPart);
    return (
      <ServisKarti
        t={t}
        productSlug={productSlug}
        demo={demo}
        neden={neden}
        gecmis={gecmisKur(messages.slice(0, i + 1))}
        denenen={ek?.denenen?.slice(0, 12).map((x) => x.slice(0, 500))}
        parca={soru?.parca?.slice(0, 100)}
        serviceHref={serviceHref}
        serviceEmail={serviceEmail}
        yedekHref={sabitBaglanti(i + 1, yedekOzet)}
        yedekOzet={yedekOzet}
      />
    );
  }

  const son = messages.at(-1);
  // Konuşma sürerken her an servise aktarılabilir (son cevap zaten aktarmaysa kart oradadır).
  const aktarilabilir = !busy && talep === null && son?.role === "assistant" && !son.failed && !son.answer?.handoff && messages.some((m) => m.role === "user");
  // 3D'de parçaya dokunuldu ve o parça için henüz soru sorulmadı: tek dokunuşluk sorular.
  const parcaAdi = partContext ? (partLabel ?? partContext.replace(/_/g, " ")) : null;
  const parcaSorulari = !busy && parcaAdi !== null && !messages.some((m) => m.role === "user" && m.parca === parcaAdi);

  return (
    <div className="flex flex-col gap-3" lang={dil} dir={yon(dil)}>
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

      {parcaSorulari && (
        <div data-testid="sohbet-parca-sorulari" className="flex flex-col gap-2">
          {t.partQuestions.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void ask(q)}
              className="min-h-11 rounded-lg border border-neutral-300 px-3 py-2 text-start text-sm font-medium dark:border-neutral-700"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {ornekSorular && messages.length === 0 && !parcaSorulari && (
        <div data-testid="sohbet-ornek-sorular" className="flex flex-col gap-2">
          {ornekSorular.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => void ask(q)}
              className="min-h-11 rounded-lg border border-neutral-300 px-3 py-2 text-start text-sm font-medium disabled:opacity-40 dark:border-neutral-700"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <div aria-live="polite" className="flex flex-col gap-3">
        {messages.map((m, i) => {
          if (m.role === "user")
            return (
            <div
              key={i}
              dir="auto"
              className="ms-8 max-w-full self-end rounded-lg bg-neutral-900 px-3 py-2 text-sm break-words text-white [overflow-wrap:anywhere] dark:bg-white dark:text-neutral-900"
            >
              <span className="sr-only">{t.you}: </span>
              {m.text}
            </div>
            );
          // Cevabın etiketleri cevabın dilinde: konuşma ortasında dil değişirse eski cevaplar kendi dilinde kalır.
          const cevapDili = m.answer?.lang ?? dil;
          const ct = m.answer?.lang ? metinler(m.answer.lang) : t;
          const adimlar = m.answer && !m.answer.checks ? m.answer.steps : undefined;
          return (
            <div
              key={i}
              lang={cevapDili}
              dir={yon(cevapDili)}
              className={
                m.answer?.risk
                  ? "me-4 overflow-hidden rounded-lg border border-red-700 text-sm dark:border-red-400"
                  : "me-4 rounded-lg border border-neutral-200 px-3 py-2 text-sm dark:border-neutral-800"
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
              <span className="sr-only">{ct.assistant}: </span>
              {m.answer?.checks && !m.answer.handoff ? (
                // Adım adım kontrol: maddeler tek tek açılır (her biri kendi sayfasıyla); genel kaynak listesi gösterilmez.
                <KontrolKarti
                  checks={m.answer.checks}
                  t={ct}
                  onTukendi={() => track({ event: "chat_escalation", productSlug, locale })}
                  servis={servis(i, "tried", { denenen: m.answer.checks.items.map((x) => x.text), sabitOzet: denenenOzeti(m.answer.checks, ct) })}
                  risk={m.answer.risk}
                />
              ) : adimlar && adimlar.length > 0 ? (
                // Her cümle kendi kılavuz sayfasıyla; bölüm adları altta kaynak listesinde.
                <ul data-testid="sohbet-adimlar" className="flex flex-col gap-2">
                  {adimlar.map((a, k) => (
                    <li key={k} className="flex gap-2">
                      {a.no !== undefined && <span className="min-w-5 font-semibold tabular-nums">{a.no}.</span>}
                      <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                        {a.text}{" "}
                        {a.sources.map((k2) => (
                          <span key={k2.chunkId} className="whitespace-nowrap text-xs text-neutral-600 dark:text-neutral-400">
                            ({ct.pageChip(k2.pageStart, k2.pageEnd)})
                          </span>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="whitespace-pre-line break-words [overflow-wrap:anywhere]">{m.answer ? cevapGovdesi(m.answer, m.text) : m.text}</p>
              )}
              {m.answer && !m.answer.checks && m.answer.sources.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1 text-xs opacity-80">
                  {m.answer.sources.map((s) => (
                    <li key={s.chunkId}>
                      {ct.source(s.pageStart, s.pageEnd)}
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
                        onClick={() => {
                          const oz = m.answer?.original?.choices?.[k];
                          void ask(c, kaynak?.chunkId, oz && m.answer?.lang ? { metin: oz, dil: m.answer.lang } : undefined);
                        }}
                        className="min-h-11 rounded-lg border border-neutral-300 px-3 py-2 text-start text-sm font-medium disabled:opacity-40 dark:border-neutral-700"
                      >
                        {c}
                        {kaynak && <span className="ms-2 text-xs font-normal opacity-70">{ct.choicePage(kaynak.pageStart, kaynak.pageEnd)}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
              {m.answer?.original && !m.answer.handoff && (
                // Çeviri her zaman denetlenebilir: kılavuz dilindeki doğrulanmış metin bir dokunuş uzakta.
                <details className="mt-2 text-xs">
                  <summary className="flex min-h-11 cursor-pointer items-center underline">{ct.original}</summary>
                  <p lang={m.answer.original.lang} dir={yon(m.answer.original.lang)} className="whitespace-pre-line break-words [overflow-wrap:anywhere]">
                    {m.answer.original.text}
                  </p>
                </details>
              )}
              {m.answer?.handoff && servis(i, m.answer.handoffReason ?? "not_found")}
              {m.failed && !m.answer?.handoff && serviceHref && <ServisDugmesi href={serviceHref} etiket={ct.contactService} />}
              </div>
            </div>
          );
        })}
        {busy && <Bekleyis t={t} />}
        {aktarilabilir && (
          <button
            type="button"
            onClick={() => {
              setTalep(messages.length);
              track({ event: "chat_escalation", productSlug, locale });
            }}
            className="min-h-11 self-start text-sm font-medium underline"
          >
            {t.toService}
          </button>
        )}
        {talep !== null && servis(talep - 1, "request")}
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
            dir="auto"
            enterKeyHint="send"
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
        <FotoSor
          t={t}
          dil={dil}
          mesgul={busy}
          onOnay={(o) => void ask(okumadanSoru(o, t, question))}
          onYaz={() => inputRef.current?.focus()}
        />
        <p className="text-xs text-neutral-500">{demo ? t.privacyDemo : t.privacy} {t.photoPrivacy}</p>
      </form>
    </div>
  );
}
