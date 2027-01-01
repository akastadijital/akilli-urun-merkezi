"use client";
// Panel "3D model": GLB yükle (sunucu denetler, hata varsa yüklenmez), ürün sayfasından kaldır, modeldeki parçaları
// parça listesine ekle. Önizleme ürün sayfasındaki görüntüleyicinin aynısıdır (ölçüm olayı gönderilmez).
import { KanitAlanlari } from "@/app/admin/kurulum/_bilesen/KanitAlanlari";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ModelViewer3D } from "@/modules/viewer3d/ModelViewer3D";
import { UcGorunum } from "@/modules/viewer3d/UcGorunum";
import type { Model3D } from "@/modules/viewer3d/katalog";
import { ANA_DUGME, DOSYA, GIRDI, IKINCIL_DUGME } from "../../../../kurulum/_bilesen/alanlar";
import { H2, SOLUK } from "../../../../_panel/stil";
import { PARCA_CEVIRI_DILLERI, parcaCevirileri, type ParcaSatiri } from "@/lib/parca";
import { modelKaldir, modelYukle, parcaKaydet, parcalariEkle, tanimaHazirla, modelOnayla, taslakSil, type ParcaBilgiDurumu, type ParcaDurumu, type YuklemeDurumu } from "./eylemler";

const BOS_Y: YuklemeDurumu = { adim: "bos" };
const BOS_P: ParcaDurumu = { adim: "bos" };
const HATA = "text-[#b3261e] dark:text-[#f2b8b5]";
const UYARI = "text-[#8a5a00] dark:text-[#f0c04a]";

export function Onizleme({ model, urun }: { model: Model3D; urun: string }) {
  return <ModelViewer3D key={model.glbUrl} model={model} productSlug={urun} locale="tr" olcum={false} hemenYukle />;
}

function gonderici(gonder: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => gonder(fd));
  };
}

export function YuklemeFormu({ firma, urun, modelVar, taslakVar }: { firma: string; urun: string; modelVar: boolean; taslakVar: boolean }) {
  const [durum, gonder, bekliyor] = useActionState(modelYukle, BOS_Y);
  const [kDurum, kaldir, kBekliyor] = useActionState(modelKaldir, BOS_Y);
  const id = useId();
  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={gonderici(gonder)} aria-busy={bekliyor} data-testid="3d-yukleme-formu">
        <input type="hidden" name="firma" value={firma} />
        <input type="hidden" name="urun" value={urun} />
        <label htmlFor={id} className="text-sm font-medium">
          {modelVar ? "Yeni model yükle (onaylanınca eskisinin yerine geçer)" : "Model yükle"}
        </label>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <input id={id} name="model" type="file" accept=".glb,model/gltf-binary" required aria-describedby={`${id}-i`} className={`${DOSYA} max-w-xs flex-1`} />
          <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
            {bekliyor ? "Denetleniyor…" : "Denetle ve taslağa al"}
          </button>
        </div>
        <p id={`${id}-i`} className={`mt-1 text-xs ${SOLUK}`}>
          GLB, en çok 5 MB (npm run 3d -- hazirla çıktısı). Malzeme adları parça etiketidir. Hata varsa dosya yüklenmez;
          geçerse taslağa girer: ürün sayfası, üretici onayı kaydedilene kadar değişmez.
        </p>
        <div role="status" className="mt-2 text-sm" data-testid="3d-yukleme-sonucu">
          {durum.adim === "hata" && (
            <ul className={`list-disc pl-5 ${HATA}`}>
              {durum.hatalar.map((h) => (
                <li key={h} className="break-words">{h}</li>
              ))}
            </ul>
          )}
          {durum.adim === "tamam" && taslakVar && <p>Taslağa alındı: {durum.ozet}. Yayınlamak için üretici onayını kaydedin.</p>}
          {(durum.adim === "hata" || (durum.adim === "tamam" && taslakVar)) && durum.uyarilar.length > 0 && (
            <ul className={`mt-1 list-disc pl-5 ${UYARI}`}>
              {durum.uyarilar.map((h) => (
                <li key={h} className="break-words">{h}</li>
              ))}
            </ul>
          )}
        </div>
      </form>
      {modelVar && (
        <form
          onSubmit={(e) => {
            if (!window.confirm("3D modeli ürün sayfasından kaldırılsın mı? Dosya depoda kalır, yeniden yüklerseniz üretici onayı gerekir.")) {
              e.preventDefault();
              return;
            }
            gonderici(kaldir)(e);
          }}
          aria-busy={kBekliyor}
        >
          <input type="hidden" name="firma" value={firma} />
          <input type="hidden" name="urun" value={urun} />
          <button type="submit" disabled={kBekliyor} className={IKINCIL_DUGME}>
            {"3D'yi ürün sayfasından kaldır"}
          </button>
          {kDurum.adim === "hata" && <p className={`mt-1 text-sm ${HATA}`}>{kDurum.hatalar[0]}</p>}
        </form>
      )}
    </div>
  );
}

