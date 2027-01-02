// Mekânların taş yüzeyleri. Ölçü ve köşeler scripts/tas/mekan.py çıktısıdır (sahne değişirse yeniden alınır).
import type { TasYuzeyi } from "./cizim";

export const MEKAN_ADLARI = ["banyo", "lobi", "mutfak"] as const;
export type MekanAdi = (typeof MEKAN_ADLARI)[number];

export const MEKANLAR: Record<MekanAdi, TasYuzeyi[]> = {
  banyo: [
    { enCm: 420, boyCm: 98, dik: false, kose: [[-0.22282, 0.58257], [1.15711, 0.58257], [1.15711, 0.84016], [-0.22282, 0.84016]] },
    { enCm: 420, boyCm: 20, dik: false, kose: [[-0.19301, 0.5804], [1.13001, 0.5804], [1.15711, 0.58257], [-0.22282, 0.58257]], devam: { x: 0, y: -20, enCm: 420, boyCm: 98 } },
    { enCm: 420, boyCm: 280, dik: true, kose: [[-0.19301, 0.12175], [1.13001, 0.12175], [1.13001, 0.82737], [-0.19301, 0.82737]] },
  ],
  lobi: [
    { enCm: 240, boyCm: 4, dik: false, kose: [[0.17372, 0.58557], [0.91254, 0.58273], [0.91254, 0.59247], [0.17372, 0.59564]], devam: { x: 0, y: 70, enCm: 240, boyCm: 70 } },
    { enCm: 240, boyCm: 70, dik: false, kose: [[0.19804, 0.57542], [0.85108, 0.57321], [0.91254, 0.58273], [0.17372, 0.58557]] },
    { enCm: 234, boyCm: 95, dik: false, kose: [[0.18457, 0.59496], [0.90021, 0.59191], [0.90021, 0.82168], [0.18457, 0.83235]] },
    { enCm: 640, boyCm: 340, dik: true, kose: [[-0.27284, 0.11492], [1.21336, 0.14009], [1.21336, 0.75194], [-0.27284, 0.76955]] },
  ],
  mutfak: [
    { enCm: 270, boyCm: 4, dik: false, kose: [[0.1415, 0.5797], [0.94248, 0.53851], [0.94248, 0.54785], [0.1415, 0.5914]], devam: { x: 0, y: 110, enCm: 270, boyCm: 110 } },
    { enCm: 4, boyCm: 88, dik: false, kose: [[0.1415, 0.5914], [0.1563, 0.5906], [0.1563, 0.84698], [0.1415, 0.84874]], devam: { x: 110, y: 4, enCm: 110, boyCm: 92 } },
    { enCm: 4, boyCm: 88, dik: false, kose: [[0.93298, 0.54837], [0.94248, 0.54785], [0.94248, 0.75341], [0.93298, 0.75454]], devam: { x: -4, y: 4, enCm: 110, boyCm: 92 } },
    { enCm: 5, boyCm: 88, dik: false, kose: [[0.92356, 0.54681], [0.93298, 0.54837], [0.93298, 0.75454], [0.92356, 0.75113]], devam: { x: -9, y: 4, enCm: 110, boyCm: 92 } },
    { enCm: 270, boyCm: 110, dik: false, kose: [[0.09026, 0.5389], [0.76698, 0.51138], [0.94248, 0.53851], [0.1415, 0.5797]] },
    { enCm: 110, boyCm: 92, dik: false, kose: [[0.09026, 0.5389], [0.1415, 0.5797], [0.1415, 0.84874], [0.09026, 0.7543]] },
    { enCm: 262, boyCm: 88, dik: false, kose: [[0.15327, 0.58819], [0.92356, 0.54681], [0.92356, 0.75113], [0.15327, 0.84172]] },
  ],
};
