import { contextBridge, ipcRenderer } from "electron";

// Kanal adı main.ts ile aynı olmalıdır (sandbox preload yerel modül require edemez).
const KANAL_PANEL_PDF = "panel:pdf";

/** Panel sayfasının kullandığı tek köprü: yazdırılabilir çeviri sayfasından PDF. Yolu ana süreç denetler (gezinme.ts pdfYolu). */
contextBridge.exposeInMainWorld("masaustu", {
  pdf: (yol: string): Promise<Uint8Array> => ipcRenderer.invoke(KANAL_PANEL_PDF, yol),
});
