// Sahip: B. Sihirbaz formlarının sunucu eylemi dönüş durumu (eylemler.ts ile istemci formları arasında).
import type { AlanHatalari } from "@/modules/kurulum/form";

export interface FormDurumu {
  hatalar: AlanHatalari;
  /** Alana bağlı olmayan hata (anahtar yok, çakışma, yükleme). */
  genel?: string;
  /** 1. adımda girilen adres çekirdekte var olan firmaya aitse: ürün ekleme bağlantısı. */
  varOlan?: string;
  /** Genel hatanın maddeleri (4. adım: paket denetim hataları ya da sihirbazla uyuşmayan alanlar). */
  liste?: string[];
  /** Paketin durdurmayan uyarıları (4. adım). */
  uyarilar?: string[];
  /** Üretici onay bağlantısı (yalnızca oluşturulduğu yanıtta; veritabanında yalnızca özeti durur). */
  baglanti?: string;
  baglantiBitis?: string;
}

export const BOS_DURUM: FormDurumu = { hatalar: {} };
