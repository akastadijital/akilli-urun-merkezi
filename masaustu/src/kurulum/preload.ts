import { contextBridge, ipcRenderer } from "electron";
import type { Anahtarlar } from "../anahtarlar";
import type { DogrulamaSonucu } from "../dogrula";

// Not: preload sandbox'ta yerel modül require edemeyebilir; kanal adları burada
// sabit tutulur ve kanallar.ts ile aynı olmalıdır.
const KANAL_KAYDET = "kurulum:kaydet";
const KANAL_MEVCUT = "kurulum:mevcut";

export interface KurulumApi {
  kaydet(a: Anahtarlar): Promise<DogrulamaSonucu>;
  mevcut(): Promise<{ kim?: "A" | "B"; githubVar: boolean; anthropicVar: boolean }>;
}

const api: KurulumApi = {
  kaydet: (a) => ipcRenderer.invoke(KANAL_KAYDET, a),
  mevcut: () => ipcRenderer.invoke(KANAL_MEVCUT),
};

contextBridge.exposeInMainWorld("kurulum", api);
