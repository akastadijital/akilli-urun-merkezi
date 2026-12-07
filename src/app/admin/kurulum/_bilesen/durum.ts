// Sahip: B. Sihirbaz formlarının sunucu eylemi dönüş durumu (eylemler.ts ile istemci formları arasında).
import type { AlanHatalari } from "@/modules/kurulum/form";

export interface FormDurumu {
  hatalar: AlanHatalari;
  /** Alana bağlı olmayan hata (anahtar yok, çakışma, yükleme). */
  genel?: string;
  /** 1. adımda girilen adres çekirdekte var olan firmaya aitse: ürün ekleme bağlantısı. */
  varOlan?: string;
}

export const BOS_DURUM: FormDurumu = { hatalar: {} };
