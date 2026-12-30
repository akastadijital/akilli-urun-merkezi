// Mekânların taş yüzeyleri. Ölçü ve köşeler scripts/tas/mekan.py çıktısıdır (sahne değişirse yeniden alınır).
import type { TasYuzeyi } from "./cizim";

export const MEKAN_ADLARI = ["banyo", "lobi", "mutfak"] as const;
export type MekanAdi = (typeof MEKAN_ADLARI)[number];

export const MEKANLAR: Record<MekanAdi, TasYuzeyi[]> = {
  banyo: [
    { enCm: 400, boyCm: 300, dik: true, kose: [[-0.04079, 0.14502], [1.05196, 0.13787], [1.04983, 0.79931], [-0.03875, 0.7931]] },
  ],
  lobi: [
    { enCm: 700, boyCm: 420, dik: true, kose: [[-0.0548, 0.20562], [1.01531, 0.22394], [1.02302, 0.72693], [-0.0636, 0.73879]] },
    { enCm: 360, boyCm: 105, dik: false, kose: [[0.16551, 0.62027], [0.85361, 0.617], [0.85527, 0.7763], [0.16388, 0.78566]] },
  ],
  mutfak: [
    { enCm: 280, boyCm: 110, dik: false, kose: [[0.09316, 0.53371], [0.74715, 0.4883], [0.91585, 0.52857], [0.13938, 0.59752]] },
    { enCm: 280, boyCm: 92, dik: false, kose: [[0.13938, 0.59752], [0.91585, 0.52857], [0.90108, 0.71608], [0.15573, 0.83363]] },
    { enCm: 110, boyCm: 92, dik: false, kose: [[0.09316, 0.53371], [0.13938, 0.59752], [0.15573, 0.83363], [0.10792, 0.72492]] },
  ],
};
