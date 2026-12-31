"use client";
import { startTransition, useActionState, useRef, useState } from "react";
import type { PlakaSatiri } from "@/modules/tas/depo";
import { sayiOku } from "@/modules/tas/hesap";
import { METIN } from "@/modules/tas/metin";
import { IKINCIL_DUGME } from "../../../kurulum/_bilesen/alanlar";
import { ANA_DUGME } from "../../../_panel/stil";
import { BOS, type TasDurumu } from "../../durum";
import { tasPlakaKaydet, tasPlakaSil } from "../../eylemler";
import { FotoAlani, type FotoKolu } from "../../FotoAlani";
import { KANIT_KURULU_DEGIL, type KanitSatiri } from "../../kanit";
import { KanitBolumu } from "../../KanitBolumu";
import { Alan, Mesaj, Secim } from "../../ortak";

const yaz = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

export function PlakaFormu({ firma, para, plaka: p, kanitlar, simdiki, bugun }: {
  firma: string; para: string; plaka: PlakaSatiri | null; kanitlar: KanitSatiri[] | null; simdiki: string | null; bugun: string;
}) {
  const [durum, kaydet, bekliyor] = useActionState(tasPlakaKaydet, BOS);
  const [silDurumu, sil, siliyor] = useActionState(tasPlakaSil, BOS);
  const [yerel, setYerel] = useState<TasDurumu>(BOS);
  const [hazirlaniyor, setHazirlaniyor] = useState(false);
  const [olcu, setOlcu] = useState({ en: yaz(p?.width_cm), boy: yaz(p?.height_cm) });
  const [secilenDurum, setSecilenDurum] = useState<string>(p?.status ?? "draft");
  const foto = useRef<FotoKolu>(null);
  const [en, boy] = [sayiOku(olcu.en), sayiOku(olcu.boy)];
  const mesgul = bekliyor || siliyor || hazirlaniyor;

  const gonder = async (form: HTMLFormElement) => {
    const fd = new FormData(form);
    setYerel(BOS);
    if (en && boy) {
      setHazirlaniyor(true);
      try {
        const d = await foto.current?.dosya(en, boy);
        if (d) fd.set("foto", d);
      } catch (e) {
        return setYerel({ adim: "hata", neden: e instanceof Error ? e.message : "Fotoğraf hazırlanamadı." });
      } finally {
        setHazirlaniyor(false);
      }
    }
    startTransition(() => kaydet(fd));
  };

  return (
    <form
      className="mt-6 flex max-w-4xl flex-col gap-6"
      aria-busy={mesgul}
      onSubmit={(e) => {
        e.preventDefault();
        void gonder(e.currentTarget);
      }}
    >
      <input type="hidden" name="firma" value={firma} />
      {p && <input type="hidden" name="kod" value={p.code} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Alan ad="ad_tr" etiket="Taşın adı" defaultValue={p?.name_tr} required maxLength={80} />
        <Alan ad="ad_en" etiket="İngilizce adı" lang="en" defaultValue={p?.name_en ?? ""} maxLength={80} ipucu="Boşsa Türkçesi gösterilir." />
        <Alan ad="ad_ar" etiket="Arapça adı" lang="ar" dir="rtl" defaultValue={p?.name_ar ?? ""} maxLength={80} ipucu="Boşsa İngilizcesi gösterilir." />
        <Alan ad="lot" etiket="Lot" defaultValue={p?.lot} required maxLength={40} />
        {!p && <Alan ad="yeni_kod" etiket="Plaka adresi (QR'da)" placeholder="kd-2041" maxLength={40} autoCapitalize="none" spellCheck={false} ipucu="Boşsa lottan yapılır. Yayından sonra değişmez." />}
        <Secim ad="tur" etiket="Taş türü" defaultValue={p?.kind} secenekler={Object.entries(METIN.tr.tur)} />
        <Secim ad="yuzey" etiket="Yüzey" defaultValue={p?.finish} secenekler={Object.entries(METIN.tr.yuzey)} />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <Alan ad="en" etiket="En (cm)" value={olcu.en} onChange={(e) => setOlcu((o) => ({ ...o, en: e.target.value }))} required inputMode="decimal" />
        <Alan ad="boy" etiket="Boy (cm)" value={olcu.boy} onChange={(e) => setOlcu((o) => ({ ...o, boy: e.target.value }))} required inputMode="decimal" />
        <Alan ad="kalinlik" etiket="Kalınlık (mm)" defaultValue={yaz(p?.thickness_mm ?? 20)} required inputMode="decimal" />
        <Alan ad="stok" etiket="Stok (plaka)" defaultValue={yaz(p?.stock)} required inputMode="numeric" />
        <Alan ad="fiyat" etiket={`m² fiyatı (${para})`} defaultValue={p?.m2_cents ? yaz(p.m2_cents / 100) : ""} inputMode="decimal" ipucu="Boşsa sayfada “Fiyat sorunuz” yazar." />
      </div>
      <label className="flex min-h-11 items-center gap-3 text-[15px]">
        <input type="checkbox" name="kelebek" value="evet" defaultChecked={p?.bookmatch} className="size-5" />
        Aynı bloktan ardışık kesim: kelebek (bookmatch) dizilebilir
      </label>
      <FotoAlani key={p?.photo_url} kol={foto} mevcut={p?.photo_url ?? null} oran={en && boy ? en / boy : null} />
      <div className="max-w-xs">
        <Secim
          ad="durum"
          etiket="Durum"
          value={secilenDurum}
          onChange={(e) => setSecilenDurum(e.target.value)}
          secenekler={[...(!p || p.status === "draft" ? [["draft", "Taslak (yalnızca biz görürüz)"] as const] : []), ["published", "Stokta (showroom'da görünür)"], ["archived", "Satıldı (listeden kalkar, QR çalışır)"]]}
        />
      </div>
      {secilenDurum === "published" &&
        (kanitlar ? (
          // Kayıttan sonra bölüm boşalır: kullanılan bildirim ikinci değişikliğe kendiliğinden taşınmaz.
          <KanitBolumu key={`${p?.status}|${simdiki}`} kanitlar={kanitlar} simdiki={simdiki} bugun={bugun} yeniYayin={p?.status !== "published"} />
        ) : (
          <p role="note" className="text-sm font-medium">{KANIT_KURULU_DEGIL}</p>
        ))}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={mesgul} className={ANA_DUGME}>
          {hazirlaniyor ? "Fotoğraf hazırlanıyor…" : bekliyor ? "Kaydediliyor…" : "Kaydet"}
        </button>
        {p?.status === "draft" && (
          <button
            type="button"
            disabled={mesgul}
            onClick={() => {
              if (!window.confirm(`${p.name_tr} (${p.lot}) taslağı silinsin mi? Geri alınamaz.`)) return;
              const fd = new FormData();
              fd.set("firma", firma);
              fd.set("kod", p.code);
              startTransition(() => sil(fd));
            }}
            className={`${IKINCIL_DUGME} border`}
          >
            Taslağı sil
          </button>
        )}
        <Mesaj d={yerel.adim !== "bos" ? yerel : silDurumu.adim !== "bos" ? silDurumu : durum} />
      </div>
    </form>
  );
}