export function ParcaFormu({ firma, urun, etiketler }: { firma: string; urun: string; etiketler: string[] }) {
  const [durum, gonder, bekliyor] = useActionState(parcalariEkle, BOS_P);
  const id = useId();
  if (etiketler.length === 0) return null;
  return (
    <form onSubmit={gonderici(gonder)} aria-busy={bekliyor} data-testid="3d-parca-formu" className="flex flex-col gap-3">
      <input type="hidden" name="firma" value={firma} />
      <input type="hidden" name="urun" value={urun} />
      <p className="text-sm">
        Modelde olup parça listesinde olmayan {etiketler.length} parça var: dokunulunca seçilmezler. Görünen adını yazıp
        ekleyin (ad boş bırakılan eklenmez).
      </p>
      {etiketler.map((t) => (
        <div key={t}>
          <input type="hidden" name="tag" value={t} />
          <label htmlFor={`${id}-${t}`} className="font-mono text-sm">
            {t}
          </label>
          <input id={`${id}-${t}`} name={`ad:${t}`} maxLength={80} placeholder="Görünen ad (örn. Basınç sensörü)" className={GIRDI} />
        </div>
      ))}
      <div>
        <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
          Parça listesine ekle
        </button>
      </div>
      <p role="status" className="text-sm">
        {durum.adim === "hata" ? <span className={HATA}>{durum.neden}</span> : durum.adim === "tamam" ? `${durum.eklenen} parça taslağa eklendi.` : null}
      </p>
    </form>
  );
}

const DIL_ADI = { en: "İngilizce", de: "Almanca", fr: "Fransızca", it: "İtalyanca", es: "İspanyolca", ar: "Arapça" } as const;
const BOS_B: ParcaBilgiDurumu = { adim: "bos" };

/** Bir parçanın numarası, stoku ve adları. Son kullanıcı parçaya dokununca görür; talep mesajına parça numarası girer. */
export function ParcaBilgiFormu({ firma, urun, parca }: { firma: string; urun: string; parca: ParcaSatiri }) {
  const [durum, gonder, bekliyor] = useActionState(parcaKaydet, BOS_B);
  const id = useId();
  const ceviri = parcaCevirileri(parca.labels);
  const alan = (ad: string, etiket: string, deger: string, ek?: { ipucu?: string; tur?: string; dil?: string; azami?: number }) => (
    <div className="min-w-0">
      <label htmlFor={`${id}-${ad}`} className="text-sm font-medium">
        {etiket}
      </label>
      <input
        id={`${id}-${ad}`}
        name={ad}
        type={ek?.tur ?? "text"}
        min={ek?.tur === "number" ? 1 : undefined}
        max={ek?.tur === "number" ? 365 : undefined}
        maxLength={ek?.azami ?? 80}
        defaultValue={deger}
        lang={ek?.dil}
        dir={ek?.dil === "ar" ? "rtl" : undefined}
        placeholder={ek?.ipucu}
        className={GIRDI}
      />
    </div>
  );
  return (
    <details className="border-b py-1" data-testid={`parca-${parca.tag}`}>
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 text-sm">
        <span className="font-medium">{parca.label}</span>
        <span className={`font-mono text-xs ${SOLUK}`}>{parca.sku ?? "parça no yok"}</span>
      </summary>
      <form onSubmit={gonderici(gonder)} aria-busy={bekliyor} className="flex flex-col gap-3 pt-1 pb-4">
        <input type="hidden" name="firma" value={firma} />
        <input type="hidden" name="urun" value={urun} />
        <input type="hidden" name="tag" value={parca.tag} />
        <div className="grid gap-3 sm:grid-cols-2">
          {alan("ad", "Parça adı (Türkçe)", parca.label)}
          {alan("sku", "Parça numarası", parca.sku ?? "", { ipucu: "Örn. 420-PS-01", azami: 64 })}
          <div className="min-w-0">
            <label htmlFor={`${id}-stok`} className="text-sm font-medium">
              Stok durumu
            </label>
            <select id={`${id}-stok`} name="stok" defaultValue={parca.stock_status ?? ""} className={GIRDI}>
              <option value="">Gösterme</option>
              <option value="stokta">Stokta</option>
              <option value="tedarik">Tedarik edilir</option>
            </select>
          </div>
          {alan("gun", "Teslim süresi (iş günü)", parca.lead_days ? String(parca.lead_days) : "", { tur: "number" })}
        </div>
        <p className={`text-xs ${SOLUK}`}>
          Ad ve numara üretici onayı bekler; stok ve teslim süresi hemen görünür. Stok bilgisi kaydedildiği günün tarihiyle gösterilir ve 30 gün sonra kendiliğinden gizlenir.
          {parca.stock_date ? ` Son güncelleme: ${parca.stock_date}.` : ""}
        </p>
        <details>
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Diğer dillerde adı</summary>
          <div className="grid gap-3 sm:grid-cols-2">{PARCA_CEVIRI_DILLERI.map((d) => <div key={d}>{alan(`ad_${d}`, DIL_ADI[d], ceviri[d] ?? "", { dil: d })}</div>)}</div>
        </details>
        <div>
          <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
            {bekliyor ? "Kaydediliyor…" : "Kaydet"}
          </button>
        </div>
        <p role="status" className="text-sm">
          {durum.adim === "hata" ? <span className={HATA}>{durum.neden}</span> : durum.adim === "tamam" ? (durum.not ?? "Kaydedildi.") : null}
        </p>
      </form>
    </details>
  );
}

