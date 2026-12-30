"use client";
// Sahip: A. Ürün ekranının sekmeleri (Kılavuz · AI Destek · 3D & AR) ve dil seçici; tanıtım sitesindeki telefon ekranının
// gerçeği. 3D'de seçilen parça sohbete bağlam olur (sözleşme bölüm 1-2). Sekme değişince sohbet ve 3D durumu korunur.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, type ComponentProps, type ComponentType, type KeyboardEvent, type ReactNode } from "react";
import type { PartTag } from "@/lib/contracts";
import type { Locale, SayfaDili } from "@/lib/types";
import type { Model3D } from "@/modules/viewer3d/katalog";
import type { ModelViewer3D as ModelViewer3DTipi } from "@/modules/viewer3d/ModelViewer3D";
import { ChatPanel } from "./ChatPanel";
import { Ikon } from "./ikonlar";
import { PaylasDugmesi } from "./PaylasDugmesi";

// 3D görüntüleyici yalnızca 3D sekmesi açılınca iner. Yüklenemezse (zayıf ağ) yalnızca o sekme açıklama gösterir: React.lazy reddi en
// yakın hata sınırına (src/app/error.tsx) çıkıp kılavuzu ve sohbeti silerdi.
type UcProps = ComponentProps<typeof ModelViewer3DTipi> & { yuklenemedi: string };
const ModelViewer3D = dynamic<UcProps>(() =>
  import("@/modules/viewer3d/ModelViewer3D").then(
    (m) => m.ModelViewer3D as ComponentType<UcProps>,
    () =>
      function Viewer3DYuklenemedi({ yuklenemedi }: UcProps) {
        return (
          <p role="status" data-testid="3d-modul-yok" className="p-4 text-sm text-fg-muted">
            {yuklenemedi}
          </p>
        );
      },
  ),
);

export type SekmeAdi = "kilavuz" | "asistan" | "3d";
const SIMGE = { kilavuz: "kitap", asistan: "sohbet", "3d": "kutu" } as const;

export interface UrunSekmeleriProps {
  productSlug: string;
  /** Asistanın kaynak kılavuz dili */
  kaynakDili: Locale;
  /** Asistanın kaynağı sayfada gösterilen kılavuz değilse: hangi kılavuz olduğu ve bağlantısı */
  kaynakNotu?: { metin: string; adres: string; baglanti: string; kod: string } | null;
  sayfaDili: SayfaDili;
  dilElle: boolean;
  diller: { kod: SayfaDili; ad: string }[];
  baslangic: SekmeAdi;
  model: Model3D | null;
  /** Kılavuzu olmayan ürün: yalnızca 3D sekmesi (kılavuz ve asistan görünmez) */
  yalniz3d?: boolean;
  /** Bayi bağlantısıyla açıldıysa kodu: dil değişince ve paylaşınca korunur */
  bayi: string | null;
  urunAdi: string;
  kilavuz: ReactNode;
  metin: { sekmeler: Record<SekmeAdi, string>; sekmeListesi: string; dil: string; asistan: string; ucYuklenemedi: string };
  demo?: boolean;
  serviceHref: string | null;
  serviceEmail: string | null;
  kartEtiketi: string;
  ornekSorular?: string[];
}

