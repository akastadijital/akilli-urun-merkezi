import type { AppUpdater } from "electron-updater";

export type GuncellemeKarari = "baslat" | "guncelle" | "uyariylaBaslat";

/** "v1.2.3" / "1.2.3-beta" → [1,2,3]; sayısal karşılaştırma için. */
function parcala(s: string): number[] {
  return s
    .trim()
    .replace(/^v/i, "")
    .split(/[-+]/)[0]
    .split(".")
    .map((p) => Number.parseInt(p, 10) || 0);
}

/** a > b ise pozitif, eşitse 0, küçükse negatif. */
function karsilastir(a: string, b: string): number {
  const x = parcala(a);
  const y = parcala(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const f = (x[i] ?? 0) - (y[i] ?? 0);
    if (f !== 0) return f;
  }
  return 0;
}

export function guncellemeKarari(d: { mevcut: string; enYeni: string | null; hata: boolean }): GuncellemeKarari {
  if (d.enYeni === null) return d.hata ? "uyariylaBaslat" : "baslat";
  return karsilastir(d.enYeni, d.mevcut) > 0 ? "guncelle" : "baslat";
}

/**
 * Özel GitHub deposundan güncelleme. Belirteç kullanıcının kasasından gelir; derlemeye/yml'e yazılmaz.
 * `electron-updater` tembel yüklenir ki saf fonksiyon testleri Electron olmadan çalışsın.
 */
export function guncelleyiciKur(token: string): AppUpdater {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { autoUpdater } = require("electron-updater") as typeof import("electron-updater");
  autoUpdater.setFeedURL({
    provider: "github",
    owner: "akastadijital",
    repo: "akilli-urun-merkezi",
    private: true,
    token,
  });
  autoUpdater.autoDownload = false;
  return autoUpdater;
}