/** Fotoğraftan tanıma: parçaların görünüşleri 3D modelden sırayla hazırlanır; hazır olanlar yeniden yapılmaz. */
export function TanimaFormu({ firma, urun, etiketler, hazir }: { firma: string; urun: string; etiketler: string[]; hazir: string[] }) {
  const [ilerleme, setIlerleme] = useState<number | null>(null);
  const [sonuc, setSonuc] = useState<{ hata: boolean; metin: string } | null>(null);
  const kalan = etiketler.filter((t) => !hazir.includes(t));
  async function hazirla() {
    setSonuc(null);
    const hatalar: string[] = [];
    for (const [i, t] of kalan.entries()) {
      setIlerleme(i + 1);
      const r = await tanimaHazirla(firma, urun, t).catch(() => ({ adim: "hata" as const, neden: "Sunucuya ulaşılamadı." }));
      if (r.adim === "hata") hatalar.push(`${t}: ${r.neden}`);
      if (hatalar.length > 2) break; // ortak neden (model dosyası, migration): bütün listeyi denemek boşuna
    }
    setIlerleme(null);
    setSonuc(hatalar.length > 0 ? { hata: true, metin: hatalar.join(" ") } : { hata: false, metin: "Hazır." });
  }
  return (
    <div data-testid="3d-tanima">
      <h2 className={H2}>Fotoğraftan tanıma</h2>
      <p className={`mt-1 text-sm ${SOLUK}`}>
        Kullanıcı parçanın fotoğrafını çekince en çok benzeyen üç parça resmiyle gösterilir, doğrusunu kendisi seçer. {etiketler.length - kalan.length}/
        {etiketler.length} parça hazır. Yeni 3D model yüklenince yeniden hazırlanır.
      </p>
      {kalan.length > 0 && (
        <button type="button" disabled={ilerleme !== null} onClick={() => void hazirla()} className={`mt-2 ${ANA_DUGME}`}>
          {ilerleme !== null ? `Hazırlanıyor ${ilerleme}/${kalan.length}…` : "Fotoğraftan tanımayı hazırla"}
        </button>
      )}
      <p role="status" className="mt-1 text-sm">{sonuc && <span className={sonuc.hata ? HATA : undefined}>{sonuc.metin}</span>}</p>
    </div>
  );
}

interface OnayIcerigi {
  ozet: string;
  adres: string;
  parcalar: ParcaSatiri[];
}

type OnaySonucu = { islem: "onay" | "sil"; durum: ParcaBilgiDurumu };

