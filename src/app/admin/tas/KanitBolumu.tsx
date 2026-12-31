"use client";
// Sahip: A. İhracatçının bildirimi: yeni kayıt, son kayıtlardan biri (aynı liste, birçok plaka) ya da yalnız stok için kısa kaynak.
import { useId, useState } from "react";
import { KANIT_YOLLARI } from "@/lib/onay-kaniti";
import { GIRDI } from "../kurulum/_bilesen/alanlar";
import { CIZGI, SOLUK } from "../_panel/stil";
import { kanitOzeti, type KanitSatiri } from "./kanit";
import { Alan, Secim } from "./ortak";

const kisalt = (s: string) => (s.length > 90 ? `${s.slice(0, 89)}…` : s);

export function KanitBolumu({ kanitlar, simdiki, bugun, yeniYayin }: { kanitlar: KanitSatiri[]; simdiki: string | null; bugun: string; yeniYayin: boolean }) {
  const [secim, setSecim] = useState(yeniYayin ? "yeni" : "");
  const id = useId();
  return (
    <fieldset className={`flex flex-col gap-4 border-t pt-5 ${CIZGI}`}>
      <legend className="float-left mb-1 w-full text-[15px] font-semibold">İhracatçının bildirimi</legend>
      <p className={`max-w-prose text-sm ${SOLUK}`}>
        {yeniYayin
          ? "Yayın için zorunlu: bu bilgileri ihracatçıdan kim, nasıl, ne zaman verdi."
          : "Fiyat, ölçü, ad, lot ya da fotoğraf değişiyorsa zorunlu. Yalnız stok değiştiyse kısa kaynak yeter."}{" "}
        Alıcı görmez; kayıt sonradan değişmez ve silinmez.
        {simdiki && <> Şimdiki kayıt: {simdiki}</>}
      </p>
      <Secim
        ad="kanit_secim"
        etiket="Bildirim"
        value={secim}
        onChange={(e) => setSecim(e.target.value)}
        secenekler={[
          ...(yeniYayin ? [] : [["", "Yok (yayındaki bilgi değişmedi)"] as const, ["kisa", "Yalnız stok değişti: kısa kaynak"] as const]),
          ["yeni", "Yeni bildirim gir"],
          ...kanitlar.filter((k) => !yeniYayin || k.kind === "full").map((k) => [k.id, `Aynı liste: ${kisalt(kanitOzeti(k))}`] as const),
        ]}
      />
      {secim === "kisa" && (
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Alan ad="kaynak" etiket="Kaynak" required maxLength={500} ipucu="Ör. Ali Bey, WhatsApp." />
          <Alan ad="kaynakTarihi" etiket="Tarih" type="date" required max={bugun} defaultValue={bugun} />
        </div>
      )}
      {secim === "yeni" && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Alan ad="bildiren" etiket="Kim bildirdi" required maxLength={120} ipucu="İhracatçı yetkilisinin adı ve görevi." />
            <Secim ad="kanitYolu" etiket="Nasıl bildirdi" required defaultValue="" secenekler={[["", "Seçin"], ...KANIT_YOLLARI.map((y) => [y, y] as const)]} />
            <Alan ad="kanitTarihi" etiket="Ne zaman" type="date" required max={bugun} />
          </div>
          <div>
            <label htmlFor={id} className="text-sm font-medium">
              Kayıt nerede duruyor
            </label>
            <textarea id={id} name="kanit" required minLength={10} maxLength={500} rows={2} className={`${GIRDI} mt-1`} aria-describedby={`${id}-i`} />
            <p id={`${id}-i`} className={`mt-1 text-xs ${SOLUK}`}>
              Ör. 28.12 tarihli “Aralık fiyat listesi” e-postası, ekindeki tablo. En az 10 karakter.
            </p>
          </div>
        </>
      )}
      {secim !== "" && !yeniYayin && (
        <div className="flex flex-wrap gap-x-6">
          {(
            [
              ["dogrular_stok", "Stok sayısını da doğruluyor"],
              ["dogrular_fiyat", "Fiyatı da doğruluyor"],
            ] as const
          ).map(([ad, m]) => (
            <label key={ad} className="flex min-h-11 items-center gap-3 text-[15px]">
              <input type="checkbox" name={ad} value="evet" className="size-5" />
              {m}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
