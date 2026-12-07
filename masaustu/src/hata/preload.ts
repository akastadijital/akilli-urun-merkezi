import { contextBridge, ipcRenderer } from "electron";

// Kanal adları main.ts ile aynı olmalıdır (sandbox preload yerel modül require edemez).
const KANAL_HATA_BILGI = "hata:bilgi";
const KANAL_HATA_YENIDEN = "hata:yeniden-dene";
const KANAL_HATA_ANAHTAR = "hata:anahtarlari-degistir";

export interface HataApi {
  bilgi(): Promise<{ mesaj: string; gunluk: string[] }>;
  yenidenDene(): Promise<void>;
  anahtarlariDegistir(): Promise<void>;
}

const api: HataApi = {
  bilgi: () => ipcRenderer.invoke(KANAL_HATA_BILGI),
  yenidenDene: () => ipcRenderer.invoke(KANAL_HATA_YENIDEN),
  anahtarlariDegistir: () => ipcRenderer.invoke(KANAL_HATA_ANAHTAR),
};

contextBridge.exposeInMainWorld("hata", api);
