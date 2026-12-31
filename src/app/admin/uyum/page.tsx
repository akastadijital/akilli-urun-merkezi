// Sahip: A. 2023/1230 uyum denetimi: her ürün için dijital kılavuz şartları, kanıtıyla. A4'e yazdırılır (üreticiye verilir).
// Hukuki görüş değildir; sistemin kendi tarafındaki şartları ve üreticinin tamamlaması gerekenleri gösterir.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getServiceSupabase } from "@/lib/supabase";
import { bugunTr } from "@/lib/tarih";
import { uyumDenetle, type UyumDurumu, type UyumGirdisi } from "@/lib/uyum/denetim";
import { ornekUyumGirdileri, supabaseUyumGirdileri } from "@/lib/uyum/store";
import { Yok } from "../_panel/Parcalar";
import { BeyanFormu } from "./BeyanFormu";
import { GtinFormu } from "./GtinFormu";
import { HedefDilFormu } from "./HedefDilFormu";
import { KilavuzsuzUrunler } from "./KilavuzsuzUrunler";
import { ACIKLAMA, CIZGI, H1, H2, SAYFA, SOLUK, YER_TUTUCU } from "../_panel/stil";

export const metadata: Metadata = { title: "Panel · Uyum", robots: { index: false, follow: false } };

const ETIKET: Record<UyumDurumu, { yazi: string; nokta: string }> = {
  tamam: { yazi: "Tamam", nokta: "bg-[#2f7d4f]" },
  uyari: { yazi: "Gözden geçir", nokta: "bg-[#c99a1e]" },
  eksik: { yazi: "Eksik", nokta: "bg-[#b3261e]" },
};

function Durum({ d }: { d: UyumDurumu }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap" data-durum={d}>
      <span aria-hidden className={`size-2 rounded-full ${ETIKET[d].nokta}`} />
      {ETIKET[d].yazi}
    </span>
  );
}

export default function UyumSayfasi({ searchParams }: { searchParams: Promise<{ firma?: string | string[] }> }) {
  return (
    <div className={SAYFA}>
      <header>
        <h1 className={H1}>Uyum (2023/1230)</h1>
        <p className={ACIKLAMA}>
          Dijital kılavuz şartları, ürün başına. Pazar dilleri, GTIN ve uygunluk beyanı da burada girilir. Hukuki görüş değildir.
        </p>
        <p className="mt-3 print:hidden">
          <a href="/admin/uyum/karne" className="text-sm underline underline-offset-4" data-testid="karne-link">
            Kılavuz karnesi çıkar: elinizdeki PDF&apos;te yönetmeliğin istediği bilgilerden ne eksik?
          </a>
        </p>
      </header>
      <Suspense fallback={<div className={`mt-10 h-64 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function veriGetir(firma?: string): Promise<UyumGirdisi[] | null> {
  const db = getServiceSupabase();
  if (db) return supabaseUyumGirdileri(db, { kilavuzsuzlar: true, ...(firma ? { firma } : {}) });
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return ornekUyumGirdileri().filter((g) => !firma || g.firma.slug === firma);
  return null;
}

async function Icerik({ searchParams }: { searchParams: Promise<{ firma?: string | string[] }> }) {
  await connection();
  const { firma: istenen } = await searchParams;
  const firma = typeof istenen === "string" ? istenen : undefined;
  let girdiler: UyumGirdisi[] | null;
  try {
    girdiler = await veriGetir(firma);
  } catch (e) {
    console.error("uyum verisi okunamadı:", e instanceof Error ? e.message : e);
    return <Yok neden="Veri okunamadı; bağlantıyı ve migration'ları denetleyin." />;
  }
  if (!girdiler) return <Yok neden="Sunucu anahtarı yok; uyum denetimi yapılamaz." />;
  if (girdiler.length === 0) return <Yok neden="Henüz ürün yok." />;

  // Yalnızca gerçek veritabanında yazılabilir (örnek veride form gösterilmez).
  const yazilabilir = getServiceSupabase() !== null;
  const kilavuzsuz = girdiler.filter((g) => g.kilavuzsuz);
  const sonuclar = girdiler.filter((g) => !g.kilavuzsuz).map((g) => ({ g, s: uyumDenetle(g) }));
  const toplam = { tamam: 0, uyari: 0, eksik: 0 } as Record<UyumDurumu, number>;
  for (const { s } of sonuclar) toplam[s.genel]++;

  return (
    <div className="mt-8 flex flex-col gap-10">
      {firma && (
        <a href="/admin/uyum" className="-mb-6 text-sm underline underline-offset-4 print:hidden">
          Bütün firmaları göster
        </a>
      )}
      <p className={`text-sm ${SOLUK}`}>
        {sonuclar.length} ürün · {toplam.tamam} tamam · {toplam.uyari} gözden geçir · {toplam.eksik} eksik ·{" "}
        {kilavuzsuz.length > 0 ? `${kilavuzsuz.length} denetlenmedi · ` : ""}
        denetim tarihi: {bugunTr()}
      </p>
      {kilavuzsuz.length > 0 && <KilavuzsuzUrunler girdiler={kilavuzsuz} />}
      {sonuclar.map(({ g, s }) => (
        <section key={g.urun.slug} aria-labelledby={`u-${g.urun.slug}`} data-testid="uyum-urun" className="break-inside-avoid">
          <div className={`flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b ${CIZGI} pb-2`}>
            <h2 id={`u-${g.urun.slug}`} className={H2}>
              {g.firma.ad} · {g.urun.ad} {g.urun.model}
            </h2>
            <span className="flex items-center gap-4">
              <a href={`/admin/uyum/dosya?urun=${g.urun.slug}`} className="text-sm underline underline-offset-4 print:hidden" data-testid="uyum-dosyasi-link">
                Uyum dosyası
              </a>
              <Durum d={s.genel} />
            </span>
          </div>
          <ul className="mt-2 flex flex-col">
            {s.maddeler.map((x) => (
              <li key={x.kod} className={`grid gap-x-4 gap-y-1 border-b ${CIZGI} py-3 sm:grid-cols-[8rem_1fr]`}>
                <Durum d={x.durum} />
                <div>
                  <p className="text-[15px] font-medium">{x.baslik}</p>
                  <p className={`mt-0.5 text-sm ${SOLUK}`}>{x.aciklama}</p>
                  <p className={`mt-0.5 text-xs ${SOLUK}`}>Dayanak: {x.dayanak}</p>
                </div>
              </li>
            ))}
          </ul>
          {yazilabilir && <HedefDilFormu urun={g.urun.slug} mevcut={g.hedefDiller ?? []} />}
          {yazilabilir && <GtinFormu urun={g.urun.slug} mevcut={g.gtin ?? null} />}
          {yazilabilir && <BeyanFormu urun={g.urun.slug} mevcut={g.beyanUrl ?? null} />}
        </section>
      ))}
    </div>
  );
}
