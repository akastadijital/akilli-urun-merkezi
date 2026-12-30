// Stüdyo ışığı: 3D yüzeylerin yansıttığı ışık haritası (scripts/3d/studyo-isik.mjs üretir, ~10 KB, kendi üretimimiz).
export const STUDYO_ISIK = "/3d/studyo.hdr";

/** Sahnenin arka planı: açık stüdyo fonu. Koyu makine de açık makine de seçilir, zemin gölgesi görünür. */
export const STUDYO_FON = "bg-[radial-gradient(ellipse_75%_60%_at_50%_42%,#f4f6f8_0%,#dfe4ea_50%,#b4bfcc_100%)]";

let isik: Promise<string> | null = null;

/**
 * Işık haritası önce indirilir: model-viewer haritayı yükleyemezse sahneyi ışıksız (simsiyah) bırakır. İnmezse
 * kütüphanenin kendi nötr ışığı kullanılır, 3D yine açılır. Sayfada bir kez denenir.
 */
export function studyoIsigi(): Promise<string> {
  isik ??= fetch(STUDYO_ISIK, { signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(6000) : undefined })
    .then(async (r) => {
      const b = r.ok ? await r.arrayBuffer() : null;
      // Vekil sunucu 200 ile HTML dönebilir: yalnızca gerçek harita kabul edilir.
      if (!b || new TextDecoder().decode(b.slice(0, 10)) !== "#?RADIANCE") return "neutral";
      return STUDYO_ISIK;
    })
    .catch(() => "neutral");
  return isik;
}
