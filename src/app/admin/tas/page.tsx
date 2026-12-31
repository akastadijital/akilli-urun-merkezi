// Sahip: A. Panel "Taş showroom": mermer ve doğal taş ihracatçıları (/tas/<firma>).
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Bos, Yok } from "../_panel/Parcalar";
import { ACIKLAMA, AYRAC, BAGLANTI, CIZGI, H1, H2, SAYFA, SOLUK, YER_TUTUCU } from "../_panel/stil";
import { FirmaFormu } from "./FirmaFormu";
import { eskiyenler, tasFirmalari } from "./veri";

export const metadata: Metadata = { title: "Panel · Taş showroom", robots: { index: false, follow: false } };

export default function TasSayfasi() {
  return (
    <div className={SAYFA}>
      <h1 className={H1}>Taş showroom</h1>
      <p className={ACIKLAMA}>
        Mermer ve doğal taş ihracatçıları: plaka fotoğrafı, ölçü, stok ve fiyat burada girilir. Alıcı plakanın üstündeki QR ile taşı mekânda görür, metrajını hesaplar,
        teklif ister. <Link href="/tas/ornek-tas" className={`underline ${BAGLANTI}`}>Örnek showroom</Link>
      </p>
      <Suspense fallback={<div className={`mt-10 h-48 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik />
      </Suspense>
    </div>
  );
}

async function Icerik() {
  await connection();
  const s = await tasFirmalari();
  if (!s.tamam) return <Yok neden={s.neden} />;
  return (
    <>
      {s.veri.length === 0 ? (
        <Bos>Henüz taş firması yok.</Bos>
      ) : (
        <ul className={`mt-6 max-w-3xl divide-y border-y ${AYRAC} ${CIZGI}`}>
          {s.veri.map((f) => {
            const stokta = f.stone_slabs.filter((p) => p.status === "published").length;
            const taslak = f.stone_slabs.filter((p) => p.status === "draft").length;
            const eski = f.published ? eskiyenler(f.stone_slabs).length : 0;
            return (
              <li key={f.id} className="flex flex-wrap items-baseline justify-between gap-x-6 py-3">
                <Link href={`/admin/tas/${f.slug}`} className={`min-h-6 text-[15px] font-medium ${BAGLANTI}`}>
                  {f.name}
                </Link>
                <span className={`text-sm ${SOLUK}`}>
                  {f.published ? "yayında" : "kapalı"} · {stokta} plaka stokta{taslak > 0 && ` · ${taslak} taslak`}
                  {eski > 0 && ` · ${eski} plaka doğrulama bekliyor`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <h2 className={`${H2} mt-10`}>Yeni taş firması</h2>
      <FirmaFormu />
    </>
  );
}
