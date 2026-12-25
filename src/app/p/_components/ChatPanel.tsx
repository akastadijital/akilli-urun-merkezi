"use client";
// Sahip: A. Servis asistanı paneli. Demo sayfası (B) da bunu import eder (docs/sozlesmeler.md bölüm 5); prop imzası değişirse B'ye haber.
// Kişisel veri: soru metni yalnızca /api/chat'e gider; ölçüme (track) metin GİTMEZ.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { ChatAnswer, HandoffReason, PartTag } from "@/lib/contracts";
import type { Locale, SayfaDili } from "@/lib/types";
import { track } from "@/modules/olcum";
import { Ikon } from "./ikonlar";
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
  /** Kaynak kılavuzun dili (sayfada gösterilen kılavuzla aynı) */
  locale: Locale;
  /** Sayfanın dili; verilmezse `locale` */
  sayfaDili?: SayfaDili;
  /** true: dili kullanıcı dil seçiciden seçti, telefonun diline bakılmaz */
  dilElle?: boolean;
  /** Cevap kartının üst etiketi (ör. "AI · PK-200"); süs, cevabın parçası değil */
  kartEtiketi?: string;
  /** Kaynak kılavuz sayfada gösterilenden farklı dildeyse kodu ("EN"): kaynak etiketinde yazar */
  kaynakKodu?: string;
  /** 3D'de seçilen parça (parts.tag); sohbete bağlam olur */
  partContext?: PartTag | null;
  /** Seçili parça etiketini göstermek için (yoksa tag okunur hale getirilir) */
  partLabel?: string | null;
  onClearPart?: () => void;
  /** Fotoğrafta tanınan ve kullanıcının onayladığı parça. Parçanın sayfadaki adını döner. Verilmezse fotoğrafta parça aranmaz (ürünün parça listesi yok). */
  onFotoParca?: (tag: PartTag) => string;
  /** Seçili parçanın numarası, stoku ve talebi 3D sekmesindedir: oraya götüren düğme */
  uc?: { etiket: string; ac: () => void };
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
      className="mt-2 inline-flex min-h-11 items-center rounded-md border border-line px-3 py-2 text-sm font-semibold"
    >
      {etiket}
    </a>
  );
}

/** Sayfa dilleri dışında arayüz metni olan diller (chat-strings-ek.ts; gerekince indirilir). */
const EK_ARAYUZ = ["fr", "es", "it", "pl", "ru", "ar"];
/** Dil seçicide olmayan, telefonun dilinden tanınan arayüz dilleri. */
const YALNIZ_TELEFON = ["pl", "ru"];
const abonelikYok = () => () => {};
/** Telefonun dili dil seçicide olmayan bir arayüz diliyse kodu, değilse null (sunucuda bilinmez). */
const telefonEkDili = (): string | null => {
  const ilk = (navigator.language ?? "").slice(0, 2).toLowerCase();
  return YALNIZ_TELEFON.includes(ilk) ? ilk : null;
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
    <div className="text-sm text-fg-muted">
      <p>{t.sending}</p>
      {adim > 0 && <p>{t.sendingLong[adim - 1]}</p>}
    </div>
  );
}

