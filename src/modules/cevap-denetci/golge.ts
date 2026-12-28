// Sahip: A. Ölçüm: hazır cevabın BÜTÜN cümlelerini puanlar ve tanıya yazar (kuralların tuttuğu ama modelin düşük puan verdiği
// cümleler de görünsün). Cevabı değiştirmez.
import type { GolgeCumlesi } from "@/lib/ai/answer";
import { denetciPuani } from "./model";

/** Cümle başına ~0,5 sn: ölçüm isteği uzamasın. */
const EN_COK = 24;

export async function golgeDenetci(cumleler: readonly GolgeCumlesi[], tani: (ad: string, veri: string) => void, puanla: typeof denetciPuani = denetciPuani): Promise<void> {
  // Düzeltme turunda aynı cümle iki kez gelebilir; son karar geçerlidir.
  const tek = [...new Map(cumleler.map((x) => [`${x.metin}\n${x.alinti}`, x])).values()].slice(0, EN_COK);
  if (tek.length === 0) return;
  try {
    const p = await puanla(tek);
    if (p) tani("denetci", JSON.stringify(tek.map((x, i) => ({ puan: Math.round(p[i] * 1000) / 1000, tutuldu: x.tutuldu, metin: x.metin }))));
  } catch (e) {
    console.error("Cevap denetçisi hatası:", e instanceof Error ? e.message : e);
  }
}
