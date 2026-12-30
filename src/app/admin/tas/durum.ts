export type TasDurumu = { adim: "bos" } | { adim: "hata"; neden: string } | { adim: "tamam"; metin: string };
export const BOS: TasDurumu = { adim: "bos" };
