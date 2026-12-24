import { contextBridge, ipcRenderer } from "electron";

// Kanal adı main.ts ile aynı olmalıdır (sandbox preload yerel modül require edemez).
const KANAL_PANEL_PDF = "panel:pdf";
const KANAL_PANEL_WORD = "panel:word";

/** Panel sayfasının köprüsü: yazdırılabilir çeviri sayfasından PDF (yolu ana süreç denetler, gezinme.ts pdfYolu) ve Word belgesinden PDF. */
contextBridge.exposeInMainWorld("masaustu", {
  pdf: (yol: string): Promise<Uint8Array> => ipcRenderer.invoke(KANAL_PANEL_PDF, yol),
  word: (docx: Uint8Array): Promise<unknown> => ipcRenderer.invoke(KANAL_PANEL_WORD, docx),
});