export function UrunSekmeleri(p: UrunSekmeleriProps) {
  const [sekme, setSekme] = useState<SekmeAdi>(p.yalniz3d ? "3d" : p.baslangic === "3d" && !p.model ? "kilavuz" : p.baslangic);
  const [ucAcildi, setUcAcildi] = useState(sekme === "3d");
  const [part, setPart] = useState<PartTag | null>(null);
  const sekmeler: SekmeAdi[] = p.yalniz3d ? ["3d"] : p.model ? ["kilavuz", "asistan", "3d"] : ["kilavuz", "asistan"];

  function ac(s: SekmeAdi) {
    setSekme(s);
    if (s === "3d") setUcAcildi(true);
  }

  const parcaAdi = (tag: PartTag) => p.model?.parts.find((x) => x.tag === tag)?.label ?? tag.replace(/_/g, " ");
  function parcaSec(tag: PartTag) {
    setPart(tag);
    return parcaAdi(tag);
  }

  function tus(e: KeyboardEvent<HTMLDivElement>) {
    const i = sekmeler.indexOf(sekme);
    const ileri = p.sayfaDili === "ar" ? "ArrowLeft" : "ArrowRight";
    const geri = p.sayfaDili === "ar" ? "ArrowRight" : "ArrowLeft";
    const hedef = e.key === ileri ? i + 1 : e.key === geri ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? sekmeler.length - 1 : null;
    if (hedef === null) return;
    e.preventDefault();
    const s = sekmeler[(hedef + sekmeler.length) % sekmeler.length];
    ac(s);
    document.getElementById(`sekme-${s}`)?.focus();
  }

  return (
    <>
      <nav aria-label={p.metin.dil} className="flex items-center gap-2 px-4 pb-3 print:hidden">
        <ul dir="ltr" className="flex min-w-0 flex-1 rounded-md border border-line p-0.5" data-testid="dil-secici">
          {p.diller.map((d) => (
            <li key={d.kod} className="min-w-0 flex-1">
              {/* Yalnızca bu adres değişir (?dil=): çerez yok. Yumuşak geçiş: açık sekme ve konuşma korunur. */}
              <Link
                href={`?dil=${d.kod}${p.bayi ? `&bayi=${p.bayi}` : ""}`}
                replace
                scroll={false}
                prefetch={false}
                hrefLang={d.kod}
                lang={d.kod}
                aria-label={`${d.kod} ${d.ad}`}
                aria-current={d.kod === p.sayfaDili ? "true" : undefined}
                className="etiket flex h-11 items-center justify-center rounded-[4px] text-fg-muted uppercase aria-[current]:bg-fg aria-[current]:text-white"
              >
                {d.kod}
              </Link>
            </li>
          ))}
        </ul>
        <Ikon ad="kure" className="size-4 text-fg-muted" />
      </nav>

      <div role="tablist" aria-label={p.metin.sekmeListesi} onKeyDown={tus} className="sticky top-0 z-10 flex border-y border-line bg-surface print:hidden">
        {sekmeler.map((s) => (
          <button
            key={s}
            id={`sekme-${s}`}
            type="button"
            role="tab"
            aria-selected={sekme === s}
            aria-controls={`panel-${s}`}
            tabIndex={sekme === s ? 0 : -1}
            onClick={() => ac(s)}
            className="relative flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 px-1 text-sm font-semibold text-fg-muted after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 aria-selected:text-fg aria-selected:after:bg-fg"
          >
            <Ikon ad={SIMGE[s]} />
            <span className="truncate">{p.metin.sekmeler[s]}</span>
          </button>
        ))}
      </div>

      {!p.yalniz3d && (
      <>
      <div id="panel-kilavuz" role="tabpanel" aria-labelledby="sekme-kilavuz" hidden={sekme !== "kilavuz"}>
        {p.kilavuz}
      </div>
      <div id="panel-asistan" role="tabpanel" aria-labelledby="sekme-asistan" hidden={sekme !== "asistan"} className="px-4 py-4">
        <h2 className="mb-3 text-lg font-semibold">{p.metin.asistan}</h2>
        {p.kaynakNotu && (
          <p role="note" data-testid="asistan-kaynak-notu" className="mb-3 rounded-md border border-line bg-canvas px-3 py-2 text-sm">
            {p.kaynakNotu.metin}{" "}
            <a href={p.kaynakNotu.adres} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
              {p.kaynakNotu.baglanti}
            </a>
          </p>
        )}
        <ChatPanel
          productSlug={p.productSlug}
          demo={p.demo}
          locale={p.kaynakDili}
          sayfaDili={p.sayfaDili}
          dilElle={p.dilElle}
          kartEtiketi={p.kartEtiketi}
          kaynakKodu={p.kaynakNotu?.kod}
          partContext={part}
          partLabel={part ? parcaAdi(part) : null}
          onClearPart={() => setPart(null)}
          onFotoParca={p.model ? parcaSec : undefined}
          uc={p.model ? { etiket: p.metin.sekmeler["3d"], ac: () => ac("3d") } : undefined}
          serviceHref={p.serviceHref}
          serviceEmail={p.serviceEmail}
          ornekSorular={p.ornekSorular}
        />
      </div>
      </>
      )}
      {p.model && (
        <div id="panel-3d" role="tabpanel" aria-labelledby="sekme-3d" hidden={sekme !== "3d"}>
          {ucAcildi && (
            <>
              <ModelViewer3D
              model={p.model}
              productSlug={p.productSlug}
              locale={p.sayfaDili}
              onPartSelect={setPart}
              selectedPart={part}
              onSecimKalkti={() => setPart(null)}
              onAsistan={p.yalniz3d ? undefined : () => ac("asistan")}
              yuklenemedi={p.metin.ucYuklenemedi}
            />
            {!p.demo && <PaylasDugmesi dil={p.sayfaDili} bayi={p.bayi} urun={p.urunAdi} />}
            </>
          )}
        </div>
      )}
    </>
  );
}
