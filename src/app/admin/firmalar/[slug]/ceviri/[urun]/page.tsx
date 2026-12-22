// Sahip: A. Panel "Kılavuz çevirisi": yayındaki özgün kılavuzu 7 dile çevirir; kontrol, PDF, üretici onayı aynı sayfada.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SITE_URL } from "@/app/(site)/site";
import { dilAdi, sayfaDiliMi } from "@/lib/i18n";
import type { SayfaDili } from "@/lib/types";
import { nedenTr } from "@/modules/ceviri/oge";
import { ceviriBaglami, ceviriOgeleri, taslakDurumu, terimOku, type CeviriBaglami, type DilDurumu } from "@/modules/ceviri/veri";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { istekDurumu } from "@/modules/onay/deposu";
import { Yok } from "../../../../_panel/Parcalar";
import { ACIKLAMA, AYRAC, BAGLANTI, H1, H2, MUREKKEP, ODAK, SAYFA, SOLUK, YER_TUTUCU, YUZEY } from "../../../../_panel/stil";
import { Ilerleme, OgeFormu, OnayBolumu, PdfFormu } from "./Ceviri";
import { TerimFormu } from "./Terimler";

export const metadata: Metadata = { title: "Panel · Kılavuz çevirisi", robots: { index: false, follow: false } };
/** Bir çeviri isteği birkaç LLM çağrısı sürer. */
export const maxDuration = 300;

type Props = { params: Promise<{ slug: string; urun: string }>; searchParams: Promise<{ kaynak?: string | string[]; dil?: string | string[] }> };

