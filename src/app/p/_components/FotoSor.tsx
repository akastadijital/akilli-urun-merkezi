"use client";
// Sahip: A. Fotoğrafla soru (kararlar.md 2026-12-22). Fotoğraftan yalnızca KESİN okunan gösterilir; kullanıcı ekranla karşılaştırıp
// onaylamadan soru olmaz. Okunamıyorsa neden ve nasıl yeniden çekileceği söylenir. Fotoğraf saklanmaz.
import { useEffect, useRef, useState } from "react";
import type { FotoOkuma } from "@/lib/contracts";
import { oturumKimligi } from "@/lib/oturum";
import type { ChatStrings } from "./chat-strings";
import { fotoKucult } from "./foto-kucult";

const ZAMAN_ASIMI_MS = 40_000;

type Durum = { tur: "okunuyor" } | { tur: "okundu"; okuma: FotoOkuma } | { tur: "hata"; mesaj: string };

/** Onaylanan okumadan soru: kod, ekrandaki yazı ve gözlem (hepsi kullanıcının gördüğü ve onayladığı metin). Yalnızca parça tanındıysa boştur. */
export function okumadanSoru(o: FotoOkuma, t: ChatStrings, yazilan = ""): string {
  return [
    o.kodlar.length > 0 ? t.photoCode(o.kodlar.join(", ")) : "",
    o.ekran && !o.kodlar.includes(o.ekran) ? t.photoText(o.ekran) : "",
    o.gorulen,
    yazilan.trim(),
  ]
    .filter(Boolean)
    .join(" ");
}

const DUGME = "min-h-11 rounded-md border border-line px-3 py-2 text-sm font-medium disabled:opacity-40";

