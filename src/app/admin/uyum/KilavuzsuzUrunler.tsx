// Sahip: A. Yalnız 3D/AR sayfası olan, kılavuzu bizde olmayan ürünler: denetim sonucu yoktur ve uygun sayılmazlar.
import type { UyumGirdisi } from "@/lib/uyum/denetim";
import { CIZGI, H2, SOLUK } from "../_panel/stil";

export function KilavuzsuzUrunler({ girdiler }: { girdiler: UyumGirdisi[] }) {
  return (
    <section aria-labelledby="kilavuzsuz" data-testid="uyum-kilavuzsuz">
      <h2 id="kilavuzsuz" className={H2}>
        Kılavuz bizde değil, denetlenmedi ({girdiler.length})
      </h2>
      <p className={`mt-1 text-sm ${SOLUK}`}>
        Bu ürünlerin sayfasında yalnızca 3D ve AR var. Kılavuzun yönetmeliğe uygunluğu burada görülemez; kılavuz eklenince denetlenir.
      </p>
      <ul className={`mt-2 border-t ${CIZGI}`}>
        {girdiler.map((g) => (
          <li key={g.urun.slug} className={`border-b ${CIZGI} py-3 text-[15px] break-words`}>
            {g.firma.ad} · {g.urun.ad} {g.urun.model}
          </li>
        ))}
      </ul>
    </section>
  );
}
