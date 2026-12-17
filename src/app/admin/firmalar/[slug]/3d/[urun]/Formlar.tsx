"use client";
// Panel "3D model": GLB yükle (sunucu denetler, hata varsa yüklenmez), ürün sayfasından kaldır, modeldeki parçaları
// parça listesine ekle. Önizleme ürün sayfasındaki görüntüleyicinin aynısıdır (ölçüm olayı gönderilmez).
import { startTransition, useActionState, useId, type FormEvent } from "react";
import { ModelViewer3D } from "@/modules/viewer3d/ModelViewer3D";
import type { Model3D } from "@/modules/viewer3d/katalog";
import { ANA_DUGME, DOSYA, GIRDI, IKINCIL_DUGME } from "../../../../kurulum/_bilesen/alanlar";
import { SOLUK } from "../../../../_panel/stil";
import { modelKaldir, modelYukle, parcalariEkle, type ParcaDurumu, type YuklemeDurumu } from "./eylemler";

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

export function YuklemeFormu({ firma, urun, modelVar }: { firma: string; urun: string; modelVar: boolean }) {
  const [durum, gonder, bekliyor] = useActionState(modelYukle, BOS_Y);
  const [kDurum, kaldir, kBekliyor] = useActionState(modelKaldir, BOS_Y);
  const id = useId();
  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={gonderici(gonder)} aria-busy={bekliyor} data-testid="3d-yukleme-formu">
        <input type="hidden" name="firma" value={firma} />
        <input type="hidden" name="urun" value={urun} />
        <label htmlFor={id} className="text-sm font-medium">
          {modelVar ? "Yeni model yükle (eskisinin yerine geçer)" : "Model yükle"}
        </label>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <input id={id} name="model" type="file" accept=".glb,model/gltf-binary" required aria-describedby={`${id}-i`} className={`${DOSYA} max-w-xs flex-1`} />
          <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
            {bekliyor ? "Denetleniyor…" : "Denetle ve yayınla"}
          </button>
        </div>
        <p id={`${id}-i`} className={`mt-1 text-xs ${SOLUK}`}>
          GLB, en çok 5 MB (npm run 3d -- hazirla çıktısı). Malzeme adları parça etiketidir. Hata varsa dosya yüklenmez;
          geçerse yayındaki ürün sayfasında hemen görünür.
        </p>
        <div role="status" className="mt-2 text-sm" data-testid="3d-yukleme-sonucu">
          {durum.adim === "hata" && (
            <ul className={`list-disc pl-5 ${HATA}`}>
              {durum.hatalar.map((h) => (
                <li key={h} className="break-words">{h}</li>
              ))}
            </ul>
          )}
          {durum.adim === "tamam" && <p>Yayınlandı: {durum.ozet}.</p>}
          {durum.adim !== "bos" && durum.uyarilar.length > 0 && (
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
            if (!window.confirm("3D modeli ürün sayfasından kaldırılsın mı? Dosya depoda kalır, yeniden yükleyebilirsiniz.")) {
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
        {durum.adim === "hata" ? <span className={HATA}>{durum.neden}</span> : durum.adim === "tamam" ? `${durum.eklenen} parça eklendi.` : null}
      </p>
    </form>
  );
}
