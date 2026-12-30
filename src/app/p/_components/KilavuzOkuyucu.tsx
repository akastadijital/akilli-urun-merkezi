"use client";
// Sahip: A. Kılavuzu sayfada okutur: içindekiler, dokununca bölümün onaylı metni, arıza kodları. Metin /api/export'tan gelir
// (yalnızca yayında ve onaylı kılavuz; hizmet çalışanı çevrimdışı için kaydeder). Demo sayfası bölümleri hazır verir.
import { useEffect, useState } from "react";
import type { OkuyucuKilavuz } from "@/lib/manual/okuyucu";
import type { SayfaDili } from "@/lib/types";
import { useBolumOlcumu } from "@/modules/olcum";
import { Ikon } from "./ikonlar";

export interface OkuyucuMetni {
  icindekiler: string;
  sayfa: string;
  hataKodlari: string;
  risk: string;
  yukleniyor: string;
  yuklenemedi: string;
  tekrar: string;
}

const ZAMAN_ASIMI_MS = 15_000;
const SATIR = "flex min-h-11 w-full items-center justify-between gap-3 py-2 text-start text-sm";

export function KilavuzOkuyucu({
  adres,
  hazir,
  revizyon,
  dil,
  yon,
  sayfaDili,
  sayfaYon,
  olcumSlug,
  t,
}: {
  /** /api/export?...&format=json; `hazir` verilirse istek atılmaz */
  adres?: string;
  hazir?: OkuyucuKilavuz;
  /** Sayfada gösterilen revizyon: cihazdaki kayıt başka revizyonsa eski metin gösterilmez. */
  revizyon: string;
  /** Kılavuzun dili (sayfanın dilinden farklı olabilir) */
  dil: SayfaDili;
  yon: "rtl" | "ltr";
  /** Sayfanın dili ve yönü: uyarı ve sayfa etiketleri kılavuzun değil sayfanın dilindedir. */
  sayfaDili: SayfaDili;
  sayfaYon: "rtl" | "ltr";
  /** Verilirse açılan bölüm bu ürüne yazılır (yalnızca sıra numarası); demo ölçülmez. */
  olcumSlug?: string;
  t: OkuyucuMetni;
}) {
  const bolumAcildi = useBolumOlcumu(olcumSlug ? { productSlug: olcumSlug, locale: sayfaDili, manual: { locale: dil, revision: revizyon } } : undefined);
  const [deneme, setDeneme] = useState(0);
  const [gelen, setGelen] = useState<{ adres: string; k: OkuyucuKilavuz | null } | null>(null);

  useEffect(() => {
    if (hazir || !adres) return;
    let iptal = false;
    // Atölyede bağlantı takılabilir: süresiz beklenmez, bir kez kendiliğinden yeniden denenir.
    const dene = () => fetch(adres, { signal: AbortSignal.timeout(ZAMAN_ASIMI_MS) }).then((r) => (r.ok ? (r.json() as Promise<OkuyucuKilavuz>) : null));
    dene()
      .catch(() => (iptal ? null : dene()))
      .then((k) => !iptal && setGelen({ adres, k: k && k.revizyon === revizyon && Array.isArray(k.bolumler) ? k : null }))
      .catch(() => !iptal && setGelen({ adres, k: null }));
    return () => {
      iptal = true;
    };
  }, [adres, hazir, revizyon, deneme]);

  const bekliyor = !hazir && gelen?.adres !== adres;
  const k = hazir ?? (bekliyor ? null : (gelen?.k ?? null));

  if (bekliyor) return <p className="min-h-44 text-sm text-fg-muted">{t.yukleniyor}</p>;
  if (!k) {
    return (
      <div data-testid="okuyucu-yok" className="text-sm text-fg-muted">
        <p role="status">{t.yuklenemedi}</p>
        <button
          type="button"
          className="mt-2 min-h-11 font-medium text-fg underline underline-offset-2"
          onClick={() => {
            setGelen(null);
            setDeneme(deneme + 1);
          }}
        >
          {t.tekrar}
        </button>
      </div>
    );
  }
  if (k.bolumler.length === 0) return null;
  const etiketDili = { lang: sayfaDili, dir: sayfaYon };

  return (
    <div data-testid="okuyucu">
      <h3 className="etiket text-fg-muted">{t.icindekiler}</h3>
      <ol lang={dil} dir={yon} className="mt-2 divide-y divide-line border-y border-line">
        {k.bolumler.map((b, i) => {
          const okunur = b.parcalar.some((p) => p.metin);
          const riskli = b.parcalar.some((p) => p.risk);
          const baslik = (
            <>
              <span className="flex min-w-0 items-center gap-2">
                {riskli && (
                  <>
                    <Ikon ad="uyari" className="size-4 text-danger" />
                    <span {...etiketDili} className="sr-only">
                      {t.risk}
                    </span>
                  </>
                )}
                <span className="min-w-0 break-words [overflow-wrap:anywhere]">{b.baslik}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2 text-fg-muted">
                <span className="etiket">
                  <span {...etiketDili} className="sr-only">
                    {t.sayfa}{" "}
                  </span>
                  {b.sayfa}
                </span>
                {okunur && <Ikon ad="ok" className="size-4 transition-transform group-open:rotate-180" />}
              </span>
            </>
          );
          if (!okunur) {
            return (
              <li key={i} className={SATIR}>
                {baslik}
              </li>
            );
          }
          return (
            <li key={i}>
              <details className="group" onToggle={(e) => e.currentTarget.open && bolumAcildi(b.no)}>
                <summary className={`${SATIR} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>{baslik}</summary>
                <div className="flex flex-col gap-3 pb-4 text-[15px] leading-relaxed">
                  {b.parcalar.map((p, j) => (
                    <div key={j} className={p.risk ? "border-s-2 border-danger ps-3" : undefined}>
                      {/* Uyarı metinden önce okunur (ISO/IEC 82079-1); aynı bölümde art arda gelen riskli parçalarda bir kez. */}
                      {p.risk && !b.parcalar[j - 1]?.risk && (
                        <p {...etiketDili} className="mb-1 text-sm font-semibold text-danger">
                          {t.risk}
                        </p>
                      )}
                      {p.sayfa !== b.sayfa && p.sayfa !== b.parcalar[j - 1]?.sayfa && (
                        <p {...etiketDili} className="etiket mb-1 text-fg-muted">
                          {t.sayfa} {p.sayfa}
                        </p>
                      )}
                      <p className="whitespace-pre-line break-words [overflow-wrap:anywhere]">{p.metin}</p>
                    </div>
                  ))}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
      {k.hataKodlari.length > 0 && (
        <details className="group mt-3 border-b border-line" onToggle={(e) => e.currentTarget.open && bolumAcildi(0)}>
          <summary className={`${SATIR} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
            <span className="font-semibold">{t.hataKodlari}</span>
            <Ikon ad="ok" className="size-4 text-fg-muted transition-transform group-open:rotate-180" />
          </summary>
          <ul lang={dil} dir={yon} className="flex flex-col gap-2 pb-4 text-sm">
            {k.hataKodlari.map((h, i) => (
              <li key={i} className="flex gap-3">
                <span dir="ltr" className="etiket shrink-0 self-start rounded-[4px] bg-danger/10 px-1.5 py-0.5 text-danger">
                  {h.kod}
                </span>
                <span className="min-w-0 flex-1 break-words">{h.anlam}</span>
                {h.sayfa !== null && (
                  <span className="etiket shrink-0 text-fg-muted">
                    <span {...etiketDili} className="sr-only">
                      {t.sayfa}{" "}
                    </span>
                    {h.sayfa}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