export function FotoSor({
  t,
  dil,
  productSlug,
  mesgul,
  onOnay,
  onYaz,
}: {
  t: ChatStrings;
  /** Gözlem cümlesinin dili (ISO 639-1) */
  dil: string;
  /** Verilirse fotoğraftaki parça bu ürünün parça listesinde aranır */
  productSlug?: string;
  mesgul: boolean;
  /** Kullanıcı okunanı onayladı */
  onOnay: (o: FotoOkuma) => void;
  /** Kullanıcı elle yazacak: giriş kutusuna odaklan */
  onYaz: () => void;
}) {
  const [durum, setDurum] = useState<Durum | null>(null);
  const [onizleme, setOnizleme] = useState<string | null>(null);
  const [hicbiri, setHicbiri] = useState(false);
  const girdi = useRef<HTMLInputElement | null>(null);
  const sira = useRef(0);

  useEffect(() => {
    if (!onizleme) return;
    return () => URL.revokeObjectURL(onizleme);
  }, [onizleme]);

  function kapat() {
    sira.current++;
    setDurum(null);
    setOnizleme(null);
    setHicbiri(false);
  }

  async function oku(dosya: File) {
    const benim = ++sira.current;
    setDurum({ tur: "okunuyor" });
    setHicbiri(false);
    setOnizleme(URL.createObjectURL(dosya));
    let sonuc: Durum;
    const iptal = new AbortController();
    const sure = setTimeout(() => iptal.abort(), ZAMAN_ASIMI_MS);
    try {
      const gorsel = await fotoKucult(dosya);
      const res = await fetch("/api/foto", {
        method: "POST",
        signal: iptal.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: oturumKimligi(), lang: dil, productSlug, gorsel }),
      });
      const o = res.ok ? ((await res.json()) as FotoOkuma) : null;
      sonuc =
        o && typeof o.yeterli === "boolean" && Array.isArray(o.kodlar)
          ? { tur: "okundu", okuma: o }
          : { tur: "hata", mesaj: res.status === 429 ? t.rateLimited : t.photoFailed };
    } catch {
      sonuc = { tur: "hata", mesaj: navigator.onLine === false ? t.offline : t.photoFailed };
    } finally {
      clearTimeout(sure);
    }
    if (benim === sira.current) setDurum(sonuc);
  }

  const cek = productSlug ? t.photoWithPart : t.photo;
  const okuma = durum?.tur === "okundu" ? durum.okuma : null;
  const adaylar = okuma?.yeterli && !hicbiri ? (okuma.adaylar ?? []) : [];
  // Listede olmayan parça: soru yazılarak sorulur, hiçbir parça seçilmez.
  const listedeYok = Boolean(okuma?.yeterli && !okuma.parca && (hicbiri || okuma.numaraYabanci));
  // Görünüşten parça bulunduysa onay düğmesi yoktur: seçim adaylardan birine dokunmaktır.
  const onaylanir = Boolean(okuma?.yeterli && adaylar.length === 0 && !listedeYok);
  return (
    <>
      <input
        ref={girdi}
        type="file"
        accept="image/*"
        data-testid="foto-girdi"
        className="hidden"
        onChange={(e) => {
          const d = e.target.files?.[0];
          e.target.value = "";
          if (d) void oku(d);
        }}
      />
      {!durum && (
        <button type="button" disabled={mesgul} onClick={() => girdi.current?.click()} className={`${DUGME} inline-flex items-center gap-2 self-start`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M4 7h3.2l1.6-2.5h6.4L16.8 7H20a1 1 0 0 1 1 1v10.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
            <circle cx="12" cy="13" r="3.8" />
          </svg>
          {cek}
        </button>
      )}
      {durum && (
        <div data-testid="foto-karti" role="status" className="flex flex-col gap-2 rounded-md border border-line px-3 py-3 text-sm">
          {onizleme && (
            // eslint-disable-next-line @next/next/no-img-element -- cihazdaki dosyanın önizlemesi (blob:), sunucudan gelmez
            <img src={onizleme} alt="" className="max-h-48 w-full rounded object-contain" />
          )}
          {durum.tur === "okunuyor" && <p>{t.photoReading}</p>}
          {durum.tur === "hata" && <p>{durum.mesaj}</p>}
          {okuma && !okuma.yeterli && <p className="font-medium">{t.photoProblem[okuma.sorun ?? "blurry"]}</p>}
          {okuma?.yeterli && (
            <>
              {okuma.parca && (
                <p data-testid="foto-parca" className="text-base font-semibold break-words">
                  {t.photoPart(okuma.parca.ad, okuma.parca.no)}
                </p>
              )}
              {adaylar.length > 0 && (
                <>
                  <p className="font-medium">{t.photoPick}</p>
                  <ul data-testid="foto-adaylar" className="flex flex-col gap-2">
                    {adaylar.map((a) => (
                      <li key={a.tag}>
                        <button
                          type="button"
                          disabled={mesgul}
                          onClick={() => {
                            kapat();
                            onOnay({ ...okuma, adaylar: undefined, parca: { tag: a.tag, ad: a.ad, no: a.no } });
                          }}
                          className="flex min-h-11 w-full items-center gap-3 rounded-md border border-line p-2 text-start disabled:opacity-40"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- data: adresi, sunucudan ayrıca istenmez */}
                          <img src={a.resim} alt="" width={80} height={80} className="size-20 shrink-0 rounded object-contain" />
                          <span className="min-w-0">
                            <span className="block font-semibold break-words">{a.ad}</span>
                            {a.no && <span dir="ltr" className="block font-mono text-xs break-all text-fg-muted">{a.no}</span>}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {listedeYok && <p data-testid="foto-listede-yok" className="font-medium">{okuma.numaraYabanci ? t.photoNumberUnknown : t.photoNotListed}</p>}
              {onaylanir && (okuma.kodlar.length > 0 || okuma.ekran || !okuma.parca) && <p className="font-medium">{t.photoRead}</p>}
              {okuma.kodlar.length > 0 && (
                <p data-testid="foto-kod" dir="ltr" className="font-mono text-2xl font-semibold tracking-wide break-words">
                  {okuma.kodlar.join("  ")}
                </p>
              )}
              {okuma.ekran && !okuma.kodlar.includes(okuma.ekran) && <p dir="auto" className="break-words [overflow-wrap:anywhere]">“{okuma.ekran}”</p>}
              {okuma.gorulen && <p dir="auto" className="break-words">{okuma.gorulen}</p>}
              {okuma.parca && <p className="text-fg-muted">{t.photoPartCheck}</p>}
              {onaylanir && (okuma.kodlar.length > 0 || okuma.ekran || !okuma.parca) && <p className="text-fg-muted">{t.photoCheck}</p>}
            </>
          )}
          {durum.tur !== "okunuyor" && (
            <div className="flex flex-wrap gap-2">
              {adaylar.length > 0 ? (
                <button type="button" onClick={() => setHicbiri(true)} className={DUGME}>
                  {t.photoPickNone}
                </button>
              ) : okuma && onaylanir ? (
                <button
                  type="button"
                  disabled={mesgul}
                  onClick={() => {
                    kapat();
                    onOnay(okuma);
                  }}
                  className="min-h-11 rounded-md bg-fg px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
                >
                  {t.photoConfirm}
                </button>
              ) : (
                <button type="button" onClick={() => girdi.current?.click()} className={DUGME}>
                  {cek}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  kapat();
                  onYaz();
                }}
                className={DUGME}
              >
                {onaylanir ? t.photoWrong : t.photoWrite}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
