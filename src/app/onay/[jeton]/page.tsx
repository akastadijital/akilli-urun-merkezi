// Sahip: A. Üretici onay bağlantısı: yetkili teknisyen taslak kılavuzu okur, onaylar ya da değişiklik ister.
// Panel oturumu yok; yetki bağlantıdaki jeton. Arama motoruna kapalı, önbelleğe alınmaz, Referer göndermez.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { istemciIp } from "@/lib/hiz-siniri";
import { dilAdi, sayfaDiliMi, yon } from "@/lib/i18n";
import { ekUyarilar } from "@/lib/manual/eksik-uyari";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { istekOku, type OnayIcerigi } from "@/modules/onay/deposu";
import { jetonGecerliMi, jetonOzeti } from "@/modules/onay/jeton";
import { headers } from "next/headers";
import { KararFormu } from "./KararFormu";

export const metadata: Metadata = {
  title: "Kılavuz onayı",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const sinir = createRateLimiter({ limit: 60, windowMs: 10 * 60_000 });
const dilTr = (d: string) => (sayfaDiliMi(d) ? dilAdi(d, "tr") : d);

const tarih = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(new Date(iso)) : "";
const sayfa = (b: number | null, s: number | null) => (b === null ? "" : s && s !== b ? `s. ${b}–${s}` : `s. ${b}`);

export default function OnaySayfasi({ params }: { params: Promise<{ jeton: string }> }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-8 pb-16 text-[#1a2430] sm:px-6 dark:text-[#e6eaee]">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-[#f3f5f7] dark:bg-[#1a2128]" aria-hidden />}>
        <Icerik params={params} />
      </Suspense>
    </main>
  );
}

async function Icerik({ params }: { params: Promise<{ jeton: string }> }) {
  await connection();
  const { jeton } = await params;
  if (!jetonGecerliMi(jeton)) notFound();
  const h = await headers();
  const ip = istemciIp(h);
  if (!allowRequest(sinir, ip)) return <Mesaj baslik="Çok fazla istek" metin="Birkaç dakika sonra tekrar deneyin." />;

  const r = await istekOku(jetonOzeti(jeton));
  if (!r.tamam) return <Mesaj baslik="Şu an açılamıyor" metin="Sistem bu sayfayı şu an gösteremiyor. Biraz sonra tekrar deneyin." />;
  if (r.veri === "yok") notFound();
  const o = r.veri;

  return (
    <article className="flex flex-col gap-8">
      <header>
        <p className="text-sm text-[#5a6672] dark:text-[#9aa6b2]">{o.firma.ad}</p>
        <h1 className="mt-1 text-[1.6rem] leading-tight font-semibold">
          {o.urun.ad} <span className="font-normal text-[#5a6672] dark:text-[#9aa6b2]">{o.urun.model}</span>
        </h1>
        <p className="mt-1 text-[15px]">
          Kullanım kılavuzu · {dilTr(o.kilavuz.dil)} · {o.kilavuz.revizyon}
        </p>
        {o.kilavuz.kaynakDil && (
          <p className="mt-1 text-[15px]">
            Bu kılavuz, {dilTr(o.kilavuz.kaynakDil)} kılavuzunuzun ({o.kilavuz.kaynakRevizyon}) çevirisidir. Her bölümde özgün metin çevirinin üstünde yazar.
          </p>
        )}
      </header>
      <Durum o={o} />
      {o.durum === "open" && !o.icerik_degisti && (
        <>
          <Icindekiler o={o} jeton={jeton} />
          <section aria-labelledby="karar" className="rounded-xl bg-[#f3f5f7] px-5 py-6 dark:bg-[#1a2128]">
            <h2 id="karar" className="mb-4 scroll-mt-4 text-lg font-semibold">
              Kararınız
            </h2>
            <KararFormu jeton={jeton} ortamTest={ortamBilgisi().ortam !== "CANLI"} />
          </section>
        </>
      )}
    </article>
  );
}

function Mesaj({ baslik, metin }: { baslik: string; metin: string }) {
  return (
    <div className="rounded-xl bg-[#f3f5f7] px-5 py-6 dark:bg-[#1a2128]">
      <h1 className="text-lg font-semibold">{baslik}</h1>
      <p className="mt-2 text-[15px]">{metin}</p>
    </div>
  );
}

function Durum({ o }: { o: OnayIcerigi }) {
  if (o.durum === "open" && o.icerik_degisti) {
    return (
      <Mesaj
        baslik="Kılavuz değişti"
        metin="Bu bağlantı oluşturulduktan sonra kılavuz güncellendi; bu yüzden bu bağlantıyla onay verilemez. Gönderen kişiden yeni bir bağlantı isteyin."
      />
    );
  }
  if (o.durum === "open") {
    return (
      <p className="text-[15px] leading-relaxed">
        Bu kılavuz sizin onayınızı bekliyor. Onayladığınızda yayınlanır: ürüne konan QR kodu okutan herkes bu kılavuzu görür ve servis
        asistanı yalnızca bu içerikten, kaynak sayfa göstererek cevap verir. Bağlantı {tarih(o.bitis)} tarihine kadar geçerlidir.{" "}
        <a href="#karar" className="inline-flex min-h-11 items-center underline underline-offset-4">
          Okudum, karara git
        </a>
      </p>
    );
  }
  if (o.durum === "approved" && o.karar) {
    return (
      <Mesaj
        baslik="Onaylandı"
        metin={`${o.karar.ad ? `${o.karar.ad}, ${o.karar.unvan} tarafından ` : ""}${tarih(o.karar.zaman)} tarihinde onaylandı. Kılavuz yayında; bu bağlantı artık kullanılamaz.`}
      />
    );
  }
  if (o.durum === "rejected" && o.karar) {
    return (
      <Mesaj
        baslik="Değişiklik istendi"
        metin={`${o.karar.ad ? `${o.karar.ad}, ${o.karar.unvan} (${tarih(o.karar.zaman)}): ${o.karar.not ?? ""}` : `${tarih(o.karar.zaman)} tarihinde değişiklik istendi.`} Kılavuz yayınlanmadı; düzeltilmiş sürüm için yeni bir bağlantı gelecek.`}
      />
    );
  }
  if (o.durum === "suresi_doldu") {
    return <Mesaj baslik="Bağlantının süresi doldu" metin="Gönderen kişiden yeni bir bağlantı isteyin." />;
  }
  return <Mesaj baslik="Bağlantı yenilendi" metin="Bu bağlantı iptal edildi; daha yeni bir bağlantı gönderilmiş olmalı." />;
}

/** Bölüm metni; çeviride özgün metin üstte, çeviri altında. */
function Metin({ o, p }: { o: OnayIcerigi; p: OnayIcerigi["parcalar"][number] }) {
  return (
    <div className="flex flex-col gap-2 pb-3 text-sm leading-relaxed">
      {p.kaynak && (
        <p lang={o.kilavuz.kaynakDil ?? undefined} className="border-s-2 border-current/30 ps-3 break-words whitespace-pre-line">
          {p.kaynak.baslik && <strong className="block">{p.kaynak.baslik}</strong>}
          {p.kaynak.metin}
        </p>
      )}
      <p lang={o.kilavuz.dil} dir={yon(o.kilavuz.dil)} className="break-words whitespace-pre-line">
        {p.metin}
      </p>
    </div>
  );
}

function Icindekiler({ o, jeton }: { o: OnayIcerigi; jeton: string }) {
  const riskli = o.parcalar.filter((p) => p.risk);
  // Yayın öncesi eksik uyarı denetiminde eklenen uyarılar (kararlar.md 2026-12-10): PDF'te yoktur, üretici ayrıca görüp onaylar.
  const eklenen = o.parcalar.flatMap((p) => ekUyarilar(p.metin).map((u) => ({ uyari: u, baslik: p.baslik, bas: p.bas, bit: p.bit })));
  return (
    <>
      <section aria-labelledby="ozet" className="flex flex-col gap-3">
        <h2 id="ozet" className="text-lg font-semibold">
          İçerik özeti
        </h2>
        <dl className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-lg bg-[#f3f5f7] px-2 py-3 dark:bg-[#1a2128]">
            <dt className="text-xs text-[#5a6672] dark:text-[#9aa6b2]">Bölüm</dt>
            <dd className="text-xl font-semibold">{o.parcalar.length}</dd>
          </div>
          <div className="rounded-lg bg-[#fbeceb] px-2 py-3 text-[#5c1410]">
            <dt className="text-xs">Riskli bölüm</dt>
            <dd className="text-xl font-semibold">{riskli.length}</dd>
          </div>
          <div className="rounded-lg bg-[#f3f5f7] px-2 py-3 dark:bg-[#1a2128]">
            <dt className="text-xs text-[#5a6672] dark:text-[#9aa6b2]">Hata kodu</dt>
            <dd className="text-xl font-semibold">{o.hata_kodlari.length}</dd>
          </div>
        </dl>
        <p className="text-sm text-[#5a6672] dark:text-[#9aa6b2]">
          Kaynak PDF:{" "}
          <a href={`/onay/${jeton}/pdf`} rel="noreferrer noopener" target="_blank" className="underline underline-offset-4">
            kılavuzu aç
          </a>
          . {o.kilavuz.kaynakDil ? "Kullanıcı bu PDF'i indirir: açıp aşağıdaki metinle karşılaştırın" : "Aşağıdaki metin bu PDF'ten çıkarılmıştır"}; farklılık görürseniz
          değişiklik isteyin.
        </p>
      </section>

      {eklenen.length > 0 && (
        <section aria-labelledby="eklenen" data-testid="onay-eklenen-uyarilar" className="flex flex-col gap-3">
          <h2 id="eklenen" className="text-lg font-semibold">
            Eklenen uyarılar ({eklenen.length})
          </h2>
          <p className="text-sm text-[#5a6672] dark:text-[#9aa6b2]">
            Bu uyarılar kaynak PDF&apos;te yok: tehlikeli bir adım uyarısız anlatıldığı için eksik uyarı denetiminde eklendi.
            Onaylarsanız kılavuzun parçası olur ve asistan bu adımları anlatırken gösterir. Uygun değilse değişiklik isteyin.
          </p>
          <ul className="flex flex-col gap-2">
            {eklenen.map((e, i) => (
              <li key={i} className="rounded-lg border-l-[3px] border-[#b3261e] bg-[#fbeceb] px-4 py-3 text-[#5c1410]">
                <p className="text-[15px] font-medium">⚠ {e.uyari}</p>
                <p className="text-sm">
                  {e.baslik} {sayfa(e.bas, e.bit)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {riskli.length > 0 && (
        <section aria-labelledby="riskli" className="flex flex-col gap-3">
          <h2 id="riskli" className="text-lg font-semibold">
            Riskli işaretli bölümler
          </h2>
          <p className="text-sm text-[#5a6672] dark:text-[#9aa6b2]">
            Asistan bu bölümlerdeki uyarı cümlelerini, cevabın yaptırdığı adım onlarla ilgiliyse kırmızı şeritte ve sayfasıyla gösterir
            (yüksek voltaj, basınç, sıcak yüzey, hareketli parça, emniyet sensörü, kilitleme/etiketleme, kimyasal). Uyarısı eksik bir
            adım görürseniz değişiklik isteyin.
          </p>
          <ul className="flex flex-col gap-2">
            {riskli.map((p, i) => (
              <li key={i} className="rounded-lg border-l-[3px] border-[#b3261e] bg-[#fbeceb] px-4 py-3 text-[#5c1410]">
                <details>
                  <summary className="min-h-11 cursor-pointer py-2 text-[15px] font-medium">
                    {p.baslik} <span className="font-normal">{sayfa(p.bas, p.bit)}</span>
                  </summary>
                  <Metin o={o} p={p} />
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      {o.hata_kodlari.length > 0 && (
        <section aria-labelledby="kodlar" className="flex flex-col gap-3">
          <h2 id="kodlar" className="text-lg font-semibold">
            Hata kodları
          </h2>
          <ul className="flex flex-col gap-2 text-[15px]">
            {o.hata_kodlari.map((k) => (
              <li key={k.kod} className="rounded-lg bg-[#f3f5f7] px-4 py-3 dark:bg-[#1a2128]">
                <p className="font-semibold break-words">
                  {k.kod} <span className="font-normal text-[#5a6672] dark:text-[#9aa6b2]">{sayfa(k.sayfa, k.sayfa)}</span>
                </p>
                {k.kaynak && (
                  <p lang={o.kilavuz.kaynakDil ?? undefined} className="mt-1 text-sm break-words whitespace-pre-line text-[#5a6672] dark:text-[#9aa6b2]">
                    {k.kaynak}
                  </p>
                )}
                {k.anlam && <p lang={o.kilavuz.dil} dir={yon(o.kilavuz.dil)} className="mt-1 break-words">{k.anlam}</p>}
                {k.neden && <p className="mt-1 text-sm break-words">Olası neden: {k.neden}</p>}
                {k.cozum && <p className="mt-1 text-sm break-words">Çözüm: {k.cozum}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="tum" className="flex flex-col gap-3">
        <h2 id="tum" className="text-lg font-semibold">
          Tüm bölümler
        </h2>
        <ul className="flex flex-col gap-1">
          {o.parcalar.map((p, i) => (
            <li key={i} className="rounded-lg border border-[#e4e8ec] px-4 dark:border-[#26303a]">
              <details>
                <summary className="min-h-11 cursor-pointer py-2.5 text-[15px]">
                  {p.baslik} <span className="text-[#5a6672] dark:text-[#9aa6b2]">{sayfa(p.bas, p.bit)}</span>
                  {p.risk && <span className="ml-2 text-xs font-medium text-[#b3261e] dark:text-[#f2b8b5]">riskli</span>}
                </summary>
                <Metin o={o} p={p} />
              </details>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
