"use client";
// Sahip: A. 3D/AR bağlantısını paylaş: telefonda paylaşım menüsü (WhatsApp dahil), yoksa bağlantıyı kopyalar.
import { useState } from "react";
import type { SayfaDili } from "@/lib/types";
import { BAYI_METNI } from "@/modules/bayi/metin";

export function PaylasDugmesi({ dil, bayi, urun }: { dil: SayfaDili; bayi: string | null; urun: string }) {
  const [adres, setAdres] = useState<string | null>(null);
  const [kopyalandi, setKopyalandi] = useState(false);
  const t = BAYI_METNI[dil];

  async function paylas() {
    // Alıcı 3D sekmesinde açar; dil taşınmaz (kendi telefonunun dili), bayi taşınır.
    const u = new URL(location.pathname, location.origin);
    u.searchParams.set("sekme", "3d");
    if (bayi) u.searchParams.set("bayi", bayi);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: urun, url: u.href });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    setAdres(u.href);
    // Pano http'de (yerel ağ) yoktur: adres seçilebilir metin olarak görünür.
    setKopyalandi(await (navigator.clipboard?.writeText(u.href).then(() => true, () => false) ?? false));
  }

  return (
    <div className="px-4 pb-4">
      <button type="button" onClick={() => void paylas()} data-testid="3d-paylas" className="min-h-11 w-full rounded-md border border-line px-4 text-sm font-semibold">
        {t.paylas}
      </button>
      <div role="status">
        {adres && (
          <p className="mt-2 text-sm">
            {kopyalandi && `${t.kopyalandi}: `}
            <span dir="ltr" className="break-all select-all" data-testid="3d-paylas-adres">
              {adres}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
