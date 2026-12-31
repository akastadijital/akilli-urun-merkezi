// Sahip: A. Plaka ekle ("yeni") ya da düzenle.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SITE_URL } from "@/app/(site)/site";
import { Yok } from "../../../_panel/Parcalar";
import { BAGLANTI, H1, SAYFA, VURGU, YER_TUTUCU } from "../../../_panel/stil";
import { bugunTr } from "@/lib/tarih";
import { kanitOzeti } from "../../kanit";
import { tasFirmasi, tasKanitlari } from "../../veri";
import { PlakaFormu } from "./PlakaFormu";

export const metadata: Metadata = { title: "Panel · Plaka", robots: { index: false, follow: false } };

export default function PlakaSayfasi({ params }: PageProps<"/admin/tas/[firma]/[plaka]">) {
  return (
    <div className={SAYFA}>
      <Suspense fallback={<div className={`h-48 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik params={params} />
      </Suspense>
    </div>
  );
}

async function Icerik({ params }: { params: Promise<{ firma: string; plaka: string }> }) {
  await connection();
  const { firma, plaka } = await params;
  const s = await tasFirmasi(firma);
  if (!s.tamam) return <Yok neden={s.neden} />;
  const p = s.veri?.stone_slabs.find((x) => x.code === plaka) ?? null;
  if (!s.veri || (!p && plaka !== "yeni")) notFound();
  const kanitlar = await tasKanitlari(s.veri.id);
  const simdiki = kanitlar?.find((k) => k.id === p?.evidence_id);
  const bag = `rounded-[2px] underline-offset-4 hover:underline ${VURGU}`;
  const acik = s.veri.published && p?.status === "published";
  return (
    <>
      <p className="text-sm">
        <Link href={`/admin/tas/${firma}`} className={BAGLANTI}>
          ← {s.veri.name}
        </Link>
      </p>
      <h1 className={`${H1} mt-2`}>{p ? `${p.name_tr} · ${p.lot}` : "Yeni plaka"}</h1>
      {p && (
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {acik ? (
            <a href={`/tas/${firma}/${p.code}`} className={bag}>
              Sayfayı aç
            </a>
          ) : (
            <span>/tas/{firma}/{p.code}</span>
          )}
          {acik && SITE_URL && (
            <a href={`/admin/tas/${firma}/${p.code}/qr`} download={`${firma}-${p.code}-qr.png`} className={bag}>
              QR indir (PNG)
            </a>
          )}
        </p>
      )}
      <PlakaFormu key={plaka} firma={firma} para={s.veri.currency} plaka={p} kanitlar={kanitlar} simdiki={simdiki ? kanitOzeti(simdiki) : null} bugun={bugunTr()} />
    </>
  );
}