/** Kayıt ya da silme başarılı olunca form sayfadan kalkar. Sonuç bu yüzden formun dışında durur ve odağı alır. */
export function OnayBolumu({ firma, urun, icerik, taslakUrun, taslakVar }: { firma: string; urun: string; icerik: OnayIcerigi | null; taslakUrun: boolean; taslakVar: boolean }) {
  const [sonuc, gonder, bekliyor] = useActionState<OnaySonucu, FormData>(
    async (_onceki, fd) => {
      const islem = fd.get("islem") === "sil" ? "sil" : "onay";
      return { islem, durum: await (islem === "sil" ? taslakSil : modelOnayla)(BOS_B, fd) };
    },
    { islem: "onay", durum: BOS_B },
  );
  const mesaj = useRef<HTMLParagraphElement>(null);
  const { islem, durum } = sonuc;
  // Sonradan yeni bir taslak gelirse eski "kaydedildi" yazısı ona ait sanılmasın.
  const tamam = durum.adim === "tamam" && !taslakVar;
  useEffect(() => {
    if (tamam) mesaj.current?.focus();
  }, [tamam, sonuc]);
  return (
    <div>
      {icerik && <OnayFormu key={icerik.ozet} firma={firma} urun={urun} {...icerik} taslakUrun={taslakUrun} taslakVar={taslakVar} gonder={gonder} bekliyor={bekliyor} />}
      <p ref={mesaj} role="status" tabIndex={-1} data-testid="3d-onay-sonucu" className="text-sm font-medium">
        {durum.adim === "hata" ? <span className={HATA}>{durum.neden}</span> : tamam ? (islem === "sil" ? "Taslak silindi." : "Onay kaydedildi.") : null}
      </p>
    </div>
  );
}

/** Üretici onayı: gösterilen içerik (model, ölçü, parçalar) kanıtla onaylanır ve birlikte yayınlanır. */
function OnayFormu({ firma, urun, ozet, adres, parcalar, taslakUrun, taslakVar, gonder, bekliyor }: OnayIcerigi & { firma: string; urun: string; taslakUrun: boolean; taslakVar: boolean; gonder: (fd: FormData) => void; bekliyor: boolean }) {
  return (
    <div data-testid="3d-onay-formu">
      <h2 className={H2}>Üretici onayı</h2>
      <p className={`mt-1 text-sm ${SOLUK}`}>
        Aşağıdaki model, ölçüler ve parça bilgileri üreticinin onayladığı içerikle aynı olmalı. Onay bu içeriğe bağlanır; sonradan değişen her şey yeniden onay ister.
      </p>
      <div className="mt-3">
        <UcGorunum adres={adres} />
      </div>
      <details className="mt-2">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Onaylanacak parçalar ({parcalar.length})</summary>
        <ul className="border-t text-sm">
          {parcalar.map((p) => (
            <li key={p.tag} className="border-b py-2 break-words">
              <span className="font-medium">{p.label}</span> <span className={`font-mono text-xs ${SOLUK}`}>{p.sku ?? "parça no yok"}</span>
              {Object.entries(parcaCevirileri(p.labels)).map(([d, ad]) => (
                <span key={d} className={`block text-xs ${SOLUK}`}>
                  {d.toUpperCase()}: <bdi>{ad}</bdi>
                </span>
              ))}
            </li>
          ))}
        </ul>
      </details>
      <form onSubmit={gonderici(gonder)} aria-busy={bekliyor} className="mt-2 flex flex-col gap-3">
        <input type="hidden" name="firma" value={firma} />
        <input type="hidden" name="urun" value={urun} />
        <input type="hidden" name="ozet" value={ozet} />
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" name="olcu" required className="size-5 shrink-0" />
          Ölçü ve yön gerçek makineyle karşılaştırıldı
        </label>
        {(["ad", "unvan"] as const).map((a) => (
          <label key={a} className="text-sm font-medium">
            {a === "ad" ? "Onaylayan (üretici adına)" : "Unvanı"}
            <input name={a} maxLength={120} autoComplete="off" className={GIRDI} />
          </label>
        ))}
        <KanitAlanlari hatalar={{}} />
        {taslakUrun && (
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" name="yalniz3d" className="size-5 shrink-0" />
            Ürünü şimdi kılavuzsuz, yalnız 3D ve AR sayfası olarak da yayınla (kılavuz sonra eklenebilir)
          </label>
        )}
        <div>
          <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
            {bekliyor ? "Yayınlanıyor…" : "Onayı kaydet ve yayınla"}
          </button>
        </div>
      </form>
      {taslakVar && (
        <form
          aria-busy={bekliyor}
          onSubmit={(e) => {
            if (window.confirm("Onay bekleyen 3D değişikliği silinsin mi? Yayındaki 3D aynen kalır.")) gonderici(gonder)(e);
            else e.preventDefault();
          }}
        >
          <input type="hidden" name="islem" value="sil" />
          <input type="hidden" name="firma" value={firma} />
          <input type="hidden" name="urun" value={urun} />
          <button type="submit" disabled={bekliyor} className={IKINCIL_DUGME}>
            Taslağı sil
          </button>
        </form>
      )}
    </div>
  );
}
