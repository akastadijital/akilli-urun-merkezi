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

type Indiren = Pick<AppUpdater, "downloadUpdate"> & {
  on(olay: "download-progress", f: () => void): unknown;
  removeListener(olay: "download-progress", f: () => void): unknown;
};

/**
 * Güncellemeyi indirir. `sessizMs` boyunca veri gelmezse iptal eder ve hata fırlatır: takılan indirme sonsuza kadar bekliyor,
 * electron-updater da yeni denemede aynı takılı indirmeyi geri veriyordu (2026-12-22, v0.1.80).
 */
export async function indir(u: Indiren, jeton: { cancel(): void }, sessizMs = 60_000): Promise<void> {
  let kur: () => void = () => undefined;
  let t: ReturnType<typeof setTimeout> | undefined;
  const takildi = new Promise<never>((_, red) => {
    kur = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        jeton.cancel();
        red(new Error("güncelleme indirmesi takıldı"));
      }, sessizMs);
    };
  });
  u.on("download-progress", kur);
  kur();
  try {
    await Promise.race([u.downloadUpdate(jeton as Parameters<AppUpdater["downloadUpdate"]>[0]), takildi]);
  } finally {
    clearTimeout(t);
    u.removeListener("download-progress", kur);
  }
}

/**
 * İndirilmiş güncellemeyi kurar ve uygulamayı yeniden açar. İlk parametre sihirbazı gizler: varsayılan çağrı kurulum
 * penceresini açıp "Kur" düğmesini bekliyordu, uygulama ise kendiliğinden açılacağını söylüyordu (2026-12-24, v0.1.89).
 */
export function kurVeYenidenAc(u: Pick<AppUpdater, "quitAndInstall">): void {
  u.quitAndInstall(true, true);
}

/**
 * Özel GitHub deposundan güncelleme. Belirteç kullanıcının kasasından gelir; derlemeye/yml'e yazılmaz.
 * `electron-updater` tembel yüklenir ki saf fonksiyon testleri Electron olmadan çalışsın.
 */
export function guncelleyiciKur(token: string, ortam: "test" | "canli"): AppUpdater {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { autoUpdater } = require("electron-updater") as typeof import("electron-updater");
  const depo = { owner: "akastadijital", repo: "akilli-urun-merkezi", private: true };
  if (ortam === "canli") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PrivateGitHubProvider } = require("electron-updater/out/providers/PrivateGitHubProvider") as typeof import("electron-updater/out/providers/PrivateGitHubProvider");
    // Özel depo sağlayıcısı kanalı yok sayıp hep latest.yml okur: CANLI uygulama TEST'i kurardı.
    class CanliSaglayici extends PrivateGitHubProvider {
      constructor(_o: unknown, u: AppUpdater, r: ConstructorParameters<typeof PrivateGitHubProvider>[3]) {
        super({ provider: "github", ...depo }, u, token, r);
      }
      protected getDefaultChannelName(): string {
        return "canli";
      }
    }
    autoUpdater.setFeedURL({ provider: "custom", updateProvider: CanliSaglayici as never });
  } else autoUpdater.setFeedURL({ provider: "github", ...depo, token });
  autoUpdater.autoDownload = false;
  // Özel depo sağlayıcısı fark dosyasını (.blockmap) yanlış adresten ister; GitHub onun yerine kurulum dosyasının tamamını
  // yollar ve ilerleme bildirilmez. Dosya büyüyünce `indir` bunu takılma sanıp iptal ediyordu (2026-12-26, v0.1.103 → v0.1.104).
  autoUpdater.disableDifferentialDownload = true;
  return autoUpdater;
}
