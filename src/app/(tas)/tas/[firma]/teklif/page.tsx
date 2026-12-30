// Yazdırılabilir teklif özeti: /tas/<firma>/teklif?plaka=…&dizilim=…&fire=…&m2=…|olcu=…
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { kokAdres, teklifYolu, yol } from "@/modules/tas/adres";
import { TeklifOzeti, TeklifYok } from "@/modules/tas/bilesen/TeklifOzeti";
import { dilSec, METIN } from "@/modules/tas/metin";
import { plakaOku, firmaOku } from "@/modules/tas/depo";
import { teklifCoz, teklifKur, teklifSorgusu } from "@/modules/tas/teklif";

type Ozellik = PageProps<"/tas/[firma]/teklif">;

async function oku(firma: string, q: Record<string, string | string[] | undefined>) {
  const secim = teklifCoz(q);
  const f = (secim && (await plakaOku(firma, secim.plaka))) ?? (await firmaOku(firma));
  return { f, teklif: f && teklifKur(f, secim) };
}

// Başlık, kaydedilen PDF'in dosya adı olur.
export async function generateMetadata({ params, searchParams }: Ozellik): Promise<Metadata> {
  const [{ firma }, q, h] = await Promise.all([params, searchParams, headers()]);
  const { f, teklif } = await oku(firma, q);
  const t = METIN[dilSec(q.dil, h.get("accept-language")).dil];
  return { title: f && teklif ? `${t.ozetBaslik} ${teklif.kod} · ${f.ad}` : t.ozetYok, robots: { index: false } };
}

export default function TeklifSayfasi(props: Ozellik) {
  return (
    <main className="flex-1">
      <Suspense fallback={null}>
        <Icerik {...props} />
      </Suspense>
    </main>
  );
}

async function Icerik({ params, searchParams }: Ozellik) {
  const [{ firma }, q, h] = await Promise.all([params, searchParams, headers()]);
  const { f, teklif } = await oku(firma, q);
  if (!f) notFound();
  const { dil, elle } = dilSec(q.dil, h.get("accept-language"));
  if (!teklif) return <TeklifYok firma={f} dil={dil} elle={elle} />;
  await connection(); // tarih her açılışta güncel
  const adres = `${kokAdres(h)}${yol(teklifYolu(f.slug), elle ? dil : null, teklifSorgusu(teklif.secim))}`;
  return <TeklifOzeti firma={f} teklif={teklif} dil={dil} elle={elle} adres={adres} tarih={new Date()} />;
}