export function ChatPanel({ productSlug, demo, locale, sayfaDili = locale, dilElle = false, kartEtiketi, kaynakKodu, partContext, partLabel, onClearPart, onFotoParca, uc, serviceHref, serviceEmail, ornekSorular }: ChatPanelProps) {
  // Arayüz dili: sayfanın dili (Lehçe/Rusça telefonda o dil); kullanıcı başka dilde yazarsa son cevabın dili.
  const [ek, setEk] = useState<Record<string, ChatStrings> | null>(null);
  const telefonDili = useSyncExternalStore(abonelikYok, telefonEkDili, () => null);
  /** "Servise aktar"a basıldığında konuşmanın uzunluğu; yeni soru sorulunca kapanır. */
  const [talep, setTalep] = useState<number | null>(null);
  const metinler = (dil: string | null | undefined): ChatStrings =>
    dil && Object.hasOwn(chatStrings, dil) ? chatStrings[dil as Locale] : ((dil && ek?.[dil]) || chatStrings[locale]);
  // Konuşma ortasında dil seçiciden dil değişirse o andan sonra seçilen dil geçerlidir.
  const [dilSecimi, setDilSecimi] = useState({ dil: sayfaDili, bas: 0 });
  const inputId = useId();
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  if (dilSecimi.dil !== sayfaDili) setDilSecimi({ dil: sayfaDili, bas: messages.length });
  const sonDil = messages.slice(dilSecimi.bas).reverse().find((m): m is Extract<Msg, { role: "assistant" }> => m.role === "assistant" && !!m.answer?.lang)?.answer?.lang;
  const dil = sonDil ?? (dilElle ? null : telefonDili) ?? sayfaDili;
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
  /** `fotoParca`: fotoğraftan az önce onaylanan parça; seçim prop olarak dönmeden bu soruya bağlam olur. */
  async function ask(text: string, choiceChunkId?: string, ozgun?: { metin: string; dil: string }, fotoParca?: { tag: PartTag; ad: string }) {
    const q = text.trim();
    if (!q || busy) return;
    setQuestion("");
    if (inputRef.current) inputRef.current.value = "";
    // Geçmiş yalnızca tarayıcıda tutulur, her istekte gönderilir (sunucu saklamaz). Kuralları: gecmis.ts.
    const history = gecmisKur(messages);
    const etiket = fotoParca?.tag ?? partContext;
    const parca = fotoParca?.ad ?? (partContext ? (partLabel ?? partContext.replace(/_/g, " ")) : undefined);
    setMessages((m) => [...m, { role: "user", text: q, ...(parca ? { parca } : {}) }]);
    setTalep(null);
    setBusy(true);
    track({ event: "chat_question", productSlug, locale: sayfaDili });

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
          ...(sayfaDili !== locale ? { pageLang: sayfaDili } : {}),
          sessionId: sessionId(),
          question: ozgun?.metin ?? q,
          ...(ozgun ? { lang: ozgun.dil } : {}),
          ...(history.length > 0 ? { history } : {}),
          ...(etiket ? { partContext: etiket } : {}),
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
          if (data.handoff) track({ event: "chat_escalation", productSlug, locale: sayfaDili });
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

  const parcaAdi = partContext ? (partLabel ?? partContext.replace(/_/g, " ")) : null;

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
        parcaEtiketi={soru?.parca && soru.parca === parcaAdi ? partContext : null}
        locale={sayfaDili}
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
  const parcaSorulari = !busy && parcaAdi !== null && !messages.some((m) => m.role === "user" && m.parca === parcaAdi);

  return (
    <div className="flex flex-col gap-3" lang={dil} dir={yon(dil)}>
      {partContext && (
        <p data-testid="sohbet-parca" className="flex items-center justify-between gap-2 rounded-md border border-line bg-canvas px-3 py-2 text-sm">
          <span>
            {t.selectedPart}: <strong>{partLabel ?? partContext.replace(/_/g, " ")}</strong>
          </span>
          <span className="flex shrink-0 items-center">
            {uc && (
              <button type="button" onClick={uc.ac} className="min-h-11 px-2 text-sm font-semibold underline underline-offset-2">
                {uc.etiket}
              </button>
            )}
            {onClearPart && (
              <button type="button" onClick={onClearPart} aria-label={t.clearPart} className="min-h-11 min-w-11 text-lg leading-none">
                ×
              </button>
            )}
          </span>
        </p>
      )}

      {parcaSorulari && (
        <div data-testid="sohbet-parca-sorulari" className="flex flex-col gap-2">
          {t.partQuestions.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void ask(q)}
              className="min-h-11 rounded-md border border-line px-3 py-2 text-start text-sm font-medium"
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
              className="min-h-11 rounded-md border border-line bg-surface px-3 py-2 text-start text-sm font-medium disabled:opacity-40"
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
              className="ms-8 max-w-full self-end rounded-md rounded-ee-[2px] bg-fg px-3 py-2 text-sm break-words text-white [overflow-wrap:anywhere]"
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
                  ? "overflow-hidden rounded-md border border-danger bg-canvas text-sm leading-relaxed"
                  : "rounded-md border border-line bg-canvas px-3 py-3 text-sm leading-relaxed"
              }
            >
              {m.answer?.risk && (
                // Uyarı cevabın ÜSTÜNDE: tehlikeli adımdan önce okunur (ISO/IEC 82079-1, ANSI Z535.6). Balonun geri
                // kalanı normal renkte kalır ki uzun cevap okunabilsin.
                <p
                  role="alert"
                  data-testid="sohbet-risk"
                  className="bg-danger px-3 py-2 leading-snug font-semibold break-words text-white"
                >
                  {uyariMetni(m.answer)}
                </p>
              )}
              <div className={m.answer?.risk ? "px-3 py-3" : undefined}>
              <span className="sr-only">{ct.assistant}: </span>
              {kartEtiketi && m.answer && (
                <p aria-hidden dir="ltr" className="etiket mb-1.5 text-fg-muted rtl:text-end">
                  {kartEtiketi}
                </p>
              )}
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
                      {a.no !== undefined && <span className="etiket mt-[3px] min-w-5 text-accent tabular-nums">{String(a.no).padStart(2, "0")}</span>}
                      <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                        {a.text}{" "}
                        {a.sources.map((k2) => (
                          <span key={k2.chunkId} className="whitespace-nowrap text-xs text-fg-muted">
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
                <ul className="mt-2.5 flex flex-col items-start gap-1.5 text-xs">
                  {m.answer.sources.map((s) => (
                    <li key={s.chunkId} className="flex max-w-full items-start gap-1.5 rounded-[4px] border border-line bg-surface px-1.5 py-1">
                      <Ikon ad="belge" className="mt-0.5 size-3" />
                      <span className="min-w-0 break-words">
                        {ct.source(s.pageStart, s.pageEnd)}
                        {kaynakKodu ? ` (${kaynakKodu})` : ""}
                        {s.sectionTitle ? ` · ${s.sectionTitle}` : ""}
                      </span>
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
                        className="min-h-11 rounded-md border border-line bg-surface px-3 py-2 text-start text-sm font-medium disabled:opacity-40"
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
              track({ event: "chat_escalation", productSlug, locale: sayfaDili });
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
            className="min-h-11 min-w-0 flex-1 rounded-md border border-line bg-surface px-3 text-base"
          />
          <button
            type="submit"
            disabled={busy || question.trim() === ""}
            className="min-h-11 rounded-md bg-fg px-4 font-semibold text-white disabled:opacity-40"
          >
            {t.send}
          </button>
        </div>
        <FotoSor
          t={t}
          dil={dil}
          mesgul={busy}
          productSlug={onFotoParca ? productSlug : undefined}
          onOnay={(o) => {
            const parca = o.parca && onFotoParca ? { tag: o.parca.tag, ad: onFotoParca(o.parca.tag) } : undefined;
            void ask(okumadanSoru(o, t, question), undefined, undefined, parca);
          }}
          onYaz={() => inputRef.current?.focus()}
        />
        <p className="text-xs text-fg-muted">{demo ? t.privacyDemo : t.privacy} {t.photoPrivacy}</p>
      </form>
    </div>
  );
}