export default function CeviriSayfasi(p: Props) {
  return (
    <div className={SAYFA}>
      <Suspense fallback={<div className={`mt-8 h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik {...p} />
      </Suspense>
    </div>
  );
}

const tek = (x: string | string[] | undefined) => (typeof x === "string" ? x : null);

async function Icerik({ params, searchParams }: Props) {
  await connection();
  const [{ slug, urun }, q] = await Promise.all([params, searchParams]);
  const s = await ceviriBaglami(slug, urun, tek(q.kaynak));
  if (!s) notFound();
  const geri = (
    <Link href={`/admin/firmalar/${slug}`} className={`${BAGLANTI} text-sm ${SOLUK}`}>
      ← Firma
    </Link>
  );
  if (s.durum === "yok")
    return (
      <>
        {geri}
        <h1 className={`mt-6 ${H1}`}>Kılavuz çevirisi</h1>
        <Yok neden={s.neden} />
      </>
    );
  const b = s.veri;
  const istenen = tek(q.dil);
  const dil = sayfaDiliMi(istenen) && b.diller.some((d) => d.dil === istenen) ? istenen : null;
  return (
    <>
      {geri}
      <header className="mt-6">
        <h1 className={`${H1} break-words`}>Kılavuz çevirisi · {b.urun.ad}</h1>
        <p className={ACIKLAMA}>
          {b.urun.firmaAd} · {b.urun.model}
        </p>
      </header>
      {!b.kaynak ? (
        <p className={`mt-6 text-[15px] ${MUREKKEP}`}>Bu ürünün yayında kılavuzu yok. Önce Türkçe, İngilizce ya da Almanca kılavuzu yayınlayın; çeviri onaylı metinden yapılır.</p>
      ) : (
        <>
          <Diller b={b} secili={dil} />
          {dil && <Dil b={b} dil={dil} />}
        </>
      )}
    </>
  );
}

const adres = (b: CeviriBaglami, kaynak: string, dil?: string) =>
  `/admin/firmalar/${b.urun.firma}/ceviri/${b.urun.slug}?kaynak=${kaynak}${dil ? `&dil=${dil}` : ""}`;

function durumMetni(d: DilDurumu): string {
  const guncel = d.kilavuzlar[0];
  const kilavuz = guncel?.durum === "published" ? `yayında (${guncel.revizyon})` : guncel?.durum === "draft" ? `onay bekliyor (${guncel.revizyon})` : "";
  if (kilavuz) return kilavuz;
  if (d.hazir + d.kontrol === 0) return "başlanmadı";
  return `${d.hazir + d.kontrol} bölüm çevrildi${d.kontrol ? `, ${d.kontrol} kontrol bekliyor` : ""}`;
}

function Diller({ b, secili }: { b: CeviriBaglami; secili: SayfaDili | null }) {
  const kaynak = b.kaynak!;
  return (
    <section aria-labelledby="diller" className="mt-8">
      <h2 id="diller" className={H2}>
        Diller
      </h2>
      <p className={`mt-1 text-sm ${SOLUK}`}>
        Kaynak: yayındaki {dilAdi(kaynak.dil, "tr")} kılavuz, {kaynak.revizyon}.
        {b.kaynaklar.length > 1 && " Başka kaynak: "}
        {b.kaynaklar
          .filter((k) => k.id !== kaynak.id)
          .map((k) => (
            <Link key={k.id} href={adres(b, k.dil)} className="mr-2 underline underline-offset-4">
              {dilAdi(k.dil, "tr")}
            </Link>
          ))}
      </p>
      {new Set(b.kaynaklar.map((k) => k.revizyon)).size > 1 && (
        <p className={`mt-2 max-w-prose text-sm ${MUREKKEP}`}>
          Yayındaki özgün kılavuzların revizyonu farklı ({b.kaynaklar.map((k) => `${dilAdi(k.dil, "tr")} ${k.revizyon}`).join(", ")}). Çeviri seçtiğiniz kaynağın içeriğini taşır; güncel olanı seçin.
        </p>
      )}
      <ul className={`mt-3 divide-y rounded-xl px-5 ${AYRAC} ${YUZEY}`}>
        {b.diller.map((d) => (
          <li key={d.dil}>
            <Link
              href={adres(b, kaynak.dil, d.dil)}
              aria-current={secili === d.dil ? "true" : undefined}
              className={`flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2 text-[15px] ${MUREKKEP} ${ODAK}`}
            >
              <span className={secili === d.dil ? "font-semibold" : ""}>{dilAdi(d.dil, "tr")}</span>
              <span className={`text-sm ${SOLUK}`}>{durumMetni(d)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Dil({ b, dil }: { b: CeviriBaglami; dil: SayfaDili }) {
  const o = await ceviriOgeleri(b, dil);
  if (o.durum === "yok") return <Yok neden={o.neden} />;
  const kaynak = b.kaynak!;
  const a = { firma: b.urun.firma, urun: b.urun.slug, kaynak: kaynak.dil, dil };
  const ogeler = o.veri;
  const kontrol = ogeler.filter((x) => x.durum === "review");
  const hazir = ogeler.filter((x) => x.durum === "auto" || x.durum === "human");
  const bitti = ogeler.length > 0 && hazir.length === ogeler.length;
  const t = bitti ? await taslakDurumu(b, dil, ogeler) : null;
  const terimler = await terimOku(kaynak.id, dil);
  const yayinda = b.diller.find((d) => d.dil === dil)?.kilavuzlar.find((k) => k.durum === "published") ?? null;
  const istek = t?.taslak && !t.eski ? await istekDurumu({ urun: b.urun.slug, dil, revizyon: t.taslak.revizyon }) : null;
  const ogeProps = (x: (typeof ogeler)[number]) => ({
    adres: a,
    oge: { id: x.id, ad: x.tur === "kod" ? `Hata kodu ${x.kod}` : (x.kaynak.baslik ?? "Başlıksız bölüm"), sayfa: x.sayfa, risk: x.risk, kaynak: x.kaynak, ceviri: x.ceviri!, insan: x.durum === "human" },
    kusurlar: x.kusurlar.map((k) => ({ ...k, neden: nedenTr(k.neden) })),
  });
  return (
    <div key={dil} className="mt-10 flex flex-col gap-10">
      <section aria-labelledby="ceviri" className={`rounded-xl px-6 py-5 ${YUZEY}`}>
        <h2 id="ceviri" className={H2}>
          {dilAdi(dil, "tr")} çeviri
        </h2>
        <Ilerleme adres={a} toplam={ogeler.length} hazir={hazir.length} kontrol={kontrol.length} />
      </section>

      {terimler.durum === "tamam" && terimler.veri && terimler.veri.length > 0 && (
        <section aria-labelledby="terimler" className={`rounded-xl px-6 py-5 ${YUZEY}`}>
          <h2 id="terimler" className={H2}>
            Terimler ({terimler.veri.length})
          </h2>
          <p className={`mt-1 max-w-prose text-sm ${SOLUK}`}>
            Makine ve parça adları bütün bölümlerde böyle geçer. Üretici başka bir ad kullanıyorsa burada değiştirin; adın geçtiği bölümler yeniden çevrilir.
          </p>
          <TerimFormu adres={a} terimler={terimler.veri} />
        </section>
      )}

      {kontrol.length > 0 && (
        <section aria-labelledby="kontrol">
          <h2 id="kontrol" className={H2}>
            Kontrol bekleyen bölümler ({kontrol.length})
          </h2>
          <p className={`mt-1 max-w-prose text-sm ${SOLUK}`}>
            Denetim bu çevirilerde kaynakla fark buldu. Düzeltip kaydedin, yeniden çevirtin ya da doğruysa olduğu gibi kabul edin. Bunlar bitmeden kılavuz onaya hazırlanamaz.
          </p>
          <ul className="mt-4 flex flex-col gap-6">
            {kontrol.map((x) => (
              <li key={x.id} className={`rounded-xl px-5 py-5 ${YUZEY}`}>
                <OgeFormu {...ogeProps(x)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {hazir.length > 0 && (
        <section aria-labelledby="hazir">
          <h2 id="hazir" className={H2}>
            Çevrilen bölümler ({hazir.length})
          </h2>
          <ul className={`mt-3 divide-y rounded-xl px-5 ${AYRAC} ${YUZEY}`}>
            {hazir.map((x) => (
              <li key={x.id}>
                <details>
                  <summary className={`min-h-11 cursor-pointer py-2.5 text-[15px] break-words ${MUREKKEP} ${ODAK}`}>
                    {x.tur === "kod" ? `Hata kodu ${x.kod}` : (x.kaynak.baslik ?? "Başlıksız bölüm")}{" "}
                    <span className={`text-sm ${SOLUK}`}>
                      {x.sayfa ? `s. ${x.sayfa}` : ""}
                      {x.risk ? " · riskli" : ""}
                      {x.durum !== "human" ? "" : x.kusurlar.length > 0 ? " · farkla kabul edildi" : " · elle onaylandı"}
                    </span>
                  </summary>
                  <div className="pb-5">
                    <OgeFormu {...ogeProps(x)} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      {t && (
        <section aria-labelledby="yayin" className={`rounded-xl px-6 py-5 ${YUZEY}`}>
          <h2 id="yayin" className={H2}>
            PDF ve üretici onayı
          </h2>
          {yayinda && (
            <p className={`mt-2 text-[15px] ${MUREKKEP}`}>
              Bu çeviri yayında: {yayinda.revizyon}. Yaptığınız değişiklik yeni bir revizyon ({t.revizyon}) olarak ayrıca onaylanır.
            </p>
          )}
          <PdfFormu adres={a} revizyon={t.revizyon} taslak={t.taslak !== null} eski={t.eski} />
          {t.taslak && !t.eski && (
            <OnayBolumu adres={a} revizyon={t.taslak.revizyon} ortam={ortamBilgisi().ortam} istek={istek?.tamam ? istek.veri : null} siteVar={SITE_URL !== null} />
          )}
        </section>
      )}
    </div>
  );
}
